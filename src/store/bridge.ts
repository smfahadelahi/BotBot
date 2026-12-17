/**
 * A tiny module-level bridge that lets the API layer (mock implementation)
 * read and update the React store without importing React. The provider
 * registers itself on mount.
 */

import type { Action, AppState } from './state';

export interface StoreBridge {
  getState(): AppState;
  dispatch(action: Action): void;
}

let bridge: StoreBridge | null = null;

export function registerStore(next: StoreBridge): void {
  bridge = next;
}

export function unregisterStore(): void {
  bridge = null;
}

export function getStore(): StoreBridge {
  if (!bridge) {
    throw new Error('Store is not registered yet');
  }
  return bridge;
}

export function hasStore(): boolean {
  return bridge !== null;
}
