import type { MiddlewareHandler } from 'hono';
import { prisma } from '../lib/prisma';

export interface ExtensionContext {
  userId: string;
  companyId: string;
  tokenId: string;
  role: string;
}

declare module 'hono' {
  interface ContextVariableMap {
    extension: ExtensionContext;
  }
}

export const requireExtensionAuth: MiddlewareHandler = async (c, next) => {
  const header = c.req.header('X-Extension-Token');
  if (!header) {
    return c.json({
      success: false,
      error: { code: '2003', message: '缺少插件认证 Token' },
    }, 401);
  }

  const record = await prisma.extensionToken.findUnique({ where: { token: header } });
  if (!record) {
    return c.json({
      success: false,
      error: { code: '2003', message: '插件 Token 无效' },
    }, 401);
  }

  const user = await prisma.user.findUnique({ where: { id: record.userId }, select: { role: true, status: true } });
  if (!user || user.status === 'DISABLED') {
    return c.json({
      success: false,
      error: { code: '2003', message: '用户不存在或已被禁用' },
    }, 401);
  }

  await prisma.extensionToken.update({
    where: { id: record.id },
    data: { lastSeen: new Date() },
  });

  c.set('extension', {
    userId: record.userId,
    companyId: record.companyId,
    tokenId: record.id,
    role: user.role,
  });

  await next();
};
