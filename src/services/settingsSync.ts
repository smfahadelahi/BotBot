/**
 * Settings helper: apply a patch to the local store and, in live mode,
 * mirror it to the backend (fire-and-forget — local state stays responsive
 * even when the network is slow or offline).
 */

import { getApi } from '@/api';
import { env } from '@/config/env';
import type { Action } from '@/store/state';
import type { Settings } from '@/types/models';
import type { Dispatch } from 'react';

export function applySettingsPatch(dispatch: Dispatch<Action>, patch: Partial<Settings>): void {
  dispatch({ type: 'PATCH_SETTINGS', patch });
  if (!env.mockMode) {
    void getApi()
      .saveSettings(patch)
      .catch(() => undefined);
  }
}
