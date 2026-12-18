/**
 * Live-mode bootstrap: pulls the full account state from the backend into
 * the store. In mock mode the store IS the backend, so this is a no-op.
 *
 * Called by <StoreProvider> whenever a live session becomes active (after
 * sign-in and on every cold start with a persisted session).
 */

import { getApi } from '@/api';
import { ApiError } from '@/api/errors';
import { resolveBackend } from '@/services/aiSettings';
import type { Action } from '@/store/state';
import type { Dispatch } from 'react';

export type SyncResult = 'ok' | 'unauthorized' | 'error';

/**
 * Fetches every list the UI reads (bots, conversations, routines, devices,
 * settings, usage, rules, permissions, library) and dispatches SET_* actions.
 * Individual library lookups are best-effort — everything else must succeed.
 */
export async function syncAccountData(dispatch: Dispatch<Action>): Promise<SyncResult> {
  if (resolveBackend() !== 'server') return 'ok';

  const api = getApi();
  try {
    const [user, bots, conversations, routines, devices, settings, usage, rules, permissions] =
      await Promise.all([
        api.me(),
        api.listBots(),
        api.listConversations(),
        api.listRoutines(),
        api.listDevices(),
        api.getSettings(),
        api.getUsage(),
        api.listRules(),
        api.listAppPermissions(),
      ]);

    dispatch({ type: 'SET_USER', user });
    dispatch({ type: 'SET_BOTS', bots });
    dispatch({ type: 'SET_CONVERSATIONS', conversations });
    dispatch({ type: 'SET_ROUTINES', routines });
    dispatch({ type: 'SET_DEVICES', devices });
    dispatch({ type: 'PATCH_SETTINGS', patch: settings });
    dispatch({ type: 'SET_USAGE', usage });
    dispatch({ type: 'SET_RULES', rules });
    dispatch({ type: 'SET_PERMISSIONS', permissions });

    // Library is per-bot; a failure on one bot must not fail the whole sync.
    try {
      const lists = await Promise.all(bots.map((b) => api.listLibrary(b.id)));
      dispatch({ type: 'SET_LIBRARY', library: lists.flat() });
    } catch {
      // Keep whatever library data we already have.
    }

    dispatch({ type: 'SET_SYNC', sync: 'ok' });
    return 'ok';
  } catch (err) {
    if (err instanceof ApiError && (err.code === 'unauthorized' || err.code === 'forbidden')) {
      return 'unauthorized';
    }
    dispatch({ type: 'SET_SYNC', sync: 'error' });
    return 'error';
  }
}
