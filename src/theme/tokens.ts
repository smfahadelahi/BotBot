/**
 * BotBot design tokens.
 * Light-first, near-black primary actions, colorful geometric bot avatars —
 * matching the reference app's visual language.
 */

import type { AvatarColor } from '@/types/models';

export const Palette = {
  light: {
    bg: '#FFFFFF',
    bgGrouped: '#F6F6F8',
    surface: '#FFFFFF',
    surfaceAlt: '#F1F1F4',
    surfacePressed: '#E7E7EC',
    border: '#E8E8ED',
    borderStrong: '#D7D7DE',
    text: '#0B0B0F',
    textSecondary: '#6E6E78',
    textTertiary: '#9A9AA4',
    textInverse: '#FFFFFF',
    primary: '#111116',
    primaryPressed: '#2A2A31',
    onPrimary: '#FFFFFF',
    bubbleBot: '#F1F1F4',
    bubbleBotText: '#0B0B0F',
    bubbleUser: '#111116',
    bubbleUserText: '#FFFFFF',
    success: '#1FA971',
    successBg: '#E7F7F0',
    warning: '#C77700',
    warningBg: '#FFF4E0',
    danger: '#D93025',
    dangerBg: '#FDECEA',
    info: '#2563EB',
    infoBg: '#EAF1FE',
    skeleton: '#ECECF1',
    overlay: 'rgba(10,10,14,0.42)',
    tabBar: '#FFFFFF',
  },
  dark: {
    bg: '#0A0A0C',
    bgGrouped: '#111114',
    surface: '#141418',
    surfaceAlt: '#1B1B21',
    surfacePressed: '#24242B',
    border: '#26262D',
    borderStrong: '#35353E',
    text: '#F5F5F7',
    textSecondary: '#A2A2AC',
    textTertiary: '#70707A',
    textInverse: '#0B0B0F',
    primary: '#F5F5F7',
    primaryPressed: '#D9D9DF',
    onPrimary: '#0B0B0F',
    bubbleBot: '#1B1B21',
    bubbleBotText: '#F5F5F7',
    bubbleUser: '#F5F5F7',
    bubbleUserText: '#0B0B0F',
    success: '#3BC48A',
    successBg: '#10281F',
    warning: '#F0A63A',
    warningBg: '#2B1F0C',
    danger: '#F16C63',
    dangerBg: '#2C1311',
    info: '#6B9BFF',
    infoBg: '#131C33',
    skeleton: '#1E1E24',
    overlay: 'rgba(0,0,0,0.6)',
    tabBar: '#0A0A0C',
  },
} as const;

export type ThemeColors = { [K in keyof (typeof Palette)['light']]: string };

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 14,
  xl: 18,
  pill: 999,
} as const;

export const FontSize = {
  micro: 11,
  caption: 13,
  body: 15,
  chat: 16,
  title: 17,
  headline: 20,
  largeTitle: 28,
} as const;

export const FontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const Motion = {
  fast: 150,
  base: 200,
  slow: 280,
} as const;

export const AvatarColors: Record<AvatarColor, { bg: string; fg: string }> = {
  green: { bg: '#22C55E', fg: '#FFFFFF' },
  orange: { bg: '#F97316', fg: '#FFFFFF' },
  blue: { bg: '#3B82F6', fg: '#FFFFFF' },
  purple: { bg: '#8B5CF6', fg: '#FFFFFF' },
  pink: { bg: '#EC4899', fg: '#FFFFFF' },
  red: { bg: '#EF4444', fg: '#FFFFFF' },
  teal: { bg: '#14B8A6', fg: '#FFFFFF' },
  black: { bg: '#111116', fg: '#FFFFFF' },
};

export const AVATAR_SHAPE_LIST = [
  'circle',
  'drop',
  'diamond',
  'clover',
  'blob',
  'square',
] as const;

export const AVATAR_COLOR_LIST = [
  'green',
  'orange',
  'blue',
  'purple',
  'pink',
  'red',
  'teal',
  'black',
] as const;
