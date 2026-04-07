import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import type { ValidationTargets } from 'hono';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { requireSuperAdmin } from '../middleware/admin-auth';
import { hashPassword } from './auth';
import { getPlatformLlmConfigForDisplay, savePlatformLlmConfig, PROVIDER_META, PROVIDER_NAMES } from '../lib/llm-platform-config';
import { encrypt, decrypt } from '../lib/crypto';
import { verifyProviderConfig } from '../lib/llm';

function zodV<T extends z.ZodType>(target: keyof ValidationTargets, schema: T) {
  return zValidator(target, schema, (result, c) => {
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      const msg = firstIssue
        ? `${firstIssue.path.join('.')}: ${firstIssue.message}`
        : '参数校验失败';
      return c.json({ success: false, error: { code: '1001', message: msg } }, 400);
    }
  });
}

export const adminRoutes = new Hono();

adminRoutes.use('*', requireAuth);
adminRoutes.use('*', requireSuperAdmin);

// ==================== 总览统计 ====================

adminRoutes.get('/stats', async (c) => {
  const paidOnly = c.req.query('paid_only') !== 'false';
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const PAID_PLANS = ['BASIC', 'PRO', 'ULTIMATE'] as const;

  let paidCompanyIds: string[] = [];
  if (paidOnly) {
    const paidUsers = await prisma.user.findMany({
      where: { planType: { in: [...PAID_PLANS] }, companyId: { not: null } },
      select: { companyId: true },
    });
    paidCompanyIds = [...new Set(paidUsers.map((u) => u.companyId!).filter(Boolean))];
  }

  const noPaidData = paidOnly && paidCompanyIds.length === 0;

  const [
    totalUsers,
    todayUsers,
    monthUsers,
    paidUsers,
    totalCompanies,
    totalArticles,
    totalPublications,
    successPublications,
    totalPayments,
    monthRevenue,
    llmCalls7d,
    planDistribution,
  ] = await Promise.all([
    prisma.user.count({ where: { role: { not: 'SUPER_ADMIN' } } }),
    prisma.user.count({ where: { createdAt: { gte: todayStart }, role: { not: 'SUPER_ADMIN' } } }),
    prisma.user.count({ where: { createdAt: { gte: monthStart }, role: { not: 'SUPER_ADMIN' } } }),
    prisma.user.count({ where: { planType: { in: [...PAID_PLANS] } } }),
    noPaidData ? Promise.resolve(0) : prisma.company.count({
      where: paidOnly ? { id: { in: paidCompanyIds } } : {},
    }),
    noPaidData ? Promise.resolve(0) : prisma.content.count({
      where: paidOnly ? { topic: { product: { companyId: { in: paidCompanyIds } } } } : {},
    }),
    noPaidData ? Promise.resolve(0) : prisma.publication.count({
      where: paidOnly ? { content: { topic: { product: { companyId: { in: paidCompanyIds } } } } } : {},
    }),
    noPaidData ? Promise.resolve(0) : prisma.publication.count({
      where: paidOnly
        ? { status: 'SUCCESS', content: { topic: { product: { companyId: { in: paidCompanyIds } } } } }
        : { status: 'SUCCESS' },
    }),
    prisma.paymentOrder.count({ where: { status: 'PAID' } }),
    prisma.paymentOrder.aggregate({ where: { status: 'PAID', paidAt: { gte: monthStart } }, _sum: { totalFee: true } }),
    prisma.lLMCallLog.count({ where: { createdAt: { gte: new Date(Date.now() - 7 * 86400000) } } }),
    prisma.user.groupBy({ by: ['planType'], _count: true, where: { role: { not: 'SUPER_ADMIN' } } }),
  ]);

  return c.json({
    success: true,
    data: {
      paidOnly,
      users: { total: totalUsers, today: todayUsers, month: monthUsers, paid: paidUsers },
      business: { companies: totalCompanies, articles: totalArticles, publications: totalPublications, successPublications },
      revenue: { totalOrders: totalPayments, monthRevenueCents: monthRevenue._sum.totalFee || 0 },
      system: { llmCalls7d },
      planDistribution: planDistribution.map((p) => ({ plan: p.planType, count: p._count })),
    },
  });
});

