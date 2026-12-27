// Answers common match questions from the stored balls, with no AI needed
const sum = (l, f) => l.reduce((s, b) => s + f(b), 0);
const legal = l => l.filter(b => !b.extraType).length;
const total = l => sum(l, b => b.runs + b.extras);
const wkts = l => l.filter(b => b.wicket).length;
const overs = n => `${Math.floor(n / 6)}.${n % 6}`;
const bat = (l, n) => {
  const x = l.filter(b => b.batter === n);
  return x.length ? `${n} has ${sum(x, b => b.runs)} off ${x.filter(b => b.extraType !== 'wide').length}, ${x.some(b => b.wicket) ? 'out' : 'not out'}` : null;
};
const bowl = (l, n) => {
  const x = l.filter(b => b.bowler === n);
  return x.length ? `${n} has ${wkts(x)} for ${total(x)} in ${overs(legal(x))} overs` : null;
};
const balls = (l, f) => l.filter(f).length;
const rate = (runs, n, per) => n ? +(runs * per / n).toFixed(2) : 0;
// kind: [grouped by, value, wording]
const METRICS = {
  runs: ['batter', l => sum(l, b => b.runs), v => `${v} runs`],
  faced: ['batter', l => balls(l, b => b.extraType !== 'wide'), v => `${v} balls faced`],
  bowled: ['bowler', legal, v => `${v} balls bowled`],
  boundaries: ['batter', l => balls(l, b => b.runs === 4 || b.runs === 6), v => `${v} boundaries`],
  sixes: ['batter', l => balls(l, b => b.runs === 6), v => `${v} ${v === 1 ? "six" : "sixes"}`],
  fours: ['batter', l => balls(l, b => b.runs === 4), v => `${v} ${v === 1 ? "four" : "fours"}`],
  strike: ['batter', l => rate(sum(l, b => b.runs), balls(l, b => b.extraType !== 'wide'), 100), v => `a strike rate of ${v}`],
  wickets: ['bowler', wkts, v => `${v} wickets`],
  economy: ['bowler', l => rate(total(l), legal(l), 6), v => `an economy of ${v}`],
  conceded: ['bowler', total, v => `${v} runs conceded`],
  over: ['over', total, v => `${v} runs`],
};
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th');

function ranking(q, scope, where) {
  const kind = /which over|scoring over|best over|expensive over/.test(q) ? 'over' : /econom/.test(q) ? 'economy' : /expensive|conced|given|gave/.test(q) ? 'conceded' : /faced?\b|faces|played .*balls/.test(q) ? 'faced' : /balls bowled|bowled .*balls/.test(q) ? 'bowled'
    : /bowl|wicket/.test(q) ? 'wickets' : /strike ?rate/.test(q) ? 'strike' : /six/.test(q) ? 'sixes' : /boundar/.test(q) ? 'boundaries' : /four/.test(q) ? 'fours' : 'runs';
  const [by, value, say] = METRICS[kind];
  const low = kind === 'economy' ? !/worst|highest/.test(q) : /lowest|least|fewest|worst/.test(q);
  const rows = [...Map.groupBy(scope, b => by === 'over' ? `innings ${b.innings} over ${b.over}` : b[by])]
    .map(([name, l]) => ({ name, v: value(l), conceded: total(l) }))
    .sort((x, y) => (low ? x.v - y.v : y.v - x.v) || x.conceded - y.conceded);
  const many = Number(q.match(/top (\d+)/)?.[1] ?? { three: 3, five: 5 }[q.match(/top (three|five)/)?.[1]] ?? 0);
  if (many) return `Top ${Math.min(many, rows.length)} ${where}: ${rows.slice(0, many).map(r => `${r.name} (${say(r.v)})`).join(', ')}.`;
  const rank = Number(q.match(/(\d+)(?:st|nd|rd|th)\b/)?.[1] ?? 1);
  const row = rows[rank - 1];
  if (!row) return `Only ${rows.length} ${by}s have figures ${where} so far.`;
  const level = rows.filter(r => r !== row && r.v === row.v).map(r => r.name);
  const title = `${rank > 1 ? `${ordinal(rank)} ` : ''}${kind === 'economy' || kind === 'strike' ? 'best' : low ? 'fewest' : 'most'}`;
  if (kind === 'runs' && rank === 1 && !low) return `Top scorer ${where}: ${row.name} with ${say(row.v)}${level.length ? `, level with ${level.join(', ')}` : ''}.`;
  return `${title[0].toUpperCase()}${title.slice(1)} ${where}: ${row.name} with ${say(row.v)}${level.length ? `, level with ${level.join(', ')}` : ''}.`;
}

