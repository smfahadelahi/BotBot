/** Resolves the active palette from settings + system preference. */

import { useColorScheme } from 'react-native';

import { useStore } from '@/store/StoreProvider';

import { Palette, type ThemeColors } from './tokens';

export interface ThemeValue {
  colors: ThemeColors;
  scheme: 'light' | 'dark';
  isDark: boolean;
}

export function useTheme(): ThemeValue {
  const { state } = useStore();
  const system = useColorScheme();
  const preference = state.settings.appearance;
  const scheme: 'light' | 'dark' =
    preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  return {
    colors: Palette[scheme],
    scheme,
    isDark: scheme === 'dark',
  };
}
