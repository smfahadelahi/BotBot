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
#   → leave everything as-is to run 100% offline against the bundled mock agent,
#     or fill EXPO_PUBLIC_API_BASE_URL / EXPO_PUBLIC_API_KEY and set
#     EXPO_PUBLIC_MOCK_MODE=false to talk to a real backend.

# 3. Start the dev server (web preview)
npm run web          # or: npx expo start  → scan the QR with Expo Go
```

### Environment variables (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | *(empty)* | Base URL of the BotBot backend, no trailing slash |
| `EXPO_PUBLIC_API_KEY` | *(empty)* | Sent as `Authorization: Bearer <key>` on every request |
| `EXPO_PUBLIC_MOCK_MODE` | `true` | `true` = bundled mock agent (no keys needed), `false` = real backend |
| `EXPO_PUBLIC_LLM_API_KEY` | *(empty)* | Provider key used **server-side** by a reference backend — never embedded in app traffic |
| `EXPO_PUBLIC_LLM_PROVIDER` | `mock` | `openai` / `anthropic` / `xai` / `mock` |
| `EXPO_PUBLIC_API_TIMEOUT` | `30` | Request timeout in seconds |

> **No secrets are hardcoded.** All keys and URLs come from env config; `.env.example` documents
> every variable. With `EXPO_PUBLIC_MOCK_MODE=true` the app runs fully keyless.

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

`EXPO_PUBLIC_API_BASE_URL` must serve:

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/challenge`, `POST /auth/verify`, `POST /auth/signout`, `GET /me` |
| Bots | `GET/POST /bots`, `PATCH/DELETE /bots/:id` |
| Conversations | `GET /conversations`, `POST /conversations`, `GET /conversations/:id/messages` |
| Chat | `POST /conversations/:id/messages`, `GET /conversations/:id/stream` (SSE: `event:`/`data:` frames), `POST /messages/:id/retry`, `POST /messages/:id/card` |
| Routines | `GET/POST /routines`, `PATCH/DELETE /routines/:id` |
| Library | `GET /library` |
| Settings | `GET/PATCH /settings`, `GET/PATCH /usage`, `POST /usage/reset` |
| Devices | `GET /devices`, `PATCH /devices/:id`, `DELETE /devices/:id` |
| Permissions & rules | `GET/POST /permissions`, `GET/POST/DELETE /rules`, `PATCH /settings/auto-review` |
| Misc | `POST /purchase`, `POST /link`, `POST /feedback`, `DELETE /account`, `POST /stt` (multipart audio → transcript) |

Errors: JSON `{ "message": "…" }` with status codes mapped to typed client errors
(`unauthorized`, `rate_limited`, `server`, `timeout`, `network`, …) — every one has a user-facing
message in the UI. Auth: `Authorization: Bearer <EXPO_PUBLIC_API_KEY>` (or session token).

---

## Testing

```bash
npm test
```

Covers: script engine routing (greetings, files, approvals, routines, computer sessions),
HTTP client (timeouts, retry/backoff, 4xx mapping, SSE parsing), mock backend contract
(auth, streaming, card continuations, routines, settings, devices, rules), store reducer
(hydration, message lifecycle, computer state, reset), and env config integrity.

## Quality gates

- `npm run typecheck` → **0 errors** (strict)
- `npm run lint` → **0 problems**
- `npm test` → **all green**
- `npm run export:web` → production bundle builds cleanly
