# Retro Synthwave (Nest + TypeScript)

Neon synthwave arcade game served by a NestJS backend (TypeScript) with a simple leaderboard API.

## Setup

```bash
npm install
```

## Run (dev)

```bash
npm run dev
```

Open http://localhost:3000

## Build + Run (prod)

```bash
npm run build
npm run start
```

## API

- `GET /api/leaderboard` → top scores
- `POST /api/score` `{ "name": "YOU", "score": 12345 }` → stores score and returns updated leaderboard

