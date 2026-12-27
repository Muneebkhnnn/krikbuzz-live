import { db } from './db.js';
import { publish } from './hub.js';

export const BUCKETS = ['0-5', '6-10', '11+'];
const bucketIndex = runs => (runs <= 5 ? 0 : runs <= 10 ? 1 : 2);

export async function settleOver(matchId, game, innings, over, runs) {
  const actual = bucketIndex(runs);
  for (const [i, bucket] of BUCKETS.entries()) {
    const gap = Math.abs(i - actual);
    await db.prediction.updateMany({
      where: { matchId, game, innings, over, bucket, points: null },
      data: { points: gap === 0 ? 10 : gap === 1 ? 3 : 0 },
    });
  }
  publish(matchId, { type: 'leaderboard' });
}

// The last over that has started. Predictions are only open after it.
export async function position(matchId) {
  const last = await db.ball.findFirst({ where: { matchId }, orderBy: { seq: 'desc' } });
  if (!last) return { game: 1, innings: 1, over: 0 };
  const { game, innings, over, score } = last;
  if (!score.done) return { game, innings, over };
  return innings === 1 ? { game, innings: 2, over: 0 } : { game: game + 1, innings: 1, over: 0 };
}
