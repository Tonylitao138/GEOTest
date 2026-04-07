import type { PlanType, UsageType } from '@prisma/client';
import { prisma } from './prisma';
import { PLANS } from '@geo/shared';

// ===== 存储配额 =====

/** 获取套餐存储上限（字节），SUPER_ADMIN / SPECIAL 不限制时传入 -1 表示无限 */
function getStorageLimitBytes(planType: string, specialStorageMB?: number): number {
  if (planType === 'SPECIAL') return (specialStorageMB ?? 0) * 1024 * 1024;
  const plan = PLANS[planType as Exclude<PlanType, 'SPECIAL'>];
  if (!plan) return 0;
  return plan.quota.storageMB * 1024 * 1024;
}

/** 查询某企业当前已用存储（字节）：图库 fileSize 字段 + 知识库 content 字节长度 */
export async function getUsedStorageBytes(companyId: string): Promise<number> {
  const [galleryResult, knowledgeResult] = await Promise.all([
    prisma.galleryImage.aggregate({
      where: { companyId },
      _sum: { fileSize: true },
    }),
    prisma.$queryRaw<{ total: bigint }[]>`
      SELECT COALESCE(SUM(LENGTH("content")), 0) AS total
      FROM "knowledge_docs"
      WHERE "companyId" = ${companyId}
    `,
  ]);
  const galleryBytes = galleryResult._sum.fileSize ?? 0;
  const knowledgeBytes = Number(knowledgeResult[0]?.total ?? 0);
  return galleryBytes + knowledgeBytes;
}

/** 检查上传是否会超出存储配额。SUPER_ADMIN 不受限直接通过。 */
export async function checkStorageQuota(
  userId: string,
  planType: string,
  companyId: string,
  uploadBytes: number,
): Promise<{ allowed: boolean; usedMB: number; limitMB: number }> {
  // 超管不限
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (u?.role === 'SUPER_ADMIN') {
    return { allowed: true, usedMB: 0, limitMB: -1 };
  }

  let limitBytes: number;
  if (planType === 'SPECIAL') {
    const config = await prisma.specialAccountConfig.findUnique({ where: { userId }, select: { storageMB: true } });
    limitBytes = (config?.storageMB ?? 0) * 1024 * 1024;
  } else {
    limitBytes = getStorageLimitBytes(planType);
  }

  if (limitBytes <= 0) {
    return { allowed: false, usedMB: 0, limitMB: 0 };
  }

  const used = await getUsedStorageBytes(companyId);
  const usedMB = Math.round(used / 1024 / 1024 * 10) / 10;
  const limitMB = Math.round(limitBytes / 1024 / 1024);
  return {
    allowed: used + uploadBytes <= limitBytes,
    usedMB,
    limitMB,
  };
}

const LIFETIME_PLANS: PlanType[] = ['REFERRAL', 'SPECIAL'];

function getCurrentPeriodKey(planType: PlanType): string {
  if (LIFETIME_PLANS.includes(planType)) return 'lifetime';
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

async function getSpecialQuotaLimit(userId: string, usageType: UsageType): Promise<number> {
  const config = await prisma.specialAccountConfig.findUnique({ where: { userId } });
  if (!config) return 0;
  switch (usageType) {
    case 'ARTICLE_GENERATE': return config.articlesPerMonth;
    case 'KEYWORD_DISTILL': return config.distillsPerMonth;
    case 'PUBLISH': return config.publishesPerMonth;
    default: return 0;
  }
}

// PRO 套餐每月可分析 10 次 URL/文本，ULTIMATE 不限（路由层跳过 quota 检查）
const GEO_ANALYZE_LIMITS: Partial<Record<PlanType, number>> = {
  PRO: 10,
};

async function getQuotaLimit(userId: string, planType: PlanType, usageType: UsageType): Promise<number> {
  if (planType === 'SPECIAL') return getSpecialQuotaLimit(userId, usageType);

  if (usageType === 'GEO_ANALYZE') {
    return GEO_ANALYZE_LIMITS[planType] ?? 0;
  }

  const plan = PLANS[planType as Exclude<PlanType, 'SPECIAL'>];
  if (!plan) return 0;
  // 免费版仅允许蒸馏，不允许文章生成和发布
  if (planType === 'FREE' && usageType === 'ARTICLE_GENERATE') return plan.quota.articlesPerMonth;
  if (planType === 'FREE' && usageType === 'PUBLISH') return plan.quota.publishesPerMonth;
  switch (usageType) {
    case 'ARTICLE_GENERATE': return plan.quota.articlesPerMonth;
    case 'KEYWORD_DISTILL': return plan.quota.distillsPerMonth;
    case 'PUBLISH': return plan.quota.publishesPerMonth;
    default: return 0;
  }
}

async function getBoosterExtra(userId: string, planType: PlanType, usageType: UsageType): Promise<number> {
  if (planType === 'FREE' || planType === 'REFERRAL' || planType === 'SPECIAL' || LIFETIME_PLANS.includes(planType)) return 0;
  const periodKey = getCurrentPeriodKey(planType);
  const purchases = await prisma.boosterPurchase.findMany({
    where: { userId, periodKey },
  });
  let total = 0;
  for (const p of purchases) {
    switch (usageType) {
      case 'ARTICLE_GENERATE': total += p.articles; break;
      case 'KEYWORD_DISTILL': total += p.distills; break;
      case 'PUBLISH': total += p.publishes; break;
    }
  }
  return total;
}

export async function getUsageCount(userId: string, planType: PlanType, usageType: UsageType): Promise<number> {
  const periodKey = getCurrentPeriodKey(planType);
  const records = await prisma.usageRecord.aggregate({
    where: { userId, type: usageType, periodKey },
    _sum: { count: true },
  });
  return records._sum.count ?? 0;
}

const UNLIMITED = 999999;

export async function checkQuota(userId: string, planType: PlanType, usageType: UsageType, requestCount = 1): Promise<{ allowed: boolean; used: number; limit: number; remaining: number }> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (u?.role === 'SUPER_ADMIN') {
    const used = await getUsageCount(userId, planType, usageType);
    return { allowed: true, used, limit: UNLIMITED, remaining: UNLIMITED - used };
  }

  const baseLimit = await getQuotaLimit(userId, planType, usageType);

  if (baseLimit === 0) {
    return { allowed: false, used: 0, limit: 0, remaining: 0 };
  }

  const boosterExtra = await getBoosterExtra(userId, planType, usageType);
  const totalLimit = baseLimit + boosterExtra;

  const used = await getUsageCount(userId, planType, usageType);
  const remaining = totalLimit - used;
  const allowed = remaining >= requestCount;
  return { allowed, used, limit: totalLimit, remaining };
}

