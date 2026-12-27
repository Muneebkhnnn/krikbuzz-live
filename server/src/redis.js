// Optional: with REDIS_URL set, several instances share the feed, lock and rate limit
import { createClient } from 'redis';
const url = process.env.REDIS_URL;
export const redis = url ? createClient({ url }) : null;
export const sub = redis?.duplicate() ?? null;
for (const c of [redis, sub]) {
  c?.on('error', e => console.error(e.message));
  await c?.connect();
}