// Facts about the chase only: no forecast and no opinion
function chase(all) {
  const last = all.at(-1);
  const { runs, wickets, target, done } = last.score;
  const left = Math.max(0, 120 - legal(all.filter(b => b.innings === last.innings)));
  if (!target) return `There is no result or target yet. The first innings score is ${runs}/${wickets}.`;
  const need = target - runs;
  if (need <= 0) return `The chasing side has won with ${10 - wickets} wickets in hand.`;
  if (done || !left) return need === 1 ? 'The match is tied.' : `The bowling side has won by ${need - 1} runs.`;
  return `The match is still in progress. ${need} runs needed from ${left} balls with ${10 - wickets} wickets left, at ${(need * 6 / left).toFixed(2)} an over.`;
}

export const REFUSAL = 'I can only answer from the data of this match, and I could not find that. Try the score, the target, the top scorer or the last over.';
// Predictions, opinions and things the ball data does not record
const UNKNOWABLE = /\b(toss|history|ipl|career|ever|all[ -]?time|season|world cup|weather|stadium|venue|pitch|umpire|coach|captain|age|old|tall|height|salary|born|married|yesterday|tomorrow|why|favou?rite|best player|man of the match|mvp|shot|catch|catches|caught|previous (match|game)|last (match|game)|fielder|predict\w*|chances?|likely|probably|going to|gonna|next (ball|over|match|wicket))\b|\b(will|would|can|could|shall|should)\b.*\b(win|score|make|reach|get|take|chase)\b/;

// Code answers only when it knows every word. Anything else goes to the AI or is refused
const KNOWN = new Set(('who s what which how many much is are was were the a an of in on at to for this that match game current now so far has have had did does do be been by with and vs versus compare tell me show give us there their his her he she they it its '
  + 'score runs run scored scorer doing total overs over balls ball wickets wicket taken took top highest most best lowest least fewest worst max maximum expensive economical economy leading individual batter batters batsman batsmen bowler bowlers bowled bowling batting bat bowl '
  + 'strike striker rate sixes six fours four boundaries boundary extras extra wides wide no target need needed needs require required requirement chase chasing left remaining last previous partnership facing faced hit hits update happening situation summary innings after end '
  + 'against facing claimed face faces made got get played till yet overall whole entire total number also just right currently any all from off hey hi so exactly present moment three five won winner win wins winning ahead result fallen fell down out dismissed conceded concede given gave side team crr rrr jeet kitne kitna kaun hai kya').split(' '));

