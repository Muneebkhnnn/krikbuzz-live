import { randomUUID } from 'node:crypto';
import { db } from './db.js';
import { redis } from './redis.js';
import { notifyWicket } from './push.js';
import { publish } from './hub.js';
import { commentate, summary } from './insights.js';
import { settleOver } from './predictions.js';

const squads = [
  ['Arjun','Kabir','Vivaan','Rehan','Ishaan','Aarav','Zayan','Neel','Farhan','Dev','Omar'],
  ['Rudra','Ayaan','Kian','Samar','Hamza','Yuvan','Reyansh','Ali','Tanish','Veer','Zaid'],
];
const outcomes = [['0',34],['1',34],['2',10],['3',1],['4',11],['6',5],['W',5]];
const pick = () => {
  const r = Math.random() * 100;
  if (r < 4) return 'wd';
  if (r < 5) return 'nb';
  let n = Math.random() * 100;
  return outcomes.find(([, w]) => (n -= w) < 0)[0];
};
const legal = b => b.extraType !== 'wide' && b.extraType !== 'noball';

// Replays an innings to find who is on strike
function striker(balls) {
  let on = 0, off = 1, next = 2, count = 0;
  for (const b of balls) {
    if (b.wicket) on = next++;
    else if (b.runs % 2) [on, off] = [off, on];
    if (legal(b) && ++count % 6 === 0) [on, off] = [off, on];
  }
  return on;
}
const total = balls => balls.reduce((s, b) => s + b.runs + b.extras, 0);
const inningsBalls = (matchId, game, innings) =>
  db.ball.findMany({ where: { matchId, game, innings }, orderBy: { seq: 'asc' } });

async function bowl(matchId) {
  const last = await db.ball.findFirst({ where: { matchId }, orderBy: { seq: 'desc' } });
  let game = last?.game ?? 1, innings = last?.innings ?? 1;
  let balls = await inningsBalls(matchId, game, innings);
  let target = innings === 2 ? total(await inningsBalls(matchId, game, 1)) + 1 : null;

  const over_ = balls.filter(b => b.wicket).length >= 10 ||
    balls.filter(legal).length >= 120 || (target && total(balls) >= target);
  if (over_) {
    if (innings === 1) { innings = 2; target = total(balls) + 1; }
    else { game++; innings = 1; target = null; }
    balls = [];
  }

  const done = balls.filter(legal).length;
  const over = Math.floor(done / 6) + 1;
  const o = pick();
  const b = {
    matchId, seq: (last?.seq ?? 0) + 1, game, innings, over, ball: (done % 6) + 1,
    batter: squads[innings - 1][striker(balls)],
    bowler: squads[2 - innings][6 + ((over - 1) % 5)],
    runs: Number(o) || 0,
    extras: o === 'wd' || o === 'nb' ? 1 : 0,
    extraType: o === 'wd' ? 'wide' : o === 'nb' ? 'noball' : null,
    wicket: o === 'W',
  };
  const all = [...balls, b];
  const count = all.filter(legal).length;
  b.score = {
    runs: total(all), wickets: all.filter(x => x.wicket).length,
    overs: `${Math.floor(count / 6)}.${count % 6}`,
    runRate: count ? +(total(all) * 6 / count).toFixed(2) : 0,
    target,
    done: all.filter(x => x.wicket).length >= 10 || count >= 120 || Boolean(target && total(all) >= target),
  };
  const saved = await db.ball.create({ data: b });
  publish(matchId, toMessage(saved));
  commentate(saved); // deliberately not awaited
  if (saved.wicket) notifyWicket(saved);
  if (b.score.done) summary(matchId, innings)
    .then(s => s && publish(matchId, { type: 'summary', ...s })).catch(console.error);
  if (b.score.done || (legal(b) && count % 6 === 0))
    await settleOver(matchId, game, innings, over, total(all.filter(x => x.over === over)));
  return saved;
}

export const toMessage = ({ id, createdAt, ...b }) => ({ type: 'ball', ...b });

// One ball at a time, so the timer and admin never collide on seq
let queue = Promise.resolve();
// Same guarantee across instances
async function locked(fn) {
  if (!redis) return fn();
  const token = randomUUID();
  while (!(await redis.set('lock', token, { NX: true, PX: 10000 }))) await new Promise(r => setTimeout(r, 25));
  try {
    return await fn();
  } finally {
    await redis.eval("if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) end", { keys: ['lock'], arguments: [token] });
  }
}
export const serial = fn => {
  const run = queue.then(() => locked(fn));
  queue = run.catch(() => {});
  return run;
};
export const simulate = matchId => serial(() => bowl(matchId));

export function startSimulator() {
  const tick = async () => {
    const start = Date.now();
    try { await simulate('demo'); } catch (e) { console.error(e); }
    // Count the save time, so balls stay 2.5s apart on a slow database
    setTimeout(tick, Math.max(0, 2500 - (Date.now() - start)));
  };
  tick();
}
