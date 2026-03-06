import { Queue } from 'bullmq';
import { getRedisConnection } from './redis';

export const JOB_QUEUE_NAME = 'geo-jobs';

let queue: Queue | null = null;

export function getJobQueue(): Queue {
  if (!queue) {
    queue = new Queue(JOB_QUEUE_NAME, { connection: getRedisConnection() });
  }
  return queue;
}

export type JobTaskType =
  | 'topic_generate'
  | 'content_generate'
  | 'content_regenerate'
  | 'keyword_distill'
  | 'indexing_verify';

export interface QueueJobData {
  taskType: JobTaskType;
  jobId: string;
  userId: string;
  payload: Record<string, any>;
}

export async function enqueueJob(data: QueueJobData): Promise<string> {
  const q = getJobQueue();
  const bullJob = await q.add(data.taskType, data, {
    attempts: 2,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 500 },
  });
  return bullJob.id!;
}
