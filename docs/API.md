# Krikbuzz Live – REST & WebSocket API Reference

Base URL: `http://localhost:4000`
WebSocket URL: `ws://localhost:4000/ws?matchId=<id>&since=<seq>`

All authenticated routes accept:
`Authorization: Bearer <jwt_token>`

## Health
- `GET /api/health` → `{ "status": "ok", "instance": "...", "redis": "connected|fallback", "ai": { ... } }`

## Authentication
- `POST /api/auth/signup` — Body: `{ "email": "...", "password": "...", "name": "..." }` → `201 { token, user }`
- `POST /api/auth/login` — Body: `{ "email": "...", "password": "..." }` → `200 { token, user }`
- `GET /api/auth/me` *(Auth)* → Current user profile, global stats, and recent predictions.

## Matches & Live Feed
- `GET /api/matches?status=LIVE|UPCOMING|COMPLETED` → `{ matches: [...] }`
- `GET /api/matches/:id` → Full match detail with live scoreboard, batting & bowling scorecards, Playing XI, over summaries, AI innings summaries, and recent balls.
- `GET /api/matches/:id/balls?since=<seq>&innings=<1|2>&over=<0-based>` → `{ balls: [...] }` ordered strictly by ascending `seq`.

## Predictions & Leaderboard
- `POST /api/matches/:id/predictions` *(Auth)* — Body: `{ "innings": 1, "over": 5, "bucket": "6-10" }` (Valid buckets: `"0-5"`, `"6-10"`, `"11+"`). Returns `409` if over already started or duplicate submission.
- `GET /api/matches/:id/predictions` → Current match prediction state and logged-in user's predictions.
- `GET /api/matches/:id/leaderboard?period=DAILY|WEEKLY|OVERALL`
- `GET /api/leaderboard?period=DAILY|WEEKLY|OVERALL`

## Live Fan Chat & AI Moderation
- `GET /api/matches/:id/chat` → Recent approved chat history.
- `POST /api/matches/:id/chat` *(Auth, Rate limit: 5 msgs / 10s)* — Body: `{ "text": "..." }`
  - Returns `201 { message }` when allowed and broadcasts over WebSocket.
  - Returns `422 { error, reason, provider }` when rejected by moderation.
  - Returns `429` when rate limit is exceeded.

## Ask the Match (Grounded AI)
- `POST /api/matches/:id/ask` — Body: `{ "question": "Who is the top scorer?" }` → `{ answer, provider, model, isFallback, groundedOnBalls }`
- `GET /api/matches/:id/ask/history` → Recent Q&A history.

## Simulator Control (ADMIN Only)
- `POST /api/matches/:id/simulate` *(Auth: ADMIN)* — Body: `{ "action": "start" | "stop" | "restart" | "tick", "intervalMs"?: 3000 }`

## Admin Dashboard Endpoints (ADMIN Only)
- `GET /api/admin/overview`
- `GET /api/admin/users`
- `GET /api/admin/teams`
- `POST /api/admin/teams`
- `POST /api/admin/players`
- `POST /api/admin/matches`
- `PATCH /api/admin/matches/:id`
- `GET /api/admin/chat`
- `DELETE /api/admin/chat/:messageId`
- `GET /api/admin/simulators`

## WebSocket Protocol
Connect to `/ws?matchId=<id>&since=<seq>` (optional `&token=<jwt>`).

Server messages (JSON):
- `{ "type": "connected", "matchId": "demo", "instance": "...", "since": 0 }`
- `{ "type": "ball", "seq": 12, "matchId": "demo", "ball": { ... }, "replay"?: true }`
- `{ "type": "commentary_update", "matchId": "demo", "ballId": "...", "seq": 12, "aiCommentary": "..." }`
- `{ "type": "scoreboard", "matchId": "demo", "scoreboard": { ... } }`
- `{ "type": "chat", "matchId": "demo", "message": { ... } }`
- `{ "type": "notification", "matchId": "demo", "event": "WICKET|INNINGS_END|MATCH_END", "title": "...", "body": "..." }`
- `{ "type": "prediction_scored", "matchId": "demo", "innings": 1, "over": 5, "actualRuns": 8, "bucket": "6-10" }`
