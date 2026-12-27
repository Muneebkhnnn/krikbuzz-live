# Krikbuzz Live

A mobile-first, real-time cricket match centre: live scoreboard and ball feed, over predictions with a leaderboard, moderated fan chat and "Ask the match".

- Live app: `ADD VERCEL URL`
- API: `ADD RENDER URL` (a free host may take about a minute to wake)

## Test logins
| Role | Email | Password |
|---|---|---|
| Fan | fan@krikbuzz.test | krikbuzz-fan-demo |
| Admin | admin@krikbuzz.test | krikbuzz-admin-demo |

These are public demo accounts. Admin can only advance the demo match.

## Setup
Needs Node 22+ and Docker.

```bash
docker compose up -d
cd server
cp .env.example .env    # set JWT_SECRET and at least one AI key
npm install
npm run setup           # tables, demo match, demo logins
npm run dev             # API and WebSocket on :4000
```
In a second terminal:
```bash
cd client
cp .env.local.example .env.local
npm install
npm run dev             # http://localhost:3000
```

All settings are listed in [`server/.env.example`](server/.env.example) and [`client/.env.local.example`](client/.env.local.example). For a second instance, use the same database and Redis with `PORT=4001 SIMULATOR=off`.

## Tests
In `server`: `npm test` (answer and moderation rules), `npm run smoke` (API and WebSocket contract against a running server, set `API_URL` for another host), `npm run check:ai` (AI keys).

## API
Required: `GET /api/health`, `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/matches`, `GET /api/matches/:id/balls?since=`, `WS /ws?matchId=&since=`, `POST /api/matches/:id/predictions`, `GET /api/matches/:id/leaderboard`, `POST /api/matches/:id/chat`, `POST /api/matches/:id/ask`, `POST /api/matches/:id/simulate` (admin).

Extra: `GET .../chat`, `GET .../summary`, `GET .../predictions/mine`, `POST .../push`, `GET /api/push/key`.

## Feature status (28 Dec 2026)
| Item | Status |
|---|---|
| M1 Auth and roles | Done |
| M2 Live feed and scoreboard | Done |
| M3 Realtime and resync | Done. Local test: 1,000 sockets, under 200 ms |
| M4 Predictions | Done. Only the next over is open |
| M5 Chat, rate limit, moderation | Done. AI moderation tested with a fake provider |
| M6a Commentary | Template line when AI is unavailable, over quota or nobody is watching |
| M6b Ask | Done for supported question types; others are rephrased by AI or refused |
| M7 Product quality | Done. 360 px and automated accessibility scan in headless Chromium |
| G1 Two instances with Redis | Done |
| G2 Innings summary | Done. AI wording not verified with a real model |
| Offline scorecard | Tested in headless Chromium |
| Wicket push, voice Ask | Built; not tested on a real device |

See [ARCHITECTURE.md](ARCHITECTURE.md) for design and trade-offs.

## AI usage log
**In the product** (Groq, Gemini or OpenRouter, tried in that order): ball commentary, rephrasing unusual questions, chat moderation and innings summaries. Scores and answers are calculated in code.

**In development**
| When | Tool | Work | Checks |
|---|---|---|---|
| 25–26 Dec | `Copilot` | Step-by-step build of API, hub, simulator and client from the brief | End-to-end checks with a faked AI provider |
| 28 Dec | Claude (claude.ai) | UI redesign and animations, voice fix, Ask rules, moderation list, Groq support, tests, documents | Unit and contract tests, headless browser |

# Krikbuzz Live

A mobile-first, real-time cricket match centre: live scoreboard and ball feed, over predictions with a leaderboard, moderated fan chat and "Ask the match".

- Live app: `ADD VERCEL URL`
- API: `ADD RENDER URL` (a free host may take about a minute to wake)

## Test logins
| Role | Email | Password |
|---|---|---|
| Fan | fan@krikbuzz.test | krikbuzz-fan-demo |
| Admin | admin@krikbuzz.test | krikbuzz-admin-demo |

These are public demo accounts. Admin can only advance the demo match.

## Setup
Needs Node 22+ and Docker.

```bash
docker compose up -d
cd server
cp .env.example .env    # set JWT_SECRET and at least one AI key
npm install
npm run setup           # tables, demo match, demo logins
npm run dev             # API and WebSocket on :4000
```
In a second terminal:
```bash
cd client
cp .env.local.example .env.local
npm install
npm run dev             # http://localhost:3000
```

All settings are listed in [`server/.env.example`](server/.env.example) and [`client/.env.local.example`](client/.env.local.example). For a second instance, use the same database and Redis with `PORT=4001 SIMULATOR=off`.

## Tests
In `server`: `npm test` (answer and moderation rules), `npm run smoke` (API and WebSocket contract against a running server, set `API_URL` for another host), `npm run check:ai` (AI keys).

## API
Required: `GET /api/health`, `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/matches`, `GET /api/matches/:id/balls?since=`, `WS /ws?matchId=&since=`, `POST /api/matches/:id/predictions`, `GET /api/matches/:id/leaderboard`, `POST /api/matches/:id/chat`, `POST /api/matches/:id/ask`, `POST /api/matches/:id/simulate` (admin).

Extra: `GET .../chat`, `GET .../summary`, `GET .../predictions/mine`, `POST .../push`, `GET /api/push/key`.

## Feature status (28 Dec 2026)
| Item | Status |
|---|---|
| M1 Auth and roles | Done |
| M2 Live feed and scoreboard | Done |
| M3 Realtime and resync | Done. Local test: 1,000 sockets, under 200 ms |
| M4 Predictions | Done. Only the next over is open |
| M5 Chat, rate limit, moderation | Done. AI moderation tested with a fake provider |
| M6a Commentary | Template line when AI is unavailable, over quota or nobody is watching |
| M6b Ask | Done for supported question types; others are rephrased by AI or refused |
| M7 Product quality | Done. 360 px and automated accessibility scan in headless Chromium |
| G1 Two instances with Redis | Done |
| G2 Innings summary | Done. AI wording not verified with a real model |
| Offline scorecard | Tested in headless Chromium |
| Wicket push, voice Ask | Built; not tested on a real device |

See [ARCHITECTURE.md](ARCHITECTURE.md) for design and trade-offs.

## AI usage log
**In the product** (Groq, Gemini or OpenRouter, tried in that order): ball commentary, rephrasing unusual questions, chat moderation and innings summaries. Scores and answers are calculated in code.

**In development**
| When | Tool | Work | Checks |
|---|---|---|---|
| 25–26 Dec | `ADD TOOL NAME` | Step-by-step build of API, hub, simulator and client from the brief | End-to-end checks with a faked AI provider |
| 28 Dec | Claude (claude.ai) | UI redesign, 3D pitch, leaderboard and result animations, voice fix; Ask refusals, AI rephrasing and two-player questions; next-over-only predictions; stronger moderation and Groq support; tests and documents | Unit and contract tests, headless browser |

### My own part
- Chose the stack (Next.js, Express, `ws`, Postgres with Prisma, Redis) and an AI setup that falls back between providers.
- Ran the app locally and tested the live scoreboard and feed, predictions and leaderboard, "Ask the match" and voice.
- Found and reported bugs: repeating voice answers, a prediction message that never cleared, "second highest" being read as "second innings", and "most number of balls" being refused.
- Directed the changes: a more professional match-centre layout, the 3D pitch, a better leaderboard with animations, and a check of every requirement in the brief.