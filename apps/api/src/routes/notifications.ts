import { Hono } from 'hono';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

export const notificationRoutes = new Hono();

notificationRoutes.use('*', requireAuth);

// GET /notifications — 获取站内通知（未读优先）
notificationRoutes.get('/', async (c) => {
  const user = c.get('user');
  const userId = user.parentId || user.userId;
  const onlyUnread = c.req.query('unread') === 'true';

  const where: any = { userId };
  if (onlyUnread) where.read = false;

  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [{ read: 'asc' }, { createdAt: 'desc' }],
      take: 50,
    }),
    prisma.notification.count({ where: { userId, read: false } }),
  ]);

  return c.json({ success: true, data: { items: notifications, unreadCount } });
});

// POST /notifications/read-all — 全部标记已读
notificationRoutes.post('/read-all', async (c) => {
  const user = c.get('user');
  const userId = user.parentId || user.userId;

  await prisma.notification.updateMany({
    where: { userId, read: false },
    data: { read: true },
  });

  return c.json({ success: true, data: { message: '已全部标记已读' } });
});

// PATCH /notifications/:id/read — 单条标记已读
notificationRoutes.patch('/:id/read', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const userId = user.parentId || user.userId;

  await prisma.notification.updateMany({
    where: { id, userId },
    data: { read: true },
  });

  return c.json({ success: true });
});
