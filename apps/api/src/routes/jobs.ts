import { Hono } from 'hono';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

export const jobRoutes = new Hono();

jobRoutes.use('*', requireAuth);

// GET /jobs/:id
jobRoutes.get('/:id', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const job = await prisma.job.findFirst({
    where: { id, userId: user.userId },
  });
  if (!job) {
    return c.json({ success: false, error: { code: '1002', message: '任务不存在' } }, 404);
  }

  return c.json({
    success: true,
    data: {
      id: job.id,
      type: job.type,
      status: job.status.toLowerCase(),
      progress: job.progress,
      result: job.result,
      error: job.error,
      createdAt: job.createdAt,
      completedAt: job.completedAt,
    },
  });
});
