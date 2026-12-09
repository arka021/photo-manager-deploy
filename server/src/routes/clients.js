import { Router } from 'express';
import { pool } from '../db.js';

const router = Router();

router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, name, created_at FROM clients ORDER BY created_at DESC'
  );
  res.json(rows);
});

router.post('/', async (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'name is required' });
  const { rows } = await pool.query(
    'INSERT INTO clients (name) VALUES ($1) RETURNING id, name, created_at',
    [name]
  );
  res.status(201).json(rows[0]);
});

router.get('/:clientId/events', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, name FROM events WHERE client_id = $1 ORDER BY name',
    [req.params.clientId]
  );
  res.json(rows);
});

router.post('/:clientId/events', async (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'name is required' });
  const { rows } = await pool.query(
    `INSERT INTO events (client_id, name) VALUES ($1, $2)
     ON CONFLICT (client_id, name) DO NOTHING
     RETURNING id, name`,
    [req.params.clientId, name]
  );
  if (!rows[0]) return res.status(409).json({ error: 'event already exists' });
  res.status(201).json(rows[0]);
});

export default router;
