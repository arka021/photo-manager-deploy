import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import { pool } from './db.js';
import { redis } from './redis.js';
import { ensureDirs } from './storage.js';
import clientsRouter from './routes/clients.js';
import photosRouter, { photoFileRouter } from './routes/photos.js';

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json());

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    await redis.ping();
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});

app.use('/api/clients', clientsRouter);
app.use('/api/clients', photosRouter);
app.use('/api/photos', photoFileRouter);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

await ensureDirs();
app.listen(config.port, () => console.log(`API listening on :${config.port}`));
