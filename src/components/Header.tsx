/** Screen headers: chat-style (avatar + title + subtitle) and plain. */

import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export function IconButton({
  icon,
  onPress,
  label,
  size = 38,
  tone = 'default',
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  label: string;
  size?: number;
  tone?: 'default' | 'primary';
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: tone === 'primary' ? colors.primary : colors.surfaceAlt,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={size * 0.5} color={tone === 'primary' ? colors.onPrimary : colors.text} />
    </Pressable>
  );
}

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  avatar?: ReactNode;
  /** Hide the hairline bottom border. */
  borderless?: boolean;
  /** Center the title (used by settings-style screens). */
  centered?: boolean;
}

export function ScreenHeader({ title, subtitle, onBack, right, avatar, borderless, centered }: ScreenHeaderProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={{
        paddingTop: insets.top + Spacing.xs,
        paddingBottom: Spacing.sm,
        paddingHorizontal: Spacing.md,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.bg,
        borderBottomWidth: borderless ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
        minHeight: insets.top + 54,
      }}
    >
      {onBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, paddingRight: Spacing.xs })}
        >
          <Ionicons name="chevron-back" size={28} color={colors.text} />
        </Pressable>
      ) : null}
      {avatar}
      <View
        style={{
          flex: 1,
          marginLeft: avatar ? Spacing.sm : onBack ? Spacing.xs : Spacing.sm,
          alignItems: centered ? 'center' : 'flex-start',
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            color: colors.text,
            fontSize: FontSize.title,
            fontWeight: FontWeight.semibold,
            textAlign: centered ? 'center' : 'left',
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={{
              color: colors.textSecondary,
              fontSize: FontSize.micro + 1,
              marginTop: 1,
              textAlign: centered ? 'center' : 'left',
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>{right}</View>
    </View>
  );
}
