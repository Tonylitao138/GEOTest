# AGENTS.md

## Cursor Cloud specific instructions

### Project Overview
GEO (智荐通) — a Turborepo monorepo with three apps: Next.js 16 frontend (`apps/web`, port 3000), Hono API backend (`apps/api`, port 3001), and a Chrome Extension (`apps/extension`). See `STARTUP_GUIDE.md` for full setup instructions.

### Infrastructure Services (Docker)
Start with `sudo docker compose -f docker/docker-compose.yml up -d`:
- **PostgreSQL 16** on port 54320
- **Redis 7** on port 16379
- **Qdrant** on port 16333 (optional, graceful fallback on failure)

Docker daemon must be started first: `sudo dockerd &>/tmp/dockerd.log &` (wait ~3s before running docker commands).

### Database
- After containers are up, run `pnpm --filter @geo/api db:push` to sync schema.
- Backend `.env` must exist at `apps/api/.env` (copy from `.env.example` if missing).

### Dev Servers
- `pnpm dev` starts both frontend and backend via Turborepo.
- `pnpm dev:api` / `pnpm dev:web` for individual services.

### Testing
- `pnpm --filter @geo/api test` runs Vitest (9 tests in `src/lib/*.test.ts`).
- No lint scripts are currently configured in any package (turbo lint runs 0 tasks).

### Auth in Development
- SMS verification code is hardcoded to `888888` when `NODE_ENV=development`.
- SMS sending is skipped when Aliyun credentials are not configured (logs only).
- Login flow requires a captcha token: `GET /api/v1/auth/captcha-token` first, then pass the token in `send-code` body.

### Known Caveats
- `@geo/shared` build (`tsc`) fails because it has no local `typescript` devDependency. This does not affect `pnpm dev` since `tsx` and `next dev` consume raw `.ts` files directly.
- `pnpm.onlyBuiltDependencies` is configured in root `package.json`; `msgpackr-extract` build script is ignored by design.