export async function recordUsage(userId: string, planType: PlanType, usageType: UsageType, count = 1): Promise<void> {
  const periodKey = getCurrentPeriodKey(planType);
  await prisma.usageRecord.create({
    data: { userId, type: usageType, count, periodKey },
  });
}

export async function getUsageSummary(userId: string, planType: PlanType, companyId?: string | null) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, companyId: true } });
  const resolvedCompanyId = companyId ?? u?.companyId ?? null;

  if (u?.role === 'SUPER_ADMIN') {
    const [articles, distills, publishes] = await Promise.all([
      getUsageCount(userId, planType, 'ARTICLE_GENERATE'),
      getUsageCount(userId, planType, 'KEYWORD_DISTILL'),
      getUsageCount(userId, planType, 'PUBLISH'),
    ]);
    return {
      planType,
      planName: '超级管理员',
      isLifetime: true,
      articles: { used: articles, limit: UNLIMITED },
      distills: { used: distills, limit: UNLIMITED },
      publishes: { used: publishes, limit: UNLIMITED },
      booster: { articles: 0, distills: 0, publishes: 0 },
      storageMB: UNLIMITED,
      usedStorageMB: 0,
      maxSubAccounts: UNLIMITED,
      citationMonitor: true,
    };
  }

  if (planType === 'SPECIAL') {
    const config = await prisma.specialAccountConfig.findUnique({ where: { userId } });
    const [articles, distills, publishes, usedBytes] = await Promise.all([
      getUsageCount(userId, planType, 'ARTICLE_GENERATE'),
      getUsageCount(userId, planType, 'KEYWORD_DISTILL'),
      getUsageCount(userId, planType, 'PUBLISH'),
      resolvedCompanyId ? getUsedStorageBytes(resolvedCompanyId) : Promise.resolve(0),
    ]);
    return {
      planType,
      planName: '特殊账户',
      isLifetime: true,
      articles: { used: articles, limit: config?.articlesPerMonth ?? 0 },
      distills: { used: distills, limit: config?.distillsPerMonth ?? 0 },
      publishes: { used: publishes, limit: config?.publishesPerMonth ?? 0 },
      booster: { articles: 0, distills: 0, publishes: 0 },
      storageMB: config?.storageMB ?? 0,
      usedStorageMB: Math.round(usedBytes / 1024 / 1024 * 10) / 10,
      maxSubAccounts: config?.maxSubAccounts ?? 0,
      citationMonitor: config?.citationMonitor ?? false,
    };
  }

  const plan = PLANS[planType as Exclude<PlanType, 'SPECIAL'>];
  if (!plan) {
    return {
      planType,
      planName: planType,
      isLifetime: false,
      articles: { used: 0, limit: 0 },
      distills: { used: 0, limit: 0 },
      publishes: { used: 0, limit: 0 },
      booster: { articles: 0, distills: 0, publishes: 0 },
      storageMB: 0,
      usedStorageMB: 0,
      maxSubAccounts: 0,
      citationMonitor: false,
    };
  }

  const [articles, distills, publishes, boostArticles, boostDistills, boostPublishes, usedBytes] = await Promise.all([
    getUsageCount(userId, planType, 'ARTICLE_GENERATE'),
    getUsageCount(userId, planType, 'KEYWORD_DISTILL'),
    getUsageCount(userId, planType, 'PUBLISH'),
    getBoosterExtra(userId, planType, 'ARTICLE_GENERATE'),
    getBoosterExtra(userId, planType, 'KEYWORD_DISTILL'),
    getBoosterExtra(userId, planType, 'PUBLISH'),
    resolvedCompanyId ? getUsedStorageBytes(resolvedCompanyId) : Promise.resolve(0),
  ]);

  return {
    planType,
    planName: plan.name,
    isLifetime: plan.isLifetime ?? false,
    articles: { used: articles, limit: plan.quota.articlesPerMonth + boostArticles },
    distills: { used: distills, limit: plan.quota.distillsPerMonth + boostDistills },
    publishes: { used: publishes, limit: plan.quota.publishesPerMonth + boostPublishes },
    booster: { articles: boostArticles, distills: boostDistills, publishes: boostPublishes },
    storageMB: plan.quota.storageMB,
    usedStorageMB: Math.round(usedBytes / 1024 / 1024 * 10) / 10,
    maxSubAccounts: plan.quota.maxSubAccounts,
    citationMonitor: plan.quota.citationMonitor,
  };
}
