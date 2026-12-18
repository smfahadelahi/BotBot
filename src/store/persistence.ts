/** Debounced AsyncStorage persistence for the app state. */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { env } from '@/config/env';
import type { PersistedState } from '@/types/models';

import { PERSIST_VERSION, toPersisted, type AppState } from './state';

// Demo and live builds must never share state: live mode gets its own key so
// seeded demo data can't bleed into a real account (and vice versa).
const KEY = env.mockMode ? 'botbot:state:v1' : 'botbot:state:v1:live';
const DEBOUNCE_MS = 250;

let timer: ReturnType<typeof setTimeout> | null = null;
let pending: string | null = null;

export async function loadPersisted(): Promise<PersistedState | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedState;
    if (parsed.version !== PERSIST_VERSION) return null;
    return parsed;
  } catch {
    return null;
  }
}

function flush(): Promise<void> {
  if (pending === null) return Promise.resolve();
  const value = pending;
  pending = null;
  return AsyncStorage.setItem(KEY, value).catch(() => undefined);
}

export function scheduleSave(state: AppState): void {
  pending = JSON.stringify(toPersisted(state));
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, DEBOUNCE_MS);
}

export async function saveNow(state: AppState): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  pending = JSON.stringify(toPersisted(state));
  await flush();
}

export async function clearPersisted(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  pending = null;
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // ignore — best effort
  }
}