// Returns null when the question is not one of the known kinds
export function direct(question, all) {
  let q = question.toLowerCase().replace(/\b(inning|ining|inings)\b/g, 'innings');
  ['first', 'second', 'third', 'fourth', 'fifth'].forEach((w, i) => { q = q.replace(new RegExp(`\\b${w}\\b`, 'g'), ['1st', '2nd', '3rd', '4th', '5th'][i]); });
  const last = all.at(-1);
  if (!last) return 'The match has not started yet.';
  q = q.replace(/\b(number|amount|count|no\.?) of\b/g, ' ').replace(/\b(which|what) player\b/g, 'who').replace(/\b(the )?(player|guy) (who|with)\b|\bthe one (who|with)\b/g, ' ');
  q = q.replace(/\b(can|could|would|will) you\b|\bplease\b/g, ' ');
  if (UNKNOWABLE.test(q)) return REFUSAL;
  if (/\b(won|winner|result|winning|ahead)\b|\b(need\w*|require\w*|runs) .*\bwin\b/.test(q)) return chase(all);
  if (/\b(win|wins|jeet\w*)\b/.test(q)) return REFUSAL;
  // Only words next to "innings" choose an innings, so "2nd highest" stays a ranking
  const asked = /1st innings|innings (1|one|1st)\b/.test(q) ? 1 : /2nd innings|innings (2|two|2nd)\b/.test(q) ? 2
    : /(this|current) innings/.test(q) ? last.innings : null;
  q = q.replace(/(1st|2nd|this|current) innings|innings (1st|2nd|1|2|one|two)\b/g, ' ');
  const inn = asked ?? last.innings;
  const l = all.filter(b => b.innings === inn);
  if (!l.length) return 'That innings has not started yet.';
  const s = l.at(-1).score;
  const scope = asked ? l : all;
  const names = [...new Set(all.flatMap(b => [b.batter, b.bowler]))].filter(p => new RegExp(`\\b${p.toLowerCase()}\\b`).test(q));
  const rest = names.reduce((t, p) => t.replaceAll(p.toLowerCase(), ' '), q).replace(/\d+(st|nd|rd|th)?/g, ' ').match(/[a-z]+/g) ?? [];
  if (rest.some(w => !KNOWN.has(w)) || (q.match(/\d+/g)?.length ?? 0) > 1) return null;
  const at = q.match(/(?:after|at|end of) (\d+) overs?/);
  if (at) {
    const x = l.filter(b => b.over <= Number(at[1]));
    const complete = l.at(-1).over > at[1] || (l.at(-1).over === Number(at[1]) && legal(l.filter(b => b.over === Number(at[1]))) === 6);
    return complete && x.length ? `After ${at[1]} overs: ${x.at(-1).score.runs}/${x.at(-1).score.wickets}.` : `Over ${at[1]} has not been completed yet.`;
  }
  const n = q.match(/\bover (\d+)|(\d+)(?:st|nd|rd|th) over/);
  const which = n ? Number(n[1] ?? n[2]) : /(last|previous) over/.test(q) ? l.at(-1).over - (legal(l) % 6 ? 1 : 0) : /(this|current) over/.test(q) ? l.at(-1).over : null;
  if (which === 0) return 'No over has been completed yet.';
  if (which !== null) {
    const o = l.filter(b => b.over === which);
    return o.length ? `Over ${which}, bowled by ${o[0].bowler}: ${total(o)} runs, ${wkts(o)} wickets (${[...Map.groupBy(o, b => b.batter)].map(([p, x]) => `${p} ${sum(x, b => b.runs)}`).join(', ')}).` : `Over ${which} is not available yet.`;
  }
  if (/\d+ overs?\b/.test(q)) return null;
  // Questions that link two players, or ask who did something to one
  const ids = names.map(p => p.toLowerCase()), asks = /\b(who|which)\b/.test(q);
  const out = names.find((p, i) => new RegExp(`\\b${ids[i]}('s|’s| s)? wicket\\b|\\bwicket of ${ids[i]}\\b|\\b(got|bowled|dismissed) ${ids[i]}\\b`).test(q));
  if (asks && out) {
    const w = scope.find(b => b.batter === out && b.wicket);
    return w ? `${w.bowler} took ${out}'s wicket, in over ${w.over} of innings ${w.innings}.` : `${out} has not been out.`;
  }
  const after = names.find((p, i) => new RegExp(`\\b(off|against|from|to|facing) ${ids[i]}\\b`).test(q));
  if (names.length === 2) {
    const duel = scope.filter(b => names.includes(b.batter) && names.includes(b.bowler));
    if (duel.length) return `${duel[0].batter} against ${duel[0].bowler}: ${sum(duel, b => b.runs)} runs off ${balls(duel, b => b.extraType !== 'wide')} balls, fours: ${balls(duel, b => b.runs === 4)}, sixes: ${balls(duel, b => b.runs === 6)}, times out: ${wkts(duel)}.`;
    if (after) return 'Those two have not faced each other.';
  }
  if (after) {
    if (names.length > 1) return REFUSAL;
    const theirs = scope.filter(b => b.bowler === after || b.batter === after);
    if (asks) return /most|best|top|fewest|least|highest|lowest/.test(q) && theirs.length ? ranking(q, theirs, `against ${after}`) : REFUSAL;
    return (new RegExp(`\\bto ${after.toLowerCase()}\\b`).test(q) ? bat(scope, after) : bowl(scope, after)) ?? REFUSAL;
  }
  if (names.length === 1 && asks && /\b(most|least|fewest|best|worst|highest|lowest|faced?|took|hit)\b/.test(q)) return REFUSAL;
  if (names.length) return names.map(p => {
    const mine = scope.filter(b => b.batter === p), his = scope.filter(b => b.bowler === p);
    if (/dismiss|\bout\b/.test(q)) {
      const w = mine.find(b => b.wicket);
      return w ? `${p} was out off ${w.bowler}'s bowling.` : `${p} has not been out.`;
    }
    if (/six|four|boundar/.test(q)) return `${p} has hit ${balls(mine, b => b.runs === 4)} fours and ${balls(mine, b => b.runs === 6)} sixes.`;
    if (/strike ?rate/.test(q)) return mine.length ? `${p} has a strike rate of ${METRICS.strike[1](mine)}.` : `${p} has not batted.`;
    if (/econom/.test(q)) return his.length ? `${p} has an economy of ${METRICS.economy[1](his)}.` : `${p} has not bowled.`;
    if (/wicket|bowl|conced|given|gave/.test(q)) return `${bowl(scope, p) ?? `${p} has not bowled`}.`;
    if (/run|scor|bat|faced|balls/.test(q)) return `${bat(scope, p) ?? `${p} has not batted`}.`;
    return `${[bat(scope, p), bowl(scope, p)].filter(Boolean).join('. ') || `${p} has not played there`}.`;
  }).join(' ');
  if (/highest|most|top|best|lowest|least|fewest|worst|max|expensive|economical|leading|scorer/.test(q) && !/run ?rate|partnership/.test(q))
    return ranking(q, scope, asked ? `in innings ${asked}` : 'in the match');
  if (/partnership/.test(q)) {
    if (/highest|most|best|biggest|last|previous|top/.test(q)) return null;
    const p = l.slice(l.findLastIndex(b => b.wicket) + 1);
    return `The current partnership is ${total(p)} runs from ${legal(p)} balls.`;
  }
  if (/run ?rate/.test(q) && /highest|best|lowest|most|worst/.test(q)) return null;
  if (/target|need|require|chase|rrr/.test(q)) return s.target ? chase(all.filter(b => b.innings <= inn)) : 'There is no target yet. This is the first innings.';
  if (/(balls|overs) (are )?(left|remaining)|remaining/.test(q)) return `${120 - legal(l)} balls are left in innings ${inn}.`;
  if (/last ball/.test(q)) return `Last ball: ${last.bowler} to ${last.batter}, ${last.wicket ? 'wicket' : `${last.runs + last.extras} run(s)`}.`;
  if (/batting|batter|batsman|strike/.test(q)) return `Last to face: ${bat(l, l.at(-1).batter)}.`;
  if (/bowling|bowler/.test(q)) return `Bowling now: ${bowl(l, l.at(-1).bowler)}.`;
  if (/boundar/.test(q)) return `${balls(l, b => b.runs === 4)} fours and ${balls(l, b => b.runs === 6)} sixes in innings ${inn}.`;
  if (/six/.test(q)) return `${l.filter(b => b.runs === 6).length} sixes in innings ${inn}.`;
  if (/four|boundar/.test(q)) return `${l.filter(b => b.runs === 4).length} fours in innings ${inn}.`;
  if (/extra|wide|no.?ball/.test(q)) return `${sum(l, b => b.extras)} extras in innings ${inn}.`;
  const fell = l.findLast(b => b.wicket);
  if (/last wicket/.test(q)) return fell ? `Last wicket: ${fell.batter}, off ${fell.bowler} in over ${fell.over}.` : 'No wickets have fallen.';
  if (/wicket|\bout\b/.test(q)) return wkts(l) ? `${wkts(l)} down: ${l.filter(b => b.wicket).map(b => `${b.batter} (b ${b.bowler})`).join(', ')}.` : 'No wickets have fallen.';
  if (/run ?rate|crr/.test(q)) return `The run rate is ${s.runRate}.`;
  if (/score|runs|total|overs|update|happening|situation|summary|kitn/.test(q)) return `Innings ${inn}: ${s.runs}/${s.wickets} in ${s.overs} overs, run rate ${s.runRate}${s.target ? `, target ${s.target}` : ''}.`;
  return null;
}
