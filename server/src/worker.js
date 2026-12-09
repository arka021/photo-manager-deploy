import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import sharp from 'sharp';
import path from 'node:path';
import { pool } from './db.js';
import { config } from './config.js';
import { dirs, ensureDirs } from './storage.js';
import { bumpVersion } from './cache.js';

// Limit sharp's threads so several 60 MB decodes don't exhaust RAM
sharp.concurrency(1);

// Workers need their own connection because BullMQ uses blocking commands
const connection = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });

await ensureDirs();

const worker = new Worker(
  'photo-processing',
  async (job) => {
    const { photoId, clientId } = job.data;

    const { rows: [p] } = await pool.query(
      'SELECT original_file FROM photos WHERE id = $1',
      [photoId]
    );
    if (!p) return; // deleted while queued

    const src = path.join(dirs.originals, p.original_file);
    const file = `${photoId}.jpg`;

    // .rotate() applies EXIF orientation so phone photos display upright
    const img = sharp(src, { failOn: 'none' }).rotate();

    await img.clone()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(path.join(dirs.previews, file));

    await img.clone()
      .resize({ width: 400, height: 400, fit: 'cover' })
      .jpeg({ quality: 75 })
      .toFile(path.join(dirs.thumbs, file));

    await pool.query(
      `UPDATE photos SET status = 'ready', preview_file = $2, thumb_file = $2 WHERE id = $1`,
      [photoId, file]
    );
    await bumpVersion(clientId);
  },
  { connection, concurrency: 2 }
);

worker.on('failed', async (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
  if (job && job.attemptsMade >= job.opts.attempts) {
    await pool.query(`UPDATE photos SET status = 'failed' WHERE id = $1`, [job.data.photoId]);
    await bumpVersion(job.data.clientId);
  }
});

console.log('Worker started');
