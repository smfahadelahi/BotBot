# BotBot v2.0.1

Update over 2.0.0 — everything from PR #6, plus a version bump so Android
installs it as an upgrade (`versionCode 3`).

## Highlights

- **New: AI Provider & API Key screen** — Settings → API mode is now a full
  screen: switch between **Demo** and **Live** mode, pick **OpenAI**,
  **Google Gemini**, **Anthropic Claude**, or **OpenRouter / any
  OpenAI-compatible endpoint**, enter your key (masked, show/hide, stored in
  the device Keychain via expo-secure-store), choose the model, and hit
  **Test connection** for a clear success/error result. No `.env` edits, no
  server required.
- **Chat engine fixes** — Live mode routes messages straight to the selected
  provider with each Bot's role as the system prompt; typing indicator while
  waiting; in-chat error banners for missing/invalid keys, rate limits,
  provider outages and network failures (**never fail silently**); Demo mode
  replies offline in under a second.
- **Android keyboard fix** — `softwareKeyboardLayoutMode: resize` so the
  message input stays visible above the keyboard while typing.
- **Placeholder cleanup** — profile name is editable (Settings → Account),
  device names come from the real device (`expo-device`) with a generic
  fallback instead of hardcoded "Pixel 9", version row reads the app config.

## Install

Download `botbot-release.apk` below and open it on your phone
(allow installs from unknown sources if prompted). This build upgrades over
any previous BotBot install (`versionCode 3`).
