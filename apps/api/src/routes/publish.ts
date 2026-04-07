import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { randomBytes } from 'crypto';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { requireQuota } from '../middleware/quota-guard';
import { recordUsage } from '../lib/quota';
import { schedule72hMonitor } from '../services/publication-monitor-scheduler';

export const publishRoutes = new Hono();

publishRoutes.use('*', requireAuth);

const publishSchema = z.object({
  contentId: z.string().uuid(),
  platform: z.string().min(1),
  accountId: z.string().uuid().optional(),
});

// POST /publish — 创建发布任务，状态设为 PENDING_EXTENSION 等待插件
publishRoutes.post('/', requireRole('OWNER', 'OPERATOR'), requireQuota('PUBLISH'), zValidator('json', publishSchema), async (c) => {
  const user = c.get('user');
  const { contentId, platform, accountId } = c.req.valid('json');

  const content = await prisma.content.findFirst({
    where: { id: contentId },
    include: { topic: { select: { product: { select: { companyId: true } } } } },
  });
  if (!content || (user.role !== 'SUPER_ADMIN' && content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '内容不存在' } }, 404);
  }

  const resolvedCompanyId = user.companyId || content.topic.product.companyId;

  if (accountId) {
    const account = await prisma.platformAccount.findFirst({
      where: { id: accountId, companyId: resolvedCompanyId, platform },
    });
    if (!account) {
      return c.json({ success: false, error: { code: '3006', message: '发布账号无效' } }, 400);
    }
    if (account.status !== 'CONNECTED') {
      return c.json({ success: false, error: { code: '3006', message: '账号未登录或已过期，请通过插件重新登录' } }, 400);
    }
  }

  const idempotentKey = `${contentId}_${platform}_${accountId || 'default'}_${randomBytes(4).toString('hex')}`;

  const publication = await prisma.publication.create({
    data: {
      contentId,
      platform,
      accountId,
      status: 'PENDING_EXTENSION',
      idempotentKey,
    },
  });

  const ownerId = user.parentId || user.userId;
  await recordUsage(ownerId, user.planType, 'PUBLISH');

  return c.json({
    success: true,
    data: {
      id: publication.id,
      status: 'pending_extension',
      message: '发布任务已创建，等待浏览器插件执行',
    },
  }, 202);
});

// GET /publish — 发布记录列表
publishRoutes.get('/', async (c) => {
  const user = c.get('user');
  const companyWhere = user.role === 'SUPER_ADMIN' ? {} : { content: { topic: { product: { companyId: user.companyId || undefined } } } };
  const filtered = await prisma.publication.findMany({
    where: companyWhere,
    orderBy: { createdAt: 'desc' },
    include: {
      content: {
        select: {
          title: true,
          content: true,
          contentHtml: true,
          topic: { select: { product: { select: { companyId: true, name: true } } } },
        },
      },
      account: { select: { displayName: true, platform: true, status: true } },
    },
  });

  return c.json({
    success: true,
    data: filtered.map(({ content, account, ...p }) => ({
      ...p,
      contentTitle: content.title,
      contentBody: content.content,
      contentHtml: content.contentHtml,
      productName: content.topic.product.name,
      accountName: account?.displayName,
      accountStatus: account?.status,
    })),
  });
});

// GET /publish/:id — 发布详情
publishRoutes.get('/:id', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const pub = await prisma.publication.findFirst({
    where: { id },
    include: {
      content: { select: { title: true, topic: { select: { product: { select: { companyId: true } } } } } },
      account: { select: { displayName: true, platform: true, status: true } },
      indexingResults: true,
      citations: true,
    },
  });
  if (!pub || (user.role !== 'SUPER_ADMIN' && pub.content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '发布记录不存在' } }, 404);
  }

  return c.json({ success: true, data: pub });
});

// POST /publish/:id/ack — 前端确认开始发布（PENDING_EXTENSION → PUBLISHING）
publishRoutes.post('/:id/ack', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const pub = await prisma.publication.findFirst({
    where: { id, status: { in: ['PENDING_EXTENSION', 'QUEUED'] } },
    include: { content: { select: { topic: { select: { product: { select: { companyId: true } } } } } } },
  });
  if (!pub || (user.role !== 'SUPER_ADMIN' && pub.content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '任务不存在或已被处理' } }, 404);
  }

  await prisma.publication.update({
    where: { id },
    data: { status: 'PUBLISHING' },
  });

  return c.json({ success: true, data: { id, status: 'PUBLISHING' } });
});

