#!/bin/sh
set -e

echo "[GEO API] Applying database migrations..."
npx prisma migrate deploy

echo "[GEO API] Starting server..."
exec npx tsx src/index.ts
