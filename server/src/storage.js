import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

export const dirs = {
  originals: path.join(config.storageDir, 'originals'),
  previews: path.join(config.storageDir, 'previews'),
  thumbs: path.join(config.storageDir, 'thumbs'),
  tmp: path.join(config.storageDir, 'tmp'),
};

export async function ensureDirs() {
  await Promise.all(Object.values(dirs).map((d) => fs.mkdir(d, { recursive: true })));
}