// 7天注册趋势
adminRoutes.get('/stats/user-trend', async (c) => {
  const days: { date: string; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const end = new Date(start.getTime() + 86400000);
    const count = await prisma.user.count({ where: { createdAt: { gte: start, lt: end }, role: { not: 'SUPER_ADMIN' } } });
    days.push({ date: start.toISOString().slice(0, 10), count });
  }
  return c.json({ success: true, data: days });
});

// 7天收入趋势
adminRoutes.get('/stats/revenue-trend', async (c) => {
  const days: { date: string; cents: number; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const end = new Date(start.getTime() + 86400000);
    const agg = await prisma.paymentOrder.aggregate({
      where: { status: 'PAID', paidAt: { gte: start, lt: end } },
      _sum: { totalFee: true },
      _count: true,
    });
    days.push({ date: start.toISOString().slice(0, 10), cents: agg._sum.totalFee || 0, count: agg._count });
  }
  return c.json({ success: true, data: days });
});

// ==================== 用户管理 ====================

const userListSchema = z.object({
  page: z.coerce.number().min(1).default(1),
  size: z.coerce.number().min(1).max(100).default(20),
  plan: z.string().optional(),
  status: z.string().optional(),
  search: z.string().optional(),
  includeSuperAdmin: z.coerce.boolean().optional(),
  list: z.enum(['admin_created', 'self_registered']).optional(),
});

adminRoutes.get('/users', zodV('query', userListSchema), async (c) => {
  const { page, size, plan, status, search, includeSuperAdmin, list } = c.req.valid('query');

  const where: any = {};
  if (list === 'admin_created') {
    // 管理员后台创建的账号：有 passwordHash（通过后台设置密码创建）
    where.OR = [{ role: 'SUPER_ADMIN' }, { passwordHash: { not: null } }];
  } else if (list === 'self_registered') {
    // 用户自行注册：手机/邮箱验证码注册（无 passwordHash）且非超管
    where.role = { not: 'SUPER_ADMIN' };
    where.passwordHash = null;
  } else {
    if (!includeSuperAdmin) where.role = { not: 'SUPER_ADMIN' };
  }
  if (plan) where.planType = plan;
  if (status) where.status = status;
  const searchClause = search
    ? { OR: [{ email: { contains: search, mode: 'insensitive' } }, { phone: { contains: search } }] }
    : null;
  if (searchClause) {
    if (list === 'admin_created') {
      where.AND = [where.OR ? { OR: where.OR } : {}, searchClause];
      delete where.OR;
    } else if (list === 'self_registered') {
      where.AND = [{ role: where.role }, { passwordHash: where.passwordHash }, searchClause];
      delete where.role;
      delete where.passwordHash;
    } else {
      where.OR = searchClause.OR;
    }
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true, email: true, phone: true, role: true, status: true, planType: true,
        createdAt: true, lastLoginAt: true,
        company: { select: { id: true, name: true } },
        _count: { select: { subAccounts: true } },
        specialConfig: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * size,
      take: size,
    }),
    prisma.user.count({ where }),
  ]);

  return c.json({ success: true, data: { users, total, page, size } });
});

// 禁用/启用用户
adminRoutes.patch('/users/:id/status', async (c) => {
  const { id } = c.req.param();
  const { status } = await c.req.json();

  if (!['ACTIVE', 'DISABLED'].includes(status)) {
    return c.json({ success: false, error: { code: '1001', message: '无效状态' } }, 400);
  }

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.role === 'SUPER_ADMIN') {
    return c.json({ success: false, error: { code: '1002', message: '用户不存在' } }, 404);
  }

  await prisma.user.update({ where: { id }, data: { status } });
  return c.json({ success: true, data: { message: `用户已${status === 'ACTIVE' ? '启用' : '禁用'}` } });
});

// 修改用户套餐
adminRoutes.patch('/users/:id/plan', async (c) => {
  const { id } = c.req.param();
  const { planType } = await c.req.json();

  const valid = ['FREE', 'REFERRAL', 'SPECIAL', 'BASIC', 'PRO', 'ULTIMATE'];
  if (!valid.includes(planType)) {
    return c.json({ success: false, error: { code: '1001', message: '无效套餐' } }, 400);
  }

  await prisma.user.update({ where: { id }, data: { planType } });

  return c.json({ success: true, data: { message: `已变更为 ${planType}` } });
});

