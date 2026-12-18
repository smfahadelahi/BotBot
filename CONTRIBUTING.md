# Contributing to BotBot

Development workflow, invariants, and the checklist every change goes through.

## Setup

```bash
npm ci            # install (Node 20+)
cp .env.example .env   # optional — mock mode works with no edits
npm run web       # dev server (web preview)
npm run android   # or: npx expo start → Expo Go on device
```

## Daily commands

| Command | Purpose |
|---|---|
| `npm run start` / `web` / `android` / `ios` | dev server |
| `npm run typecheck` | strict `tsc --noEmit` |
| `npm run lint` | ESLint (expo flat config, `eslint.config.js`) |
| `npm test` | Jest unit tests (jest-expo) |
| `npm run export:web` | production web bundle sanity build |
| `npm run build:apk` | local Android APK (needs Android SDK + JDK 17) |

## Before you push (CI runs the same gates)

```bash
npm run typecheck && npm run lint && npm test
```

All three must be clean. GitHub Actions
([`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml)) runs them
on every PR **before** the expensive Gradle step, then uploads
`botbot-release.apk` as an artifact.

## Code invariants (enforced by review + lint)

1. **No stubs.** Buttons navigate, sheets apply, cards resolve. Every screen
   handles loading / empty / error / offline / success.
2. **No secrets in source.** Config only via `EXPO_PUBLIC_*` env vars
   (documented in `.env.example`). `src/config/env.ts` must keep *literal*
   `process.env.EXPO_PUBLIC_*` reads so Metro can inline them.
3. **Both backends, one contract.** Anything added to `Api`
   (`src/api/types.ts`) is implemented in `src/api/http.ts` **and**
   `src/api/mock/storeApi.ts`. The mock must keep working keyless.
4. **Tokens only for styling.** No hardcoded colors/radii in screens;
   `useTheme()` + `src/theme/tokens.ts`. Components that own their styles use
   `makeStyles(colors)` so dark mode follows automatically.
5. **React Native only in routes.** No DOM elements (`<span>`, `<div>`,
   `window.*` guards aside) inside `src/app/**` — native crashes.
6. **Reducer is pure.** State changes go through actions in
   `src/store/state.ts`; persistence is the `PersistedState` subset only —
   runtime state (`online`, `typing`, `computer`) never persists.
7. **Engine stays deterministic.** `buildScript` is a pure function of
   (prompt, history, usage) — no I/O, testable in isolation.

## Pull request checklist

- [ ] `npm run typecheck` — 0 errors
- [ ] `npm run lint` — 0 problems
- [ ] `npm test` — all green (new behavior → new tests)
- [ ] New screens have all five states (loading/empty/error/offline/success)
- [ ] Both themes checked if UI changed (Settings → Appearance toggles quickly)
- [ ] API changes implemented in `http.ts` **and** `mock/storeApi.ts`
- [ ] User-facing strings rebrand-safe (product name is **BotBot**)
- [ ] Docs updated: README (commands/endpoints), ROADMAP.md if scope shifts

## Commit style

Small, logical commits — one concern each (scaffold / foundation / api /
engine+store / components / routes / tests / build). Reference the area in the
subject: `feat(chat): …`, `fix(settings): …`, `test(engine): …`.

## Releases

1. Merge to `main` with all gates green.
2. Tag: `git tag v1.2.3 && git push origin v1.2.3`.
3. The tag triggers **Build APK** → quality gates → `assembleRelease`.
4. Download the workflow artifact and publish:
   ```bash
   gh release create v1.2.3 artifacts/botbot-release.apk \
     --title "BotBot v1.2.3" --notes-file CHANGELOG-snippet.md
   ```

See [ROADMAP.md](ROADMAP.md) for the feature plan and the extension-point guide.
