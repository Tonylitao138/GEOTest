import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

const createAccountSchema = z.object({
  email: z.string().email(),
  role: z.enum(['OPERATOR', 'VIEWER']),
});

const updateAccountSchema = z.object({
  role: z.enum(['OPERATOR', 'VIEWER']).optional(),
  status: z.enum(['ACTIVE', 'DISABLED']).optional(),
});

export const accountRoutes = new Hono();

accountRoutes.use('*', requireAuth, requireRole('OWNER'));

accountRoutes.get('/', async (c) => {
  const user = c.get('user');
  const accounts = await prisma.user.findMany({
    where: { parentId: user.userId },
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });

  return c.json({ success: true, data: accounts });
});

accountRoutes.post('/', zValidator('json', createAccountSchema), async (c) => {
  const user = c.get('user');
  const { email, role } = c.req.valid('json');

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return c.json({
      success: false,
      error: { code: '2006', message: '邮箱已注册' },
    }, 409);
  }

  const subAccount = await prisma.user.create({
    data: {
      email,
      role,
      status: 'INVITED',
      parentId: user.userId,
      companyId: user.companyId,
    },
  });

  // TODO: 发送邀请邮件
  console.log(`[DEV] 邀请子账户: ${email}`);

  return c.json({
    success: true,
    data: {
      id: subAccount.id,
      email: subAccount.email,
      role: subAccount.role,
      status: subAccount.status,
    },
  }, 201);
});

accountRoutes.patch('/:id', zValidator('json', updateAccountSchema), async (c) => {
  const user = c.get('user');
  const accountId = c.req.param('id');
  const updates = c.req.valid('json');

  const account = await prisma.user.findFirst({
    where: { id: accountId, parentId: user.userId },
  });

  if (!account) {
    return c.json({
      success: false,
      error: { code: '1002', message: '资源不存在' },
    }, 404);
  }

  const updated = await prisma.user.update({
    where: { id: accountId },
    data: updates,
    select: { id: true, email: true, role: true, status: true },
  });

  return c.json({ success: true, data: updated });
});

accountRoutes.delete('/:id', async (c) => {
  const user = c.get('user');
  const accountId = c.req.param('id');

  const account = await prisma.user.findFirst({
    where: { id: accountId, parentId: user.userId },
  });

  if (!account) {
    return c.json({
      success: false,
      error: { code: '1002', message: '资源不存在' },
    }, 404);
  }

  await prisma.user.update({
    where: { id: accountId },
    data: { status: 'DISABLED' },
  });

  return c.json({ success: true, data: { message: '账户已禁用' } });
});
