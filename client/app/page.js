'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

async function api(path, body, token) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed. Try again.'), { expired: res.status === 401 && Boolean(token) });
  return data;
}

const mark = b => b.wicket ? 'W' : b.extraType === 'wide' ? 'wd' : b.extraType === 'noball' ? 'nb' : String(b.runs);

// Newer copies of a ball replace older ones
const merge = (a, b) => [...new Map([...a, ...b].map(x => [x.seq, x])).values()].sort((x, y) => x.seq - y.seq).slice(-300);

function Scorecard({ balls }) {
  const by = key => [...balls.reduce((m, b) => m.set(b[key], [...(m.get(b[key]) ?? []), b]), new Map())];
  const sum = (list, f) => list.reduce((s, b) => s + f(b), 0);
  return <>
    <table>
      <caption>Batting</caption>
      <thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th></tr></thead>
      <tbody>{by('batter').map(([name, l]) => {
        const out = l.find(b => b.wicket);
        return <tr key={name}><th>{name}<small>{out ? `b ${out.bowler}` : 'not out'}</small></th><td>{sum(l, b => b.runs)}</td><td>{l.filter(b => b.extraType !== 'wide').length}</td><td>{l.filter(b => b.runs === 4).length}</td><td>{l.filter(b => b.runs === 6).length}</td></tr>;
      })}</tbody>
    </table>
    <table>
      <caption>Bowling</caption>
      <thead><tr><th>Bowler</th><th>O</th><th>R</th><th>W</th></tr></thead>
      <tbody>{by('bowler').map(([name, l]) => {
        const legal = l.filter(b => !b.extraType).length;
        return <tr key={name}><th>{name}</th><td>{Math.floor(legal / 6)}.{legal % 6}</td><td>{sum(l, b => b.runs + b.extras)}</td><td>{l.filter(b => b.wicket).length}</td></tr>;
      })}</tbody>
    </table>
  </>;
}

// Replays the latest delivery on a 3D pitch; key restarts the animation
function Pitch({ ball }) {
  const kind = !ball ? '' : ball.wicket ? 'out' : ball.runs === 6 ? 'six' : ball.runs === 4 ? 'four' : ball.runs ? 'run' : 'dot';
  return <div key={ball?.seq} className={`ground ${kind}`} aria-hidden="true">
    <div className="pitch" />
    <div className="stumps"><i /><i /><i /></div>
    {ball && <span className="ball" />}
    {['out', 'six', 'four'].includes(kind) && <b>{kind === 'out' ? 'Out!' : kind === 'six' ? 'Six!' : 'Four!'}</b>}
  </div>;
}

