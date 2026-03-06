import type { MiddlewareHandler } from 'hono';
import type { UsageType } from '@prisma/client';
import { checkQuota } from '../lib/quota';

export function requireQuota(usageType: UsageType, countFn?: (c: any) => number): MiddlewareHandler {
  return async (c, next) => {
    const user = c.get('user');

    const ownerPlanType = user.planType;
    const ownerId = user.parentId || user.userId;
    const count = countFn ? countFn(c) : 1;

    const result = await checkQuota(ownerId, ownerPlanType, usageType, count);

    if (!result.allowed) {
      const limitLabel = result.limit === 0 ? '当前套餐不支持此功能' : `本月配额已用完（${result.used}/${result.limit}）`;
      return c.json({
        success: false,
        error: {
          code: '4003',
          message: limitLabel,
          details: { used: result.used, limit: result.limit, remaining: result.remaining },
        },
      }, 403);
    }

    c.set('quotaUserId', ownerId);
    c.set('quotaPlanType', ownerPlanType);
    c.set('quotaUsageType', usageType);

    await next();
  };
}
