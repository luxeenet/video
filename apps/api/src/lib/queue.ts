import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

export interface VideoJobQueue {
  enqueueVideoProcessing(data: { videoId: string; originalStorageKey: string }): Promise<void>;
  ping(): Promise<boolean>;
  close(): Promise<void>;
}

export function createBullMqQueue(redisUrl: string): VideoJobQueue {
  const connection = new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    lazyConnect: true,
  });

  const queue = new Queue('video-processing', { connection });

  return {
    async enqueueVideoProcessing(data) {
      await queue.add('transcode-hls', data, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      });
    },
    async ping() {
      try {
        const res = await connection.ping();
        return res === 'PONG';
      } catch {
        return false;
      }
    },
    async close() {
      await queue.close();
      await connection.quit();
    },
  };
}

