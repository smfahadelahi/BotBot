/** Pill buttons matching the reference app: black primary, outline secondary. */

import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { useHaptics } from '@/hooks/useHaptics';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'lg' | 'md' | 'sm';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  iconPosition?: 'left' | 'right';
  upper?: boolean;
  style?: ViewStyle;
  fullWidth?: boolean;
  testID?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  iconPosition = 'left',
  upper = false,
  style,
  fullWidth = true,
  testID,
}: ButtonProps) {
  const { colors } = useTheme();
  const haptics = useHaptics();

  const height = size === 'lg' ? 54 : size === 'md' ? 48 : 36;
  const fontSize = size === 'sm' ? FontSize.caption : FontSize.body;

  const palette: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
    primary: { bg: colors.primary, fg: colors.onPrimary, border: colors.primary },
    secondary: { bg: colors.surface, fg: colors.text, border: colors.borderStrong },
    ghost: { bg: 'transparent', fg: colors.text, border: 'transparent' },
    danger: { bg: colors.danger, fg: '#FFFFFF', border: colors.danger },
  };
  const p = palette[variant];
  const isDisabled = disabled || loading;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={() => {
        haptics('select');
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.base,
        {
          height,
          backgroundColor: p.bg,
          borderColor: p.border,
          borderRadius: Radius.pill,
          opacity: isDisabled ? 0.45 : pressed ? 0.82 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          paddingHorizontal: size === 'sm' ? Spacing.md : Spacing.xl,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} size="small" />
      ) : (
        <>
          {icon && iconPosition === 'left' && (
            <Ionicons name={icon} size={fontSize + 3} color={p.fg} style={{ marginRight: Spacing.sm }} />
          )}
          <Text
            style={{
              color: p.fg,
              fontSize,
              fontWeight: FontWeight.semibold,
              letterSpacing: upper ? 0.6 : 0,
              textTransform: upper ? 'uppercase' : 'none',
            }}
          >
            {label}
          </Text>
          {icon && iconPosition === 'right' && (
            <Ionicons name={icon} size={fontSize + 3} color={p.fg} style={{ marginLeft: Spacing.sm }} />
          )}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
});
