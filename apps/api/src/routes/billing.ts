import { Hono } from 'hono';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

export const billingRoutes = new Hono();

billingRoutes.use('*', requireAuth);

// GET /billing/balance
billingRoutes.get('/balance', requireRole('OWNER'), async (c) => {
  const user = c.get('user');
  const wallet = await prisma.wallet.findUnique({ where: { userId: user.userId } });

  return c.json({
    success: true,
    data: { balance: wallet?.balance || 0, currency: 'CNY', unit: '分' },
  });
});

// POST /billing/recharge — 仅限超管手动调账
billingRoutes.post('/recharge', requireRole('SUPER_ADMIN'), async (c) => {
  const { amount, targetUserId } = await c.req.json<{ amount: number; targetUserId: string }>();

  if (!targetUserId) {
    return c.json({ success: false, error: { code: '1001', message: '缺少目标用户 ID' } }, 400);
  }
  if (!amount || amount <= 0) {
    return c.json({ success: false, error: { code: '1001', message: '充值金额无效' } }, 400);
  }

  const targetUser = await prisma.user.findUnique({ where: { id: targetUserId }, select: { id: true } });
  if (!targetUser) {
    return c.json({ success: false, error: { code: '1002', message: '目标用户不存在' } }, 404);
  }

  const wallet = await prisma.wallet.upsert({
    where: { userId: targetUserId },
    update: { balance: { increment: amount } },
    create: { userId: targetUserId, balance: amount },
  });

  await prisma.transaction.create({
    data: {
      walletId: wallet.id,
      type: 'RECHARGE',
      amount,
      description: `超管调账 充值 ${(amount / 100).toFixed(2)} 元`,
    },
  });

  return c.json({ success: true, data: { balance: wallet.balance } });
});

// GET /billing/transactions
billingRoutes.get('/transactions', requireRole('OWNER'), async (c) => {
  const user = c.get('user');
  const wallet = await prisma.wallet.findUnique({ where: { userId: user.userId } });
  if (!wallet) {
    return c.json({ success: true, data: [] });
  }

  const transactions = await prisma.transaction.findMany({
    where: { walletId: wallet.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return c.json({ success: true, data: transactions });
});
