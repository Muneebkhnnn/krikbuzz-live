// Contract check against a running server: npm run smoke
import assert from 'node:assert/strict';
const API = process.env.API_URL || 'http://localhost:4000';
const call = async (path, body, token) => {
  const res = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  return [res.status, await res.json()];
};
const ok = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); if (!cond) process.exitCode = 1; };
const wait = ms => new Promise(r => setTimeout(r, ms));

ok('health', (await call('/api/health'))[1].status === 'ok');
const email = `t${Date.now()}@test.dev`, password = 'secret123';
ok('signup', Boolean((await call('/api/auth/signup', { email, password, name: 'Tester' }))[1].token));
const [, { token, user }] = await call('/api/auth/login', { email, password });
ok('login, fan role', user?.role === 'fan');
ok('matches has demo', (await call('/api/matches'))[1].matches.some(m => m.id === 'demo'));
const m = '/api/matches/demo';
const before = (await call(`${m}/balls?since=0`))[1].balls;
const since = before.at(-3)?.seq ?? 0;

const got = [], times = [];
const ws = new WebSocket(`${API.replace('http', 'ws')}/ws?matchId=demo&since=${since}`);
ws.onmessage = e => { const msg = JSON.parse(e.data); if (msg.type === 'ball') { got.push(msg); times.push(Date.now()); } };
await wait(10000);
ws.close();
ok('replay then live, in order, no gaps', got.length >= 4 && got.every((b, i) => b.seq === since + i + 1));
const gaps = times.slice(3).map((t, i) => t - times[i + 2]);
ok(`a ball at least every 3s (max ${Math.max(...gaps)}ms)`, gaps.length > 0 && Math.max(...gaps) <= 3000);
const all = (await call(`${m}/balls?since=0`))[1].balls;
const last = all.at(-1), inn = all.filter(b => b.game === last.game && b.innings === last.innings);
ok('score and legal overs match the balls', last.score.runs === inn.reduce((s, b) => s + b.runs + b.extras, 0) && last.score.overs === `${Math.floor(inn.filter(b => !b.extraType).length / 6)}.${inn.filter(b => !b.extraType).length % 6}`);

const pick = { ...(last.score.done ? { innings: 3 - last.innings, over: 1 } : { innings: last.innings, over: last.over + 1 }), bucket: '6-10' };
ok('prediction saved', (await call(`${m}/predictions`, pick, token))[0] === 201);
ok('one prediction per over', (await call(`${m}/predictions`, pick, token))[0] === 409);
ok('started over is locked', (await call(`${m}/predictions`, { ...pick, over: 1 }, token))[0] === 409);
ok('only the next over is open', (await call(`${m}/predictions`, { ...pick, over: pick.over + 2 }, token))[0] === 409);
ok('leaderboard', Array.isArray((await call(`${m}/leaderboard`))[1].leaderboard));
ok('abuse blocked (422)', (await call(`${m}/chat`, { text: 'fuck you' }, token))[0] === 422);
const codes = [];
for (let i = 0; i < 6; i++) codes.push((await call(`${m}/chat`, { text: `nice ${i}` }, token))[0]);
ok(`chat limit (${codes})`, codes.includes(429));
ok('ask top scorer', /\d/.test((await call(`${m}/ask`, { question: 'who is the top scorer?' }, token))[1].answer));
ok('ask refuses a forecast', /only answer from the data/.test((await call(`${m}/ask`, { question: 'who will win?' }, token))[1].answer));
ok('simulate is admin only', (await call(`${m}/simulate`, {}, token))[0] === 403);
process.exit();
