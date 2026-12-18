/**
 * Settings helper: apply a patch to the local store and, in live mode,
 * mirror it to the backend (fire-and-forget — local state stays responsive
 * even when the network is slow or offline).
 */

import { getApi } from '@/api';
import { resolveBackend } from '@/services/aiSettings';
import type { Action } from '@/store/state';
import type { Settings } from '@/types/models';
import type { Dispatch } from 'react';

export function applySettingsPatch(dispatch: Dispatch<Action>, patch: Partial<Settings>): void {
  dispatch({ type: 'PATCH_SETTINGS', patch });
  if (resolveBackend() === 'server') {
    void getApi()
      .saveSettings(patch)
      .catch(() => undefined);
  }
}
