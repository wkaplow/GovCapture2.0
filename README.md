# GovCapture

**GovCapture** is a full-stack Government Contracting (GovCon) Business Development pipeline and capture management web application. It helps capture managers, proposal teams, and executives track federal opportunities across the full acquisition lifecycle, manage government timeline milestones and SF-30 RFP amendments, coordinate internal capture activities, and generate executive PowerPoint briefings.

---

## Key Features

### 1. Business Development Pipeline
- Track federal opportunities across an **8-stage GovCon acquisition lifecycle**:
  1. Initial Capture
  2. RFI Response
  3. Draft RFP
  4. Industry Day
  5. Final RFP
  6. RFP Amendments
  7. Source Selection
  8. Protest
- Capture full opportunity metadata: Solicitation / Notice # (defaults to `TBR`), Agency & Sub-Agency, Contract Vehicle, NAICS Code, Contract Type, Set-Aside (`Full & Open`, `Small Business`, `8(a)`, `SDVOSB`, `WOSB`, `HUBZone`, `ECP`), Capture Manager, Contracting Officer, Incumbent, Win Themes, and Probability of Win (`pWin %`).
- **Annualized Valuation & Period of Performance**: Enter **Estimated Value Per Year (USD)**, **Base Years**, and **Option Years** to automatically calculate **Total Value (Ceiling)** (`Value/Year × (Base Years + Option Years)`) and pWin-weighted pipeline value.
- View pipeline summaries by stage and drill into any pursuit's dedicated **Opportunity Detail View** to manage milestones, internal activities, SF-30 amendments, and auto-generated backward capture plans.

### 2. Master Opportunity Timeline Waterfall
- Cross-opportunity Gantt-style waterfall plotting government milestones and internal capture activities across pursuits.
- Supports **Week**, **30 Days**, **60 Days**, **90 Days**, and **Full Span** views with Previous / Today / Next period navigation.
- Sort by waterfall cascade, next government deadline, lifecycle stage, or highest ceiling, filter by stage or agency, and click any marker to inspect, complete, or edit inline.

### 3. Events & Deadlines Calendar
- Unified schedule combining government timeline milestones and internal capture activities.
- Supports **Week**, **Month**, **Quarter** (3-month overview with drill-down), and **Agenda** views with Previous / Today / Next navigation.
- Interactive **Day Inspector Panel** for viewing scheduled items, toggling completion, editing activities, and quick-adding milestones or activities directly to any date.

### 4. Capture Activities & Government Milestones Operations
- Dedicated operational views for filtering, searching, creating, editing, and tracking open, blocked, overdue, and completed internal capture activities and government milestones.
- Link internal activities directly to government milestones and auto-generate backward-scheduled capture plans from an opportunity's milestones.
- Log **SF-30 RFP Amendments** with automatic milestone creation and optional proposal deadline synchronization.

### 5. Exports & Data Portability
- **PowerPoint Briefing Export (`.pptx`)**: Generate 16:9 widescreen executive review decks via `pptxgenjs` with customizable slides covering the pipeline summary, timeline waterfall, monthly events calendar, and capture activities.
- **JSON Backup & Import**: Export the full pipeline dataset to JSON or import an existing backup.

### 6. Role-Based Access Control (RBAC) & Authentication
- First-run inline **Administrator Setup** (or optional first-boot seeding via `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
- Three built-in roles enforced server-side on all API routes:
  - **Administrator**: Full pipeline access plus user account creation, editing, deactivation, password resets, and role management.
  - **Member**: Create, edit, and track opportunities, milestones, activities, amendments, undo/redo, and exports.
  - **Read-Only**: View all workspace screens and download PowerPoint or JSON exports without modifying records.
- Passwords are stored exclusively as salted `scrypt` hashes, and sessions use HMAC-SHA256 signed Bearer tokens backed by the server database.

### 7. Embedded SQLite Database & Persistent Undo / Redo
- All users, sessions, opportunities, milestones, activities, amendments, and change history are persisted dynamically in an embedded **SQLite** database (`node:sqlite` in WAL mode with foreign keys enabled).
- Every mutation is saved immediately inside an atomic database transaction, and **Undo / Redo** (`Ctrl+Z` / `Ctrl+Shift+Z`) directly reverts or reapplies changes in SQLite—persisting across page reloads and container restarts.
- Automatically migrates legacy `users.json` and `pipeline.json` files on first boot if present in `DATA_DIR`.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide Icons, `pptxgenjs`
- **Backend**: Node.js 22, Express 4, built-in `node:sqlite`
- **Containerization**: Multi-stage Node 22 Alpine `Dockerfile`, `docker-compose.yml`, and persistent volume storage

---

## Project Structure

```text
├── server.ts                       # Express API, auth/RBAC middleware, Vite/SPA serving
├── server/
│   └── db.ts                       # SQLite schema, migrations, and transactional undo/redo
├── src/
│   ├── App.tsx                     # App shell, navigation, auth state, and modals
│   ├── hooks/useGovConStore.ts     # Serialized client store synced with SQLite & undo/redo
│   ├── types/                      # GovCon domain and RBAC TypeScript interfaces
│   ├── utils/                      # Date formatting, backward capture planning, PPTX export
│   └── components/                 # Pipeline, Waterfall, Calendar, Detail, Activities, Users, Modals
├── docker/entrypoint.sh            # Container startup & data directory verification
├── Dockerfile                      # Production multi-stage container image
├── docker-compose.yml              # Production Compose setup with persistent volume
├── docker-compose.local.yml        # Optional override mounting ./data on the host
├── DOCKER.md                       # Detailed Docker build, run, and backup guide
└── .env.example                    # Environment variable reference
```

---

## Getting Started

### Local Development

```bash
npm install
npm run dev
```

The app starts on `http://localhost:3000` and stores its local SQLite database at `./data/govcapture.db` by default.

### Production Build

```bash
npm run build
npm start
```

### Docker Deployment

Build and start the container with a persistent SQLite volume:

```bash
docker compose up -d --build
```

See [`DOCKER.md`](./DOCKER.md) for full Docker configuration, local bind-mount options, environment variables, and database backup instructions.

---

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port the Express server listens on |
| `DATA_DIR` | `./data` (`/app/data` in Docker) | Directory for server-side data storage |
| `DB_PATH` | `<DATA_DIR>/govcapture.db` | Explicit file path for the SQLite database |
| `SESSION_SECRET` | Ephemeral random key | Optional 16+ char secret to preserve active sessions across restarts |
| `ADMIN_NAME` | *(optional)* | Pre-seeded initial Administrator display name |
| `ADMIN_EMAIL` | *(optional)* | Pre-seeded initial Administrator email |
| `ADMIN_PASSWORD` | *(optional)* | Pre-seeded initial Administrator password (8+ characters) |