function Result({ result, onClose }) {
  const exact = result.points === 10;
  return <div className={`result ${exact ? 'exact' : 'close'}`} role="status" onClick={onClose}>
    {exact ? Array.from({ length: 48 }, (_, i) =>
      <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 12) * 0.08}s`, background: ['#e8bd63', '#b4232c', '#2aa876', '#fff'][i % 4] }} />) : null}
    <div>
      {!exact && <span className="miss" aria-hidden="true"><em /><s /></span>}
      <strong>{exact ? 'Spot on!' : 'So close!'}</strong>
      <p>{result.runs === null ? `Over ${result.over}` : `Over ${result.over} went for ${result.runs}`}. You picked {result.bucket}.</p>
      <b>+{result.points} points</b>
    </div>
  </div>;
}

function Leaderboard({ board, me }) {
  if (!board) return <p>Loading leaderboard…</p>;
  if (!board.length) return <p>No predictions yet. Make the first one.</p>;
  const tag = r => r.userId === me ? <mark>You</mark> : null;
  return <>
    <ol className="podium">{board.slice(0, 3).map(r =>
      <li key={r.userId} className={`p${r.rank}`}>
        <span className="avatar">{r.name?.[0]?.toUpperCase()}</span>
        <strong>{r.name} {tag(r)}</strong>
        <div><b>{r.rank}</b>{r.points} pts</div>
      </li>)}</ol>
    <ol className="ranks">{board.slice(3).map(r =>
      <li key={r.userId} style={{ '--w': `${100 * r.points / (board[0].points || 1)}%` }}>
        <span>{r.rank}</span><strong>{r.name} {tag(r)}</strong><span>{r.points} pts</span>
      </li>)}</ol>
  </>;
}

export default function Page() {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chat, setChat] = useState([]);
  const [board, setBoard] = useState(null);
  const [token, setToken] = useState(null);
  const [tab, setTab] = useState('Feed');
  const [note, setNote] = useState('');
  const [recap, setRecap] = useState(null);
  const [online, setOnline] = useState(false);

  const [talking, setTalking] = useState(false);
  // One voice session at a time; a new turn makes older callbacks stale
  const voice = useRef({ turn: 0, mic: null });
  const stopVoice = useCallback(() => {
    voice.current.turn++;
    voice.current.mic?.abort();
    voice.current.mic = null;
    window.speechSynthesis?.cancel();
    setTalking(false);
  }, []);
  useEffect(() => stopVoice, [stopVoice]);

  const [mine, setMine] = useState([]);
  const [result, setResult] = useState(null);
  const [tick, setTick] = useState(0);
  const seen = useRef({ key: '', ids: null });
  const ballsRef = useRef(balls);
  ballsRef.current = balls;

  useEffect(() => {
    if (!token || !match || match.cached) { setMine([]); setResult(null); return; }
    let stale = false;
    api(`/api/matches/${match.id}/predictions/mine`, null, token).then(({ predictions }) => {
      if (stale) return;
      setMine(predictions);
      const key = `${token}:${match.id}`;
      const settled = predictions.filter(p => p.points !== null);
      // The first load only records old results; later ones are celebrated
      const fresh = seen.current.key === key ? settled.find(p => !seen.current.ids.has(p.id)) : null;
      seen.current = { key, ids: new Set(settled.map(p => p.id)) };
      if (fresh?.points > 0) {
        const over = ballsRef.current.filter(b => b.game === fresh.game && b.innings === fresh.innings && b.over === fresh.over);
        setResult({ ...fresh, runs: over.length ? over.reduce((n, b) => n + b.runs + b.extras, 0) : null });
      }
    }).catch(fail);
    return () => { stale = true; };
  }, [token, match, tick]);

  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setResult(null), 4500);
    return () => clearTimeout(t);
  }, [result]);

  const fail = e => {
    if (e.expired) {
      try { localStorage.removeItem('token'); } catch {}
      setToken(null);
      return setNote('Your session ended. Log in again.');
    }
    setNote(e.name === 'TimeoutError' ? 'The server took too long. Try again.' : e instanceof TypeError ? 'Cannot reach the server. Check your connection.' : e.message);
  };
  const [busy, setBusy] = useState({});
  const pending = useRef(new Set());
  const [qa, setQa] = useState([]);
  // A keyed action cannot run twice at once, and its button shows progress
  const run = (fn, key) => async e => {
    e?.preventDefault();
    if (key && pending.current.has(key)) return;
    const target = e?.target;
    const fields = target instanceof HTMLFormElement && Object.fromEntries(new FormData(target));
    const mark = on => { if (!key) return; pending.current[on ? 'add' : 'delete'](key); setBusy(b => ({ ...b, [key]: on })); };
    mark(true);
    setNote('');
    try { await fn(fields, target); } catch (err) { fail(err); } finally { mark(false); }
  };
  const loadBoard = useCallback(id => api(`/api/matches/${id}/leaderboard`).then(d => setBoard(d.leaderboard)).catch(fail), []);
  const loadMatch = useCallback(async () => {
    try {
      const { matches } = await api('/api/matches');
      if (!matches.length) throw new Error('No match yet. Checking again shortly.');
      setMatch(matches.find(m => m.id === 'demo') ?? matches[0]);
    } catch (e) {
      fail(e);
      try {
        const saved = JSON.parse(localStorage.getItem('card'));
        if (saved) { setMatch(m => m ?? { ...saved.match, cached: true }); setBalls(x => x.length ? x : saved.balls); }
      } catch {}
      setTimeout(loadMatch, 3000);
    }
  }, []);

  useEffect(() => {
    try { setToken(localStorage.getItem('token')); } catch {}
    loadMatch();
    // Save the app shell so it opens without a connection
    navigator.serviceWorker?.register('/sw.js').then(() => navigator.serviceWorker.ready).then(async () => {
      const assets = performance.getEntriesByType('resource').map(r => r.name).filter(n => n.startsWith(`${location.origin}/_next/`));
      await (await caches.open('kb')).addAll(['/', ...assets]);
    }).catch(() => {});
  }, [loadMatch]);

  useEffect(() => {
    if (!match || match.cached || !balls.length) return;
    try { localStorage.setItem('card', JSON.stringify({ match, balls })); } catch {}
  }, [match, balls]);

  useEffect(() => {
    if (!match || match.cached) return;
    setNote('');
    setBalls(x => x.filter(b => b.seq <= match.lastSeq));
    const { id } = match;
    let ws, timer, closed = false, last = Math.max(0, match.lastSeq - 300);
    let opened = false;
    const connect = () => {
      ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?matchId=${id}&since=${last}`);
      ws.onopen = () => {
        setOnline(true);
        if (opened) { // catch up on what was missed while disconnected
          loadBoard(id);
          setTick(n => n + 1);
          api(`/api/matches/${id}/chat`).then(d => setChat(d.messages)).catch(fail);
        }
        opened = true;
      };
      ws.onclose = () => { setOnline(false); if (!closed) timer = setTimeout(connect, 2000); };
      ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.type === 'ball' && m.seq > last) { last = m.seq; setBalls(x => merge(x, [m])); }
        if (m.type === 'commentary') setBalls(x => x.map(b => b.seq === m.seq ? { ...b, commentary: m.commentary } : b));
        if (m.type === 'chat') setChat(x => x.some(c => c.id === m.id) ? x : [...x, m].slice(-50));
        if (m.type === 'summary') setRecap(m);
        if (m.type === 'leaderboard') { loadBoard(id); setTick(n => n + 1); }
      };
    };
    connect();
    loadBoard(id);
    api(`/api/matches/${id}/chat`).then(d => setChat(d.messages)).catch(fail);
    return () => { closed = true; clearTimeout(timer); ws.close(); };
  }, [match, loadBoard]);

  // Messages on the Predict tab belong to one over, so clear them when it changes
  const overKey = `${balls.at(-1)?.innings}:${balls.at(-1)?.over}`;
  useEffect(() => { if (tab === 'Predict') setNote(''); }, [overKey]);

  if (!match) return <main><p className="note" role="status">{note || 'Loading the match…'}</p></main>;

  const url = `/api/matches/${match.id}`;
  const ball = balls.at(-1);
  const score = ball?.score ?? match.score;
  const innings = ball?.innings ?? match.innings;
  const inningsBalls = balls.filter(b => ball && b.game === ball.game && b.innings === ball.innings);
  const thisOver = balls.filter(b => ball && b.game === ball.game && b.innings === ball.innings && b.over === ball.over);
  const faced = inningsBalls.filter(b => b.batter === ball?.batter);
  const bowled = inningsBalls.filter(b => b.bowler === ball?.bowler);
  let me;
  try { me = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).id; } catch {}
  // Next over still open for predictions
  let next = { innings, over: (ball?.over ?? 0) + 1 };
  if (score?.done || next.over > 20) next = { innings: innings === 1 ? 2 : 1, over: 1 };
  // The next match's overs open only once this one ends
  const predictionsClosed = innings === 2 && !score?.done && (ball?.over ?? 0) >= 20;

  const signIn = run(async (f, form) => {
    const mode = form.dataset.mode || 'login';
    const { token } = await api(`/api/auth/${mode}`, f);
    try { localStorage.setItem('token', token); } catch {}
    setToken(token);
  }, 'auth');
  const logout = () => { stopVoice(); try { localStorage.removeItem('token'); } catch {} setToken(null); };
  const askMatch = async question => {
    const id = Date.now();
    setQa(x => [{ id, question }, ...x].slice(0, 10));
    try {
      const { answer } = await api(`${url}/ask`, { question }, token);
      setQa(x => x.map(m => m.id === id ? { ...m, answer } : m));
      return answer;
    } catch (e) { setQa(x => x.filter(m => m.id !== id)); throw e; }
  };
  const overRuns = p => {
    const o = balls.filter(b => b.game === p.game && b.innings === p.innings && b.over === p.over);
    return o.length ? o.reduce((n, b) => n + b.runs + b.extras, 0) : '–';
  };
  const nextGame = (ball?.game ?? 1) + (score?.done && innings === 2 ? 1 : 0);
  const picked = mine.find(p => p.game === nextGame && p.innings === next.innings && p.over === next.over);
  const notify = run(async () => {
    const { key } = await api('/api/push/key');
    if (!key || !('PushManager' in window)) throw new Error('Wicket alerts are not available here.');
    if (await Notification.requestPermission() !== 'granted') throw new Error('Allow notifications to get wicket alerts.');
    await navigator.serviceWorker.register('/sw.js');
    const reg = await navigator.serviceWorker.ready;
    const subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await api(`${url}/push`, { subscription }, token);
    setNote('Wicket alerts are on.');
  });

  const speak = run(async () => {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) throw new Error('Voice is not supported in this browser. Type your question.');
    stopVoice(); // silence the last answer so the mic cannot hear it
    const { turn } = voice.current;
    const live = () => turn === voice.current.turn;
    const done = () => { if (live()) setTalking(false); };
    const mic = voice.current.mic = new Speech();
    let heard = false;
    mic.lang = 'en-IN';
    mic.continuous = false;
    mic.interimResults = false;
    mic.onerror = e => {
      if (!live() || e.error === 'aborted') return;
      setNote({
        'not-allowed': 'The microphone is blocked. Allow it in your browser settings.',
        'no-speech': 'Nothing was heard. Tap Ask by voice and speak again.',
        network: 'This browser cannot reach its speech service. Try Chrome or Edge, or type your question.',
      }[e.error] ?? `Voice input failed (${e.error}). Type your question instead.`);
    };
    mic.onend = () => { if (!heard) done(); };
    mic.onresult = async e => {
      if (heard || !live()) return; // some phones send the result twice
      heard = true;
      mic.stop();
      const question = e.results[0][0].transcript;
      try {
        const answer = await askMatch(question);
        if (!live()) return;
        setNote('');
        if (!window.speechSynthesis) return done();
        const say = new SpeechSynthesisUtterance(answer);
        say.lang = 'en-IN';
        say.onend = say.onerror = done;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(say);
      } catch (err) { done(); fail(err); }
    };
    setTalking(true);
    mic.start();
    setNote('Listening…');
  });

  const gate = content => token ? content : (
    <form onSubmit={signIn} onClick={e => { if (e.target.value) e.currentTarget.dataset.mode = e.target.value; }}>
      <p>Log in or sign up to join in.</p>
      <input name="email" type="email" aria-label="Email" placeholder="Email" required />
      <input name="password" type="password" aria-label="Password" placeholder="Password (6+ characters)" minLength={6} required />
      <input name="name" aria-label="Name (for sign up)" placeholder="Name (sign up only)" onKeyDown={e => {
        if (e.key === 'Enter') { e.preventDefault(); e.target.form.querySelector('[value=signup]').click(); }
      }} />
      <button value="login" disabled={busy.auth}>{busy.auth ? 'Please wait…' : 'Log in'}</button>
      <button value="signup" disabled={busy.auth}>Sign up</button>
    </form>
  );

  return (
    <main>
      <div className="bar">
        <strong>Krikbuzz</strong>
        <span className={online ? 'live on' : 'live'}>{online ? 'Live' : 'Offline'}</span>
      </div>
      <header>
        <h1>{match.title}</h1>
        <div className="line">
          <p className="score" key={score?.runs}>{score ? `${score.runs}/${score.wickets}` : '0/0'}</p>
          <p>{score?.overs ?? '0.0'} overs</p>
        </div>
        <p className="meta">Innings {innings}. Run rate {score?.runRate ?? 0}{score?.target ? `. Target ${score.target}` : ''}</p>
        <Pitch ball={ball} />
        {ball && <dl>
          <div><dt>{ball.batter}<small>Batting</small></dt><dd>{faced.reduce((n, b) => n + b.runs, 0)} <small>({faced.filter(b => b.extraType !== 'wide').length})</small></dd></div>
          <div><dt>{ball.bowler}<small>Bowling</small></dt><dd>{bowled.filter(b => b.wicket).length}/{bowled.reduce((n, b) => n + b.runs + b.extras, 0)}</dd></div>
        </dl>}
        <div className="over" aria-label="This over">
          {thisOver.map(b => <span key={b.seq} className={b.wicket ? 'W' : b.runs >= 4 ? 'four' : ''}>{mark(b)}</span>)}
          {Array.from({ length: Math.max(0, 6 - thisOver.filter(b => !b.extraType).length) }, (_, n) => <span key={`e${n}`} className="empty" />)}
        </div>
      </header>
      <div className="panel">
      <nav aria-label="Match sections">
        {['Feed', 'Card', 'Predict', 'Chat', 'Ask'].map(t => <button key={t} aria-pressed={tab === t} onClick={() => { stopVoice(); setTab(t); setNote(''); }}>{t}</button>)}
      </nav>
      {!online && <p className="note" role="status">{match.cached ? 'Offline. Showing the last saved scorecard.' : 'Reconnecting to the live feed…'}</p>}
      {note && <p className="note" role="alert">{note}</p>}

      {tab === 'Feed' && <section>
        {recap && <div role="status"><h2>Innings {recap.innings} summary</h2><p>{recap.summary}</p><ul>{recap.highlights.map(h => <li key={h}>{h}</li>)}</ul></div>}
        {!balls.length && <p>Waiting for the first ball.</p>}
        <ul aria-live="polite">{[...balls].reverse().map(b =>
          <li key={b.seq} className="ev"><span className={b.wicket ? 'W' : b.runs >= 4 ? 'four' : ''}>{mark(b)}</span><div><small>Over {b.over - 1}.{b.ball}</small>{b.commentary ?? `${b.bowler} to ${b.batter}`}</div></li>)}</ul>
        {token && <button onClick={notify}>Turn on wicket alerts</button>}
      </section>}

      {tab === 'Card' && <section>{inningsBalls.length ? <Scorecard balls={inningsBalls} /> : <p>Waiting for the first ball.</p>}</section>}

      {tab === 'Predict' && <section>
        {predictionsClosed ? <p>Predictions reopen when this match ends.</p> : gate(<form onSubmit={run(async f => {
          const { prediction } = await api(`${url}/predictions`, { ...next, bucket: f.bucket }, token);
          setMine(m => [prediction, ...m]);
          setTick(n => n + 1);
        }, 'predict')}>
          <label htmlFor="bucket">Runs in innings {next.innings}, over {next.over}</label>
          <select id="bucket" name="bucket"><option>0-5</option><option>6-10</option><option>11+</option></select>
          <button disabled={busy.predict || Boolean(picked)}>{busy.predict ? 'Saving…' : picked ? `You picked ${picked.bucket}` : 'Save prediction'}</button>
        </form>)}
        {token && mine.length > 0 && <table>
          <caption>Your predictions</caption>
          <thead><tr><th>Over</th><th>Your pick</th><th>Runs</th><th>Points</th></tr></thead>
          <tbody>{mine.slice(0, 6).map(p => <tr key={p.id}><th>{p.over}<small>Innings {p.innings}</small></th><td>{p.bucket}</td><td>{overRuns(p)}</td><td>{p.points ?? 'Waiting'}</td></tr>)}</tbody>
        </table>}
        <h2>Leaderboard</h2>
        <Leaderboard board={board} me={me} />
      </section>}

      {tab === 'Chat' && <section>
        {!chat.length && <p>No messages yet.</p>}
        <ul aria-live="polite">{chat.map(c => <li key={c.id}><strong>{c.name}</strong> {c.text}</li>)}</ul>
        {gate(<form onSubmit={run(async (f, form) => { await api(`${url}/chat`, f, token); form.reset(); }, 'chat')}>
          <input name="text" aria-label="Message" placeholder="Say something" maxLength={300} required />
          <button disabled={busy.chat}>{busy.chat ? 'Sending…' : 'Send message'}</button>
        </form>)}
      </section>}

      {tab === 'Ask' && <section>
        {gate(<form onSubmit={run(async (f, form) => { stopVoice(); await askMatch(f.question); form.reset(); }, 'ask')}>
          <input name="question" aria-label="Question about this match" placeholder="Who is the top scorer?" maxLength={300} required />
          <button disabled={busy.ask}>{busy.ask ? 'Thinking…' : 'Ask'}</button>
          <button type="button" onClick={talking ? () => { stopVoice(); setNote(''); } : speak}>{talking ? 'Stop voice' : 'Ask by voice'}</button>
          <div className="chips">{['Score', 'Runs needed', 'Top scorer', 'Best bowler', 'Last over'].map(t =>
            <button type="button" key={t} disabled={busy.ask} onClick={run(async () => { stopVoice(); await askMatch(t); }, 'ask')}>{t}</button>)}</div>
        </form>)}
        <ul aria-live="polite">{qa.map(m => <li key={m.id}><strong>{m.question}</strong><p>{m.answer ?? 'Thinking…'}</p></li>)}</ul>
        <button disabled={busy.summary} onClick={run(async () => {
          const s = await api(`${url}/summary`);
          setNote([s.summary, ...s.highlights].join(' '));
        }, 'summary')}>{busy.summary ? 'Loading…' : 'Show last innings summary'}</button>
      </section>}
      {token && <section><button className="logout" onClick={logout}>Log out</button></section>}
      </div>
      {result && <Result key={result.id} result={result} onClose={() => setResult(null)} />}
    </main>
  );
}
