# BotBot Roadmap

How the codebase is built to change, what ships next, and where each feature lands.
Use this together with [CONTRIBUTING.md](CONTRIBUTING.md) (dev workflow + quality gates).

---

## 1. How to modify the code (extension points)

The architecture keeps every concern in one place, so most features are additive.
**Rule of thumb: change the contract first, then each implementation, then the UI —
TypeScript keeps them in sync.**

### Add a screen or route
1. Create `src/app/(main)/your-screen.tsx` (or a nested folder for params, e.g. `thing/[id].tsx`).
2. Register it in `src/app/(main)/_layout.tsx` (`<Stack.Screen name="thing/[id]" … />`).
3. Link to it with `router.push({ pathname: '/thing/[id]', params: { id } })`.
4. Include loading/empty/error/offline states — required by the project's zero-stub rule.

### Add a workflow card in chat (approval, file, …)
1. Define the card shape in `src/types/models.ts` (discriminated union on `kind`).
2. Render it in `src/components/messages/Cards.tsx` — use the `makeStyles(colors)`
   factory so dark mode works automatically; wire actions to `api.resolveCard(...)`.
3. Emit it from the engine: add a branch in `src/engine/buildScript.ts`
   (or extend `cardResolutionEvents` for post-action continuations).
4. Handle it in **both** backends: `src/api/http.ts` (real) and
   `src/api/mock/storeApi.ts` (mock replay) — they share the `ReplySink` contract
   (`src/api/types.ts`), so the chat screen never changes.
5. Add a routing test in `src/__tests__/engine.spec.ts`.

### Add an API endpoint / capability
1. Extend the `Api` interface in `src/api/types.ts` (this is the single contract).
2. Implement in `src/api/http.ts` (path, method, error mapping).
3. Implement in `src/api/mock/storeApi.ts` (in-memory behavior + store dispatches).
4. If it needs state: add to the reducer (`src/store/state.ts` action + case),
   persist it via `PersistedState` if it should survive restarts.
5. Cover both implementations in `src/api/__tests__/`.

### Add a Bot capability (engine feature)
1. Add a route branch in `src/engine/buildScript.ts` — pure function, deterministic.
2. Events available: `say · meta(delayMs) · card · files · usage-delta · routine-created · computer`.
3. Test in `src/__tests__/engine.spec.ts` (prompt → expected events).

### Add a setting
1. Add the field to `Settings` in `src/types/models.ts` + default in
   `seedSettings()` (`src/api/mock/seed.ts`).
2. Persist through `PATCH_SETTINGS` (already generic) — hydrate/merge works automatically.
3. Add the control to the right screen under `src/app/(main)/settings/`
   (reuse `Switch` / `Segmented` from existing screens).

### Change look & feel
- **All** colors, radii, spacing, typography and motion live in `src/theme/tokens.ts`.
  Never hardcode a hex value in a screen; use `useTheme()` + tokens.
- Light-first: verify every changed screen in **both** themes (Settings → Appearance).

### Add a language
1. Add the locale to the list in `src/app/(main)/settings/language.tsx`.
2. Introduce a string catalog (`src/i18n/`) when translations land — see v1.2 below.

---

## 2. Release train

| Version | Scope | Entry criteria |
|---|---|---|
| **v1.0.0** *(shipped)* | Full app baseline: all screens, mock backend, offline, theming, tests, CI APK | typecheck + lint + tests green, web export builds |
| **v1.1** *(shipped)* | Real backend: reference server (`server/`) implementing the README endpoint contract, provider adapters (OpenAI/Anthropic/xAI), session-token + API-key auth, `/stt` speech-to-text, live-mode client sync | contract tests pass against the server; mock parity |
| **v1.2** | Internationalization: string catalogs per locale (18 locales already selectable), RTL layout audit, locale-aware dates/numbers | no hardcoded user-facing strings in `src/app/**` |
| **v1.3** | Push notifications: Expo Notifications, per-bot channels, approval prompts as notifications, quiet hours | works with mock backend via local notifications |
| **v1.4** | Rich media & performance: attachment upload progress, image compress, message list virtualization metrics, bundle budget < 1 MB per route chunk | perf budget documented in PR template |
| **v1.5** | Platform depth: Android share-target intent, app lock (biometrics), home-screen widget for unread, quick-settings tile | device QA checklist passes |
| **v1.6** | Collaboration: group roles/admin, @mention autocomplete, message forward/copy-selection, thread pinning | accessibility + a11y labels verified |

Cut a release any time: tag `vX.Y.Z` on `main` → the **Build APK** workflow
(`.github/workflows/build-apk.yml`) runs quality gates + `assembleRelease` →
attach the artifact with `gh release create vX.Y.Z artifacts/botbot-release.apk`.

---

## 3. Standing engineering goals

- **Zero stubs**: every control works end-to-end; loading/empty/error/offline/success
  states are mandatory for new screens.
- **No secrets in source**: everything through `EXPO_PUBLIC_*` env config.
- **Mock parity**: the keyless mock backend must stay a faithful stand-in for the
  real API — new `Api` methods get both implementations in the same PR.
- **Dark-safe by default**: styles go through `makeStyles(colors)` / tokens.
- **RN-only screens**: no DOM elements (`<span>`, `<div>`) in `src/app/**` —
  breaks native builds; use `Pressable`/`View`/`Text`.
- **Gates stay green**: `npm run typecheck && npm run lint && npm test` must pass
  before every merge (CI enforces this on PRs).
- **Bundle discipline**: keep route chunks small; prefer lazy/`require` for heavy
  optional native modules (see clipboard/web-browser usage in chat).

---

## 4. Known gaps / honest backlog

- UI copy is English-only; the language screen persists the choice but v1.2 adds
  the actual catalogs.
- Release signing: CI artifacts are debug-keystore-signed (fine for testing);
  add a GitHub secret-based signing step (or manual `key.properties`) before
  Play Store distribution — README → "Signing a release build".
- Reference server lives in `server/` (`npm run server`); it honors README →
  "Backend contract" and ships with contract tests (`npm run test:server`).
  Any other backend implementing the same paths is a drop-in replacement.
- Voice dictation in live mode records real audio → `POST /stt`; without a
  configured `LLM_API_KEY` on the server it returns an honest error instead
  of a fake transcript.
