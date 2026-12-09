import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pool } from '../db.js';
import { dirs } from '../storage.js';
import { photoQueue } from '../queue.js';
import { getVersion, bumpVersion } from '../cache.js';
import { redis } from '../redis.js';

const EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/tiff': '.tif',
  'image/heic': '.heic',
};

const upload = multer({
  dest: dirs.tmp,
  limits: { fileSize: 200 * 1024 * 1024, files: 50 },
  fileFilter: (req, file, cb) => cb(null, Boolean(EXT[file.mimetype])),
});

const router = Router();
export const photoFileRouter = Router();

// Stream the file so large originals never sit in memory
async function sha256(file) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function discard(files = []) {
  await Promise.all(files.map((f) => fsp.unlink(f.path).catch(() => {})));
}

// POST /api/clients/:clientId/photos  (multipart: files[], eventId?)
router.post('/:clientId/photos', upload.array('files', 50), async (req, res) => {
  const { clientId } = req.params;
  const eventId = Number(req.body.eventId) || null;

  const { rows: [client] } = await pool.query('SELECT id FROM clients WHERE id = $1', [clientId]);
  if (!client) {
    await discard(req.files);
    return res.status(404).json({ error: 'client not found' });
  }

  let accepted = 0;
  let duplicates = 0;

  for (const f of req.files) {
    const digest = await sha256(f.path);
    const id = crypto.randomUUID();
    const originalFile = `${id}${EXT[f.mimetype]}`;

    // Insert first: UNIQUE(client_id, sha256) makes duplicate detection race-safe
    const { rowCount } = await pool.query(
      `INSERT INTO photos (id, client_id, event_id, original_name, sha256, size_bytes, original_file)
       VALUES ($1, $2, (SELECT id FROM events WHERE id = $3 AND client_id = $2), $4, $5, $6, $7)
       ON CONFLICT (client_id, sha256) DO NOTHING`,
      [id, clientId, eventId, f.originalname, digest, f.size, originalFile]
    );

    if (rowCount === 0) {
      await fsp.unlink(f.path).catch(() => {});
      duplicates++;
      continue;
    }

    try {
      await fsp.rename(f.path, path.join(dirs.originals, originalFile));
    } catch (err) {
      await pool.query('DELETE FROM photos WHERE id = $1', [id]);
      throw err;
    }

    await photoQueue.add('process', { photoId: id, clientId }, { jobId: id });
    accepted++;
  }

  await bumpVersion(clientId);
  res.status(202).json({ accepted, duplicates });
});

// GET /api/clients/:clientId/photos?eventId=&page=
router.get('/:clientId/photos', async (req, res) => {
  const { clientId } = req.params;
  const eventId = Number(req.query.eventId) || null;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = 60;

  const ver = await getVersion(clientId);
  const key = `photos:${clientId}:${eventId ?? 'all'}:${page}:v${ver}`;

  const cached = await redis.get(key);
  if (cached) return res.json(JSON.parse(cached));

  const { rows } = await pool.query(
    `SELECT id, original_name, status, event_id, created_at
       FROM photos
      WHERE client_id = $1
        AND ($2::int IS NULL OR event_id = $2)
      ORDER BY created_at DESC
      LIMIT $3 OFFSET $4`,
    [clientId, eventId, limit, (page - 1) * limit]
  );

  const payload = { items: rows, page };
  await redis.set(key, JSON.stringify(payload), 'EX', 60);
  res.json(payload);
});

// GET /api/photos/:id/(thumb|preview|original)
photoFileRouter.get('/:id/:kind(thumb|preview|original)', async (req, res) => {
  const { rows: [p] } = await pool.query(
    'SELECT thumb_file, preview_file, original_file FROM photos WHERE id = $1',
    [req.params.id]
  );
  if (!p) return res.sendStatus(404);

  const map = {
    thumb: [dirs.thumbs, p.thumb_file],
    preview: [dirs.previews, p.preview_file],
    original: [dirs.originals, p.original_file],
  };
  const [dir, file] = map[req.params.kind];
  if (!file) return res.status(409).json({ error: 'not ready yet' });

  res.set('Cache-Control', 'private, max-age=86400');
  res.sendFile(file, { root: dir }, (err) => {
    if (err && !res.headersSent) res.sendStatus(404);
  });
});

// DELETE /api/photos/:id
photoFileRouter.delete('/:id', async (req, res) => {
  const { rows: [p] } = await pool.query(
    'DELETE FROM photos WHERE id = $1 RETURNING client_id, original_file, preview_file, thumb_file',
    [req.params.id]
  );
  if (!p) return res.sendStatus(404);

  const targets = [
    [dirs.originals, p.original_file],
    [dirs.previews, p.preview_file],
    [dirs.thumbs, p.thumb_file],
  ];
  await Promise.all(
    targets
      .filter(([, f]) => f)
      .map(([dir, f]) => fsp.unlink(path.join(dir, f)).catch(() => {}))
  );
  await bumpVersion(p.client_id);
  res.status(204).end();
});

export default router;
