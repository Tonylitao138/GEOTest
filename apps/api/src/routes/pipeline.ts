import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { generateContent } from '../services/content-generator';
import { checkQuality } from '../services/quality-checker';
import { checkQuota, recordUsage } from '../lib/quota';

export const pipelineRoutes = new Hono();

pipelineRoutes.use('*', requireAuth);

const runSchema = z.object({
  topicIds: z.array(z.string().uuid()).min(1),
  platform: z.string().min(1),
  accountId: z.string().uuid().optional(),
  autoPublish: z.boolean().default(true),
});

// POST /pipeline/run
pipelineRoutes.post('/run', requireRole('OWNER', 'OPERATOR'), zValidator('json', runSchema), async (c) => {
  const user = c.get('user');
  const body = c.req.valid('json');

  const topics = await prisma.topic.findMany({
    where: { id: { in: body.topicIds } },
    include: { product: { select: { companyId: true } } },
  });
  const invalid = topics.filter((t) => t.product.companyId !== user.companyId);
  if (invalid.length > 0 || topics.length !== body.topicIds.length) {
    return c.json({ success: false, error: { code: '1002', message: '部分选题不存在或无权操作' } }, 403);
  }

  const ownerId = user.parentId || user.userId;
  const quotaResult = await checkQuota(ownerId, user.planType, 'ARTICLE_GENERATE', body.topicIds.length);
  if (!quotaResult.allowed) {
    const msg = quotaResult.limit === 0
      ? '当前套餐不支持此功能'
      : `配额不足，剩余 ${quotaResult.remaining}，需要 ${body.topicIds.length}`;
    return c.json({ success: false, error: { code: '4003', message: msg } }, 403);
  }

  const steps = [
    { step: 'generate', status: 'pending' },
    { step: 'quality_check', status: 'pending' },
    { step: 'publish', status: 'pending' },
  ];

  const pipeline = await prisma.pipeline.create({
    data: {
      userId: user.userId,
      status: 'RUNNING',
      steps,
      topicIds: body.topicIds,
      platform: body.platform,
      accountId: body.accountId,
    },
  });

  // 异步执行流水线
  executePipeline(pipeline.id, body, user.userId).catch((err) => { console.error('[AsyncTask]', err.message); });

  return c.json({
    success: true,
    data: { pipelineId: pipeline.id, status: 'running', steps },
  }, 202);
});

// GET /pipeline/:id
pipelineRoutes.get('/:id', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();

  const pipeline = await prisma.pipeline.findFirst({
    where: { id, userId: user.userId },
  });
  if (!pipeline) {
    return c.json({ success: false, error: { code: '1002', message: '流水线不存在' } }, 404);
  }

  return c.json({ success: true, data: pipeline });
});

async function executePipeline(
  pipelineId: string,
  opts: { topicIds: string[]; platform: string; accountId?: string; autoPublish: boolean },
  userId: string,
) {
  try {
    // Step 1: Generate
    await updateStep(pipelineId, 'generate', 'processing');

    const userInfo = await prisma.user.findUnique({ where: { id: userId }, select: { parentId: true, planType: true } });
    for (const topicId of opts.topicIds) {
      if (userInfo) await recordUsage(userInfo.parentId || userId, userInfo.planType, 'ARTICLE_GENERATE');
      const job = await prisma.job.create({
        data: { type: 'content_generate', userId, input: { topicId }, status: 'PENDING' },
      });
      await generateContent(topicId, job.id, userId);
    }

    await updateStep(pipelineId, 'generate', 'completed');

    // Step 2: Quality Check
    await updateStep(pipelineId, 'quality_check', 'processing');

    const contents = await prisma.content.findMany({
      where: { topicId: { in: opts.topicIds }, status: 'GENERATED' },
    });

    let allPassed = true;
    for (const content of contents) {
      const result = await checkQuality(content.id);
      if (!result.passed) allPassed = false;
    }

    await updateStep(pipelineId, 'quality_check', allPassed ? 'completed' : 'failed');

    if (!allPassed) {
      await prisma.pipeline.update({
        where: { id: pipelineId },
        data: { status: 'PAUSED' },
      });
      return;
    }

    // Step 3: Publish
    if (!opts.autoPublish) {
      await prisma.pipeline.update({
        where: { id: pipelineId },
        data: { status: 'PAUSED' },
      });
      return;
    }

    await updateStep(pipelineId, 'publish', 'processing');

    const checkedContents = await prisma.content.findMany({
      where: { topicId: { in: opts.topicIds }, status: 'CHECKED' },
    });

    for (const content of checkedContents) {
      await prisma.publication.create({
        data: {
          contentId: content.id,
          platform: opts.platform,
          accountId: opts.accountId,
          status: 'PENDING_EXTENSION',
        },
      });
    }

    await updateStep(pipelineId, 'publish', 'completed');

    await prisma.pipeline.update({
      where: { id: pipelineId },
      data: { status: 'COMPLETED' },
    });
  } catch (err: any) {
    console.error(`[Pipeline ${pipelineId}] failed:`, err?.message || err);
    await prisma.pipeline.update({
      where: { id: pipelineId },
      data: { status: 'FAILED' },
    });
  }
}

async function updateStep(pipelineId: string, stepName: string, status: string) {
  const pipeline = await prisma.pipeline.findUniqueOrThrow({ where: { id: pipelineId } });
  const steps = pipeline.steps as any[];
  const updated = steps.map((s) => (s.step === stepName ? { ...s, status } : s));
  await prisma.pipeline.update({
    where: { id: pipelineId },
    data: { steps: updated },
  });
}
