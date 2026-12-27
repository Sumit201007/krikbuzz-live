# Krikbuzz Live – AI Powered Cricket Match Centre

> **Every Ball. Every Moment. Powered by AI.**

A full-stack, real-time cricket match centre featuring an autonomous backend ball engine (`demo` match), reconnect-safe WebSockets with Redis Pub/Sub horizontal scaling, over-by-over predictions & leaderboards, AI-moderated fan chat, grounded **Ask the Match** AI assistant, voice input/TTS, PWA support, and a role-protected Admin Dashboard.

## Architecture & Tech Stack

- **Frontend (`frontend/`)**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons, Recharts, React Hook Form, Zod, Light/Dark Mode, PWA Service Worker
- **Backend (`backend/`)**: Node.js, Express, TypeScript, Prisma ORM, `ws` WebSocket Hub, Redis (`ioredis` Pub/Sub + caching + sliding-window rate limiting with automatic local fallback), JWT + bcrypt
- **Database (`prisma/`)**: PostgreSQL (`schema.prisma`, `seed.ts`) with full relational modeling, unique constraints, indexes, and transaction-safe prediction scoring
- **AI Layer (`backend/src/modules/ai/ai.service.ts`)**: Flexible multi-provider fallback supporting **Google Gemini**, **Groq**, **OpenRouter**, and **AWS Bedrock**, with strictly grounded deterministic fallbacks when API keys are omitted
- **DevOps (`docker/`, `docker-compose.yml`)**: Multi-instance setup (`backend-1` + `backend-2` behind Nginx + Redis Pub/Sub + PostgreSQL + Next.js frontend)

## Quick Start (Docker Compose – Recommended)

```bash
cd krikbuzz-live
cp .env.example .env
docker compose up --build -d
```

- Frontend: http://localhost:3000
- Backend API Gateway (Nginx load-balancing 2 instances): http://localhost:4000
- WebSocket Endpoint: `ws://localhost:4000/ws?matchId=demo&since=0`
- Health Check: http://localhost:4000/api/health

## Local Development Setup

```bash
cd krikbuzz-live
cp .env.example .env

# Install workspace dependencies
npm install

# Generate Prisma Client, push schema & seed database (requires PostgreSQL)
npm run prisma:generate
npm run prisma:push
npm run prisma:seed

# Run both backend and frontend in dev mode
npm run dev
```

### Default Seeded Accounts

| Role  | Email                  | Password    |
|-------|------------------------|-------------|
| ADMIN | `admin@krikbuzz.live`  | `Admin@123` |
| FAN   | `fan@krikbuzz.live`    | `Fan@123`   |

## Configuring Real AI Providers

Set one or more keys in `.env` (fallback order controlled by `AI_FALLBACK_ORDER`):

```env
AI_PROVIDER=gemini
AI_FALLBACK_ORDER=gemini,groq,openrouter,bedrock
GEMINI_API_KEY=...
GROQ_API_KEY=...
OPENROUTER_API_KEY=...
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
```

If no AI API key is configured, the platform automatically uses:
- Deterministic fact-grounded commentary templates
- Rule-based abuse/harassment/spam chat moderation (returning HTTP `422`)
- Strictly database-grounded **Ask the Match** statistical query engine

## Running Tests

```bash
# Unit tests (cricket math, scorecards, AI moderation & grounding)
npm test

# End-to-end API contract verification (requires running backend + DB)
node tests/e2e-api.mjs

# 50 simultaneous WebSocket clients + replay latency test
node tests/load-ws.mjs
```

See [docs/API.md](docs/API.md) for the complete REST and WebSocket API specification.
