import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { getUsageSummary } from '../lib/quota';
import { PLANS, BOOSTER_PACKS } from '@geo/shared';

export const subscriptionRoutes = new Hono();

subscriptionRoutes.use('*', requireAuth);

// GET /subscription — 查询当前套餐和用量
subscriptionRoutes.get('/', async (c) => {
  const user = c.get('user');
  const ownerId = user.parentId || user.userId;

  const owner = await prisma.user.findUnique({
    where: { id: ownerId },
    select: { id: true, planType: true, companyId: true },
  });
  if (!owner) {
    return c.json({ success: false, error: { code: '1002', message: '用户不存在' } }, 404);
  }

  const subscription = await prisma.subscription.findUnique({
    where: { userId: ownerId },
  });

  const usage = await getUsageSummary(ownerId, owner.planType, owner.companyId);

  let planInfo: { type: string; name: string; priceCentsMonthly: number; priceCentsYearly: number; billingCycle: string };

  if (owner.planType === 'SPECIAL') {
    planInfo = { type: 'SPECIAL', name: '特殊账户', priceCentsMonthly: 0, priceCentsYearly: 0, billingCycle: 'none' };
  } else {
    const plan = PLANS[owner.planType as Exclude<typeof owner.planType, 'SPECIAL'>];
    planInfo = {
      type: owner.planType,
      name: plan?.name ?? '未知',
      priceCentsMonthly: plan?.priceCentsMonthly ?? 0,
      priceCentsYearly: plan?.priceCentsYearly ?? 0,
      billingCycle: plan?.billingCycle ?? 'none',
    };
  }

  return c.json({
    success: true,
    data: {
      plan: planInfo,
      subscription: subscription
        ? {
            status: subscription.status,
            currentPeriodStart: subscription.currentPeriodStart,
            currentPeriodEnd: subscription.currentPeriodEnd,
            cancelledAt: subscription.cancelledAt,
          }
        : null,
      usage,
    },
  });
});

// GET /subscription/plans — 查询所有可用套餐
subscriptionRoutes.get('/plans', async (c) => {
  const plans = Object.values(PLANS).map((p) => ({
    type: p.type,
    name: p.name,
    priceCentsMonthly: p.priceCentsMonthly,
    priceCentsYearly: p.priceCentsYearly,
    billingCycle: p.billingCycle,
    quota: p.quota,
  }));

  return c.json({ success: true, data: plans });
});

const upgradeSchema = z.object({
  planType: z.enum(['BASIC', 'PRO', 'ULTIMATE']),
  billingCycle: z.enum(['monthly', 'yearly']).optional().default('yearly'),
});

// POST /subscription/upgrade — 升级/变更套餐（跳转支付）
subscriptionRoutes.post('/upgrade', requireRole('OWNER'), zValidator('json', upgradeSchema), async (c) => {
  const user = c.get('user');
  const { planType } = c.req.valid('json');

  const plan = PLANS[planType];
  if (!plan) {
    return c.json({ success: false, error: { code: '1001', message: '无效的套餐类型' } }, 400);
  }

  return c.json({
    success: true,
    data: {
      planType,
      planName: plan.name,
      priceCentsYearly: plan.priceCentsYearly,
      message: '请通过 /payment/create-upgrade 接口创建支付订单',
      paymentRequired: true,
    },
  });
});

// POST /subscription/cancel — 取消订阅（到期后不再续费）
subscriptionRoutes.post('/cancel', requireRole('OWNER'), async (c) => {
  const user = c.get('user');

  const subscription = await prisma.subscription.findUnique({
    where: { userId: user.userId },
  });
  if (!subscription || subscription.status !== 'ACTIVE') {
    return c.json({ success: false, error: { code: '1002', message: '无有效订阅' } }, 400);
  }

  await prisma.subscription.update({
    where: { userId: user.userId },
    data: { cancelledAt: new Date() },
  });

  return c.json({
    success: true,
    data: {
      message: '已取消自动续费，当前周期仍可使用',
      validUntil: subscription.currentPeriodEnd,
    },
  });
});

// GET /subscription/boosters — 可用充值包列表
subscriptionRoutes.get('/boosters', async (c) => {
  return c.json({ success: true, data: BOOSTER_PACKS });
});

const buyBoosterSchema = z.object({
  packId: z.string().min(1),
});

// POST /subscription/boosters/buy — 购买充值包（跳转支付）
subscriptionRoutes.post('/boosters/buy', requireRole('OWNER'), zValidator('json', buyBoosterSchema), async (c) => {
  const user = c.get('user');

  const FREE_PLANS = ['FREE', 'REFERRAL'];
  if (FREE_PLANS.includes(user.planType)) {
    return c.json({ success: false, error: { code: '4003', message: '充值包仅限付费用户购买，请先升级套餐' } }, 403);
  }

  const { packId } = c.req.valid('json');
  const pack = BOOSTER_PACKS.find((p) => p.id === packId);
  if (!pack) {
    return c.json({ success: false, error: { code: '1001', message: '无效的充值包' } }, 400);
  }

  return c.json({
    success: true,
    data: {
      packId: pack.id,
      packName: pack.name,
      priceCents: pack.priceCents,
      message: '请通过 /payment/create-booster 接口创建支付订单',
      paymentRequired: true,
    },
  });
});
