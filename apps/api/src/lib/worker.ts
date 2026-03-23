import { Worker, Job } from 'bullmq';
import { getRedisConnection } from './redis';
import { JOB_QUEUE_NAME, type QueueJobData } from './queue';
import { prisma } from './prisma';

import { generateTopics } from '../services/topic-generator';
import { generateContent, regenerateContent } from '../services/content-generator';
import { distillKeywords } from '../services/keyword-distiller';
import { verifyIndexing } from '../services/indexing-verifier';
import { tryAutoPublish } from '../services/auto-publisher';

let worker: Worker | null = null;

async function processJob(bullJob: Job<QueueJobData>): Promise<void> {
  const { taskType, jobId, userId, payload } = bullJob.data;
  console.log(`[Worker] Processing ${taskType} (jobId=${jobId})`);

  switch (taskType) {
    case 'topic_generate':
      await generateTopics(
        payload.productId,
        payload.count,
        jobId,
        userId,
        payload.keywords,
        payload.provider,
      );
      break;

    case 'content_generate': {
      await generateContent(payload.topicId, jobId, userId, payload.opts || (payload.provider ? { provider: payload.provider } : undefined));
      const genJob = await prisma.job.findUnique({ where: { id: jobId } });
      if (genJob?.status === 'COMPLETED' && genJob.result) {
        const contentId = (genJob.result as any).contentId;
        if (contentId) {
          await tryAutoPublish(contentId, userId);
        }
      }
      break;
    }

    case 'content_regenerate': {
      await regenerateContent(payload.contentId, jobId, userId, {
        angle: payload.angle,
        provider: payload.provider,
      });
      const regenJob = await prisma.job.findUnique({ where: { id: jobId } });
      if (regenJob?.status === 'COMPLETED' && regenJob.result) {
        const contentId = (regenJob.result as any).contentId;
        if (contentId) {
          await tryAutoPublish(contentId, userId);
        }
      }
      break;
    }

    case 'keyword_distill':
      await distillKeywords(
        payload.productId,
        jobId,
        payload.seedKeywords || [],
        payload.region || '',
        payload.mode || 'focused',
        userId,
        payload.provider,
      );
      break;

    case 'indexing_verify':
      await verifyIndexing(payload.publicationId, jobId, payload.models);
      break;

    default:
      throw new Error(`Unknown task type: ${taskType}`);
  }
}

export function startWorker(): Worker {
  if (worker) return worker;

  worker = new Worker<QueueJobData>(JOB_QUEUE_NAME, processJob, {
    connection: getRedisConnection(),
    concurrency: 3,
  });

  worker.on('completed', (job) => {
    console.log(`[Worker] Completed: ${job.data.taskType} (jobId=${job.data.jobId})`);
  });

  worker.on('failed', (job, err) => {
    if (job) {
      console.error(`[Worker] Failed: ${job.data.taskType} (jobId=${job.data.jobId}): ${err.message}`);
      prisma.job.update({
        where: { id: job.data.jobId },
        data: { status: 'FAILED', error: err.message },
      }).catch(() => {});
    }
  });

  console.log('[Worker] Job worker started');
  return worker;
}
