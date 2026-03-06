import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { enqueueJob } from '../lib/queue';

export const topicRoutes = new Hono();

topicRoutes.use('*', requireAuth);

const generateSchema = z.object({
  productId: z.string().uuid(),
  count: z.number().int().min(1).max(30).default(10),
  keywords: z.array(z.string()).optional(),
});

// POST /topics/generate
topicRoutes.post('/generate', requireRole('OWNER', 'OPERATOR'), zValidator('json', generateSchema), async (c) => {
  const user = c.get('user');
  const { productId, count, keywords } = c.req.valid('json');

  const product = await prisma.product.findFirst({
    where: { id: productId, companyId: user.companyId! },
  });
  if (!product) {
    return c.json({ success: false, error: { code: '1002', message: '产品不存在' } }, 404);
  }

  const job = await prisma.job.create({
    data: { type: 'topic_generate', userId: user.userId, input: { productId, count, keywords }, status: 'PENDING' },
  });

  await enqueueJob({
    taskType: 'topic_generate',
    jobId: job.id,
    userId: user.userId,
    payload: { productId, count, keywords },
  });

  return c.json({ success: true, data: { jobId: job.id, status: 'processing', message: '正在生成选题，请稍候' } }, 202);
});

// GET /topics
topicRoutes.get('/', async (c) => {
  const user = c.get('user');
  const productId = c.req.query('productId');
  const jobId = c.req.query('jobId');

  const where: any = {};
  if (productId) where.productId = productId;
  if (jobId) where.jobId = jobId;

  // 通过产品关联到企业
  if (productId) {
    const product = await prisma.product.findFirst({ where: { id: productId, companyId: user.companyId! } });
    if (!product) return c.json({ success: false, error: { code: '1002', message: '产品不存在' } }, 404);
  }

  const topics = await prisma.topic.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: { product: { select: { name: true, companyId: true } } },
  });

  const filtered = topics.filter((t) => t.product.companyId === user.companyId);

  return c.json({
    success: true,
    data: filtered.map(({ product, ...t }) => ({ ...t, productName: product.name })),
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

  if (!topic || topic.product.companyId !== user.companyId) {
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

  if (!topic || topic.product.companyId !== user.companyId) {
    return c.json({ success: false, error: { code: '1002', message: '选题不存在' } }, 404);
  }

  const updated = await prisma.topic.update({
    where: { id },
    data: {
      title: body.title,
      keywords: body.keywords,
      angle: body.angle,
      status: body.status,
    },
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

  if (!topic || topic.product.companyId !== user.companyId) {
    return c.json({ success: false, error: { code: '1002', message: '选题不存在' } }, 404);
  }

  await prisma.topic.delete({ where: { id } });
  return c.json({ success: true, data: { message: '已删除' } });
});
