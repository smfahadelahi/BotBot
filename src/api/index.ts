/**
 * Picks the API implementation from the runtime backend resolution:
 * demo/direct/unconfigured → local mock store (auth, bots, conversations…);
 * server → HTTP API at EXPO_PUBLIC_API_BASE_URL.
 * Chat replies resolve their own backend (see resolveBackend/directReply).
 */

import { resolveBackend } from '@/services/aiSettings';

import { createHttpApi } from './http';
import { createStoreApi } from './mock/storeApi';
import type { Api } from './types';

let mockInstance: Api | null = null;
let httpInstance: Api | null = null;
let forced: Api | null = null;

export function getApi(): Api {
  if (forced) return forced;
  if (resolveBackend() === 'server') {
    if (!httpInstance) httpInstance = createHttpApi();
    return httpInstance;
  }
  if (!mockInstance) mockInstance = createStoreApi();
  return mockInstance;
}

/** Test seam — force a specific implementation. */
export function __setApi(api: Api | null): void {
  forced = api;
}

export type { Api, ReplySink } from './types';
export { ApiError } from './errors';
