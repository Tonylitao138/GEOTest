import type { ErrorHandler } from 'hono';

export const errorHandler: ErrorHandler = (err, c) => {
  const status = 'status' in err ? (err as any).status : 500;

  if (status >= 500) {
    console.error(`[ERROR] ${c.req.method} ${c.req.path} - ${err.message}`, err.stack);
  } else {
    console.warn(`[WARN] ${c.req.method} ${c.req.path} - ${status} ${err.message}`);
  }

  const isProd = process.env.NODE_ENV === 'production';

  return c.json({
    success: false,
    error: {
      code: String(status),
      message: isProd && status >= 500 ? '服务内部错误，请稍后重试' : err.message,
    },
  }, status);
};
