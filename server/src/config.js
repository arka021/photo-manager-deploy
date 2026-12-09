export const config = {
  port: Number(process.env.PORT) || 4000,
  databaseUrl: process.env.DATABASE_URL,
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  storageDir: process.env.STORAGE_DIR || './storage',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
};
