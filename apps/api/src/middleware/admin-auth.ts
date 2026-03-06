import type { MiddlewareHandler } from 'hono';

export const requireSuperAdmin: MiddlewareHandler = async (c, next) => {
  const user = c.get('user');
  if (!user || user.role !== 'SUPER_ADMIN') {
    return c.json({ success: false, error: { code: '4003', message: '需要超级管理员权限' } }, 403);
  }
  await next();
};
