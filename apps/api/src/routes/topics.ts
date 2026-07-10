import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { enqueueJob } from '../lib/queue';

export const topicRoutes = new Hono();

topicRoutes.use('*', requireAuth);

// GET /topics/engines — 获取可选的目标引擎列表（不含指令详情）
topicRoutes.get('/engines', async (c) => {
  const engines = await prisma.geoInstruction.findMany({
    where: { enabled: true, NOT: { engineKey: '_distill_system' } },
    select: { engineKey: true, engineName: true, wordCountRange: true, publishAdvice: true, platformWeights: true },
    orderBy: { engineKey: 'asc' },
  });
  return c.json({ success: true, data: engines });
});

const generateSchema = z.object({
  productId: z.string().uuid(),
  count: z.number().int().min(1).max(30).default(10),
  keywords: z.array(z.string()).optional(),
  provider: z.enum(['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan']).optional(),
});

// POST /topics/generate
topicRoutes.post('/generate', requireRole('OWNER', 'OPERATOR'), zValidator('json', generateSchema), async (c) => {
  const user = c.get('user');
  const { productId, count, keywords, provider } = c.req.valid('json');

  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const product = await prisma.product.findFirst({
    where: { id: productId, companyId: user.companyId },
  });
  if (!product) {
    return c.json({ success: false, error: { code: '1002', message: '产品不存在' } }, 404);
  }

  const job = await prisma.job.create({
    data: { type: 'topic_generate', userId: user.userId, input: { productId, count, keywords, provider }, status: 'PENDING' },
  });

  await enqueueJob({
    taskType: 'topic_generate',
    jobId: job.id,
    userId: user.userId,
    payload: { productId, count, keywords, provider },
  });

  return c.json({ success: true, data: { jobId: job.id, status: 'processing', message: '正在生成选题，请稍候' } }, 202);
});

// GET /topics
topicRoutes.get('/', async (c) => {
  const user = c.get('user');
  const productId = c.req.query('productId');
  const jobId = c.req.query('jobId');

  if (user.role !== 'SUPER_ADMIN' && !user.companyId) {
    return c.json({ success: true, data: [] });
  }

  const where: any = {};
  if (productId) where.productId = productId;
  if (jobId) where.jobId = jobId;
  const scopedCompanyId = user.role === 'SUPER_ADMIN' ? null : user.companyId;
  if (scopedCompanyId) {
    where.product = { companyId: scopedCompanyId };
  }

  if (productId && scopedCompanyId) {
    const product = await prisma.product.findFirst({ where: { id: productId, companyId: scopedCompanyId } });
    if (!product) return c.json({ success: false, error: { code: '1002', message: '产品不存在' } }, 404);
  }

  const topics = await prisma.topic.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: { product: { select: { name: true, companyId: true } } },
  });

  return c.json({
    success: true,
    data: topics.map(({ product, ...t }) => ({ ...t, productName: product.name })),
  });
});

// GET /topics/:id
topicRoutes.get('/:id', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const topic = await prisma.topic.findFirst({
    where: { id },
    include: { product: { select: { companyId: true } } },
  });

  if (!topic || (user.role !== 'SUPER_ADMIN' && topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '选题不存在' } }, 404);
  }

  return c.json({ success: true, data: topic });
});

// PATCH /topics/:id
topicRoutes.patch('/:id', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const body = await c.req.json();

  const topic = await prisma.topic.findFirst({
    where: { id },
    include: { product: { select: { companyId: true } } },
  });

  if (!topic || (user.role !== 'SUPER_ADMIN' && topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '选题不存在' } }, 404);
  }

  const updateData: Record<string, unknown> = {};
  if (body.title !== undefined) updateData.title = body.title;
  if (body.keywords !== undefined) updateData.keywords = body.keywords;
  if (body.angle !== undefined) updateData.angle = body.angle;
  if (body.status !== undefined) updateData.status = body.status;
  if (body.targetEngine !== undefined) updateData.targetEngine = body.targetEngine || null;
  if (body.targetPlatform !== undefined) updateData.targetPlatform = body.targetPlatform || null;

  const updated = await prisma.topic.update({
    where: { id },
    data: updateData,
  });

  return c.json({ success: true, data: updated });
});

// DELETE /topics/:id
topicRoutes.delete('/:id', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const topic = await prisma.topic.findFirst({
    where: { id },
    include: { product: { select: { companyId: true } } },
  });

  if (!topic || (user.role !== 'SUPER_ADMIN' && topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '选题不存在' } }, 404);
  }

  await prisma.$transaction(async (tx) => {
    const contents = await tx.content.findMany({ where: { topicId: id }, select: { id: true } });
    const contentIds = contents.map((c) => c.id);
    if (contentIds.length > 0) {
      const pubs = await tx.publication.findMany({ where: { contentId: { in: contentIds } }, select: { id: true } });
      const pubIds = pubs.map((p) => p.id);
      if (pubIds.length > 0) {
        await tx.citation.deleteMany({ where: { publicationId: { in: pubIds } } });
        await tx.indexingResult.deleteMany({ where: { publicationId: { in: pubIds } } });
        await tx.publication.deleteMany({ where: { contentId: { in: contentIds } } });
      }
      await tx.contentVersion.deleteMany({ where: { contentId: { in: contentIds } } });
      await tx.qualityReport.deleteMany({ where: { contentId: { in: contentIds } } });
      await tx.content.deleteMany({ where: { topicId: id } });
    }
    await tx.topic.delete({ where: { id } });
  });
  return c.json({ success: true, data: { message: '已删除' } });
});
