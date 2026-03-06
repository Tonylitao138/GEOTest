#!/bin/sh
set -e

echo "[GEO API] Pushing database schema..."
npx prisma db push --skip-generate --accept-data-loss

echo "[GEO API] Starting server..."
exec npx tsx src/index.ts
