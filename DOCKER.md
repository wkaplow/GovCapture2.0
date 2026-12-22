# Running GovCapture in Docker

This project includes everything needed to build and run GovCapture as a self-contained Docker container with a persistent embedded SQLite database (`govcapture.db`).

## Included Docker Files

- `Dockerfile` — Multi-stage Node 22 Alpine image that builds the frontend bundle and runs the Express API + SQLite server as the non-root `node` user.
- `docker/entrypoint.sh` — Startup script that verifies `/app/data` is writable and launches the server with clean `SIGTERM` shutdown handling.
- `docker-compose.yml` — Production Compose stack using the named `govcapture_data` volume for `/app/data/govcapture.db`.
- `docker-compose.local.yml` — Optional Compose override that binds the database to a local `./data` directory on the host.
- `.dockerignore` — Keeps `node_modules`, local `.env` files, and local database files out of the build context.

## Quick Start (Docker Compose)

1. Optionally create a `.env` file from `.env.example` (set `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, or configure the first administrator in the browser on first boot). You may also set `SESSION_SECRET` (at least 16 characters) so active login sessions remain valid across container restarts.
2. Build and start the container:

```bash
docker compose up -d --build
```

3. Open `http://localhost:3000` in your browser.

To store the SQLite database directly in `./data` on your host instead of a named Docker volume:

```bash
mkdir -p data
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build
```

## Build and Run Without Compose

```bash
docker build -t govcapture:latest .
docker volume create govcapture_data
docker run -d \
  --name govcapture \
  --init \
  -p 3000:3000 \
  -v govcapture_data:/app/data \
  --restart unless-stopped \
  govcapture:latest
```

## Database Persistence & Backups

- All users, sessions, opportunities, milestones, capture activities, RFP amendments, and undo/redo history are saved immediately to `/app/data/govcapture.db` (SQLite WAL mode).
- Health check endpoint: `GET /healthz` verifies that both the HTTP server and SQLite database are reachable.
- Stop gracefully (`docker compose down` or `docker stop govcapture`) so SQLite checkpoints cleanly.

Back up the database from a running container:

```bash
docker cp govcapture:/app/data/govcapture.db ./govcapture-backup-$(date +%F).db
```

## Useful Commands

```bash
npm run docker:build   # Build the govcapture:latest Docker image
npm run docker:up      # Build and start via docker compose
npm run docker:down    # Stop and remove the container (keeps database volume)
npm run docker:logs    # Follow container logs
```
