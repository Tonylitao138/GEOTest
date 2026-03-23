import type { MiddlewareHandler } from 'hono';

interface RateEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateEntry>();

const CLEANUP_INTERVAL = 5 * 60_000;
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets) {
    if (now > entry.resetAt) buckets.delete(key);
  }
}, CLEANUP_INTERVAL);

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

const ROUTE_LIMITS: Record<string, RateLimitConfig> = {
  '/api/v1/auth':       { windowMs: 60_000, maxRequests: 30 },
  '/api/v1/content':    { windowMs: 60_000, maxRequests: 20 },
  '/api/v1/topics':     { windowMs: 60_000, maxRequests: 20 },
  '/api/v1/keywords':   { windowMs: 60_000, maxRequests: 15 },
  '/api/v1/pipeline':   { windowMs: 60_000, maxRequests: 10 },
  '/api/v1/citations':  { windowMs: 60_000, maxRequests: 20 },
  '/api/v1/payment':    { windowMs: 60_000, maxRequests: 10 },
};

const DEFAULT_LIMIT: RateLimitConfig = { windowMs: 60_000, maxRequests: 60 };

function getConfig(path: string): RateLimitConfig {
  for (const [prefix, cfg] of Object.entries(ROUTE_LIMITS)) {
    if (path.startsWith(prefix)) return cfg;
  }
  return DEFAULT_LIMIT;
}

export const rateLimiter: MiddlewareHandler = async (c, next) => {
  const path = new URL(c.req.url).pathname;

  // 支付异步通知由平台多次重试，不可与普通 /payment 接口共用低频限流
  if (path === '/api/v1/payment/notify') {
    await next();
    return;
  }

  // 管理员路由不做限流
  if (path.startsWith('/api/v1/admin')) {
    await next();
    return;
  }

  const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || c.req.header('x-real-ip') || 'unknown';
  const config = getConfig(path);

  const bucketKey = `${ip}:${path.split('/').slice(0, 4).join('/')}`;
  const now = Date.now();

  const entry = buckets.get(bucketKey);
  if (!entry || now > entry.resetAt) {
    buckets.set(bucketKey, { count: 1, resetAt: now + config.windowMs });
  } else {
    entry.count++;
    if (entry.count > config.maxRequests) {
      c.header('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return c.json({
        success: false,
        error: { code: '1003', message: '请求频率超限，请稍后再试' },
      }, 429);
    }
  }

  await next();
};