// 删除用户
adminRoutes.delete('/users/:id', async (c) => {
  const { id } = c.req.param();

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, role: true },
  });

  if (!user || user.role === 'SUPER_ADMIN') {
    return c.json({ success: false, error: { code: '1002', message: '用户不存在' } }, 404);
  }

  await prisma.$transaction(async (tx) => {
    // 先解除子账号与父账号关系，避免自关联外键阻塞删除
    await tx.user.updateMany({
      where: { parentId: id },
      data: { parentId: null },
    });

    await tx.verificationCode.deleteMany({ where: { userId: id } });
    await tx.usageRecord.deleteMany({ where: { userId: id } });
    await tx.subscription.deleteMany({ where: { userId: id } });

    const wallet = await tx.wallet.findUnique({
      where: { userId: id },
      select: { id: true },
    });
    if (wallet) {
      await tx.transaction.deleteMany({ where: { walletId: wallet.id } });
      await tx.wallet.delete({ where: { id: wallet.id } });
    }

    await tx.user.delete({ where: { id } });
  });

  return c.json({ success: true, data: { message: `用户 ${user.email || id} 已删除` } });
});

// 创建任意类型账户（仅 SUPER_ADMIN，用于「账户与权限管理」创建区）
const adminCreateAccountSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(['OWNER', 'OPERATOR']),
  planType: z.enum(['FREE', 'REFERRAL', 'SPECIAL', 'BASIC', 'PRO', 'ULTIMATE']),
  note: z.string().optional(),
  articlesPerMonth: z.number().int().min(0).default(0),
  distillsPerMonth: z.number().int().min(0).default(0),
  publishesPerMonth: z.number().int().min(0).default(0),
  storageMB: z.number().int().min(0).default(0),
  maxSubAccounts: z.number().int().min(0).default(0),
  citationMonitor: z.boolean().default(false),
  advancedCitation: z.boolean().default(false),
});
adminRoutes.post('/accounts', zodV('json', adminCreateAccountSchema), async (c) => {
  const body = c.req.valid('json');
  const { email, password, role, planType } = body;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return c.json({ success: false, error: { code: '2006', message: '邮箱已存在' } }, 409);
  }

  const passwordHash = await hashPassword(password);
  const specialConfigData = planType === 'SPECIAL'
    ? {
        articlesPerMonth: body.articlesPerMonth,
        distillsPerMonth: body.distillsPerMonth,
        publishesPerMonth: body.publishesPerMonth,
        storageMB: body.storageMB,
        maxSubAccounts: body.maxSubAccounts,
        citationMonitor: body.citationMonitor,
        advancedCitation: body.advancedCitation,
        note: body.note,
      }
    : undefined;

  const user = await prisma.user.create({
    data: {
      email,
      role,
      status: 'ACTIVE',
      planType,
      passwordHash,
      ...(specialConfigData && {
        specialConfig: { create: specialConfigData },
      }),
    },
    include: { specialConfig: true },
  });

  await prisma.wallet.create({ data: { userId: user.id, balance: 0 } });

  return c.json({ success: true, data: { id: user.id, email: user.email, role: user.role, planType: user.planType, status: user.status, specialConfig: user.specialConfig } }, 201);
});

