import { redis } from './redis.js';

// Listing caches are keyed by a per-client version number.
// Bumping the version invalidates every cached page for that client at once.
export async function getVersion(clientId) {
  return (await redis.get(`ver:client:${clientId}`)) || '0';
}

export async function bumpVersion(clientId) {
  await redis.incr(`ver:client:${clientId}`);
}
