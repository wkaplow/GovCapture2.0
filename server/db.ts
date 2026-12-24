import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type UserRole = 'administrator' | 'member' | 'read_only';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  expiresAt: number;
}

export interface OpportunityRecord {
  id: string;
  solicitationNumber: string;
  title: string;
  agency: string;
  subAgency: string;
  stage: string;
  estimatedValue: number;
  estimatedValuePerYear: number;
  baseYears: number;
  optionYears: number;
  pWin: number;
  contractVehicle: string;
  naicsCode: string;
  setAside: string;
  contractorRole: string;
  primeContractorName?: string;
  contractType: string;
  captureManager: string;
  contractingOfficer: string;
  incumbent: string;
  summary: string;
  winThemes: string[];
  updatedAt: string;
}

export interface MilestoneRecord {
  id: string;
  opportunityId: string;
  title: string;
  type: string;
  stage: string;
  date: string;
  time?: string;
  sourceReference: string;
  isConfirmed: boolean;
  completed: boolean;
  notes?: string;
}

export interface ActivityRecord {
  id: string;
  opportunityId: string;
  linkedMilestoneId?: string;
  title: string;
  stage: string;
  category: string;
  owner: string;
  dueDate: string;
  priority: string;
  status: string;
  notes?: string;
}

export interface AmendmentRecord {
  id: string;
  opportunityId: string;
  amendmentNumber: string;
  issuedDate: string;
  summary: string;
  extendedDeadline: boolean;
  newDueDate?: string;
  acknowledged: boolean;
}

export interface WinThemeMatrixRecord {
  id: string;
  opportunityId: string;
  hotButton: string;
  discriminator: string;
  quantifiedBenefit: string;
  verifiableProof: string;
  ghostingAngle: string;
}

export interface PipelineSnapshot {
  opportunities: OpportunityRecord[];
  milestones: MilestoneRecord[];
  activities: ActivityRecord[];
  amendments: AmendmentRecord[];
  winThemeMatrix: WinThemeMatrixRecord[];
}

export interface HistoryStackEntry {
  id: number;
  label: string;
  createdAt: string;
  actorName: string | null;
}

export interface PipelineHistoryStatus {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  undoStack: HistoryStackEntry[];
}

const MAX_HISTORY_ENTRIES = 50;

const VALID_STAGES = new Set([
  'initial_capture',
  'rfi_response',
  'draft_rfp',
  'industry_day',
  'final_rfp',
  'rfp_amendments',
  'source_selection',
  'protest',
]);

const VALID_MILESTONE_TYPES = new Set([
  'rfi_release',
  'rfi_due',
  'draft_rfp_release',
  'draft_comments_due',
  'industry_day',
  'qa_deadline',
  'final_rfp_release',
  'amendment_issued',
  'proposal_due',
  'orals_evaluation',
  'anticipated_award',
  'debrief_deadline',
  'protest_deadline',
  'other',
]);

const VALID_ACTIVITY_STATUSES = new Set([
  'not_started',
  'in_progress',
  'blocked',
  'completed',
]);

const VALID_ACTIVITY_PRIORITIES = new Set(['critical', 'high', 'medium', 'low']);

const VALID_ACTIVITY_CATEGORIES = new Set([
  'Capture',
  'Technical',
  'Pricing',
  'Compliance',
  'Teaming',
  'Contracts / Legal',
]);

const VALID_SET_ASIDES = new Set([
  'Full & Open',
  'Small Business',
  '8(a)',
  'SDVOSB',
  'WOSB',
  'HUBZone',
  'ECP',
]);

const VALID_CONTRACTOR_ROLES = new Set(['Prime Contractor', 'Sub-Contractor']);

function asString(val: unknown, fallback = '', maxLen = 2000): string {
  if (typeof val !== 'string') return fallback;
  return val.slice(0, maxLen);
}

function asOptionalString(val: unknown, maxLen = 2000): string | undefined {
  if (typeof val !== 'string' || val.length === 0) return undefined;
  return val.slice(0, maxLen);
}

function asFiniteNumber(val: unknown, fallback = 0): number {
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(num) ? num : fallback;
}

