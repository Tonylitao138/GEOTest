import { describe, it, expect } from 'vitest';
import type { QueueJobData, JobTaskType } from './queue';

describe('queue types', () => {
  it('should accept valid job task types', () => {
    const validTypes: JobTaskType[] = [
      'topic_generate',
      'content_generate',
      'content_regenerate',
      'keyword_distill',
      'indexing_verify',
    ];

    for (const type of validTypes) {
      const data: QueueJobData = {
        taskType: type,
        jobId: 'test-job-id',
        userId: 'test-user-id',
        payload: {},
      };
      expect(data.taskType).toBe(type);
    }
  });
});
