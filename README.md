# BotBot

**BotBot** is a production-ready AI-agent messaging app for Android, web, and iOS — chat with a team of
autonomous Bots that draft emails, pull files, run routines, and operate a shared cloud computer
with approval gates for anything sensitive.

Package: `com.botbot.app` · Expo SDK 58 · React Native 0.88 · TypeScript (strict)

> **Docs:** [ROADMAP.md](ROADMAP.md) — feature plan + guide to modifying/extending the code ·
> [CONTRIBUTING.md](CONTRIBUTING.md) — dev workflow, invariants, release process

---

## Features

**Messaging & agents**
- Bot list with pinned row, unread badges, long-press pin/hide/delete, per-bot notification modes
- Streaming chat with typing indicator, date separators, reply/quote, reactions, retry on failure
- Workflow cards inline in chat: **approvals** (Allow once / Always allow / Deny), **permissions**
  (Allow / Open Settings / Deny), **drafts** (Send / Discard), **usage warnings**, file deliveries
- Dictation (web speech API on web, real mic recording → `POST /stt` on device) and full-screen
  **voice chat** with mute / hang up / show transcript and a transcript card on hang-up
- Attachments (photos, files), full-screen media viewer, offline queue with auto-flush on reconnect

**Automation**
- Routines (scheduled jobs) with active toggle, run history, edit-via-chat, delete confirmation
- Auto Review settings: master switch + custom *Ask first* / *Allow automatically* rules
- Global search across **all / messages / bots / groups / files / routines**
- Library buckets: Today / This week / Older

**Cloud computer**
- Shared computer viewer with live status (idle / working / needs-you / done), step progress,
  **take over** composer and **I'm done** hand-back, Inspect panel
- Offline error state with retry, disk usage + reset in Settings → Bot computer

**Account & settings**
- Sign in with email → 6-digit verification code (any 6-digit code works in mock mode)
- Onboarding tour → pick your first Bot → paywall with 3 plans (mock purchase)
- Settings suite: account, appearance (system/light/dark + accent), language (18), notifications
  (master + per-bot), connect apps (permission states), devices (rename, execution policy, remove
  computer), usage (weekly %, limit resets), Bot computer, Auto review, feedback, sign out
- Share flow: To: picker → Add note → Sent confirmation, plus deep-link `text` param support
- Light **and** dark themes throughout, haptics, safe-area aware layouts

**Platform**
- Fully functional **mock backend** bundled — the app runs with *zero* credentials
- Real API mode via env config: Bearer auth, 30 s timeouts, retry with backoff, SSE streaming,
  typed error codes with user-facing messages, local persistence + offline detection
- Loading / empty / error / offline / success states on every screen; responsive phone + web layouts

---

## Quick start

```bash
# 1. Install dependencies
npm ci

# 2. Configure the environment (optional — mock mode is the default)
cp .env.example .env
#   → leave everything as-is to run 100% offline against the bundled mock agent.

# 3a. OPTIONAL — run the included reference backend for live mode
cd server && npm install && cd ..
cp server/.env.example server/.env      # add LLM_API_KEY + LLM_PROVIDER for real answers
npm run server                         # → http://localhost:3000
#   then in .env: EXPO_PUBLIC_MOCK_MODE=false, EXPO_PUBLIC_API_BASE_URL=http://localhost:3000

# 4. Start the dev server (web preview)
npm run web          # or: npx expo start  → scan the QR with Expo Go
```

### Environment variables (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | *(empty)* | Base URL of the BotBot backend, no trailing slash — **or just use Settings → API mode in the app** |
| `EXPO_PUBLIC_API_KEY` | *(empty)* | Sent as `Authorization: Bearer <key>` on every request |
| `EXPO_PUBLIC_MOCK_MODE` | `true` | `true` = bundled mock agent (no keys needed), `false` = real backend |
| `EXPO_PUBLIC_API_TIMEOUT` | `30` | Request timeout in seconds |