// 修改用户权限（角色、套餐、状态、密码、特殊账户权益；超级管理员仅可改邮箱、密码）
const adminUpdateUserPermissionsSchema = z.object({
  email: z.string().email().optional(),
  role: z.enum(['OWNER', 'OPERATOR']).optional(),
  planType: z.enum(['FREE', 'REFERRAL', 'SPECIAL', 'BASIC', 'PRO', 'ULTIMATE']).optional(),
  status: z.enum(['ACTIVE', 'DISABLED', 'INVITED']).optional(),
  password: z.string().min(6).optional(),
  note: z.string().optional(),
  articlesPerMonth: z.number().int().min(0).optional(),
  distillsPerMonth: z.number().int().min(0).optional(),
  publishesPerMonth: z.number().int().min(0).optional(),
  storageMB: z.number().int().min(0).optional(),
  maxSubAccounts: z.number().int().min(0).optional(),
  citationMonitor: z.boolean().optional(),
  advancedCitation: z.boolean().optional(),
});
adminRoutes.patch('/users/:id/permissions', zodV('json', adminUpdateUserPermissionsSchema), async (c) => {
  const { id } = c.req.param();
  const payload = c.req.valid('json');

  const user = await prisma.user.findUnique({ where: { id }, include: { specialConfig: true } });
  if (!user) {
    return c.json({ success: false, error: { code: '1002', message: '用户不存在' } }, 404);
  }

  if (user.role === 'SUPER_ADMIN') {
    const { email, password } = payload;
    const userUpdate: Record<string, unknown> = {};
    if (email !== undefined) userUpdate.email = email;
    if (password) userUpdate.passwordHash = await hashPassword(password);
    if (Object.keys(userUpdate).length > 0) {
      if (email !== undefined) {
        const existing = await prisma.user.findFirst({ where: { email, id: { not: id } } });
        if (existing) return c.json({ success: false, error: { code: '2006', message: '邮箱已被使用' } }, 409);
      }
      await prisma.user.update({ where: { id }, data: userUpdate });
    }
    return c.json({ success: true, data: { message: '已更新' } });
  }

  const { email, role, planType, status, password, note, ...quotaFields } = payload;
  const userUpdate: Record<string, unknown> = {};
  if (email !== undefined) userUpdate.email = email;
  if (role !== undefined) userUpdate.role = role;
  if (planType !== undefined) userUpdate.planType = planType;
  if (status !== undefined) userUpdate.status = status;
  if (password) userUpdate.passwordHash = await hashPassword(password);

  if (email !== undefined) {
    const existing = await prisma.user.findFirst({ where: { email, id: { not: id } } });
    if (existing) return c.json({ success: false, error: { code: '2006', message: '邮箱已被使用' } }, 409);
  }

  await prisma.$transaction(async (tx) => {
    if (Object.keys(userUpdate).length > 0) {
      await tx.user.update({ where: { id }, data: userUpdate });
    }
    if (planType === 'SPECIAL') {
      const updateData: Record<string, unknown> = { ...quotaFields };
      if (note !== undefined) updateData.note = note;
      await tx.specialAccountConfig.upsert({
        where: { userId: id },
        update: updateData,
        create: { userId: id, articlesPerMonth: 0, distillsPerMonth: 0, publishesPerMonth: 0, storageMB: 0, maxSubAccounts: 0, citationMonitor: false, advancedCitation: false, ...quotaFields, note: note ?? null },
      });
    }
  });

  return c.json({ success: true, data: { message: '已更新' } });
});

// ==================== 支付订单 ====================

const orderListSchema = z.object({
  page: z.coerce.number().min(1).default(1),
  size: z.coerce.number().min(1).max(100).default(20),
  status: z.string().optional(),
  type: z.string().optional(),
});

adminRoutes.get('/orders', zodV('query', orderListSchema), async (c) => {
  const { page, size, status, type } = c.req.valid('query');

  const where: any = {};
  if (status) where.status = status;
  if (type) where.type = type;

  const [orders, total] = await Promise.all([
    prisma.paymentOrder.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * size,
      take: size,
    }),
    prisma.paymentOrder.count({ where }),
  ]);

  const userIds = [...new Set(orders.map((o) => o.userId))];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, email: true },
  });
  const userMap = Object.fromEntries(users.map((u) => [u.id, u.email]));

  return c.json({
    success: true,
    data: {
      orders: orders.map((o) => ({ ...o, userEmail: userMap[o.userId] || '未知' })),
      total, page, size,
    },
  });
});

// ==================== LLM 调用统计 ====================

