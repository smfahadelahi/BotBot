# BotBot reference backend

Deployable implementation of the endpoint contract documented in the root
[README → "Backend contract"](../README.md#backend-contract-real-mode). Node 20+, Express,
zero build step — plain ESM JavaScript.

```bash
cd server
npm install
npm start                    # http://localhost:3000
npm test                     # contract tests (node:test)
```

Then point the app at it:

```bash
# in the repo root
npm run server               # from root: same thing
# .env:
EXPO_PUBLIC_MOCK_MODE=false
EXPO_PUBLIC_API_BASE_URL=http://localhost:3000
```

## What's inside

| File | Responsibility |
|---|---|
| `src/index.js` | process entry: config → app → listen, graceful shutdown |
| `src/app.js` | Express factory (used by tests on an ephemeral port) |
| `src/config.js` | env parsing (`.env.example` documents every variable) |
| `src/store.js` | JSON-file persistence (`DATA_FILE`, debounced writes) |
| `src/auth.js` | email challenge → 6-digit code → session token; API-key middleware |
| `src/engine.js` | port of the app's script engine — deterministic reply scripts |
| `src/llm.js` | provider adapters: `openai` / `anthropic` / `xai` (fetch-based) |
| `src/routes.js` | every REST endpoint + the SSE reply stream + card resolution |
| `test/server.test.js` | contract tests (auth, streaming, cards, CRUD, key enforcement) |

## Modes

- **Scripted agent (default, `LLM_PROVIDER=mock`)** — replies come from the same
  deterministic engine as the app's offline mode, streamed over SSE with identical
  frames (`delta`/`meta`/`card`/`routine`/`files`/`usage`/`computer`/`done`). Full
  mock parity: approvals, drafts, permissions, routines and computer sessions all work.
- **Real LLM answers** — set `LLM_PROVIDER=openai|anthropic|xai` and `LLM_API_KEY`
  (optional `LLM_MODEL`, `LLM_BASE_URL`). The engine's *default* branch is replaced by
  a provider completion; scripted branches (approvals, cards, files…) stay scripted so
  the UX contract never breaks. Falls back to the script if the provider errors.
- **Speech-to-text** — `POST /stt` streams the recording to an OpenAI-compatible
  `/audio/transcriptions` endpoint when a key is configured; otherwise returns an
  honest `400` (no fake transcripts).

## Auth

- `AUTH_MODE=open` (default): any 6-digit code verifies — local development.
- `AUTH_MODE=code`: only `AUTH_CODE` verifies — share it with testers; the code is
  printed to the server log.
- `API_KEY=…`: locks the API down — every request must send
  `Authorization: Bearer <API_KEY>` **or** a valid session token (the app sends
  `EXPO_PUBLIC_API_KEY` from its own env). Empty = open local server.
- `GET /auth/browser?email=` issues a session and redirects to the app's
  `botbot://auth` scheme (same flow the app's sign-in screen uses).

## Persistence & tests

Data lives in `DATA_FILE` (default `./data.json`, gitignored via `.gitignore`).
Set `DATA_FILE=` (empty) for memory-only runs — that's what the tests use.
`REPLY_SPEED=0` makes scripted delays instant (also used by tests).

```bash
npm test        # 11 contract tests, < 1s
```

CI runs them alongside the app's jest suite (see `.github/workflows/build-apk.yml`).

## Deploying

Any Node 20+ host works (Railway, Fly.io, a VPS, Docker…):

```bash
PORT=8080 API_KEY=change-me AUTH_MODE=code AUTH_CODE=123456 \
LLM_PROVIDER=openai LLM_API_KEY=sk-… npm start
```

Put it behind TLS, set `API_KEY`, and configure `AUTH_MODE=code` before exposing it
publicly. The web app calls it directly from the browser, so CORS is already enabled
(`Access-Control-Allow-Origin: *` — tighten with a reverse proxy if you need to).
