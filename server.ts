import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  GovCaptureDatabase,
  generateUserId,
  sanitizePipelineSnapshot,
} from './server/db.ts';
import type { StoredUser, UserRole } from './server/db.ts';

interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
  authTokenHash?: string;
}

const VALID_ROLES: ReadonlySet<string> = new Set(['administrator', 'member', 'read_only']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const DB_PATH = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : undefined;

// Session signing secret: read from environment or fall back to an ephemeral in-memory 256-bit key
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// Lightweight in-memory rate limiting for login attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_LOGIN_ATTEMPTS = 20;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const db = new GovCaptureDatabase(DATA_DIR, DB_PATH);

function toSafeUser(user: StoredUser): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signSessionToken(rawToken: string): string {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(rawToken).digest('hex');
  return `${rawToken}.${sig}`;
}

function verifySignedToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [rawToken, providedSig] = parts;
  if (!rawToken || !providedSig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(rawToken).digest('hex');
  const a = Buffer.from(providedSig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function issueSession(userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  db.createSession(tokenHash, userId, Date.now() + SESSION_TTL_MS);
  return signSessionToken(rawToken);
}

function normalizeEmail(email: unknown): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function validatePassword(password: unknown): string | null {
  if (typeof password !== 'string') return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length > 128) return 'Password must be 128 characters or fewer.';
  return null;
}

function validateName(name: unknown): string | null {
  if (typeof name !== 'string' || !name.trim()) return 'Full name is required.';
  if (name.trim().length > 100) return 'Name must be 100 characters or fewer.';
  return null;
}

function validateRole(role: unknown): role is UserRole {
  return typeof role === 'string' && VALID_ROLES.has(role);
}

function checkLoginRateLimit(ipKey: string): boolean {
  const now = Date.now();
  if (loginAttempts.size > 5000) {
    for (const [key, val] of loginAttempts.entries()) {
      if (val.resetAt <= now) loginAttempts.delete(key);
    }
  }
  const entry = loginAttempts.get(ipKey);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(ipKey, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function bootstrapAdminFromEnv(): void {
  const envEmail = normalizeEmail(process.env.ADMIN_EMAIL);
  const envPassword = process.env.ADMIN_PASSWORD;
  if (!envEmail || !envPassword || !EMAIL_REGEX.test(envEmail) || envPassword.length < 8) {
    return;
  }
  if (db.countUsers() > 0) return;

  const { salt, hash } = hashPassword(envPassword);
  const admin: StoredUser = {
    id: generateUserId(),
    name: (process.env.ADMIN_NAME || 'System Administrator').trim().slice(0, 100),
    email: envEmail,
    role: 'administrator',
    active: true,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
    lastLoginAt: null,
  };
  db.createFirstAdminAtomically(admin);
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const rawBearer = header.slice('Bearer '.length).trim();
  const tokenHash = verifySignedToken(rawBearer);
  if (!tokenHash) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  const session = db.getSession(tokenHash);
  if (!session || session.expiresAt < Date.now()) {
    if (session) db.deleteSession(tokenHash);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  const user = db.getUserById(session.userId);
  if (!user || !user.active) {
    db.deleteSession(tokenHash);
    res.status(401).json({ error: 'Account is inactive or no longer exists.' });
    return;
  }

  req.authUser = user;
  req.authTokenHash = tokenHash;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'administrator') {
    res.status(403).json({ error: 'Administrator privileges are required for this action.' });
    return;
  }
  next();
}

function requireWriter(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (
    !req.authUser ||
    (req.authUser.role !== 'administrator' && req.authUser.role !== 'member')
  ) {
    res.status(403).json({ error: 'Read-Only accounts cannot modify pipeline records.' });
    return;
  }
  next();
}

async function startServer(): Promise<void> {
  bootstrapAdminFromEnv();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/healthz', (_req, res) => {
    try {
      if (db.healthCheck()) {
        res.status(200).type('text/plain').send('ok\n');
        return;
      }
    } catch {
      // Fall through to 503
    }
    res.status(503).type('text/plain').send('database unavailable\n');
  });

  // ---------------------------------------------------------------------------
  // AUTH ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/auth/status', (_req, res) => {
    res.json({ needsSetup: db.countUsers() === 0 });
  });

  app.post('/api/auth/setup', (req, res) => {
    if (db.countUsers() > 0) {
      res.status(409).json({ error: 'Initial administrator has already been configured.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;

    const nameErr = validateName(name);
    if (nameErr) {
      res.status(400).json({ error: nameErr });
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const passErr = validatePassword(password);
    if (passErr) {
      res.status(400).json({ error: passErr });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const now = new Date().toISOString();
    const admin: StoredUser = {
      id: generateUserId(),
      name,
      email,
      role: 'administrator',
      active: true,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: now,
      lastLoginAt: now,
    };

    const created = db.createFirstAdminAtomically(admin);
    if (!created) {
      res.status(409).json({ error: 'Initial administrator has already been configured.' });
      return;
    }

    const token = issueSession(admin.id);
    res.status(201).json({ token, user: toSafeUser(admin) });
  });

  app.post('/api/auth/login', (req, res) => {
    const ipKey = req.ip || 'unknown';
    if (!checkLoginRateLimit(ipKey)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait and try again.' });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!EMAIL_REGEX.test(email) || !password) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user = db.getUserByEmail(email);

    if (!user) {
      // Perform a dummy scrypt derivation so invalid emails take comparable time
      crypto.scryptSync(password, '00000000000000000000000000000000', 64);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!user.active) {
      res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      return;
    }

    const updatedUser = db.updateUserLastLogin(user.id, new Date().toISOString()) || user;
    const token = issueSession(updatedUser.id);
    res.json({ token, user: toSafeUser(updatedUser) });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authTokenHash) {
      db.deleteSession(req.authTokenHash);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: toSafeUser(req.authUser!) });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = req.body?.newPassword;

    const passErr = validatePassword(newPassword);
    if (passErr) {
      res.status(400).json({ error: passErr });
      return;
    }

    const user = db.getUserById(req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (!verifyPassword(currentPassword, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const { salt, hash } = hashPassword(newPassword);
    db.updateUserPassword(user.id, salt, hash);
    db.revokeUserSessions(user.id, req.authTokenHash);

    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // USER MANAGEMENT & RBAC ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/users', requireAuth, (_req: AuthenticatedRequest, res) => {
    const users = db.listUsers().map(toSafeUser);
    res.json({ users });
  });

  app.post('/api/users', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    const role = req.body?.role;

    const nameErr = validateName(name);
    if (nameErr) {
      res.status(400).json({ error: nameErr });
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const passErr = validatePassword(password);
    if (passErr) {
      res.status(400).json({ error: passErr });
      return;
    }
    if (!validateRole(role)) {
      res.status(400).json({ error: 'Role must be Administrator, Member, or Read-Only.' });
      return;
    }

    if (db.getUserByEmail(email)) {
      res.status(409).json({ error: 'A user with that email address already exists.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const created: StoredUser = {
      id: generateUserId(),
      name,
      email,
      role,
      active: true,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
    };

    db.createUser(created);
    res.status(201).json({ user: toSafeUser(created) });
  });

  app.patch('/api/users/:id/role', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const targetId = String(req.params.id);
    const nextRole = req.body?.role;

    if (!validateRole(nextRole)) {
      res.status(400).json({ error: 'Role must be Administrator, Member, or Read-Only.' });
      return;
    }

    const target = db.getUserById(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (
      target.role === 'administrator' &&
      target.active &&
      nextRole !== 'administrator' &&
      db.countActiveAdmins() <= 1
    ) {
      res.status(400).json({ error: 'Cannot demote the last active Administrator.' });
      return;
    }

    const updated = db.updateUser({ ...target, role: nextRole });
    res.json({ user: toSafeUser(updated) });
  });

  app.patch('/api/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const targetId = String(req.params.id);
    const target = db.getUserById(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const nextName =
      req.body?.name !== undefined
        ? typeof req.body.name === 'string'
          ? req.body.name.trim()
          : ''
        : target.name;
    const nextEmail =
      req.body?.email !== undefined ? normalizeEmail(req.body.email) : target.email;
    const nextRole = req.body?.role !== undefined ? req.body.role : target.role;
    const nextActive =
      typeof req.body?.active === 'boolean' ? req.body.active : target.active;
    const newPassword = req.body?.password;

    const nameErr = validateName(nextName);
    if (nameErr) {
      res.status(400).json({ error: nameErr });
      return;
    }
    if (!EMAIL_REGEX.test(nextEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!validateRole(nextRole)) {
      res.status(400).json({ error: 'Role must be Administrator, Member, or Read-Only.' });
      return;
    }

    const emailOwner = db.getUserByEmail(nextEmail);
    if (emailOwner && emailOwner.id !== targetId) {
      res.status(409).json({ error: 'Another user already uses that email address.' });
      return;
    }

    // Prevent locking out the last active administrator
    const wouldRemoveLastAdmin =
      target.role === 'administrator' &&
      target.active &&
      (nextRole !== 'administrator' || !nextActive) &&
      db.countActiveAdmins() <= 1;

    if (wouldRemoveLastAdmin) {
      res.status(400).json({
        error: 'At least one active Administrator must remain in the system.',
      });
      return;
    }

    let passwordSalt = target.passwordSalt;
    let passwordHash = target.passwordHash;
    let passwordChanged = false;

    if (typeof newPassword === 'string' && newPassword.length > 0) {
      const passErr = validatePassword(newPassword);
      if (passErr) {
        res.status(400).json({ error: passErr });
        return;
      }
      const hashed = hashPassword(newPassword);
      passwordSalt = hashed.salt;
      passwordHash = hashed.hash;
      passwordChanged = true;
    }

    const updated = db.updateUser({
      ...target,
      name: nextName,
      email: nextEmail,
      role: nextRole,
      active: nextActive,
      passwordSalt,
      passwordHash,
    });

    if (!nextActive || passwordChanged) {
      db.revokeUserSessions(targetId, targetId === req.authUser!.id ? req.authTokenHash : undefined);
    }

    res.json({ user: toSafeUser(updated) });
  });

  app.delete('/api/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const targetId = String(req.params.id);
    if (targetId === req.authUser!.id) {
      res.status(400).json({ error: 'You cannot delete your own active account.' });
      return;
    }

    const target = db.getUserById(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (target.role === 'administrator' && target.active && db.countActiveAdmins() <= 1) {
      res.status(400).json({ error: 'Cannot delete the last active Administrator.' });
      return;
    }

    db.deleteUser(targetId);
    db.revokeUserSessions(targetId);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // SHARED PIPELINE API (SQLite Relational Storage + Transactional Undo / Redo)
  // ---------------------------------------------------------------------------
  app.get('/api/pipeline', requireAuth, (_req: AuthenticatedRequest, res) => {
    const result = db.getPipelineWithHistory();
    res.json(result);
  });

  app.put('/api/pipeline', requireAuth, requireWriter, (req: AuthenticatedRequest, res) => {
    const body = req.body;
    const rawSnapshot =
      body && typeof body === 'object' && body.data && typeof body.data === 'object'
        ? body.data
        : body;
    const label =
      body && typeof body === 'object' && typeof body.label === 'string'
        ? body.label
        : 'Update pipeline';

    const sanitized = sanitizePipelineSnapshot(rawSnapshot);
    if (!sanitized) {
      res.status(400).json({ error: 'Invalid pipeline data structure.' });
      return;
    }

    try {
      const committed = db.commitPipelineChange(sanitized, label, req.authUser?.id ?? null);
      res.json({ ok: true, ...committed });
    } catch {
      res.status(500).json({ error: 'Failed to save changes to database.' });
    }
  });

  app.post('/api/pipeline/undo', requireAuth, requireWriter, (req: AuthenticatedRequest, res) => {
    try {
      const rawTargetId = req.body?.targetId;
      if (rawTargetId !== undefined && rawTargetId !== null) {
        const targetId = Number(rawTargetId);
        if (!Number.isInteger(targetId) || targetId <= 0) {
          res.status(400).json({ error: 'Invalid undo history entry.' });
          return;
        }
        const result = db.undoPipelineToId(targetId);
        res.json(result);
        return;
      }
      const result = db.undoPipelineChange();
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Failed to undo change in database.' });
    }
  });

  app.post('/api/pipeline/redo', requireAuth, requireWriter, (_req: AuthenticatedRequest, res) => {
    try {
      const result = db.redoPipelineChange();
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Failed to redo change in database.' });
    }
  });

  // ---------------------------------------------------------------------------
  // STATIC / VITE FRONTEND SERVING
  // ---------------------------------------------------------------------------
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'Not found.' });
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`GovCapture server listening on http://0.0.0.0:${PORT} (SQLite: ${db.dbPath})`);
  });

  const shutdown = () => {
    server.close(() => {
      try {
        db.close();
      } catch {
        // Ignore close errors during shutdown
      }
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start GovCapture server:', err);
  process.exit(1);
});