adminRoutes.get('/llm-stats', async (c) => {
  const since = new Date(Date.now() - 7 * 86400000);

  const [byProvider, byPurpose, recentErrors] = await Promise.all([
    prisma.lLMCallLog.groupBy({
      by: ['provider'],
      _count: true,
      _avg: { latencyMs: true },
      _sum: { tokensUsed: true },
      where: { createdAt: { gte: since } },
    }),
    prisma.lLMCallLog.groupBy({
      by: ['purpose'],
      _count: true,
      where: { createdAt: { gte: since } },
    }),
    prisma.lLMCallLog.findMany({
      where: { success: false, createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, provider: true, model: true, purpose: true, errorMsg: true, createdAt: true },
    }),
  ]);

  return c.json({
    success: true,
    data: {
      byProvider: byProvider.map((p) => ({
        provider: p.provider,
        calls: p._count,
        avgLatencyMs: Math.round(p._avg.latencyMs || 0),
        totalTokens: p._sum.tokensUsed || 0,
      })),
      byPurpose: byPurpose.map((p) => ({ purpose: p.purpose, calls: p._count })),
      recentErrors,
    },
  });
});

// ==================== 平台 LLM 配置（API Key、开关、模型列表 — 仅超级管理员） ====================

const adminProviderConfigSchema = z.object({
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
  model: z.string().optional(),
  enabled: z.boolean().optional(),
});
const adminLlmConfigSchema = z.object({
  preferredProvider: z.enum(PROVIDER_NAMES).optional(),
  providers: z.record(z.enum(PROVIDER_NAMES), adminProviderConfigSchema).optional(),
});
const adminModelsUpdateSchema = z.object({
  provider: z.enum(PROVIDER_NAMES),
  models: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), desc: z.string().default('') })),
});

adminRoutes.get('/llm-config', async (c) => {
  const data = await getPlatformLlmConfigForDisplay();
  return c.json({ success: true, data: { preferredProvider: data.preferredProvider, providers: data.providers } });
});

const verifyLlmSchema = z.object({
  provider: z.enum(PROVIDER_NAMES),
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
  model: z.string().optional(),
});

adminRoutes.post('/llm-config/verify', zodV('json', verifyLlmSchema), async (c) => {
  const body = c.req.valid('json') as { provider: (typeof PROVIDER_NAMES)[number]; apiKey?: string; baseUrl?: string; model?: string };
  let apiKey = body.apiKey?.trim();
  if (!apiKey) {
    try {
      const row = await prisma.systemConfig.findUnique({ where: { key: 'llm_providers' }, select: { value: true } });
      const raw = (row?.value as any)?.providers?.[body.provider];
      const enc = raw?.apiKey;
      if (enc?.startsWith('ENC:')) apiKey = decrypt(enc.slice(4));
      else if (enc) apiKey = enc;
    } catch (e: any) {
      return c.json({ success: true, data: { ok: false, message: '未配置 API Key，请先填写并保存后再检查' } });
    }
  }
  if (!apiKey) {
    return c.json({ success: true, data: { ok: false, message: '请先填写 API Key 或保存后使用已配置的 Key 检查' } });
  }
  const result = await verifyProviderConfig(body.provider, {
    apiKey,
    baseUrl: body.baseUrl || undefined,
    model: body.model || undefined,
  });
  return c.json({ success: true, data: result });
});

adminRoutes.put('/llm-config', zodV('json', adminLlmConfigSchema), async (c) => {
  const config = c.req.valid('json') as { preferredProvider?: string; providers?: Record<string, { apiKey?: string; baseUrl?: string; model?: string; enabled?: boolean }> };
  const incoming = config.providers || {};
  const toMerge: Record<string, { apiKey?: string; baseUrl?: string; model?: string; enabled?: boolean }> = {};
  for (const [name, cfg] of Object.entries(incoming)) {
    const merged = { ...cfg };
    if (merged.apiKey && !merged.apiKey.startsWith('ENC:')) {
      try {
        merged.apiKey = 'ENC:' + encrypt(merged.apiKey);
      } catch (err: any) {
        return c.json({ success: false, error: { code: '5002', message: 'API Key 加密失败: ' + err.message } }, 500);
      }
    }
    toMerge[name] = merged;
  }
  await savePlatformLlmConfig((current) => {
    const existing = current.providers || {};
    const mergedProviders: typeof existing = { ...existing };
    for (const [name, cfg] of Object.entries(toMerge)) {
      mergedProviders[name] = { ...(mergedProviders[name] || {}), ...cfg };
    }
    return {
      ...current,
      preferredProvider: config.preferredProvider !== undefined ? config.preferredProvider : current.preferredProvider,
      providers: mergedProviders,
    };
  });
  return c.json({ success: true });
});

