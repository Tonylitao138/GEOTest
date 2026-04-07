import type { MiddlewareHandler } from 'hono';
import { hasFeature, FeatureFlag } from '@geo/shared';

export function featureGuard(flag: FeatureFlag): MiddlewareHandler {
  return async (c, next) => {
    const user = c.get('user');
    if (user.role === 'SUPER_ADMIN') { await next(); return; }
    const planType: string = user.planType ?? 'FREE';

    if (!hasFeature(planType, flag)) {
      return c.json({
        success: false,
        error: {
          code: '4031',
          message: '当前套餐不支持此功能，请升级套餐后使用',
          details: { requiredFeature: flag, currentPlan: planType },
        },
      }, 403);
    }

    await next();
  };
}
