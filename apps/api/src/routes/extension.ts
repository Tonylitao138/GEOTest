import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { randomBytes } from 'crypto';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { requireExtensionAuth } from '../middleware/extension-auth';
import { schedule72hMonitor } from '../services/publication-monitor-scheduler';

export const extensionRoutes = new Hono();

// ===================== 网页端接口（JWT 认证）=====================

const webRoutes = new Hono();
webRoutes.use('*', requireAuth);

// 生成/获取插件配对 Token
webRoutes.post('/token', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '请先配置企业信息' } }, 400);
  }

  const existing = await prisma.extensionToken.findUnique({ where: { userId: user.userId } });
  if (existing) {
    return c.json({ success: true, data: { token: existing.token, createdAt: existing.createdAt } });
  }

  const token = randomBytes(32).toString('hex');
  const record = await prisma.extensionToken.create({
    data: { userId: user.userId, companyId: user.companyId, token },
  });

  return c.json({ success: true, data: { token: record.token, createdAt: record.createdAt } }, 201);
});

// 重置插件 Token
webRoutes.post('/token/reset', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '请先配置企业信息' } }, 400);
  }

  const token = randomBytes(32).toString('hex');
  await prisma.extensionToken.upsert({
    where: { userId: user.userId },
    update: { token, companyId: user.companyId },
    create: { userId: user.userId, companyId: user.companyId, token },
  });

  return c.json({ success: true, data: { token } });
});

// 查看插件连接状态
webRoutes.get('/status', async (c) => {
  const user = c.get('user');
  const record = await prisma.extensionToken.findUnique({ where: { userId: user.userId } });
  if (!record) {
    return c.json({ success: true, data: { connected: false } });
  }

  const isOnline = record.lastSeen && (Date.now() - record.lastSeen.getTime() < 60_000);
  return c.json({
    success: true,
    data: {
      connected: true,
      online: !!isOnline,
      lastSeen: record.lastSeen,
      userAgent: record.userAgent,
    },
  });
});

// 平台账号 CRUD（网页端管理）
webRoutes.get('/accounts', async (c) => {
  const user = c.get('user');
  if (!user.companyId) return c.json({ success: true, data: [] });

  const accounts = await prisma.platformAccount.findMany({
    where: { companyId: user.companyId },
    orderBy: { createdAt: 'desc' },
  });
  return c.json({ success: true, data: accounts });
});

const addAccountSchema = z.object({
  platform: z.string().min(1),
  displayName: z.string().min(1),
});

webRoutes.post('/accounts', requireRole('OWNER', 'OPERATOR'), zValidator('json', addAccountSchema), async (c) => {
  const user = c.get('user');
  if (!user.companyId) {
    return c.json({ success: false, error: { code: '3001', message: '请先配置企业信息' } }, 400);
  }

  const { platform, displayName } = c.req.valid('json');

  const existing = await prisma.platformAccount.findUnique({
    where: { companyId_platform_displayName: { companyId: user.companyId, platform, displayName } },
  });
  if (existing) {
    return c.json({ success: false, error: { code: '1001', message: '该平台账号已存在' } }, 409);
  }

  const account = await prisma.platformAccount.create({
    data: { companyId: user.companyId, platform, displayName },
  });
  return c.json({ success: true, data: account }, 201);
});

webRoutes.delete('/accounts/:id', requireRole('OWNER', 'OPERATOR'), async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const account = await prisma.platformAccount.findFirst({ where: { id, companyId: user.companyId! } });
  if (!account) {
    return c.json({ success: false, error: { code: '1002', message: '账号不存在' } }, 404);
  }

  await prisma.platformAccount.delete({ where: { id } });
  return c.json({ success: true, data: { id } });
});

// ===================== 插件端接口（Extension Token 认证）=====================

const pluginRoutes = new Hono();
pluginRoutes.use('*', requireExtensionAuth);

// 插件心跳 + 获取待执行任务
pluginRoutes.get('/heartbeat', async (c) => {
  const ext = c.get('extension');

  const companyFilter = ext.role === 'SUPER_ADMIN' ? {} : { content: { topic: { product: { companyId: ext.companyId } } } };
  const pendingTasks = await prisma.publication.findMany({
    where: {
      status: 'PENDING_EXTENSION',
      ...companyFilter,
    },
    include: {
      content: { select: { title: true, content: true, contentHtml: true } },
      account: { select: { platform: true, displayName: true } },
    },
    orderBy: { createdAt: 'asc' },
    take: 5,
  });

  return c.json({
    success: true,
    data: {
      tasks: pendingTasks.map((t) => ({
        publicationId: t.id,
        platform: t.platform,
        accountDisplayName: t.account?.displayName,
        title: t.content.title,
        content: t.content.content,
        contentHtml: t.content.contentHtml,
      })),
    },
  });
});

// 插件按平台查询关联账号（用于 content script 自动回报状态）
pluginRoutes.get('/accounts-by-platform', async (c) => {
  const ext = c.get('extension');
  const platform = c.req.query('platform');
  if (!platform) {
    return c.json({ success: false, error: { code: '1001', message: '缺少 platform 参数' } }, 400);
  }

  const acctWhere = ext.role === 'SUPER_ADMIN' ? { platform } : { companyId: ext.companyId, platform };
  const accounts = await prisma.platformAccount.findMany({
    where: acctWhere,
    select: { id: true, platform: true, displayName: true, status: true },
  });

  return c.json({ success: true, data: accounts });
});