export function sanitizePipelineSnapshot(raw: unknown): PipelineSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    !Array.isArray(obj.opportunities) ||
    !Array.isArray(obj.milestones) ||
    !Array.isArray(obj.activities) ||
    !Array.isArray(obj.amendments)
  ) {
    return null;
  }

  const seenOppIds = new Set<string>();
  const opportunities: OpportunityRecord[] = [];

  for (const item of obj.opportunities) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const id = asString(o.id, '', 120).trim();
    if (!id || seenOppIds.has(id)) continue;
    seenOppIds.add(id);

    const stage = asString(o.stage, 'initial_capture', 64);
    const setAside = asString(o.setAside, 'Full & Open', 64);
    const winThemes = Array.isArray(o.winThemes)
      ? o.winThemes
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.slice(0, 500))
          .slice(0, 50)
      : [];

    const hasPerYear = o.estimatedValuePerYear !== undefined && o.estimatedValuePerYear !== null;
    const baseYears = Math.min(
      100,
      Math.max(0, asFiniteNumber(o.baseYears, 1))
    );
    const optionYears = Math.min(
      100,
      Math.max(0, asFiniteNumber(o.optionYears, 0))
    );
    const totalYears = baseYears + optionYears;
    const rawEstimatedTotal = Math.max(0, asFiniteNumber(o.estimatedValue, 0));
    const estimatedValuePerYear = hasPerYear
      ? Math.max(0, asFiniteNumber(o.estimatedValuePerYear, 0))
      : totalYears > 0
        ? rawEstimatedTotal / totalYears
        : rawEstimatedTotal;
    const estimatedValue = hasPerYear
      ? estimatedValuePerYear * totalYears
      : rawEstimatedTotal;

    const rawContractorRole = asString(o.contractorRole, 'Prime Contractor', 64);
    const contractorRole = VALID_CONTRACTOR_ROLES.has(rawContractorRole)
      ? rawContractorRole
      : 'Prime Contractor';
    const rawPrimeName =
      typeof o.primeContractorName === 'string' ? o.primeContractorName.trim() : '';
    const primeContractorName =
      contractorRole === 'Sub-Contractor' ? asOptionalString(rawPrimeName, 200) : undefined;

    const oppRecord: OpportunityRecord = {
      id,
      solicitationNumber: asString(o.solicitationNumber, '', 120),
      title: asString(o.title, 'Untitled Opportunity', 300),
      agency: asString(o.agency, '', 150),
      subAgency: asString(o.subAgency, '', 150),
      stage: VALID_STAGES.has(stage) ? stage : 'initial_capture',
      estimatedValue,
      estimatedValuePerYear,
      baseYears,
      optionYears,
      pWin: Math.min(100, Math.max(0, asFiniteNumber(o.pWin, 0))),
      contractVehicle: asString(o.contractVehicle, '', 150),
      naicsCode: asString(o.naicsCode, '', 64),
      setAside: VALID_SET_ASIDES.has(setAside) ? setAside : 'Full & Open',
      contractorRole,
      contractType: asString(o.contractType, '', 120),
      captureManager: asString(o.captureManager, '', 120),
      contractingOfficer: asString(o.contractingOfficer, '', 120),
      incumbent: asString(o.incumbent, '', 150),
      summary: asString(o.summary, '', 5000),
      winThemes,
      updatedAt: asString(o.updatedAt, new Date().toISOString().slice(0, 10), 32),
    };
    if (primeContractorName !== undefined) {
      oppRecord.primeContractorName = primeContractorName;
    }
    opportunities.push(oppRecord);
  }

  const seenMilestoneIds = new Set<string>();
  const milestones: MilestoneRecord[] = [];

  for (const item of obj.milestones) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, unknown>;
    const id = asString(m.id, '', 120).trim();
    const opportunityId = asString(m.opportunityId, '', 120).trim();
    if (!id || seenMilestoneIds.has(id) || !seenOppIds.has(opportunityId)) continue;
    seenMilestoneIds.add(id);

    const type = asString(m.type, 'other', 64);
    const stage = asString(m.stage, 'initial_capture', 64);

    const record: MilestoneRecord = {
      id,
      opportunityId,
      title: asString(m.title, 'Milestone', 300),
      type: VALID_MILESTONE_TYPES.has(type) ? type : 'other',
      stage: VALID_STAGES.has(stage) ? stage : 'initial_capture',
      date: asString(m.date, '', 32),
      sourceReference: asString(m.sourceReference, '', 300),
      isConfirmed: Boolean(m.isConfirmed),
      completed: Boolean(m.completed),
    };
    const time = asOptionalString(m.time, 64);
    if (time !== undefined) record.time = time;
    const notes = asOptionalString(m.notes, 5000);
    if (notes !== undefined) record.notes = notes;
    milestones.push(record);
  }

  const seenActivityIds = new Set<string>();
  const activities: ActivityRecord[] = [];

  for (const item of obj.activities) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Record<string, unknown>;
    const id = asString(a.id, '', 120).trim();
    const opportunityId = asString(a.opportunityId, '', 120).trim();
    if (!id || seenActivityIds.has(id) || !seenOppIds.has(opportunityId)) continue;
    seenActivityIds.add(id);

    const stage = asString(a.stage, 'initial_capture', 64);
    const category = asString(a.category, 'Capture', 64);
    const priority = asString(a.priority, 'medium', 32);
    const status = asString(a.status, 'not_started', 32);
    const rawLinked = asOptionalString(a.linkedMilestoneId, 120);

    const record: ActivityRecord = {
      id,
      opportunityId,
      title: asString(a.title, 'Activity', 300),
      stage: VALID_STAGES.has(stage) ? stage : 'initial_capture',
      category: VALID_ACTIVITY_CATEGORIES.has(category) ? category : 'Capture',
      owner: asString(a.owner, '', 120),
      dueDate: asString(a.dueDate, '', 32),
      priority: VALID_ACTIVITY_PRIORITIES.has(priority) ? priority : 'medium',
      status: VALID_ACTIVITY_STATUSES.has(status) ? status : 'not_started',
    };
    if (rawLinked && seenMilestoneIds.has(rawLinked)) {
      record.linkedMilestoneId = rawLinked;
    }
    const notes = asOptionalString(a.notes, 5000);
    if (notes !== undefined) record.notes = notes;
    activities.push(record);
  }

  const seenAmendmentIds = new Set<string>();
  const amendments: AmendmentRecord[] = [];

  for (const item of obj.amendments) {
    if (!item || typeof item !== 'object') continue;
    const am = item as Record<string, unknown>;
    const id = asString(am.id, '', 120).trim();
    const opportunityId = asString(am.opportunityId, '', 120).trim();
    if (!id || seenAmendmentIds.has(id) || !seenOppIds.has(opportunityId)) continue;
    seenAmendmentIds.add(id);

    const record: AmendmentRecord = {
      id,
      opportunityId,
      amendmentNumber: asString(am.amendmentNumber, '', 64),
      issuedDate: asString(am.issuedDate, '', 32),
      summary: asString(am.summary, '', 5000),
      extendedDeadline: Boolean(am.extendedDeadline),
      acknowledged: Boolean(am.acknowledged),
    };
    const newDueDate = asOptionalString(am.newDueDate, 32);
    if (newDueDate !== undefined) record.newDueDate = newDueDate;
    amendments.push(record);
  }

  const seenWinThemeIds = new Set<string>();
  const winThemeMatrix: WinThemeMatrixRecord[] = [];
  const rawWinThemeMatrix = Array.isArray(obj.winThemeMatrix) ? obj.winThemeMatrix : [];

  for (const item of rawWinThemeMatrix) {
    if (!item || typeof item !== 'object') continue;
    const wt = item as Record<string, unknown>;
    const id = asString(wt.id, '', 120).trim();
    const opportunityId = asString(wt.opportunityId, '', 120).trim();
    if (!id || seenWinThemeIds.has(id) || !seenOppIds.has(opportunityId)) continue;
    seenWinThemeIds.add(id);

    winThemeMatrix.push({
      id,
      opportunityId,
      hotButton: asString(wt.hotButton, '', 1500),
      discriminator: asString(wt.discriminator, '', 1500),
      quantifiedBenefit: asString(wt.quantifiedBenefit, '', 1500),
      verifiableProof: asString(wt.verifiableProof, '', 1500),
      ghostingAngle: asString(wt.ghostingAngle, '', 1500),
    });
  }

  return { opportunities, milestones, activities, amendments, winThemeMatrix };
}

