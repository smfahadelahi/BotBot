/** Picks the API implementation from configuration (mock vs real). */

import { env } from '@/config/env';

import { createHttpApi } from './http';
import { createStoreApi } from './mock/storeApi';
import type { Api } from './types';

let instance: Api | null = null;

export function getApi(): Api {
  if (!instance) {
    instance = env.mockMode ? createStoreApi() : createHttpApi();
  }
  return instance;
}

/** Test seam — force a specific implementation. */
export function __setApi(api: Api | null): void {
  instance = api;
}

export type { Api, ReplySink } from './types';
export { ApiError } from './errors';
