import { WebSocketServer } from 'ws';
import { db } from './db.js';
import { redis, sub } from './redis.js';

const rooms = new Map();
const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));

// Viewers may be on another instance when Redis is on
export const hasViewers = async matchId =>
  rooms.get(matchId)?.size > 0 || Boolean(redis && await redis.exists(`viewers:${matchId}`));
const markViewers = matchId => redis?.set(`viewers:${matchId}`, '1', { EX: 40 }).catch(e => console.error(e.message));

export function publish(matchId, msg) {
  if (redis) redis.publish('feed', JSON.stringify({ matchId, msg })).catch(e => console.error(e.message));
  else deliver(matchId, msg);
}
sub?.subscribe('feed', s => {
  const { matchId, msg } = JSON.parse(s);
  deliver(matchId, msg);
});

function deliver(matchId, msg) {
  for (const ws of rooms.get(matchId) ?? []) {
    if (ws.pending) ws.pending.push(msg); // still catching up
    else send(ws, msg);
  }
}

export function attachHub(server, toMessage) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', async (ws, req) => {
    const q = new URL(req.url, 'http://x').searchParams;
    const matchId = q.get('matchId');
    const since = q.has('since') ? Number(q.get('since')) : null;
    ws.alive = true;
    ws.on('pong', () => (ws.alive = true));
    ws.on('error', console.error);
    if (!matchId || (since !== null && !Number.isInteger(since))) return ws.close(1008, 'Bad query');

    // Join before querying so no ball can slip between history and live
    ws.pending = [];
    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    rooms.get(matchId).add(ws);
    markViewers(matchId);
    ws.on('close', () => rooms.get(matchId)?.delete(ws));
    try {
      const missed = since === null ? [] : await db.ball.findMany({
        where: { matchId, seq: { gt: since } }, orderBy: { seq: 'asc' },
      });
      missed.forEach(b => send(ws, toMessage(b)));
      const sent = missed.at(-1)?.seq ?? since ?? 0;
      ws.pending.filter(m => m.type !== 'ball' || m.seq > sent).forEach(m => send(ws, m));
      ws.pending = null;
    } catch (e) {
      console.error(e);
      ws.close(1011);
    }
  });
  setInterval(() => rooms.forEach((set, id) => set.size && markViewers(id)), 30000);
  setInterval(() => wss.clients.forEach(ws => {
    if (!ws.alive) return ws.terminate();
    ws.alive = false;
    ws.ping();
  }), 30000);
}
