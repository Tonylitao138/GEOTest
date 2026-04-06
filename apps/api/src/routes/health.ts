import { Hono } from 'hono';
import { prisma } from '../lib/prisma';
import { getRedisConnection } from '../lib/redis';
import { getQdrantClient } from '../lib/qdrant';

export const healthRoutes = new Hono();

healthRoutes.get('/', async (c) => {
  const checks: Record<string, string> = {};
  let overall = 'ok';

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.db = 'connected';
  } catch {
    checks.db = 'disconnected';
    overall = 'degraded';
  }

  try {
    const redis = getRedisConnection();
    await redis.ping();
    checks.redis = 'connected';
  } catch {
    checks.redis = 'disconnected';
    overall = 'degraded';
  }

  try {
    const qdrant = getQdrantClient();
    await qdrant.getCollections();
    checks.qdrant = 'connected';
  } catch {
    checks.qdrant = 'disconnected';
  }

  const status = overall === 'ok' ? 200 : 503;

  return c.json({
    success: true,
    data: {
      status: overall,
      timestamp: new Date().toISOString(),
      release: process.env.APP_RELEASE || 'unknown',
      version: process.env.npm_package_version || '1.0.0',
      uptime: Math.floor(process.uptime()),
      ...checks,
    },
  }, status);
});
