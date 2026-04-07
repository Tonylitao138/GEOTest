import { Hono } from 'hono';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

export const llmMetricsRoutes = new Hono();

llmMetricsRoutes.use('*', requireAuth);

// GET /llm-metrics
llmMetricsRoutes.get('/', requireRole('OWNER'), async (c) => {
  const startDate = c.req.query('startDate');
  const endDate = c.req.query('endDate');

  const user = c.get('user');
  const where: any = { userId: user.userId };
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) where.createdAt.lte = new Date(endDate);
  }

  const logs = await prisma.lLMCallLog.findMany({ where, take: 10000 });

  const byProvider: Record<string, {
    provider: string;
    totalCalls: number;
    successCount: number;
    totalLatency: number;
    totalTokens: number;
  }> = {};

  for (const log of logs) {
    if (!byProvider[log.provider]) {
      byProvider[log.provider] = {
        provider: log.provider,
        totalCalls: 0,
        successCount: 0,
        totalLatency: 0,
        totalTokens: 0,
      };
    }
    const p = byProvider[log.provider];
    p.totalCalls++;
    if (log.success) p.successCount++;
    p.totalLatency += log.latencyMs;
    p.totalTokens += log.tokensUsed;
  }

  const costPerToken: Record<string, number> = {
    deepseek: 0.001,
    qwen: 0.001,
    doubao: 0.001,
  };

  return c.json({
    success: true,
    data: {
      byProvider: Object.values(byProvider).map((p) => ({
        provider: p.provider,
        totalCalls: p.totalCalls,
        successRate: p.totalCalls > 0 ? p.successCount / p.totalCalls : 0,
        avgLatencyMs: p.totalCalls > 0 ? Math.round(p.totalLatency / p.totalCalls) : 0,
        totalTokens: p.totalTokens,
        estimatedCost: Math.round(p.totalTokens * (costPerToken[p.provider] || 0.001)),
      })),
      period: { start: startDate || null, end: endDate || null },
    },
  });
});

// GET /llm-metrics/detail
llmMetricsRoutes.get('/detail', requireRole('OWNER'), async (c) => {
  const user = c.get('user');
  const logs = await prisma.lLMCallLog.findMany({
    where: { userId: user.userId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  return c.json({ success: true, data: logs });
});
