# Architecture

```mermaid
flowchart LR
  C[Next.js client / PWA] -- REST --> API[Express API]
  C <-- WebSocket --> Hub[ws hub]
  Sim[Ball simulator, one instance] --> DB[(Postgres)]
  Sim --> Hub
  API --> DB
  Hub <-- pub/sub --> R[(Redis, optional)]
  API --> AI[Groq / Gemini / OpenRouter]
  Sim -. not awaited .-> AI
```

API, hub and simulator run in one Node process. With Redis, several processes share events, rate limits and a simulator lock.

## Life of a ball
1. The simulator (every 2.5 s) or an admin call creates the next ball with a score snapshot and saves it.
2. It is published to every socket in the match, through Redis if configured.
3. Commentary is requested separately in batches and sent later as a `commentary` message, so AI never delays a ball.
4. At the end of an over, predictions are scored and a `leaderboard` message is sent.

**Resync:** a new socket joins the room first and buffers live messages, reads balls after `since` from the database, sends them in order, then flushes the buffer without duplicates.

## Data model
```mermaid
erDiagram
  Match ||--o{ Ball : has
  User ||..o{ Prediction : makes
  User ||..o{ ChatMessage : sends
  Match { string id string title }
  Ball { int seq int game int innings int over int ball string batter string bowler int runs int extras string extraType bool wicket json score string commentary }
  User { int id string email string passwordHash string role }
  Prediction { int userId string matchId int game int innings int over string bucket int points }
  ChatMessage { int userId string matchId string text }
  PushSubscription { string endpoint string matchId json data }
```
Unique keys: `Ball(matchId, seq)` and one `Prediction` per user, match, game, innings and over. Dotted relations are by id without a foreign key.

## Trade-offs
| Choice | Gain | Cost |
|---|---|---|
| Score snapshot on every ball | Clients and resync need no recalculation | Repeated data |
| Plain `ws` and Redis pub/sub | Small and easy to reason about | Pub/sub can drop messages; a client recovers only when it reconnects |
| One simulator instance | No duplicate balls | No automatic failover |
| Ask calculates in code; AI only rephrases | Numbers are never invented; works without AI for common questions | Unusual wording may be refused |
| Commentary batched, only with viewers | Saves AI quota | Lines arrive late; some are templates |
| Moderation: word list plus AI | Still blocks listed abuse when AI is down | Unlisted abuse passes during an outage |
| JWT in browser storage | Simple bearer auth, as the contract asks | Exposed if the page had a script injection |
| All balls kept | Full history | Storage grows; old games should be archived |

## Not proven
Load beyond one machine. Millions of fans would need more hub instances behind a load balancer, a separate simulator and a cached REST feed.
