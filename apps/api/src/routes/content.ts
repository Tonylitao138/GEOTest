import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { requireQuota } from '../middleware/quota-guard';
import { recordUsage } from '../lib/quota';
import { enqueueJob } from '../lib/queue';

export const contentRoutes = new Hono();

contentRoutes.use('*', requireAuth);

const generateSchema = z.object({
  topicId: z.string().uuid(),
  provider: z.enum(['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan']).optional(),
  intent: z.enum(['tutorial', 'conversion', 'case_study', 'balanced']).optional(),
});
const regenerateSchema = z.object({
  angle: z.enum(['problem_solving', 'comparison', 'case_study', 'data_insight']).optional(),
  provider: z.enum(['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan']).optional(),
});

// POST /content/generate
contentRoutes.post('/generate', requireRole('OWNER', 'OPERATOR'), requireQuota('ARTICLE_GENERATE'), zValidator('json', generateSchema), async (c) => {
  const user = c.get('user');
  const { topicId, provider, intent } = c.req.valid('json');

  const topic = await prisma.topic.findFirst({
    where: { id: topicId },
    include: { product: { select: { companyId: true } } },
  });
  if (!topic || topic.product.companyId !== user.companyId) {
    return c.json({ success: false, error: { code: '1002', message: '选题不存在' } }, 404);
  }

  const ownerId = user.parentId || user.userId;
  await recordUsage(ownerId, user.planType, 'ARTICLE_GENERATE');

  const job = await prisma.job.create({
    data: { type: 'content_generate', userId: user.userId, input: { topicId, provider, intent }, status: 'PENDING' },
  });

  await enqueueJob({
    taskType: 'content_generate',
    jobId: job.id,
    userId: user.userId,
    payload: { topicId, opts: { intent, provider } },
  });

  return c.json({ success: true, data: { jobId: job.id, status: 'processing' } }, 202);
});

// POST /content/generate-batch
contentRoutes.post('/generate-batch', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  const { topicIds } = await c.req.json<{ topicIds: string[] }>();

  if (!topicIds?.length) {
    return c.json({ success: false, error: { code: '1001', message: '请提供选题 ID 列表' } }, 400);
  }

  const topics = await prisma.topic.findMany({
    where: { id: { in: topicIds } },
    include: { product: { select: { companyId: true } } },
  });
  const invalid = topics.filter((t) => t.product.companyId !== user.companyId);
  if (invalid.length > 0 || topics.length !== topicIds.length) {
    return c.json({ success: false, error: { code: '1002', message: '部分选题不存在或无权操作' } }, 403);
  }

  const { checkQuota } = await import('../lib/quota');
  const ownerId = user.parentId || user.userId;
  const result = await checkQuota(ownerId, user.planType, 'ARTICLE_GENERATE', topicIds.length);
  if (!result.allowed) {
    const msg = result.limit === 0
      ? '当前套餐不支持此功能'
      : `配额不足，剩余 ${result.remaining}，需要 ${topicIds.length}`;
    return c.json({ success: false, error: { code: '4003', message: msg } }, 403);
  }

  const jobs: { topicId: string; jobId: string }[] = [];
  for (const topicId of topicIds) {
    await recordUsage(ownerId, user.planType, 'ARTICLE_GENERATE');
    const job = await prisma.job.create({
      data: { type: 'content_generate', userId: user.userId, input: { topicId }, status: 'PENDING' },
    });
    await enqueueJob({
      taskType: 'content_generate',
      jobId: job.id,
      userId: user.userId,
      payload: { topicId },
    });
    jobs.push({ topicId, jobId: job.id });
  }

  return c.json({ success: true, data: { jobs } }, 202);
});