adminRoutes.put('/llm-config/models', zodV('json', adminModelsUpdateSchema), async (c) => {
  const { provider, models } = c.req.valid('json');
  await savePlatformLlmConfig((current) => ({
    ...current,
    customModels: { ...(current.customModels || {}), [provider]: models },
  }));
  return c.json({ success: true, data: { provider, count: models.length } });
});

adminRoutes.delete('/llm-config/models', async (c) => {
  const provider = c.req.query('provider');
  if (!provider || !PROVIDER_NAMES.includes(provider as any)) {
    return c.json({ success: false, error: { code: '3002', message: '无效的 provider' } }, 400);
  }
  await savePlatformLlmConfig((current) => {
    const customModels = { ...(current.customModels || {}) };
    delete customModels[provider];
    return { ...current, customModels };
  });
  return c.json({ success: true, data: { provider, models: PROVIDER_META[provider]?.models ?? [] } });
});

const PURPOSE_LABELS: Record<string, string> = {
  content_generate: '文章生成',
  content_regenerate: '文章重新生成',
  topic_generate: '话题生成',
  keyword_distill: '关键词蒸馏',
  keyword_verify: '关键词验证',
  quality_check: '质量检查',
  citation_monitor: '引用监测',
  other: '其他',
};

adminRoutes.get('/llm-config/usage', async (c) => {
  const days = parseInt(c.req.query('days') || '30', 10);
  const since = new Date();
  since.setDate(since.getDate() - days);

  const [byProviderAgg, byPurposeAgg, successByProvider, dailyAgg, totals] = await Promise.all([
    prisma.lLMCallLog.groupBy({
      by: ['provider'],
      _count: true,
      _sum: { tokensUsed: true, latencyMs: true },
      where: { createdAt: { gte: since } },
    }),
    prisma.lLMCallLog.groupBy({
      by: ['purpose'],
      _count: true,
      _sum: { tokensUsed: true },
      where: { createdAt: { gte: since } },
    }),
    prisma.lLMCallLog.groupBy({
      by: ['provider'],
      _count: true,
      where: { createdAt: { gte: since }, success: true },
    }),
    prisma.$queryRawUnsafe<{ day: string; tokens: bigint }[]>(
      `SELECT TO_CHAR("createdAt", 'YYYY-MM-DD') as day, SUM("tokensUsed")::bigint as tokens FROM "llm_call_logs" WHERE "createdAt" >= $1 GROUP BY day ORDER BY day`,
      since,
    ),
    prisma.lLMCallLog.aggregate({
      _count: true,
      _sum: { tokensUsed: true },
      where: { createdAt: { gte: since } },
    }),
  ]);

  const successMap = Object.fromEntries(successByProvider.map((s) => [s.provider, s._count]));

  return c.json({
    success: true,
    data: {
      period: { days, since: since.toISOString() },
      totalCalls: totals._count,
      totalTokens: totals._sum.tokensUsed || 0,
      byProvider: byProviderAgg.map((p) => ({
        provider: p.provider,
        label: PROVIDER_META[p.provider]?.label || p.provider,
        calls: p._count,
        successRate: p._count > 0 ? Math.round(((successMap[p.provider] || 0) / p._count) * 100) : 0,
        avgLatencyMs: p._count > 0 ? Math.round((p._sum.latencyMs || 0) / p._count) : 0,
        tokens: p._sum.tokensUsed || 0,
      })),
      byPurpose: byPurposeAgg.map((p) => ({
        purpose: p.purpose,
        label: PURPOSE_LABELS[p.purpose] || p.purpose,
        calls: p._count,
        tokens: p._sum.tokensUsed || 0,
      })),
      dailyTokens: dailyAgg.map((d) => ({ date: d.day, tokens: Number(d.tokens) })),
    },
  });
});

