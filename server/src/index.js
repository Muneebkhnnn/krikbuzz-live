import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { db, ensureDemo } from './db.js';
import { auth, requireRole } from './auth.js';
import { pushRoutes } from './push.js';
import { gameRoutes } from './routes.js';
import { attachHub } from './hub.js';
import { simulate, startSimulator, toMessage } from './simulator.js';

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required');

import { reads } from './insights.js';
const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? '*' }), express.json({ limit: '10kb' }));
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', auth);

app.get('/api/matches', async (req, res) => {
  const matches = await db.match.findMany({
    include: { balls: { orderBy: { seq: 'desc' }, take: 1 } },
  });
  res.json({ matches: matches.map(({ id, title, balls: [b] }) => ({
    id, title, lastSeq: b?.seq ?? 0, game: b?.game ?? 1,
    innings: b?.innings ?? 1, score: b?.score ?? null,
  })) });
});

app.param('id', async (req, res, next, id) => {
  if (!(await db.match.findUnique({ where: { id } }))) return res.status(404).json({ error: 'Match not found' });
  next();
});

app.get('/api/matches/:id/balls', async (req, res) => {
  reads.set(req.params.id, Date.now());
  const since = Number(req.query.since ?? 0);
  if (!Number.isInteger(since) || since < 0) return res.status(400).json({ error: 'Bad since' });
  const balls = await db.ball.findMany({
    where: { matchId: req.params.id, seq: { gt: since } }, orderBy: { seq: 'asc' },
  });
  res.json({ balls: balls.map(toMessage) });
});

app.post('/api/matches/:id/simulate', requireRole('admin'), async (req, res) => {
  res.json({ ball: toMessage(await simulate(req.params.id)) });
});

gameRoutes(app);
pushRoutes(app);

app.use((err, req, res, next) => {
  if (!err.status) console.error(err);
  res.status(err.status ?? 500).json({ error: err.status ? 'Bad request' : 'Server error' });
});

await ensureDemo();
const server = http.createServer(app);
attachHub(server, toMessage);
server.listen(process.env.PORT || 4000, () => {
  console.log('API and WebSocket ready');
  if (process.env.SIMULATOR !== 'off') startSimulator(); // on for one instance only
});
