import IORedis from 'ioredis';
import { config } from './config.js';

// maxRetriesPerRequest: null is required when the connection is used by BullMQ
export const redis = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });
