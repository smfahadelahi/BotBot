/**
 * Runtime configuration. Every value comes from the environment — no secrets
 * are ever hardcoded in source. See `.env.example`.
 *
 * NOTE: keys are read with literal `process.env.EXPO_PUBLIC_*` access so the
 * Metro/Expo build can inline them at bundle time.
 */

function pickString(raw: string | undefined, fallback: string): string {
  return raw === undefined || raw === '' ? fallback : raw;
}

function pickBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw === '') return fallback;
  return raw === 'true' || raw === '1' || raw === 'yes';
}

function pickInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const env = {
  /** Base URL of the BotBot backend (no trailing slash). */
  apiBaseUrl: pickString(process.env.EXPO_PUBLIC_API_BASE_URL, '').replace(/\/+$/, ''),
  /** Bearer key attached to every request. */
  apiKey: pickString(process.env.EXPO_PUBLIC_API_KEY, ''),
  /** When true the app runs against the bundled mock backend. */
  mockMode: pickBool(process.env.EXPO_PUBLIC_MOCK_MODE, true),
  /** Backend-side LLM configuration (only used by server/). */
  llmApiKey: pickString(process.env.EXPO_PUBLIC_LLM_API_KEY, ''),
  llmProvider: pickString(process.env.EXPO_PUBLIC_LLM_PROVIDER, 'mock'),
  /** Request timeout in seconds. */
  timeoutSec: pickInt(process.env.EXPO_PUBLIC_API_TIMEOUT, 30),
} as const;

export function assertEnvIntegrity(): string[] {
  const problems: string[] = [];
  if (!env.mockMode) {
    if (!env.apiBaseUrl) problems.push('EXPO_PUBLIC_API_BASE_URL is required when EXPO_PUBLIC_MOCK_MODE=false');
    else if (!/^https?:\/\//.test(env.apiBaseUrl)) problems.push('EXPO_PUBLIC_API_BASE_URL must start with http(s)://');
  }
  return problems;
}
