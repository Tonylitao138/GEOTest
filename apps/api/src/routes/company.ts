import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

export const companyRoutes = new Hono();

companyRoutes.use('*', requireAuth);

const companySchema = z.object({
  name: z.string().min(1).max(100),
  industry: z.string().min(1).max(50),
  description: z.string().max(500).optional(),
  website: z.string().max(200).optional().default(''),
});

const productSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  keywords: z.array(z.string()).optional(),
});

// GET /company
companyRoutes.get('/', async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: true, data: null });
  }
  const company = await prisma.company.findUnique({
    where: { id: user.companyId },
    include: { products: true },
  });
  return c.json({ success: true, data: company });
});

// POST /company
companyRoutes.post('/', requireRole('OWNER', 'OPERATOR'), zValidator('json', companySchema), async (c) => {
  const user = c.get('user');
  const body = c.req.valid('json');

  if (user.companyId) {
    const company = await prisma.company.update({
      where: { id: user.companyId },
      data: body,
    });
    return c.json({ success: true, data: company });
  }

  const company = await prisma.company.create({ data: body });
  await prisma.user.update({
    where: { id: user.userId },
    data: { companyId: company.id },
  });

  return c.json({ success: true, data: company }, 201);
});

// PATCH /company — 更新部分字段
companyRoutes.patch('/', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }
  const body = await c.req.json();
  const allowed: Record<string, boolean> = { name: true, industry: true, description: true, website: true };
  const updateData: Record<string, string> = {};
  for (const [k, v] of Object.entries(body)) {
    if (allowed[k] && typeof v === 'string') updateData[k] = v;
  }
  if (Object.keys(updateData).length === 0) {
    return c.json({ success: false, error: { code: '1001', message: '无有效字段' } }, 400);
  }
  const company = await prisma.company.update({
    where: { id: user.companyId },
    data: updateData,
  });
  return c.json({ success: true, data: company });
});

// GET /company/products
companyRoutes.get('/products', async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }
  const products = await prisma.product.findMany({
    where: { companyId: user.companyId },
    orderBy: { createdAt: 'desc' },
  });
  return c.json({ success: true, data: products });
});

// POST /company/products
companyRoutes.post('/products', requireRole('OWNER', 'OPERATOR'), zValidator('json', productSchema), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }
  const body = c.req.valid('json');
  const product = await prisma.product.create({
    data: {
      companyId: user.companyId,
      name: body.name,
      description: body.description,
      keywords: body.keywords ?? [],
    },
  });
  return c.json({ success: true, data: product }, 201);
});

// PATCH /company/products/:id
companyRoutes.patch('/products/:id', requireRole('OWNER', 'OPERATOR'), zValidator('json', productSchema.partial()), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const product = await prisma.product.findFirst({
    where: { id, companyId: user.companyId },
  });
  if (!product) {
    return c.json({ success: false, error: { code: '1002', message: '产品不存在' } }, 404);
  }

  const updated = await prisma.product.update({
    where: { id },
    data: c.req.valid('json'),
  });
  return c.json({ success: true, data: updated });
});

// DELETE /company/products/:id
companyRoutes.delete('/products/:id', requireRole('OWNER'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }

  const product = await prisma.product.findFirst({
    where: { id, companyId: user.companyId },
  });
  if (!product) {
    return c.json({ success: false, error: { code: '1002', message: '产品不存在' } }, 404);
  }

  await prisma.$transaction(async (tx) => {
    const topics = await tx.topic.findMany({ where: { productId: id }, select: { id: true } });
    const topicIds = topics.map((t) => t.id);

    if (topicIds.length > 0) {
      const contents = await tx.content.findMany({ where: { topicId: { in: topicIds } }, select: { id: true } });
      const contentIds = contents.map((c) => c.id);

      if (contentIds.length > 0) {
        const publications = await tx.publication.findMany({ where: { contentId: { in: contentIds } }, select: { id: true } });
        const publicationIds = publications.map((p) => p.id);
        if (publicationIds.length > 0) {
          await tx.citation.deleteMany({ where: { publicationId: { in: publicationIds } } });
        }
        await tx.publication.deleteMany({ where: { contentId: { in: contentIds } } });
        await tx.contentVersion.deleteMany({ where: { contentId: { in: contentIds } } });
        await tx.qualityReport.deleteMany({ where: { contentId: { in: contentIds } } });
        await tx.content.deleteMany({ where: { id: { in: contentIds } } });
      }

      await tx.topic.deleteMany({ where: { productId: id } });
    }

    await tx.keywordTree.deleteMany({ where: { productId: id } });
    await tx.product.delete({ where: { id } });
  });
  return c.json({ success: true, data: { message: '已删除' } });
});

// ==================== 文章配置 ====================

const articleConfigSchema = z.object({
  persona: z.string().max(200).optional(),
  tone: z.enum(['professional', 'popular', 'friendly']).optional(),
  wordCount: z.enum(['short', 'medium', 'long']).optional(),
  audience: z.enum(['decision_maker', 'technical', 'consumer', 'practitioner', 'general']).optional(),
  contentFocus: z.enum(['practical', 'data', 'case', 'balanced']).optional(),
  forbiddenWords: z.array(z.string().max(50)).max(30).optional(),
  requiredWords: z.array(z.string().max(50)).max(30).optional(),
  extraInstructions: z.string().max(500).optional(),
});

// GET /company/article-config
companyRoutes.get('/article-config', async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }
  const company = await prisma.company.findUnique({ where: { id: user.companyId }, select: { articleConfig: true } });
  return c.json({ success: true, data: company?.articleConfig || {} });
});

// PUT /company/article-config
companyRoutes.put('/article-config', requireRole('OWNER', 'OPERATOR'), zValidator('json', articleConfigSchema), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }
  const config = c.req.valid('json');
  await prisma.company.update({ where: { id: user.companyId }, data: { articleConfig: config } });
  return c.json({ success: true, data: config });
});

// ==================== 自动发布配置 ====================

const autoPublishConfigSchema = z.object({
  enabled: z.boolean(),
  platforms: z.array(z.string().min(1)).default([]),
  qualityCheck: z.boolean().default(true),
  minQualityScore: z.number().min(0).max(100).default(60),
});

// GET /company/auto-publish-config
companyRoutes.get('/auto-publish-config', async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }
  const company = await prisma.company.findUnique({ where: { id: user.companyId }, select: { autoPublishConfig: true } });
  return c.json({ success: true, data: company?.autoPublishConfig || { enabled: false, platforms: [], qualityCheck: true, minQualityScore: 60 } });
});

// PUT /company/auto-publish-config
companyRoutes.put('/auto-publish-config', requireRole('OWNER', 'OPERATOR'), zValidator('json', autoPublishConfigSchema), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '未配置企业信息' } }, 400);
  }
  const config = c.req.valid('json');
  await prisma.company.update({ where: { id: user.companyId }, data: { autoPublishConfig: config } });
  return c.json({ success: true, data: config });
});