export class GovCaptureDatabase {
  private readonly db: DatabaseSync;
  public readonly dbPath: string;

  constructor(dataDir: string, explicitDbPath?: string) {
    const resolvedDataDir = path.resolve(dataDir);
    if (!fs.existsSync(resolvedDataDir)) {
      fs.mkdirSync(resolvedDataDir, { recursive: true, mode: 0o700 });
    }

    this.dbPath = explicitDbPath
      ? path.resolve(explicitDbPath)
      : path.join(resolvedDataDir, 'govcapture.db');

    const dbParentDir = path.dirname(this.dbPath);
    if (!fs.existsSync(dbParentDir)) {
      fs.mkdirSync(dbParentDir, { recursive: true, mode: 0o700 });
    }

    this.db = new DatabaseSync(this.dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA synchronous = NORMAL;
      PRAGMA busy_timeout = 5000;
    `);

    this.initSchema();
    this.migrateLegacyJsonIfNeeded(resolvedDataDir);
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL CHECK (role IN ('administrator', 'member', 'read_only')),
        active INTEGER NOT NULL DEFAULT 1,
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_login_at TEXT
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

      CREATE TABLE IF NOT EXISTS opportunities (
        id TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL DEFAULT 0,
        solicitation_number TEXT NOT NULL,
        title TEXT NOT NULL,
        agency TEXT NOT NULL,
        sub_agency TEXT NOT NULL,
        stage TEXT NOT NULL,
        estimated_value REAL NOT NULL DEFAULT 0,
        estimated_value_per_year REAL NOT NULL DEFAULT 0,
        base_years REAL NOT NULL DEFAULT 1,
        option_years REAL NOT NULL DEFAULT 0,
        p_win REAL NOT NULL DEFAULT 0,
        contract_vehicle TEXT NOT NULL,
        naics_code TEXT NOT NULL,
        set_aside TEXT NOT NULL,
        contractor_role TEXT NOT NULL DEFAULT 'Prime Contractor',
        prime_contractor_name TEXT,
        contract_type TEXT NOT NULL,
        capture_manager TEXT NOT NULL,
        contracting_officer TEXT NOT NULL,
        incumbent TEXT NOT NULL,
        summary TEXT NOT NULL,
        win_themes_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS milestones (
        id TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL DEFAULT 0,
        opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        type TEXT NOT NULL,
        stage TEXT NOT NULL,
        date TEXT NOT NULL,
        time TEXT,
        source_reference TEXT NOT NULL,
        is_confirmed INTEGER NOT NULL DEFAULT 0,
        completed INTEGER NOT NULL DEFAULT 0,
        notes TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_milestones_opp_id ON milestones(opportunity_id);

      CREATE TABLE IF NOT EXISTS activities (
        id TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL DEFAULT 0,
        opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
        linked_milestone_id TEXT REFERENCES milestones(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        stage TEXT NOT NULL,
        category TEXT NOT NULL,
        owner TEXT NOT NULL,
        due_date TEXT NOT NULL,
        priority TEXT NOT NULL,
        status TEXT NOT NULL,
        notes TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_activities_opp_id ON activities(opportunity_id);

      CREATE TABLE IF NOT EXISTS amendments (
        id TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL DEFAULT 0,
        opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
        amendment_number TEXT NOT NULL,
        issued_date TEXT NOT NULL,
        summary TEXT NOT NULL,
        extended_deadline INTEGER NOT NULL DEFAULT 0,
        new_due_date TEXT,
        acknowledged INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_amendments_opp_id ON amendments(opportunity_id);

      CREATE TABLE IF NOT EXISTS win_theme_matrix (
        id TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL DEFAULT 0,
        opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
        hot_button TEXT NOT NULL DEFAULT '',
        discriminator TEXT NOT NULL DEFAULT '',
        quantified_benefit TEXT NOT NULL DEFAULT '',
        verifiable_proof TEXT NOT NULL DEFAULT '',
        ghosting_angle TEXT NOT NULL DEFAULT ''
      );

      CREATE INDEX IF NOT EXISTS idx_win_theme_matrix_opp_id ON win_theme_matrix(opportunity_id);

      CREATE TABLE IF NOT EXISTS pipeline_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action_label TEXT NOT NULL,
        actor_id TEXT,
        before_snapshot TEXT NOT NULL,
        after_snapshot TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('applied', 'undone')) DEFAULT 'applied',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_pipeline_history_status_id ON pipeline_history(status, id);
    `);

    // Migrate existing SQLite databases to include annual value & base/option year columns
    const oppColumns = this.db
      .prepare('PRAGMA table_info(opportunities)')
      .all() as { name: string }[];
    const colNames = new Set(oppColumns.map((c) => c.name));
    if (!colNames.has('estimated_value_per_year')) {
      this.db.exec('ALTER TABLE opportunities ADD COLUMN estimated_value_per_year REAL NOT NULL DEFAULT 0');
      this.db.exec('UPDATE opportunities SET estimated_value_per_year = estimated_value WHERE estimated_value_per_year = 0');
    }
    if (!colNames.has('base_years')) {
      this.db.exec('ALTER TABLE opportunities ADD COLUMN base_years REAL NOT NULL DEFAULT 1');
    }
    if (!colNames.has('option_years')) {
      this.db.exec('ALTER TABLE opportunities ADD COLUMN option_years REAL NOT NULL DEFAULT 0');
    }
    if (!colNames.has('contractor_role')) {
      this.db.exec("ALTER TABLE opportunities ADD COLUMN contractor_role TEXT NOT NULL DEFAULT 'Prime Contractor'");
    }
    if (!colNames.has('prime_contractor_name')) {
      this.db.exec('ALTER TABLE opportunities ADD COLUMN prime_contractor_name TEXT');
    }
  }