Server-side variables (`LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `API_KEY`, `AUTH_*`, `PORT`, …)
live in `server/.env.example` — the app never sees them.

> **No secrets are hardcoded.** All keys and URLs come from env config; `.env.example` documents
> every variable. With `EXPO_PUBLIC_MOCK_MODE=true` the app runs fully keyless.
>
> **Direct provider mode:** in the app, open *Settings → API mode* → *Live mode*, choose
> OpenAI / Google Gemini / Anthropic / OpenRouter (or any OpenAI-compatible base URL), paste an
> API key (stored in the Keychain via `expo-secure-store`) and hit **Test connection** — chat then
> calls that provider straight from the device. No `.env` edits, no server required.

---

## Commands

| Command | What it does |
|---|---|
| `npm run start` | Expo dev server (Metro) |
| `npm run web` | Dev server with web target |
| `npm run android` / `ios` | Dev server with native target |
| `npm run typecheck` | `tsc --noEmit` — strict TypeScript, zero errors |
| `npm run lint` | `expo lint` — ESLint (expo config) |
| `npm test` | Jest unit tests (engine, API client, mock backend, reducer, env) |
| `npm run server` | Reference backend on `:3000` (see `server/README.md`) |
| `npm run test:server` | Backend contract tests (auth, SSE replies, cards, CRUD) |
| `npm run export:web` | Production web bundle → `dist/` |
| `npm run doctor` | `expo-doctor` project health check |
| `npm run build:apk` | Local Android APK build (see below) |

---

## Building the APK

### Option A — GitHub Actions (recommended, no local Android SDK needed)

Every push / PR runs [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml):

1. `npm ci` → typecheck → lint → unit tests (fails fast on any error)
2. `expo prebuild --platform android` → `gradlew assembleRelease`
3. Uploads **`botbot-release.apk`** as a workflow artifact (30-day retention)

Download it from the workflow run page → *Artifacts*.

### Option B — Local build script

```bash
# Prereqs: Node 20+, JDK 17/21, Android SDK with ANDROID_HOME set, npm ci done
npm run build:apk             # release → artifacts/botbot-release.apk
npm run build:apk -- --debug  # debug build
```

The script (`scripts/build-apk.sh`) validates prerequisites, runs `expo prebuild`, builds with the
Gradle wrapper, and copies the APK to `artifacts/`.

### Signing a release build

The default output is signed with the debug keystore (fine for testing/`adb install`).
For distribution:

1. `keytool -genkeypair -v -keystore botbot.keystore -alias botbot -keyalg RSA -keysize 2048 -validity 10000`
2. Create `android/key.properties`:
   ```properties
   storeFile=/absolute/path/botbot.keystore
   storePassword=***
   keyAlias=botbot
   keyPassword=***
   ```
3. Reference it from `android/app/build.gradle` (`signingConfigs.release`) and rebuild.

---

## Architecture

```
src/
├─ app/                  # Expo Router screens (auth → onboarding → paywall → main)
│  ├─ _layout.tsx        # providers: Store, Theme, SafeArea, nav theme, splash
│  ├─ sign-in / verify / onboarding / paywall
│  └─ (main)/            # home, chat/[id], search, bot/[id], routine/[id],
│                        # computer, share, new-bot, new-group, settings/*
├─ components/           # Avatar, Button, List, inputs, Feedback (skeleton/empty/
│  │                     # banner/badge/spinner), Sheet, Header,
│  │                     # messages/ (bubble + 8 card kinds),
│  │                     # composer/ (composer, voice-chat overlay)
├─ engine/buildScript.ts # deterministic agent script planner: text → events
├─ api/                  # client.ts (fetch, timeout, retry, SSE), errors.ts,
│  │                     # types.ts (Api contract), http.ts (real backend),
│  │                     # mock/ (seed + full in-memory backend)
├─ store/                # reducer + persistence + module bridge (API ⇄ store)
├─ services/             # chatStream (store-backed ReplySink), dictation
├─ theme/                # tokens (light/dark palettes), ThemeProvider
└─ config/env.ts         # literal EXPO_PUBLIC_* reads (inlined at build time)
```

**Event flow:** `engine.buildScript()` → `EngineEvent[]` (`say · meta · card · files · usage-delta ·
routine-created · computer`) → replayed through the `ReplySink` contract → store dispatches →
UI updates. The mock backend and the real SSE endpoint share the same `Api` interface
(`src/api/types.ts`), so switching `EXPO_PUBLIC_MOCK_MODE=false` changes nothing else.

### Backend contract (real mode)

**Reference implementation: [`server/`](server/README.md)** — run it with `npm run server` and the
app connects out of the box (`EXPO_PUBLIC_MOCK_MODE=false`,
`EXPO_PUBLIC_API_BASE_URL=http://localhost:3000`). Any backend honoring these paths works:

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/challenge`, `POST /auth/verify`, `GET /auth/browser`, `DELETE /auth/session`, `GET /me` |
| Bots | `GET/POST /bots`, `PATCH/DELETE /bots/:id`, `GET /bots/:id/library` |
| Conversations | `GET/POST /conversations`, `PATCH /conversations/:id`, `PUT /conversations/:id/draft`, `POST /conversations/:id/read` |
| Messages | `GET/POST /conversations/:id/messages`, `POST /messages/:id/retry` |
| Streaming | `POST /conversations/:cid/messages/:mid/reply` → SSE frames `delta` · `meta` · `card` · `routine` · `files` · `usage` · `computer` · `done` · `error` |
| Cards | `POST /conversations/:cid/messages/:mid/cards` `{action}` (allow/deny/send/discard/reset) |
| Routines | `GET/POST /routines`, `PATCH/DELETE /routines/:id` |
| Settings & usage | `GET/PATCH /settings`, `PUT /settings/auto-review`, `GET /usage`, `POST /usage/reset` |
| Devices & permissions | `GET /devices`, `PATCH/DELETE /devices/:id`, `PUT /devices/:id/execution`, `GET /phone-permissions`, `PUT /phone-permissions/:id` |
| Rules | `GET/POST /rules`, `DELETE /rules/:id` |
| Account | `POST /billing/purchase`, `POST /account/link`, `POST /feedback`, `DELETE /account` |
| Voice | `POST /stt` (multipart `audio` → `{text}`) |

Errors: JSON `{ "message": "…" }` with status codes mapped to typed client errors
(`unauthorized`, `rate_limited`, `server`, `timeout`, `network`, …) — every one has a user-facing
message in the UI. Auth: `Authorization: Bearer <session token>` (or `EXPO_PUBLIC_API_KEY`).

---

## Testing

```bash
npm test
```

App tests (`npm test`): script engine routing (greetings, files, approvals, routines, computer sessions),
HTTP client (timeouts, retry/backoff, 4xx mapping, SSE parsing), mock backend contract
(auth, streaming, card continuations, routines, settings, devices, rules), store reducer
(hydration, message lifecycle, computer state, reset), env config integrity, and live-mode
bootstrap/sync. Backend tests (`npm run test:server`): auth challenge/verify, API-key 401,
SSE reply streams, card resolution continuations, routines/settings/rules/devices CRUD.

## Quality gates

- `npm run typecheck` → **0 errors** (strict)
- `npm run lint` → **0 problems**
- `npm test` → **all green**
- `npm run export:web` → production bundle builds cleanly
