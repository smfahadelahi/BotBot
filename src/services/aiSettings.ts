/**
 * Runtime AI provider configuration — set from Settings → API mode, no
 * `.env` editing required.
 *
 * - Non-sensitive fields (mode, provider, model, base URL) → AsyncStorage.
 * - The API key → expo-secure-store (Keychain/Keystore) on native,
 *   AsyncStorage on web (SecureStore has no web implementation).
 *
 * The module keeps a synchronous in-memory cache so hot paths (getApi,
 * resolveBackend) can read the current configuration without awaiting I/O.
 * `loadAiSettings()` must run once during app hydration.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { env } from '@/config/env';

export type AiMode = 'demo' | 'live';
export type AiProvider = 'openai' | 'gemini' | 'anthropic' | 'openrouter';

/**
 * Which chat backend the app should use right now:
 *  - demo         → bundled offline agent (mock cards/routines)
 *  - direct       → the selected AI provider, called straight from the app
 *  - server       → the BotBot backend at EXPO_PUBLIC_API_BASE_URL
 *  - unconfigured → live mode with no key and no server (shows an error)
 */
export type ChatBackend = 'demo' | 'direct' | 'server' | 'unconfigured';

export interface AiSettings {
  mode: AiMode;
  provider: AiProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
}

export interface ProviderPreset {
  label: string;
  /** Suggested model IDs (user can type any model ID). */
  models: string[];
  /** Default OpenAI-compatible (or native) endpoint. */
  baseUrl: string;
  /** Where to get a key, shown as input hint. */
  keyHint: string;
}

/**
 * Provider presets. Gemini is reached through Google's OpenAI-compatible
 * endpoint, so openai/gemini/openrouter share one wire format; Anthropic
 * uses its native Messages API.
 */
export const PROVIDERS: Record<AiProvider, ProviderPreset> = {
  openai: {
    label: 'OpenAI',
    models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini'],
    baseUrl: 'https://api.openai.com/v1',
    keyHint: 'sk-…  (platform.openai.com/api-keys)',
  },
  gemini: {
    label: 'Google Gemini',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyHint: 'AIza…  (aistudio.google.com/apikey)',
  },
  anthropic: {
    label: 'Anthropic Claude',
    models: ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest', 'claude-sonnet-4-0'],
    baseUrl: 'https://api.anthropic.com/v1',
    keyHint: 'sk-ant-…  (console.anthropic.com)',
  },
  openrouter: {
    label: 'OpenRouter / Custom',
    models: ['openai/gpt-4o-mini', 'anthropic/claude-3.5-sonnet', 'google/gemini-2.5-flash'],
    baseUrl: 'https://openrouter.ai/api/v1',
    keyHint: 'sk-or-…  or any OpenAI-compatible key',
  },
};

export const PROVIDER_LIST: AiProvider[] = ['openai', 'gemini', 'anthropic', 'openrouter'];

const PREFS_KEY = 'botbot:ai:v1';
const SECRET_KEY = 'botbot:ai:key:v1';

function defaultSettings(): AiSettings {
  const provider: AiProvider = 'openai';
  return {
    mode: env.mockMode ? 'demo' : 'live',
    provider,
    apiKey: '',
    model: PROVIDERS[provider].models[0],
    baseUrl: PROVIDERS[provider].baseUrl,
  };
}

let cache: AiSettings = defaultSettings();

/** Synchronous read of the current configuration (in-memory cache). */
export function getAiSettings(): AiSettings {
  return cache;
}

async function readSecret(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return await AsyncStorage.getItem(SECRET_KEY);
    return await SecureStore.getItemAsync(SECRET_KEY);
  } catch {
    return null;
  }
}

async function writeSecret(value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (value) await AsyncStorage.setItem(SECRET_KEY, value);
      else await AsyncStorage.removeItem(SECRET_KEY);
    } else if (value) {
      await SecureStore.setItemAsync(SECRET_KEY, value);
    } else {
      await SecureStore.deleteItemAsync(SECRET_KEY);
    }
  } catch {
    // Best effort — the in-memory cache still works for this session.
  }
}

/** Hydrate the cache from disk. Call once during app hydration. */
export async function loadAiSettings(): Promise<void> {
  try {
    const [raw, secret] = await Promise.all([AsyncStorage.getItem(PREFS_KEY), readSecret()]);
    const next = { ...cache };
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiSettings>;
      if (parsed.mode === 'demo' || parsed.mode === 'live') next.mode = parsed.mode;
      if (parsed.provider && PROVIDERS[parsed.provider]) next.provider = parsed.provider;
      if (typeof parsed.model === 'string' && parsed.model) next.model = parsed.model;
      if (typeof parsed.baseUrl === 'string') next.baseUrl = parsed.baseUrl;
    }
    next.apiKey = secret ?? '';
    cache = next;
  } catch {
    // Corrupt storage — keep defaults.
  }
}

/** Persist a patch (fire-and-forget safe; the cache updates synchronously). */
export async function saveAiSettings(patch: Partial<AiSettings>): Promise<void> {
  cache = { ...cache, ...patch };
  try {
    const { mode, provider, model, baseUrl } = cache;
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify({ mode, provider, model, baseUrl }));
    if ('apiKey' in patch) await writeSecret(cache.apiKey.trim());
  } catch {
    // ignore — cache already updated
  }
}

/**
 * Resolve which backend chat/messages should use right now.
 * Priority: explicit demo mode → UI-configured provider key → env server →
 * nothing configured.
 */
export function resolveBackend(): ChatBackend {
  if (cache.mode === 'demo') return 'demo';
  if (cache.apiKey.trim()) return 'direct';
  if (env.apiBaseUrl) return 'server';
  return 'unconfigured';
}

/** Short human label for the API-mode row / status banners. */
export function backendLabel(): string {
  const backend = resolveBackend();
  switch (backend) {
    case 'demo':
      return 'Demo';
    case 'direct':
      return `Live · ${PROVIDERS[cache.provider].label}`;
    case 'server':
      return 'Live · Server';
    default:
      return 'Live · Not set';
  }
}
