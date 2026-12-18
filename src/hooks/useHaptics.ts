/** Haptics wrapper — respects the in-app setting and no-ops on web. */

import * as Haptics from 'expo-haptics';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { useStore } from '@/store/StoreProvider';

type Impact = 'light' | 'medium' | 'heavy' | 'select' | 'success' | 'warning' | 'error';

export function useHaptics(): (kind?: Impact) => void {
  const { state } = useStore();
  const enabled = state.settings.haptics;

  return useCallback(
    (kind: Impact = 'light') => {
      if (!enabled || Platform.OS === 'web') return;
      try {
        switch (kind) {
          case 'medium':
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            break;
          case 'heavy':
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
            break;
          case 'select':
            void Haptics.selectionAsync();
            break;
          case 'success':
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            break;
          case 'warning':
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            break;
          case 'error':
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            break;
          default:
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      } catch {
        // Haptics unavailable on this device — silently ignore.
      }
    },
    [enabled],
  );
}