  private runInTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // Ignore rollback errors if transaction was already closed
      }
      throw err;
    }
  }

  private migrateLegacyJsonIfNeeded(dataDir: string): void {
    const legacyUsersFile = path.join(dataDir, 'users.json');
    const legacyPipelineFile = path.join(dataDir, 'pipeline.json');

    const userCountRow = this.db.prepare('SELECT COUNT(*) as cnt FROM users').get() as {
      cnt: number;
    };
    if (userCountRow.cnt === 0 && fs.existsSync(legacyUsersFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(legacyUsersFile, 'utf8')) as {
          users?: StoredUser[];
        };
        if (Array.isArray(parsed.users) && parsed.users.length > 0) {
          this.runInTransaction(() => {
            const insertUser = this.db.prepare(`
              INSERT OR IGNORE INTO users
                (id, name, email, role, active, password_salt, password_hash, created_at, last_login_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);
            for (const u of parsed.users!) {
              if (!u?.id || !u?.email || !u?.passwordSalt || !u?.passwordHash) continue;
              const role =
                u.role === 'administrator' || u.role === 'member' || u.role === 'read_only'
                  ? u.role
                  : 'read_only';
              insertUser.run(
                u.id,
                u.name || 'User',
                u.email.trim().toLowerCase(),
                role,
                u.active ? 1 : 0,
                u.passwordSalt,
                u.passwordHash,
                u.createdAt || new Date().toISOString(),
                u.lastLoginAt ?? null
              );
            }
          });
        }
      } catch {
        // Ignore malformed legacy users file
      }
    }

    const oppCountRow = this.db.prepare('SELECT COUNT(*) as cnt FROM opportunities').get() as {
      cnt: number;
    };
    if (oppCountRow.cnt === 0 && fs.existsSync(legacyPipelineFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(legacyPipelineFile, 'utf8'));
        const sanitized = sanitizePipelineSnapshot(parsed);
        if (sanitized && sanitized.opportunities.length > 0) {
          this.runInTransaction(() => {
            this.writePipelineTablesUnsafe(sanitized);
          });
        }
      } catch {
        // Ignore malformed legacy pipeline file
      }
    }
  }

  // ---------------------------------------------------------------------------
  // USERS & SESSIONS
  // ---------------------------------------------------------------------------

  private mapUserRow(row: Record<string, unknown>): StoredUser {
    return {
      id: String(row.id),
      name: String(row.name),
      email: String(row.email),
      role: String(row.role) as UserRole,
      active: Number(row.active) === 1,
      passwordSalt: String(row.password_salt),
      passwordHash: String(row.password_hash),
      createdAt: String(row.created_at),
      lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
    };
  }

  public countUsers(): number {
    const row = this.db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
    return Number(row.cnt);
  }

  public countActiveAdmins(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'administrator' AND active = 1")
      .get() as { cnt: number };
    return Number(row.cnt);
  }

  public listUsers(): StoredUser[] {
    const rows = this.db
      .prepare('SELECT * FROM users ORDER BY LOWER(name) ASC, created_at ASC')
      .all() as Record<string, unknown>[];
    return rows.map((r) => this.mapUserRow(r));
  }

  public getUserById(id: string): StoredUser | null {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapUserRow(row) : null;
  }

  public getUserByEmail(email: string): StoredUser | null {
    const row = this.db.prepare('SELECT * FROM users WHERE email = ?').get(email) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapUserRow(row) : null;
  }

  public createUser(user: StoredUser): StoredUser {
    this.db
      .prepare(
        `INSERT INTO users
          (id, name, email, role, active, password_salt, password_hash, created_at, last_login_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        user.id,
        user.name,
        user.email,
        user.role,
        user.active ? 1 : 0,
        user.passwordSalt,
        user.passwordHash,
        user.createdAt,
        user.lastLoginAt
      );
    return user;
  }

  public createFirstAdminAtomically(admin: StoredUser): boolean {
    return this.runInTransaction(() => {
      const cnt = this.countUsers();
      if (cnt > 0) return false;
      this.createUser(admin);
      return true;
    });
  }

  public updateUserLastLogin(id: string, isoTimestamp: string): StoredUser | null {
    this.db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(isoTimestamp, id);
    return this.getUserById(id);
  }

  public updateUserPassword(id: string, salt: string, hash: string): void {
    this.db
      .prepare('UPDATE users SET password_salt = ?, password_hash = ? WHERE id = ?')
      .run(salt, hash, id);
  }

  public updateUser(user: StoredUser): StoredUser {
    this.db
      .prepare(
        `UPDATE users
         SET name = ?, email = ?, role = ?, active = ?, password_salt = ?, password_hash = ?, last_login_at = ?
         WHERE id = ?`
      )
      .run(
        user.name,
        user.email,
        user.role,
        user.active ? 1 : 0,
        user.passwordSalt,
        user.passwordHash,
        user.lastLoginAt,
        user.id
      );
    return user;
  }

  public deleteUser(id: string): void {
    this.db.prepare('DELETE FROM users WHERE id = ?').run(id);
  }

  public createSession(tokenHash: string, userId: string, expiresAt: number): void {
    this.pruneExpiredSessions();
    this.db
      .prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(tokenHash, userId, expiresAt);
  }

  public getSession(tokenHash: string): SessionRecord | null {
    const row = this.db
      .prepare('SELECT token_hash, user_id, expires_at FROM sessions WHERE token_hash = ?')
      .get(tokenHash) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      tokenHash: String(row.token_hash),
      userId: String(row.user_id),
      expiresAt: Number(row.expires_at),
    };
  }

  public deleteSession(tokenHash: string): void {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }

  public revokeUserSessions(userId: string, exceptTokenHash?: string): void {
    if (exceptTokenHash) {
      this.db
        .prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
        .run(userId, exceptTokenHash);
    } else {
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    }
  }

  public pruneExpiredSessions(): void {
    this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  }

  // ---------------------------------------------------------------------------
  // PIPELINE RELATIONAL TABLES & TRANSACTIONAL UNDO / REDO
  // ---------------------------------------------------------------------------

  private readPipelineUnsafe(): PipelineSnapshot {
    const oppRows = this.db
      .prepare('SELECT * FROM opportunities ORDER BY sort_order ASC, id ASC')
      .all() as Record<string, unknown>[];

    const opportunities: OpportunityRecord[] = oppRows.map((r) => {
      let winThemes: string[] = [];
      try {
        const parsed = JSON.parse(String(r.win_themes_json || '[]'));
        if (Array.isArray(parsed)) {
          winThemes = parsed.filter((t): t is string => typeof t === 'string');
        }
      } catch {
        winThemes = [];
      }
      const baseYears = Number(r.base_years ?? 1);
      const optionYears = Number(r.option_years ?? 0);
      const estimatedValue = Number(r.estimated_value ?? 0);
      const storedPerYear = Number(r.estimated_value_per_year ?? 0);
      const estimatedValuePerYear =
        storedPerYear > 0 || estimatedValue === 0
          ? storedPerYear
          : baseYears + optionYears > 0
            ? estimatedValue / (baseYears + optionYears)
            : estimatedValue;

      const rawRole = String(r.contractor_role ?? 'Prime Contractor');
      const contractorRole = VALID_CONTRACTOR_ROLES.has(rawRole)
        ? rawRole
        : 'Prime Contractor';

      const oppRec: OpportunityRecord = {
        id: String(r.id),
        solicitationNumber: String(r.solicitation_number),
        title: String(r.title),
        agency: String(r.agency),
        subAgency: String(r.sub_agency),
        stage: String(r.stage),
        estimatedValue,
        estimatedValuePerYear,
        baseYears,
        optionYears,
        pWin: Number(r.p_win),
        contractVehicle: String(r.contract_vehicle),
        naicsCode: String(r.naics_code),
        setAside: String(r.set_aside),
        contractorRole,
        contractType: String(r.contract_type),
        captureManager: String(r.capture_manager),
        contractingOfficer: String(r.contracting_officer),
        incumbent: String(r.incumbent),
        summary: String(r.summary),
        winThemes,
        updatedAt: String(r.updated_at),
      };
      if (
        contractorRole === 'Sub-Contractor' &&
        r.prime_contractor_name !== null &&
        r.prime_contractor_name !== undefined &&
        String(r.prime_contractor_name).trim().length > 0
      ) {
        oppRec.primeContractorName = String(r.prime_contractor_name).trim();
      }
      return oppRec;
    });

    const msRows = this.db
      .prepare('SELECT * FROM milestones ORDER BY sort_order ASC, id ASC')
      .all() as Record<string, unknown>[];

    const milestones: MilestoneRecord[] = msRows.map((r) => {
      const rec: MilestoneRecord = {
        id: String(r.id),
        opportunityId: String(r.opportunity_id),
        title: String(r.title),
        type: String(r.type),
        stage: String(r.stage),
        date: String(r.date),
        sourceReference: String(r.source_reference),
        isConfirmed: Number(r.is_confirmed) === 1,
        completed: Number(r.completed) === 1,
      };
      if (r.time !== null && r.time !== undefined && String(r.time).length > 0) {
        rec.time = String(r.time);
      }
      if (r.notes !== null && r.notes !== undefined && String(r.notes).length > 0) {
        rec.notes = String(r.notes);
      }
      return rec;
    });

    const actRows = this.db
      .prepare('SELECT * FROM activities ORDER BY sort_order ASC, id ASC')
      .all() as Record<string, unknown>[];

    const activities: ActivityRecord[] = actRows.map((r) => {
      const rec: ActivityRecord = {
        id: String(r.id),
        opportunityId: String(r.opportunity_id),
        title: String(r.title),
        stage: String(r.stage),
        category: String(r.category),
        owner: String(r.owner),
        dueDate: String(r.due_date),
        priority: String(r.priority),
        status: String(r.status),
      };
      if (
        r.linked_milestone_id !== null &&
        r.linked_milestone_id !== undefined &&
        String(r.linked_milestone_id).length > 0
      ) {
        rec.linkedMilestoneId = String(r.linked_milestone_id);
      }
      if (r.notes !== null && r.notes !== undefined && String(r.notes).length > 0) {
        rec.notes = String(r.notes);
      }
      return rec;
    });

    const amRows = this.db
      .prepare('SELECT * FROM amendments ORDER BY sort_order ASC, id ASC')
      .all() as Record<string, unknown>[];

    const amendments: AmendmentRecord[] = amRows.map((r) => {
      const rec: AmendmentRecord = {
        id: String(r.id),
        opportunityId: String(r.opportunity_id),
        amendmentNumber: String(r.amendment_number),
        issuedDate: String(r.issued_date),
        summary: String(r.summary),
        extendedDeadline: Number(r.extended_deadline) === 1,
        acknowledged: Number(r.acknowledged) === 1,
      };
      if (
        r.new_due_date !== null &&
        r.new_due_date !== undefined &&
        String(r.new_due_date).length > 0
      ) {
        rec.newDueDate = String(r.new_due_date);
      }
      return rec;
    });

    const wtRows = this.db
      .prepare('SELECT * FROM win_theme_matrix ORDER BY sort_order ASC, id ASC')
      .all() as Record<string, unknown>[];

    const winThemeMatrix: WinThemeMatrixRecord[] = wtRows.map((r) => ({
      id: String(r.id),
      opportunityId: String(r.opportunity_id),
      hotButton: String(r.hot_button ?? ''),
      discriminator: String(r.discriminator ?? ''),
      quantifiedBenefit: String(r.quantified_benefit ?? ''),
      verifiableProof: String(r.verifiable_proof ?? ''),
      ghostingAngle: String(r.ghosting_angle ?? ''),
    }));

    return { opportunities, milestones, activities, amendments, winThemeMatrix };
  }

  private writePipelineTablesUnsafe(snapshot: PipelineSnapshot): void {
    // Delete child tables before parent table to respect foreign key constraints
    this.db.exec(`
      DELETE FROM win_theme_matrix;
      DELETE FROM amendments;
      DELETE FROM activities;
      DELETE FROM milestones;
      DELETE FROM opportunities;
    `);

    const insertOpp = this.db.prepare(`
      INSERT INTO opportunities (
        id, sort_order, solicitation_number, title, agency, sub_agency, stage,
        estimated_value, estimated_value_per_year, base_years, option_years,
        p_win, contract_vehicle, naics_code, set_aside,
        contractor_role, prime_contractor_name,
        contract_type, capture_manager, contracting_officer, incumbent,
        summary, win_themes_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    snapshot.opportunities.forEach((opp, idx) => {
      insertOpp.run(
        opp.id,
        idx,
        opp.solicitationNumber,
        opp.title,
        opp.agency,
        opp.subAgency,
        opp.stage,
        opp.estimatedValue,
        opp.estimatedValuePerYear,
        opp.baseYears,
        opp.optionYears,
        opp.pWin,
        opp.contractVehicle,
        opp.naicsCode,
        opp.setAside,
        opp.contractorRole,
        opp.contractorRole === 'Sub-Contractor' ? (opp.primeContractorName ?? null) : null,
        opp.contractType,
        opp.captureManager,
        opp.contractingOfficer,
        opp.incumbent,
        opp.summary,
        JSON.stringify(opp.winThemes),
        opp.updatedAt
      );
    });

    const insertMs = this.db.prepare(`
      INSERT INTO milestones (
        id, sort_order, opportunity_id, title, type, stage, date, time,
        source_reference, is_confirmed, completed, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    snapshot.milestones.forEach((ms, idx) => {
      insertMs.run(
        ms.id,
        idx,
        ms.opportunityId,
        ms.title,
        ms.type,
        ms.stage,
        ms.date,
        ms.time ?? null,
        ms.sourceReference,
        ms.isConfirmed ? 1 : 0,
        ms.completed ? 1 : 0,
        ms.notes ?? null
      );
    });

    const insertAct = this.db.prepare(`
      INSERT INTO activities (
        id, sort_order, opportunity_id, linked_milestone_id, title, stage,
        category, owner, due_date, priority, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    snapshot.activities.forEach((act, idx) => {
      insertAct.run(
        act.id,
        idx,
        act.opportunityId,
        act.linkedMilestoneId ?? null,
        act.title,
        act.stage,
        act.category,
        act.owner,
        act.dueDate,
        act.priority,
        act.status,
        act.notes ?? null
      );
    });

    const insertAm = this.db.prepare(`
      INSERT INTO amendments (
        id, sort_order, opportunity_id, amendment_number, issued_date,
        summary, extended_deadline, new_due_date, acknowledged
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    snapshot.amendments.forEach((am, idx) => {
      insertAm.run(
        am.id,
        idx,
        am.opportunityId,
        am.amendmentNumber,
        am.issuedDate,
        am.summary,
        am.extendedDeadline ? 1 : 0,
        am.newDueDate ?? null,
        am.acknowledged ? 1 : 0
      );
    });

    const insertWt = this.db.prepare(`
      INSERT INTO win_theme_matrix (
        id, sort_order, opportunity_id, hot_button, discriminator,
        quantified_benefit, verifiable_proof, ghosting_angle
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    snapshot.winThemeMatrix.forEach((wt, idx) => {
      insertWt.run(
        wt.id,
        idx,
        wt.opportunityId,
        wt.hotButton,
        wt.discriminator,
        wt.quantifiedBenefit,
        wt.verifiableProof,
        wt.ghostingAngle
      );
    });
  }

  private readHistoryStatusUnsafe(): PipelineHistoryStatus {
    const appliedRows = this.db
      .prepare(
        `SELECT h.id, h.action_label, h.created_at, u.name AS actor_name
         FROM pipeline_history h
         LEFT JOIN users u ON u.id = h.actor_id
         WHERE h.status = 'applied'
         ORDER BY h.id DESC
         LIMIT ?`
      )
      .all(MAX_HISTORY_ENTRIES) as {
        id: number;
        action_label: string;
        created_at: string;
        actor_name: string | null;
      }[];

    const undoStack: HistoryStackEntry[] = appliedRows.map((r) => ({
      id: Number(r.id),
      label: String(r.action_label),
      createdAt: String(r.created_at),
      actorName: r.actor_name ? String(r.actor_name) : null,
    }));

    const nextUndone = this.db
      .prepare(
        "SELECT action_label FROM pipeline_history WHERE status = 'undone' ORDER BY id ASC LIMIT 1"
      )
      .get() as { action_label?: string } | undefined;

    const lastApplied = undoStack[0];

    return {
      canUndo: Boolean(lastApplied),
      canRedo: Boolean(nextUndone?.action_label),
      undoLabel: lastApplied?.label ?? null,
      redoLabel: nextUndone?.action_label ?? null,
      undoStack,
    };
  }

  public getPipelineWithHistory(): { data: PipelineSnapshot; history: PipelineHistoryStatus } {
    return this.runInTransaction(() => ({
      data: this.readPipelineUnsafe(),
      history: this.readHistoryStatusUnsafe(),
    }));
  }

  public commitPipelineChange(
    nextSnapshot: PipelineSnapshot,
    actionLabel: string,
    actorId: string | null
  ): { data: PipelineSnapshot; history: PipelineHistoryStatus } {
    const cleanLabel = asString(actionLabel, 'Update pipeline', 200).trim() || 'Update pipeline';

    return this.runInTransaction(() => {
      const beforeSnapshot = this.readPipelineUnsafe();
      const beforeJson = JSON.stringify(beforeSnapshot);
      const afterJson = JSON.stringify(nextSnapshot);

      if (beforeJson === afterJson) {
        return {
          data: beforeSnapshot,
          history: this.readHistoryStatusUnsafe(),
        };
      }

      this.writePipelineTablesUnsafe(nextSnapshot);

      // Any new change invalidates previously undone redo branch
      this.db.prepare("DELETE FROM pipeline_history WHERE status = 'undone'").run();

      this.db
        .prepare(
          `INSERT INTO pipeline_history
            (action_label, actor_id, before_snapshot, after_snapshot, status, created_at)
          VALUES (?, ?, ?, ?, 'applied', ?)`
        )
        .run(cleanLabel, actorId, beforeJson, afterJson, new Date().toISOString());

      // Retain the most recent MAX_HISTORY_ENTRIES applied entries
      this.db
        .prepare(
          `DELETE FROM pipeline_history
           WHERE status = 'applied'
             AND id NOT IN (
               SELECT id FROM pipeline_history
               WHERE status = 'applied'
               ORDER BY id DESC
               LIMIT ?
             )`
        )
        .run(MAX_HISTORY_ENTRIES);

      return {
        data: nextSnapshot,
        history: this.readHistoryStatusUnsafe(),
      };
    });
  }

  public undoPipelineChange(): {
    ok: boolean;
    undoneLabel: string | null;
    data: PipelineSnapshot;
    history: PipelineHistoryStatus;
  } {
    return this.runInTransaction(() => {
      const entry = this.db
        .prepare(
          "SELECT id, action_label, before_snapshot FROM pipeline_history WHERE status = 'applied' ORDER BY id DESC LIMIT 1"
        )
        .get() as { id: number; action_label: string; before_snapshot: string } | undefined;

      if (!entry) {
        return {
          ok: false,
          undoneLabel: null,
          data: this.readPipelineUnsafe(),
          history: this.readHistoryStatusUnsafe(),
        };
      }

      const restored = sanitizePipelineSnapshot(JSON.parse(entry.before_snapshot));
      if (!restored) {
        throw new Error('Stored undo snapshot is invalid.');
      }

      this.writePipelineTablesUnsafe(restored);
      this.db
        .prepare("UPDATE pipeline_history SET status = 'undone' WHERE id = ?")
        .run(entry.id);

      return {
        ok: true,
        undoneLabel: entry.action_label,
        data: restored,
        history: this.readHistoryStatusUnsafe(),
      };
    });
  }

  public undoPipelineToId(targetId: number): {
    ok: boolean;
    undoneCount: number;
    undoneLabel: string | null;
    data: PipelineSnapshot;
    history: PipelineHistoryStatus;
  } {
    return this.runInTransaction(() => {
      const entry = this.db
        .prepare(
          "SELECT id, action_label, before_snapshot FROM pipeline_history WHERE id = ? AND status = 'applied'"
        )
        .get(targetId) as { id: number; action_label: string; before_snapshot: string } | undefined;

      if (!entry) {
        return {
          ok: false,
          undoneCount: 0,
          undoneLabel: null,
          data: this.readPipelineUnsafe(),
          history: this.readHistoryStatusUnsafe(),
        };
      }

      const countRow = this.db
        .prepare(
          "SELECT COUNT(*) as cnt FROM pipeline_history WHERE status = 'applied' AND id >= ?"
        )
        .get(entry.id) as { cnt: number };

      const restored = sanitizePipelineSnapshot(JSON.parse(entry.before_snapshot));
      if (!restored) {
        throw new Error('Stored undo snapshot is invalid.');
      }

      this.writePipelineTablesUnsafe(restored);
      this.db
        .prepare("UPDATE pipeline_history SET status = 'undone' WHERE status = 'applied' AND id >= ?")
        .run(entry.id);

      return {
        ok: true,
        undoneCount: Number(countRow.cnt || 1),
        undoneLabel: entry.action_label,
        data: restored,
        history: this.readHistoryStatusUnsafe(),
      };
    });
  }

  public redoPipelineChange(): {
    ok: boolean;
    redoneLabel: string | null;
    data: PipelineSnapshot;
    history: PipelineHistoryStatus;
  } {
    return this.runInTransaction(() => {
      const entry = this.db
        .prepare(
          "SELECT id, action_label, after_snapshot FROM pipeline_history WHERE status = 'undone' ORDER BY id ASC LIMIT 1"
        )
        .get() as { id: number; action_label: string; after_snapshot: string } | undefined;

      if (!entry) {
        return {
          ok: false,
          redoneLabel: null,
          data: this.readPipelineUnsafe(),
          history: this.readHistoryStatusUnsafe(),
        };
      }

      const restored = sanitizePipelineSnapshot(JSON.parse(entry.after_snapshot));
      if (!restored) {
        throw new Error('Stored redo snapshot is invalid.');
      }

      this.writePipelineTablesUnsafe(restored);
      this.db
        .prepare("UPDATE pipeline_history SET status = 'applied' WHERE id = ?")
        .run(entry.id);

      return {
        ok: true,
        redoneLabel: entry.action_label,
        data: restored,
        history: this.readHistoryStatusUnsafe(),
      };
    });
  }

  public healthCheck(): boolean {
    const row = this.db.prepare('SELECT 1 as ok').get() as { ok?: number } | undefined;
    return row?.ok === 1;
  }

  public close(): void {
    this.db.close();
  }
}

export function generateUserId(): string {
  return `usr-${crypto.randomUUID()}`;
}
