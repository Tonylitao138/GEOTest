import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { createCashierOrder, verifyNotifySign, queryOrder, parseOrderQueryIfPaid } from '../lib/payment';
import { PLANS, BOOSTER_PACKS } from '@geo/shared';
import crypto from 'crypto';
export const paymentRoutes = new Hono();

function generateOutTradeNo() {
  const ts = Date.now().toString(36);
  const rand = crypto.randomBytes(4).toString('hex');
  return `GEO${ts}${rand}`.toUpperCase();
}

function paidAmountMatches(moneyStr: string, totalFeeCents: number): boolean {
  const n = parseFloat(String(moneyStr).trim());
  if (Number.isNaN(n)) return false;
  return Math.round(n * 100) === totalFeeCents;
}

function parseBillingCycleFromAttach(attach: string): 'monthly' | 'yearly' {
  try {
    const j = JSON.parse(attach);
    return j?.billingCycle === 'monthly' ? 'monthly' : 'yearly';
  } catch {
    return 'yearly';
  }
}

/** 支付成功后的幂等履约：仅当订单仍为 PENDING 时更新为 PAID 并开通套餐/充值包 */
async function fulfillPaidOrder(
  outTradeNo: string,
  meta: { orderNo: string; payNo: string },
  attachHint?: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const order = await tx.paymentOrder.findUnique({ where: { outTradeNo } });
    if (!order || order.status !== 'PENDING') return;

    const updated = await tx.paymentOrder.updateMany({
      where: { outTradeNo, status: 'PENDING' },
      data: {
        status: 'PAID',
        orderNo: meta.orderNo || null,
        payNo: meta.payNo || null,
        paidAt: new Date(),
      },
    });
    if (updated.count === 0) return;

    const billingCycle = parseBillingCycleFromAttach(attachHint || '');

    if (order.type === 'UPGRADE') {
      const planType = order.targetId as 'BASIC' | 'PRO' | 'ULTIMATE';
      const now = new Date();
      const periodEnd = new Date(now);
      if (billingCycle === 'monthly') {
        periodEnd.setMonth(periodEnd.getMonth() + 1);
      } else {
        periodEnd.setFullYear(periodEnd.getFullYear() + 1);
      }
      await tx.user.update({
        where: { id: order.userId },
        data: { planType },
      });
      await tx.subscription.upsert({
        where: { userId: order.userId },
        update: {
          planType,
          status: 'ACTIVE',
          billingCycle,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          cancelledAt: null,
        },
        create: {
          userId: order.userId,
          planType,
          status: 'ACTIVE',
          billingCycle,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        },
      });
    } else if (order.type === 'BOOSTER') {
      const pack = BOOSTER_PACKS.find((p) => p.id === order.targetId);
      if (pack) {
        const now = new Date();
        const periodKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        await tx.boosterPurchase.create({
          data: {
            userId: order.userId,
            packId: pack.id,
            articles: pack.articles,
            distills: pack.distills,
            publishes: pack.publishes,
            priceCents: pack.priceCents,
            periodKey,
          },
        });
      }
    }
  });
}

// POST /payment/create-upgrade — 创建套餐升级支付订单
const createUpgradeSchema = z.object({
  planType: z.enum(['BASIC', 'PRO', 'ULTIMATE']),
  billingCycle: z.enum(['monthly', 'yearly']).optional().default('yearly'),
});

paymentRoutes.post(
  '/create-upgrade',
  requireAuth,
  requireRole('OWNER'),
  zValidator('json', createUpgradeSchema),
  async (c) => {
    const user = c.get('user');
    const { planType, billingCycle } = c.req.valid('json');

    const plan = PLANS[planType as keyof typeof PLANS];
    if (!plan) {
      return c.json({ success: false, error: { code: '1001', message: '无效套餐' } }, 400);
    }

    const outTradeNo = generateOutTradeNo();
    // 按计费周期选择价格：月付取 priceCentsMonthly，年付取 priceCentsYearly
    const totalFee = billingCycle === 'monthly' ? plan.priceCentsMonthly : plan.priceCentsYearly;
    if (totalFee <= 0) {
      return c.json({ success: false, error: { code: '1001', message: '无效套餐价格' } }, 400);
    }
    const totalYuan = (totalFee / 100).toFixed(2);

    const returnUrl = `${process.env.WEB_URL || 'http://localhost:3000'}/account?payment=success`;

    let payUrl: string;
    try {
      payUrl = await createCashierOrder({
        outTradeNo,
        totalFee: totalYuan,
        body: `GEO ${plan.name}`,
        attach: JSON.stringify({ type: 'UPGRADE', userId: user.userId, planType, billingCycle }),
        returnUrl,
      });
    } catch (err: any) {
      return c.json({ success: false, error: { code: '5001', message: `支付下单失败：${err.message}` } }, 500);
    }

    const expiredAt = new Date(Date.now() + 30 * 60 * 1000);

    await prisma.paymentOrder.create({
      data: {
        userId: user.userId,
        outTradeNo,
        type: 'UPGRADE',
        targetId: planType,
        totalFee,
        payUrl,
        expiredAt,
      },
    });

    return c.json({
      success: true,
      data: { outTradeNo, payUrl, expiredAt },
    });
  },
);

// POST /payment/create-booster — 创建充值包支付订单
const createBoosterSchema = z.object({
  packId: z.string().min(1),
});