// POST /publish/:id/confirm — 用户确认已发布成功
const confirmSchema = z.object({
  url: z.string().optional(),
});

publishRoutes.post('/:id/confirm', requireRole('OWNER', 'OPERATOR'), zValidator('json', confirmSchema), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const { url } = c.req.valid('json');

  const pub = await prisma.publication.findFirst({
    where: { id, status: { in: ['PUBLISHING', 'PENDING_EXTENSION', 'QUEUED'] } },
    include: { content: { select: { id: true, topic: { select: { product: { select: { companyId: true } } } } } } },
  });
  if (!pub || (user.role !== 'SUPER_ADMIN' && pub.content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '任务不存在或不可确认' } }, 404);
  }

  await prisma.publication.update({
    where: { id },
    data: { status: 'SUCCESS', url: url || null, publishedAt: new Date(), errorMsg: null },
  });

  await prisma.content.update({
    where: { id: pub.content.id },
    data: { status: 'PUBLISHED' },
  });

  // 登记 72h 后监测任务（非阻塞）
  schedule72hMonitor(id, user.userId).catch(() => {});

  return c.json({ success: true, data: { id, status: 'SUCCESS' } });
});

// POST /publish/:id/url — 补填/修改已发布文章链接
const updateUrlSchema = z.object({
  url: z.string().url(),
});

publishRoutes.post('/:id/url', requireRole('OWNER', 'OPERATOR'), zValidator('json', updateUrlSchema), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const { url } = c.req.valid('json');

  const pub = await prisma.publication.findFirst({
    where: { id, status: 'SUCCESS' },
    include: { content: { select: { topic: { select: { product: { select: { companyId: true } } } } } } },
  });
  if (!pub || (user.role !== 'SUPER_ADMIN' && pub.content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '记录不存在' } }, 404);
  }

  await prisma.publication.update({ where: { id }, data: { url } });
  return c.json({ success: true, data: { id, url } });
});

// POST /publish/:id/retry — 手动重试失败的发布
publishRoutes.post('/:id/retry', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const pub = await prisma.publication.findFirst({
    where: { id, status: 'FAILED' },
    include: { content: { select: { topic: { select: { product: { select: { companyId: true } } } } } } },
  });
  if (!pub || (user.role !== 'SUPER_ADMIN' && pub.content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '发布记录不存在或不可重试' } }, 404);
  }

  await prisma.publication.update({
    where: { id },
    data: { status: 'PENDING_EXTENSION', retryCount: { increment: 1 }, errorMsg: null },
  });

  return c.json({ success: true, data: { id, status: 'pending_extension', message: '已重新排队等待插件执行' } });
});

// POST /publish/:id/cancel — 取消排队中的发布
publishRoutes.post('/:id/cancel', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const pub = await prisma.publication.findFirst({
    where: { id, status: { in: ['QUEUED', 'PENDING_EXTENSION', 'PUBLISHING'] } },
    include: { content: { select: { topic: { select: { product: { select: { companyId: true } } } } } } },
  });
  if (!pub || (user.role !== 'SUPER_ADMIN' && pub.content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '任务不存在或不可取消' } }, 404);
  }

  await prisma.publication.update({
    where: { id },
    data: { status: 'FAILED', errorMsg: '用户手动取消' },
  });

  return c.json({ success: true, data: { id, status: 'failed' } });
});

// DELETE /publish/:id — 删除发布记录（任意状态均可）
publishRoutes.delete('/:id', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const pub = await prisma.publication.findFirst({
    where: { id },
    include: { content: { select: { topic: { select: { product: { select: { companyId: true } } } } } } },
  });
  if (!pub || (user.role !== 'SUPER_ADMIN' && pub.content.topic.product.companyId !== user.companyId)) {
    return c.json({ success: false, error: { code: '1002', message: '记录不存在' } }, 404);
  }

  await prisma.$transaction(async (tx) => {
    await tx.citation.deleteMany({ where: { publicationId: id } });
    await tx.indexingResult.deleteMany({ where: { publicationId: id } });
    await tx.publication.delete({ where: { id } });
  });
  return c.json({ success: true, data: { id } });
});
