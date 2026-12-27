import webpush from 'web-push';
import { db } from './db.js';
import { requireRole } from './auth.js';

const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = process.env;
const enabled = Boolean(publicKey && privateKey);
if (enabled) webpush.setVapidDetails('mailto:admin@krikbuzz.test', publicKey, privateKey);

export function pushRoutes(app) {
  app.get('/api/push/key', (req, res) => res.json({ key: enabled ? publicKey : null }));
  app.post('/api/matches/:id/push', requireRole('fan', 'admin'), async (req, res) => {
    const s = req.body?.subscription;
    if (!s?.endpoint?.startsWith('https://') || !s.keys) return res.status(400).json({ error: 'Bad subscription' });
    const data = { matchId: req.params.id, data: s };
    await db.pushSubscription.upsert({ where: { endpoint: s.endpoint }, update: data, create: { endpoint: s.endpoint, ...data } });
    res.status(201).json({ ok: true });
  });
}

export async function notifyWicket({ matchId, batter, bowler, score }) {
  if (!enabled) return;
  try {
    const subs = await db.pushSubscription.findMany({ where: { matchId } });
    const body = `${batter} out, bowled by ${bowler}. ${score.runs}/${score.wickets} (${score.overs})`;
    await Promise.allSettled(subs.map(s => webpush.sendNotification(s.data, JSON.stringify({ title: 'Wicket!', body }))
      .catch(e => [404, 410].includes(e.statusCode) && db.pushSubscription.delete({ where: { endpoint: s.endpoint } }))));
  } catch (e) {
    console.error(e.message);
  }
}
