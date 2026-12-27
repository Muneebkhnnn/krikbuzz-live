import test from 'node:test';
import assert from 'node:assert/strict';
import { direct, REFUSAL } from '../src/answer.js';
import { blocked } from '../src/moderate.js';

const balls = [['Arjun', 6], ['Kabir', 4]].map(([batter, runs]) => ({ innings: 1, over: 1, batter, bowler: 'Veer', runs, extras: 0, extraType: null, wicket: false, score: { runs: 10, wickets: 0, overs: '0.2', runRate: 30, target: null, done: false } }));

test('answers from ball data', () => {
  assert.match(direct('who is the top scorer?', balls), /Arjun with 6 runs/);
  assert.match(direct('second highest run in 1st inning', balls), /Kabir with 4 runs/);
  assert.match(direct('can you tell me the score', balls), /10\/0/);
});
test('refuses what the data cannot answer', () => {
  for (const q of ['who will win?', 'who can win', 'who won the toss?', 'highest score in IPL history?', 'how old is Arjun?'])
    assert.equal(direct(q, balls), REFUSAL, q);
});
test('blocks abuse without blocking cricket talk', () => {
  for (const t of ['fuck you', 'f u c k', 'fuuuuck', 'b1tch', 'chutiya umpire']) assert.ok(blocked(t), t);
  for (const t of ['What a shot!', 'Randiv bowled well', 'need 4 1 more 6', 'Kamindu is in']) assert.ok(!blocked(t), t);
});

test('never answers a different question', () => {
  for (const q of ['who took the most catches?', 'who is the best player?', 'who is the fastest bowler?', 'what was the highest partnership?', 'how many runs in overs 3 to 5?', 'how many dot balls?'])
    assert.ok([null, REFUSAL].includes(direct(q, balls)), q);
  assert.match(direct('who faced the most balls?', balls), /balls faced/);
  assert.match(direct('how many sixes did Arjun hit?', balls), /1 sixes|1 six/);
  assert.match(direct('how many wickets has Arjun taken?', balls), /not bowled/);
});

test('understands everyday wording', () => {
  for (const q of ['who has faced the most number of balls in innings one', 'which player faced most balls in the first innings?', 'who is the guy who has played the most balls till now'])
    assert.match(direct(q, balls) ?? '', /balls faced/, q);
});

test('handles questions linking two players', () => {
  const d = [...balls, { ...balls[0], runs: 0, wicket: true }];
  assert.match(direct('how many runs did Arjun score off Veer?', d), /Arjun against Veer: 6 runs off 2 balls/);
  assert.match(direct("who took Arjun's wicket?", d), /^Veer took/);
  assert.match(direct('who has the most runs off Veer?', d), /Arjun with 6 runs/);
  assert.match(direct('how many runs did Arjun score off Kabir?', d), /not faced/);
  assert.equal(direct('which bowler has Arjun faced the most?', d), REFUSAL);
});