paymentRoutes.post(
  '/create-booster',
  requireAuth,
  requireRole('OWNER'),
  zValidator('json', createBoosterSchema),
  async (c) => {
    const user = c.get('user');

    if (user.planType === 'FREE' || user.planType === 'REFERRAL') {
      return c.json({ success: false, error: { code: '4003', message: '请先升级到付费套餐' } }, 403);
    }

    const { packId } = c.req.valid('json');
    const pack = BOOSTER_PACKS.find((p) => p.id === packId);
    if (!pack) {
      return c.json({ success: false, error: { code: '1001', message: '无效充值包' } }, 400);
    }

    const outTradeNo = generateOutTradeNo();
    const totalFee = pack.priceCents;
    const totalYuan = (totalFee / 100).toFixed(2);

    const returnUrl = `${process.env.WEB_URL || 'http://localhost:3000'}/account?payment=success`;

    let payUrl: string;
    try {
      payUrl = await createCashierOrder({
        outTradeNo,
        totalFee: totalYuan,
        body: `GEO ${pack.name}`,
        attach: JSON.stringify({ type: 'BOOSTER', userId: user.userId, packId }),
        returnUrl,
      });
    } catch (err: any) {
      return c.json({ success: false, error: { code: '5001', message: `支付下单失败：${err.message}` } }, 500);
    }

    const expiredAt = new Date(Date.now() + 30 * 60 * 1000);

    await prisma.paymentOrder.create({
      data: {
        userId: user.userId,
        outTradeNo,
        type: 'BOOSTER',
        targetId: packId,
        totalFee,
        payUrl,
        expiredAt,
      },
    });

    return c.json({
      success: true,
      data: { outTradeNo, payUrl, expiredAt },
    });
  },
);

// POST /payment/notify — YunGouOS 异步回调（无需鉴权）
paymentRoutes.post('/notify', async (c) => {
  const body = await c.req.parseBody();

  const code = String(body.code || '');
  const orderNo = String(body.orderNo || '');
  const outTradeNo = String(body.outTradeNo || '');
  const payNo = String(body.payNo || '');
  const money = String(body.money || '');
  const mchId = String(body.mchId || '');
  const sign = String(body.sign || '');
  const attach = String(body.attach || '');

  if (code !== '1') {
    return c.text('SUCCESS');
  }

  const verified = verifyNotifySign({ code, orderNo, outTradeNo, payNo, money, mchId }, sign);
  if (!verified) {
    console.error('[Payment] 签名验证失败', { outTradeNo, sign });
    return c.text('FAIL');
  }

  const order = await prisma.paymentOrder.findUnique({ where: { outTradeNo } });
  if (!order) {
    console.error('[Payment] 订单不存在', outTradeNo);
    return c.text('SUCCESS');
  }

  if (order.status === 'PAID') {
    return c.text('SUCCESS');
  }

  if (!paidAmountMatches(money, order.totalFee)) {
    console.error('[Payment] 回调金额与订单不一致', { outTradeNo, money, totalFee: order.totalFee });
    return c.text('FAIL');
  }

  await fulfillPaidOrder(outTradeNo, { orderNo, payNo }, attach);

  return c.text('SUCCESS');
});

// GET /payment/status/:outTradeNo — 查询支付状态
paymentRoutes.get('/status/:outTradeNo', requireAuth, async (c) => {
  const { outTradeNo } = c.req.param();
  const user = c.get('user');

  let order = await prisma.paymentOrder.findUnique({ where: { outTradeNo } });
  if (!order || order.userId !== user.userId) {
    return c.json({ success: false, error: { code: '1002', message: '订单不存在' } }, 404);
  }

  if (order.status === 'PENDING' && order.expiredAt >= new Date()) {
    try {
      const raw = await queryOrder(outTradeNo);
      const paid = parseOrderQueryIfPaid(raw);
      if (
        paid &&
        (!paid.money || paidAmountMatches(paid.money, order.totalFee))
      ) {
        await fulfillPaidOrder(
          outTradeNo,
          { orderNo: paid.orderNo, payNo: paid.payNo },
          paid.attach,
        );
        order = await prisma.paymentOrder.findUnique({ where: { outTradeNo } });
      }
    } catch (e) {
      console.error('[Payment] 轮询补查订单失败', outTradeNo, e);
    }
  }

  if (!order) {
    return c.json({ success: false, error: { code: '1002', message: '订单不存在' } }, 404);
  }

  if (order.status === 'PENDING' && order.expiredAt < new Date()) {
    await prisma.paymentOrder.update({
      where: { outTradeNo },
      data: { status: 'EXPIRED' },
    });
    return c.json({ success: true, data: { status: 'EXPIRED', outTradeNo } });
  }

  return c.json({
    success: true,
    data: {
      outTradeNo: order.outTradeNo,
      type: order.type,
      targetId: order.targetId,
      totalFee: order.totalFee,
      status: order.status,
      payUrl: order.payUrl,
      paidAt: order.paidAt,
      createdAt: order.createdAt,
    },
  });
});

// GET /payment/orders — 支付订单列表
paymentRoutes.get('/orders', requireAuth, async (c) => {
  const user = c.get('user');

  const orders = await prisma.paymentOrder.findMany({
    where: { userId: user.userId },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  return c.json({ success: true, data: orders });
});
