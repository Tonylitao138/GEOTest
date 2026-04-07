import { Hono } from 'hono';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { enqueueJob } from '../lib/queue';

export const indexingRoutes = new Hono();

indexingRoutes.use('*', requireAuth);

// POST /indexing/verify
indexingRoutes.post('/verify', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const { publicationId, models } = await c.req.json<{ publicationId: string; models?: string[] }>();
  if (!publicationId) {
    return c.json({ success: false, error: { code: '1001', message: '请提供发布 ID' } }, 400);
  }

  const user = c.get('user');
  const pub = await prisma.publication.findFirst({
    where: { id: publicationId },
    include: { content: { select: { topic: { select: { product: { select: { companyId: true } } } } } } },
  });
  if (!pub || (user.role !== 'SUPER_ADMIN' && pub.content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '发布记录不存在' } }, 404);
  }

  const job = await prisma.job.create({
    data: { type: 'indexing_verify', userId: user.userId, input: { publicationId }, status: 'PENDING' },
  });

  await enqueueJob({
    taskType: 'indexing_verify',
    jobId: job.id,
    userId: user.userId,
    payload: { publicationId, models },
  });

  return c.json({ success: true, data: { jobId: job.id, status: 'processing' } }, 202);
});

// GET /indexing/:publicationId
indexingRoutes.get('/:publicationId', async (c) => {
  const user = c.get('user');
  const { publicationId } = c.req.param();

  const pub = await prisma.publication.findFirst({
    where: { id: publicationId },
    include: { content: { select: { topic: { select: { product: { select: { companyId: true } } } } } } },
  });
  if (!pub || (user.role !== 'SUPER_ADMIN' && pub.content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '发布记录不存在' } }, 404);
  }

  const results = await prisma.indexingResult.findMany({
    where: { publicationId },
    orderBy: { verifiedAt: 'desc' },
  });

  const indexed = results.filter((r) => r.indexed).length;
  const overallStatus = results.length === 0 ? 'unknown'
    : indexed === results.length ? 'full'
    : indexed > 0 ? 'partial'
    : 'none';

  return c.json({
    success: true,
    data: { publicationId, results, overallStatus },
  });
});
