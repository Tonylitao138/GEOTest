import type { PlanType, UsageType } from '@prisma/client';
import { prisma } from './prisma';
import { PLANS } from '@geo/shared';

function getCurrentPeriodKey(planType: PlanType): string {
  if (planType === 'REFERRAL' || planType === 'SPECIAL') return 'lifetime';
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

async function getQuotaLimit(userId: string, planType: PlanType, usageType: UsageType): Promise<number> {
  if (planType === 'SPECIAL') return getSpecialQuotaLimit(userId, usageType);
  const plan = PLANS[planType as Exclude<PlanType, 'SPECIAL'>];
  if (!plan) return 0;
  switch (usageType) {
    case 'ARTICLE_GENERATE': return plan.quota.articlesPerMonth;
    case 'KEYWORD_DISTILL': return plan.quota.distillsPerMonth;
    case 'PUBLISH': return plan.quota.publishesPerMonth;
    default: return 0;
  }
}

async function getBoosterExtra(userId: string, planType: PlanType, usageType: UsageType): Promise<number> {
  if (planType === 'FREE' || planType === 'REFERRAL' || planType === 'SPECIAL') return 0;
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

export async function checkQuota(userId: string, planType: PlanType, usageType: UsageType, requestCount = 1): Promise<{ allowed: boolean; used: number; limit: number; remaining: number }> {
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

export async function getUsageSummary(userId: string, planType: PlanType) {
  if (planType === 'SPECIAL') {
    const config = await prisma.specialAccountConfig.findUnique({ where: { userId } });
    const [articles, distills, publishes] = await Promise.all([
      getUsageCount(userId, planType, 'ARTICLE_GENERATE'),
      getUsageCount(userId, planType, 'KEYWORD_DISTILL'),
      getUsageCount(userId, planType, 'PUBLISH'),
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
      maxSubAccounts: config?.maxSubAccounts ?? 0,
      citationMonitor: config?.citationMonitor ?? false,
    };
  }

  const plan = PLANS[planType as Exclude<PlanType, 'SPECIAL'>];
  if (!plan) return null;

  const [articles, distills, publishes, boostArticles, boostDistills, boostPublishes] = await Promise.all([
    getUsageCount(userId, planType, 'ARTICLE_GENERATE'),
    getUsageCount(userId, planType, 'KEYWORD_DISTILL'),
    getUsageCount(userId, planType, 'PUBLISH'),
    getBoosterExtra(userId, planType, 'ARTICLE_GENERATE'),
    getBoosterExtra(userId, planType, 'KEYWORD_DISTILL'),
    getBoosterExtra(userId, planType, 'PUBLISH'),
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
    maxSubAccounts: plan.quota.maxSubAccounts,
    citationMonitor: plan.quota.citationMonitor,
  };
}
