import type { MiddlewareHandler } from 'hono';
import { verifyAccessToken, type TokenPayload } from '../lib/jwt';

declare module 'hono' {
  interface ContextVariableMap {
    user: TokenPayload;
    quotaUserId: string;
    quotaPlanType: string;
    quotaUsageType: string;
  }
}

export const requireAuth: MiddlewareHandler = async (c, next) => {
  const header = c.req.header('Authorization');
  if (!header?.startsWith('Bearer ')) {
    return c.json({
      success: false,
      error: { code: '2003', message: 'Token 无效' },
    }, 401);
  }

  try {
    const token = header.slice(7);
    const payload = await verifyAccessToken(token);
    c.set('user', payload);
    await next();
  } catch {
    return c.json({
      success: false,
      error: { code: '2002', message: 'Token 已过期' },
    }, 401);
  }
};

export function requireRole(...roles: string[]): MiddlewareHandler {
  return async (c, next) => {
    const user = c.get('user');
    // SUPER_ADMIN 作为最高权限角色，允许访问业务接口用于全流程运维/测试。
    if (user.role === 'SUPER_ADMIN') {
      await next();
      return;
    }
    if (!roles.includes(user.role)) {
      return c.json({
        success: false,
        error: { code: '2005', message: '无操作权限' },
      }, 403);
    }
    await next();
  };
}