// ==================== 特殊账户管理 ====================

const specialAccountCreateSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  note: z.string().optional(),
  articlesPerMonth: z.number().int().min(0).default(0),
  distillsPerMonth: z.number().int().min(0).default(0),
  publishesPerMonth: z.number().int().min(0).default(0),
  storageMB: z.number().int().min(0).default(0),
  maxSubAccounts: z.number().int().min(0).default(0),
  citationMonitor: z.boolean().default(false),
  advancedCitation: z.boolean().default(false),
});

const specialAccountUpdateSchema = z.object({
  password: z.string().min(6).optional(),
  note: z.string().optional(),
  articlesPerMonth: z.number().int().min(0).optional(),
  distillsPerMonth: z.number().int().min(0).optional(),
  publishesPerMonth: z.number().int().min(0).optional(),
  storageMB: z.number().int().min(0).optional(),
  maxSubAccounts: z.number().int().min(0).optional(),
  citationMonitor: z.boolean().optional(),
  advancedCitation: z.boolean().optional(),
});

// 列出所有特殊账户
adminRoutes.get('/special-accounts', async (c) => {
  const accounts = await prisma.user.findMany({
    where: { planType: 'SPECIAL' },
    select: {
      id: true, email: true, status: true, createdAt: true, lastLoginAt: true,
      specialConfig: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  return c.json({ success: true, data: accounts });
});

// 创建特殊账户
adminRoutes.post('/special-accounts', zodV('json', specialAccountCreateSchema), async (c) => {
  const { email, password, note, articlesPerMonth, distillsPerMonth, publishesPerMonth, storageMB, maxSubAccounts, citationMonitor, advancedCitation } = c.req.valid('json');

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return c.json({ success: false, error: { code: '2006', message: '邮箱已存在' } }, 409);
  }

  const passwordHash = await hashPassword(password);

  const user = await prisma.user.create({
    data: {
      email,
      role: 'OWNER',
      status: 'ACTIVE',
      planType: 'SPECIAL',
      passwordHash,
      specialConfig: {
        create: { articlesPerMonth, distillsPerMonth, publishesPerMonth, storageMB, maxSubAccounts, citationMonitor, advancedCitation, note },
      },
    },
    include: { specialConfig: true },
  });

  await prisma.wallet.create({ data: { userId: user.id, balance: 0 } });

  return c.json({ success: true, data: { id: user.id, email: user.email, status: user.status, specialConfig: user.specialConfig } }, 201);
});

// 更新特殊账户权益或密码
adminRoutes.patch('/special-accounts/:id', zodV('json', specialAccountUpdateSchema), async (c) => {
  const { id } = c.req.param();
  const { password, note, ...quotaFields } = c.req.valid('json');

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.planType !== 'SPECIAL') {
    return c.json({ success: false, error: { code: '1002', message: '特殊账户不存在' } }, 404);
  }

  const userUpdate: Record<string, unknown> = {};
  if (password) userUpdate.passwordHash = await hashPassword(password);

  await Promise.all([
    Object.keys(userUpdate).length > 0
      ? prisma.user.update({ where: { id }, data: userUpdate })
      : Promise.resolve(),
    prisma.specialAccountConfig.upsert({
      where: { userId: id },
      update: { ...quotaFields, ...(note !== undefined ? { note } : {}) },
      create: { userId: id, articlesPerMonth: 0, distillsPerMonth: 0, publishesPerMonth: 0, storageMB: 0, maxSubAccounts: 0, citationMonitor: false, advancedCitation: false, ...quotaFields, note },
    }),
  ]);

  return c.json({ success: true, data: { message: '已更新' } });
});

// 暂停/启用特殊账户
adminRoutes.patch('/special-accounts/:id/status', async (c) => {
  const { id } = c.req.param();
  const { status } = await c.req.json();

  if (!['ACTIVE', 'DISABLED'].includes(status)) {
    return c.json({ success: false, error: { code: '1001', message: '无效状态' } }, 400);
  }

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.planType !== 'SPECIAL') {
    return c.json({ success: false, error: { code: '1002', message: '特殊账户不存在' } }, 404);
  }

  await prisma.user.update({ where: { id }, data: { status } });
  return c.json({ success: true, data: { message: `账户已${status === 'ACTIVE' ? '启用' : '暂停'}` } });
});

