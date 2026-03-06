import type { MiddlewareHandler } from 'hono';
import { createLogger } from '../lib/logger';

const log = createLogger('HTTP');

export const requestLogger: MiddlewareHandler = async (c, next) => {
  const start = Date.now();
  const method = c.req.method;
  const path = new URL(c.req.url).pathname;

  await next();

  const elapsed = Date.now() - start;
  const status = c.res.status;

  if (status >= 500) {
    log.error(`${method} ${path} ${status}`, { elapsed, status });
  } else if (status >= 400) {
    log.warn(`${method} ${path} ${status}`, { elapsed, status });
  } else {
    log.info(`${method} ${path} ${status}`, { elapsed, status });
  }
};
