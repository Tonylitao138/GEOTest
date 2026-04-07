import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { requireQuota } from '../middleware/quota-guard';
import { recordUsage } from '../lib/quota';
import { enqueueJob } from '../lib/queue';

export const keywordRoutes = new Hono();

keywordRoutes.use('*', requireAuth);

const distillSchema = z.object({
  productId: z.string().uuid(),
  seedKeywords: z.array(z.string()).optional(),
  region: z.string().optional(),
  mode: z.enum(['focused', 'broad']).optional().default('focused'),
  provider: z.enum(['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan']).optional(),
});

// POST /keywords/distill
keywordRoutes.post('/distill', requireRole('OWNER', 'OPERATOR'), requireQuota('KEYWORD_DISTILL'), zValidator('json', distillSchema), async (c) => {
  const user = c.get('user');
  const { productId, seedKeywords, region, mode, provider } = c.req.valid('json');

  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const product = await prisma.product.findFirst({
    where: { id: productId, companyId: user.companyId },
    include: { company: true },
  });
  if (!product) {
    return c.json({ success: false, error: { code: '1002', message: '产品不存在' } }, 404);
  }

  const ownerId = user.parentId || user.userId;
  await recordUsage(ownerId, user.planType, 'KEYWORD_DISTILL');

  const job = await prisma.job.create({
    data: {
      type: 'keyword_distill',
      userId: user.userId,
      input: { productId, seedKeywords, region, mode, provider },
      status: 'PENDING',
    },
  });

  await enqueueJob({
    taskType: 'keyword_distill',
    jobId: job.id,
    userId: user.userId,
    payload: { productId, seedKeywords, region, mode, provider },
  });

  return c.json({
    success: true,
    data: { jobId: job.id, status: 'processing' },
  }, 202);
});

// GET /keywords/:productId
keywordRoutes.get('/:productId', async (c) => {
  const user = c.get('user');
  const { productId } = c.req.param();

  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const product = await prisma.product.findFirst({
    where: { id: productId, companyId: user.companyId },
  });
  if (!product) {
    return c.json({ success: false, error: { code: '1002', message: '产品不存在' } }, 404);
  }

  const keywords = await prisma.keywordTree.findMany({
    where: { productId },
    orderBy: { createdAt: 'asc' },
  });

  const tree = buildTree(keywords);

  return c.json({
    success: true,
    data: { productId, tree, updatedAt: keywords[0]?.updatedAt || null },
  });
});

function buildTree(flat: any[]) {
  const map = new Map<string, any>();
  const roots: any[] = [];

  for (const item of flat) {
    map.set(item.id, { ...item, children: [] });
  }
  for (const item of flat) {
    const node = map.get(item.id)!;
    if (item.parentId && map.has(item.parentId)) {
      map.get(item.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}