// 删除特殊账户
adminRoutes.delete('/special-accounts/:id', async (c) => {
  const { id } = c.req.param();

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.planType !== 'SPECIAL') {
    return c.json({ success: false, error: { code: '1002', message: '特殊账户不存在' } }, 404);
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.updateMany({ where: { parentId: id }, data: { parentId: null } });
    await tx.verificationCode.deleteMany({ where: { userId: id } });
    await tx.usageRecord.deleteMany({ where: { userId: id } });
    await tx.subscription.deleteMany({ where: { userId: id } });
    await tx.specialAccountConfig.deleteMany({ where: { userId: id } });
    const wallet = await tx.wallet.findUnique({ where: { userId: id }, select: { id: true } });
    if (wallet) {
      await tx.transaction.deleteMany({ where: { walletId: wallet.id } });
      await tx.wallet.delete({ where: { id: wallet.id } });
    }
    await tx.user.delete({ where: { id } });
  });

  return c.json({ success: true, data: { message: '账户已删除' } });
});

// ==================== 系统信息 ====================

adminRoutes.get('/system', async (c) => {
  const [dbSize, tableStats] = await Promise.all([
    prisma.$queryRawUnsafe<any[]>(`SELECT pg_database_size(current_database()) as size`),
    prisma.$queryRawUnsafe<any[]>(`
      SELECT relname as table_name, n_live_tup as row_count
      FROM pg_stat_user_tables
      ORDER BY n_live_tup DESC
      LIMIT 15
    `),
  ]);

  return c.json({
    success: true,
    data: {
      database: {
        sizeMB: Math.round(Number(dbSize[0]?.size || 0) / 1024 / 1024),
        tables: tableStats.map((t: any) => ({ name: t.table_name, rows: Number(t.row_count) })),
      },
      env: {
        nodeEnv: process.env.NODE_ENV,
        nodeVersion: process.version,
      },
    },
  });
});

// ==================== GEO 指令管理（仅超级管理员） ====================

adminRoutes.get('/geo-instructions', async (c) => {
  const instructions = await prisma.geoInstruction.findMany({
    orderBy: { engineKey: 'asc' },
  });
  return c.json({ success: true, data: instructions });
});

adminRoutes.get('/geo-instructions/:engineKey', async (c) => {
  const { engineKey } = c.req.param();
  const instruction = await prisma.geoInstruction.findUnique({ where: { engineKey } });
  if (!instruction) {
    return c.json({ success: false, error: { code: '1002', message: '指令不存在' } }, 404);
  }
  return c.json({ success: true, data: instruction });
});

const geoInstructionUpdateSchema = z.object({
  engineName: z.string().min(1).max(50).optional(),
  structureTemplate: z.string().min(1).optional(),
  contentRules: z.string().min(1).optional(),
  topicStrategy: z.string().min(1).optional(),
  publishAdvice: z.string().min(1).optional(),
  platformWeights: z.record(z.string(), z.number()).optional(),
  wordCountRange: z.string().max(50).optional(),
  enabled: z.boolean().optional(),
  distillFocusedScoreDesc: z.string().optional(),
  distillFocusedExtra: z.string().optional(),
  distillBroadScoreDesc: z.string().optional(),
  distillBroadExtra: z.string().optional(),
});

adminRoutes.patch('/geo-instructions/:engineKey', zodV('json', geoInstructionUpdateSchema), async (c) => {
  const { engineKey } = c.req.param();
  const body = c.req.valid('json');

  const existing = await prisma.geoInstruction.findUnique({ where: { engineKey } });
  if (!existing) {
    return c.json({ success: false, error: { code: '1002', message: '指令不存在' } }, 404);
  }

  const { platformWeights, ...rest } = body;
  const updated = await prisma.geoInstruction.update({
    where: { engineKey },
    data: {
      ...rest,
      ...(platformWeights !== undefined ? { platformWeights: platformWeights as any } : {}),
    },
  });
  return c.json({ success: true, data: updated });
});
