import {
  cancelScheduledJob,
  enqueueOrUpdateScheduledJob,
  runDueScheduledJobs,
} from '../services/schedulerService.ts';

export interface QueueProviderInfo {
  activeDriver: 'sqlite-durable-queue';
  bullMqReady: boolean;
  redisConfigured: boolean;
  requiredEnvVars: string[];
}

export interface ZenvioQueueAdapter {
  getProviderInfo(): QueueProviderInfo;
  enqueueOrReschedule: typeof enqueueOrUpdateScheduledJob;
  cancel: typeof cancelScheduledJob;
  processDue: typeof runDueScheduledJobs;
}

export const queueAdapter: ZenvioQueueAdapter = {
  getProviderInfo(): QueueProviderInfo {
    const redisConfigured = Boolean(process.env.REDIS_URL?.trim());
    return {
      activeDriver: 'sqlite-durable-queue',
      bullMqReady: redisConfigured,
      redisConfigured,
      requiredEnvVars: ['REDIS_URL'],
    };
  },
  enqueueOrReschedule: enqueueOrUpdateScheduledJob,
  cancel: cancelScheduledJob,
  processDue: runDueScheduledJobs,
};