// 插件回报账号登录状态
const reportAccountSchema = z.object({
  accountId: z.string().uuid(),
  status: z.enum(['CONNECTED', 'EXPIRED', 'BANNED']),
  username: z.string().optional(),
  avatarUrl: z.string().optional(),
  profileUrl: z.string().optional(),
});

pluginRoutes.post('/account-status', zValidator('json', reportAccountSchema), async (c) => {
  const ext = c.get('extension');
  const body = c.req.valid('json');

  const acctStatusWhere = ext.role === 'SUPER_ADMIN' ? { id: body.accountId } : { id: body.accountId, companyId: ext.companyId };
  const account = await prisma.platformAccount.findFirst({
    where: acctStatusWhere,
  });
  if (!account) {
    return c.json({ success: false, error: { code: '1002', message: '账号不存在' } }, 404);
  }

  await prisma.platformAccount.update({
    where: { id: body.accountId },
    data: {
      status: body.status,
      username: body.username ?? account.username,
      avatarUrl: body.avatarUrl ?? account.avatarUrl,
      profileUrl: body.profileUrl ?? account.profileUrl,
      lastUsedAt: new Date(),
    },
  });

  return c.json({ success: true, data: { id: body.accountId, status: body.status } });
});

// 插件回报发布结果
const publishResultSchema = z.object({
  publicationId: z.string().uuid(),
  success: z.boolean(),
  url: z.string().optional(),
  errorMsg: z.string().optional(),
});

pluginRoutes.post('/publish-result', zValidator('json', publishResultSchema), async (c) => {
  const ext = c.get('extension');
  const body = c.req.valid('json');

  const pubCompanyFilter = ext.role === 'SUPER_ADMIN' ? {} : { content: { topic: { product: { companyId: ext.companyId } } } };
  const pub = await prisma.publication.findFirst({
    where: {
      id: body.publicationId,
      ...pubCompanyFilter,
    },
  });
  if (!pub) {
    return c.json({ success: false, error: { code: '1002', message: '发布记录不存在' } }, 404);
  }

  if (body.success) {
    await prisma.publication.update({
      where: { id: body.publicationId },
      data: {
        status: 'SUCCESS',
        url: body.url,
        publishedAt: new Date(),
        errorMsg: null,
      },
    });

    await prisma.content.update({
      where: { id: pub.contentId },
      data: { status: 'PUBLISHED' },
    });

    schedule72hMonitor(body.publicationId, ext.userId).catch(() => {});
  } else {
    const canRetry = pub.retryCount < pub.maxRetries;
    await prisma.publication.update({
      where: { id: body.publicationId },
      data: {
        status: canRetry ? 'PENDING_EXTENSION' : 'FAILED',
        errorMsg: body.errorMsg || '发布失败',
        retryCount: { increment: 1 },
      },
    });
  }

  return c.json({ success: true, data: { publicationId: body.publicationId } });
});

// 插件按 ID 获取任务详情（不限状态，用于一键发布获取文章内容）
pluginRoutes.get('/task/:id', async (c) => {
  const ext = c.get('extension');
  const id = c.req.param('id');

  const taskCompanyFilter = ext.role === 'SUPER_ADMIN' ? {} : { content: { topic: { product: { companyId: ext.companyId } } } };
  const pub = await prisma.publication.findFirst({
    where: {
      id,
      ...taskCompanyFilter,
    },
    include: {
      content: { select: { title: true, content: true, contentHtml: true } },
      account: { select: { platform: true, displayName: true } },
    },
  });
  if (!pub) {
    return c.json({ success: false, error: { code: '1002', message: '任务不存在' } }, 404);
  }

  return c.json({
    success: true,
    data: {
      publicationId: pub.id,
      platform: pub.platform,
      status: pub.status,
      title: pub.content.title,
      content: pub.content.content,
      contentHtml: pub.content.contentHtml,
    },
  });
});

// 插件确认领取任务（状态从 PENDING_EXTENSION → PUBLISHING）
const ackTaskSchema = z.object({
  publicationId: z.string().uuid(),
});

pluginRoutes.post('/ack-task', zValidator('json', ackTaskSchema), async (c) => {
  const ext = c.get('extension');
  const { publicationId } = c.req.valid('json');

  const ackCompanyFilter = ext.role === 'SUPER_ADMIN' ? {} : { content: { topic: { product: { companyId: ext.companyId } } } };
  const pub = await prisma.publication.findFirst({
    where: {
      id: publicationId,
      status: { in: ['PENDING_EXTENSION', 'QUEUED'] },
      ...ackCompanyFilter,
    },
  });
  if (!pub) {
    return c.json({ success: false, error: { code: '1002', message: '任务不存在或已被处理' } }, 404);
  }

  await prisma.publication.update({
    where: { id: publicationId },
    data: { status: 'PUBLISHING' },
  });

  return c.json({ success: true, data: { publicationId, status: 'PUBLISHING' } });
});

// 组装路由
extensionRoutes.route('/web', webRoutes);
extensionRoutes.route('/plugin', pluginRoutes);