// GET /content
contentRoutes.get('/', async (c) => {
  const user = c.get('user');
  const topicId = c.req.query('topicId');

  if (user.role !== 'SUPER_ADMIN' && !user.companyId) {
    return c.json({ success: true, data: [] });
  }
  const where: any = {};
  if (topicId) where.topicId = topicId;
  if (user.role !== 'SUPER_ADMIN') {
    where.topic = { product: { companyId: user.companyId } };
  }

  const contents = await prisma.content.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      topic: { select: { title: true, keywords: true, product: { select: { companyId: true, name: true } } } },
      qualityReports: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });

  return c.json({
    success: true,
    data: contents.map(({ topic, qualityReports, ...item }) => ({
      ...item,
      topicTitle: topic.title,
      topicKeywords: topic.keywords,
      productName: topic.product.name,
      qualityCheck: qualityReports[0] ? {
        status: qualityReports[0].passed ? 'passed' : 'failed',
        score: qualityReports[0].overallScore,
        checkedAt: qualityReports[0].createdAt,
      } : { status: 'pending', score: null, checkedAt: null },
    })),
  });
});

// GET /content/:id
contentRoutes.get('/:id', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const content = await prisma.content.findFirst({
    where: { id },
    include: {
      topic: { select: { title: true, keywords: true, product: { select: { companyId: true } } } },
      qualityReports: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });

  if (!content || (user.role !== 'SUPER_ADMIN' && content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '内容不存在' } }, 404);
  }

  const { topic, ...rest } = content;
  return c.json({ success: true, data: { ...rest, topicTitle: topic.title, topicKeywords: topic.keywords } });
});

// POST /content/:id/regenerate
contentRoutes.post('/:id/regenerate', requireRole('OWNER', 'OPERATOR'), zValidator('json', regenerateSchema), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const opts = c.req.valid('json');

  const content = await prisma.content.findFirst({
    where: { id },
    include: { topic: { select: { product: { select: { companyId: true } } } } },
  });
  if (!content || (user.role !== 'SUPER_ADMIN' && content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '内容不存在' } }, 404);
  }

  const job = await prisma.job.create({
    data: { type: 'content_regenerate', userId: user.userId, input: { contentId: id, ...opts }, status: 'PENDING' },
  });

  await enqueueJob({
    taskType: 'content_regenerate',
    jobId: job.id,
    userId: user.userId,
    payload: { contentId: id, angle: opts.angle, provider: opts.provider },
  });

  const versionCount = await prisma.contentVersion.count({ where: { contentId: id } });
  return c.json({ success: true, data: { jobId: job.id, version: versionCount + 1, status: 'processing' } }, 202);
});

// GET /content/:id/versions
contentRoutes.get('/:id/versions', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const content = await prisma.content.findFirst({
    where: { id },
    include: { topic: { select: { product: { select: { companyId: true } } } } },
  });
  if (!content || (user.role !== 'SUPER_ADMIN' && content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '内容不存在' } }, 404);
  }

  const versions = await prisma.contentVersion.findMany({
    where: { contentId: id },
    orderBy: { version: 'desc' },
  });

  return c.json({ success: true, data: versions });
});

// PATCH /content/:id
contentRoutes.patch('/:id', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const body = await c.req.json();

  const content = await prisma.content.findFirst({
    where: { id },
    include: { topic: { select: { product: { select: { companyId: true } } } } },
  });
  if (!content || (user.role !== 'SUPER_ADMIN' && content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '内容不存在' } }, 404);
  }

  const updated = await prisma.content.update({
    where: { id },
    data: { title: body.title, content: body.content },
  });
  return c.json({ success: true, data: updated });
});

// DELETE /content/:id
contentRoutes.delete('/:id', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const content = await prisma.content.findFirst({
    where: { id },
    include: { topic: { select: { product: { select: { companyId: true } } } } },
  });
  if (!content || (user.role !== 'SUPER_ADMIN' && content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '内容不存在' } }, 404);
  }

  const publications = await prisma.publication.findMany({
    where: { contentId: id },
    select: { id: true },
  });
  const pubIds = publications.map((p) => p.id);

  if (pubIds.length > 0) {
    await prisma.citation.deleteMany({ where: { publicationId: { in: pubIds } } });
    await prisma.indexingResult.deleteMany({ where: { publicationId: { in: pubIds } } });
    await prisma.publication.deleteMany({ where: { contentId: id } });
  }

  await prisma.contentVersion.deleteMany({ where: { contentId: id } });
  await prisma.qualityReport.deleteMany({ where: { contentId: id } });
  await prisma.content.delete({ where: { id } });
  return c.json({ success: true, data: { message: '已删除' } });
});
