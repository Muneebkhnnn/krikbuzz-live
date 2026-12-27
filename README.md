# Krikbuzz Live: handoff notes
**New chat:** upload this zip and say "Read README.md and continue from Next step". Update this file after every step.

## Brief (graded by hidden tests; deadline under 3 days from 25 Dec 2026)
Real-time cricket match centre, mobile-first.
Contract:
- GET /api/health -> {status:"ok"}
- POST /api/auth/signup {email,password,name}, /login {email,password} -> {token,user}; Bearer auth
- GET /api/matches; GET /api/matches/:id/balls?since=<seq> -> {balls}
- WS /ws?matchId=&since=; ball messages have type "ball" and increasing integer seq
- POST /api/matches/:id/predictions {innings,over,bucket: "0-5"|"6-10"|"11+"}
- GET .../leaderboard; POST .../chat {text}; POST .../ask {question} -> {answer}
- POST .../simulate (admin only)

Mandatory: M1 auth, roles fan/admin enforced on server. M2 balls stored with seq; runs, wickets, overs (legal balls only), run rate. M3 fan-out under 1s; resync missed balls in order before live. M4 predict before over, locked at over start, one per fan per over, 10 right / 3 next bucket, live leaderboard. M5 chat, 5 msgs/10s, AI moderation (422). M6 (a) AI commentary line per ball from ball data only, never blocking the feed; (b) Ask answers from stored data only, never invents numbers, refuses otherwise. M7 responsive, loading/empty/error states, keyboard and screen reader basics.
Good to have: G1 Redis pub/sub across 2 instances; G2 AI innings summary with 3 highlights.
Bonus: wicket push notifications, offline PWA scorecard, voice Ask.
Also required: always-live looping match id "demo", at least one ball every 3s.

## Decisions
JavaScript (ESM). Express 5, plain ws (not Socket.IO), Postgres + Prisma 6, Gemini (REST, src/llm.js), Next.js frontend, Redis optional (REDIS_URL).
Assumptions: overs are 1-based; "next bucket" means adjacent; each demo loop is a new `game`, seq never resets; admin comes from seed; any future over of the current game can be predicted; moderation falls back to a word list if both AI providers fail.

## Code (server/src)
index (app, match routes), auth, hub (WS + resync), simulator, predictions (scoring), routes (predictions, leaderboard, chat), llm, db, seed, insights.
Extra: GET .../chat (last 50); WS also sends type "chat", "leaderboard" and "commentary" {seq, commentary}. GET .../summary?innings= (our own route, latest completed innings). Ask needs auth and returns stored-fact sentences (Gemini only picks them), current game only. Commentary: batches of 3, only while someone watches; background AI capped (Gemini 10/min, OpenRouter 20/day). Innings summary pushed as type "summary". Host: npm install; npm run deploy:db (once); npm start. Node 22+. AI (src/llm.js): Gemini first; on 429 use OpenRouter (openrouter/free) and retry Gemini after 60s. OpenRouter free cap: 20/min, 50/day (1000/day after $10 credits). Each ball has a `score` snapshot.

## Run
docker compose up -d; cd server; cp .env.example .env; npm install; npm run setup; npm run dev

## Status (26 Dec 2026)
All features in the brief are written (M1-M7, G1, G2, push, offline scorecard, voice Ask).

Tested on 26 Dec with real Postgres and Redis on 2 instances, AI faked at the fetch call (no keys or AI network in the sandbox)
- 38 end-to-end checks pass, including: viewer only on instance 2 still gets AI commentary, 429 falls back to OpenRouter, a ball at least every 3s while AI is slow.
- Client: production build; headless Chromium at 360px (dev and prod) for feed, card, sign up, predict, chat, Ask and offline reload. Voice was checked earlier with a faked mic.
- Tables, admin and demo match: created from the Prisma schema with the WASM engine + psql, then seeded with src/seed.js. Native Prisma binaries could not be downloaded, so `npm run setup` itself is still unproven.

Fixed in this pass: Predict no longer offers a locked over during the last over of innings 2; Enter in the name field signs up instead of logging in. Added `npm run check:ai` and .gitignore.

## Left to do
- [ ] **Next step (needs your machine):** docker compose up -d; cd server; cp .env.example .env and add GEMINI_API_KEY, OPENROUTER_API_KEY, JWT_SECRET, ADMIN_PASSWORD; npm install; npm run check:ai (both should say "works"); npm run setup; npm run dev; then the client. Paste any errors into the chat.
- [ ] With real keys, check by eye: commentary reads well (lines without the batter or bowler name, or with made-up numbers, are replaced by plain ones), abusive Hinglish is blocked, Ask picks the right facts
- [ ] Check on a real phone: layout, keyboard, microphone, wicket push delivery (needs VAPID keys and HTTPS)
- [ ] Deploy: server on a host that does not sleep, Postgres, Redis (only needed for 2 instances), client with NEXT_PUBLIC_API_URL. Server: npm install; npm run deploy:db (once); npm start
- [ ] Check submission instructions: live URL, repo, admin login

Client: cd client; cp .env.local.example .env.local; npm install; npm run dev
2nd instance: PORT=4001 SIMULATOR=off (same DB and REDIS_URL).

## Testing
In `server`: `npm test` runs the rule tests (answers, refusals, moderation). With the server running, `npm run smoke` checks the API and WebSocket contract (set `API_URL` for another host or a second instance).

## AI notes
- Providers are tried in order: Groq, Gemini, OpenRouter. Any one key is enough, and `npm run check:ai` tests them.
- Commentary needs one call per `AI_BATCH` balls, only while someone is watching. Free daily quotas run out within hours, so use a paid key for long sessions. Without AI, template lines keep the feed live.
- Ask answers common questions from stored balls, refuses forecasts and off-match questions, and blocked words are rejected even when AI is down.
