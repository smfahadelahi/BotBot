/** Loading / empty / error / offline building blocks. */

import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';

import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export function Skeleton({ width, height = 16, radius = 8, style }: { width: number | string; height?: number; radius?: number; style?: object }) {
  const { colors } = useTheme();
  const pulse = useMemo(() => new Animated.Value(0.4), []);
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View
      style={[
        { width, height, borderRadius: radius, backgroundColor: colors.skeleton, opacity: pulse },
        style as object,
      ]}
    />
  );
}

export function EmptyState({
  icon = 'sparkles-outline',
  title,
  message,
  action,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message?: string;
  action?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: Spacing.xl, paddingVertical: Spacing.xxl }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: colors.surfaceAlt,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: Spacing.lg,
        }}
      >
        <Ionicons name={icon} size={28} color={colors.textSecondary} />
      </View>
      <Text style={{ color: colors.text, fontSize: FontSize.title, fontWeight: FontWeight.semibold, textAlign: 'center' }}>
        {title}
      </Text>
      {message ? (
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: FontSize.body,
            textAlign: 'center',
            marginTop: Spacing.sm,
            lineHeight: 21,
          }}
        >
          {message}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: Spacing.lg, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

export type BannerTone = 'info' | 'warning' | 'danger' | 'success';

export function Banner({
  tone = 'info',
  text,
  actionLabel,
  onAction,
  style,
}: {
  tone?: BannerTone;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: object;
}) {
  const { colors } = useTheme();
  const bg =
    tone === 'info' ? colors.infoBg : tone === 'warning' ? colors.warningBg : tone === 'danger' ? colors.dangerBg : colors.successBg;
  const fg = tone === 'info' ? colors.info : tone === 'warning' ? colors.warning : tone === 'danger' ? colors.danger : colors.success;
  const icon: keyof typeof Ionicons.glyphMap =
    tone === 'info' ? 'information-circle' : tone === 'warning' ? 'warning' : tone === 'danger' ? 'alert-circle' : 'checkmark-circle';
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: bg,
          borderRadius: Radius.md,
          paddingHorizontal: Spacing.md,
          paddingVertical: Spacing.sm + 2,
          marginHorizontal: Spacing.lg,
          marginBottom: Spacing.sm,
        },
        style as object,
      ]}
    >
      <Ionicons name={icon} size={18} color={fg} style={{ marginRight: Spacing.sm }} />
      <Text style={{ flex: 1, color: fg, fontSize: FontSize.caption, lineHeight: 18 }}>{text}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} style={{ marginLeft: Spacing.sm }}>
          <Text style={{ color: fg, fontSize: FontSize.caption, fontWeight: FontWeight.bold }}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Badge({ count }: { count: number }) {
  const { colors } = useTheme();
  if (count <= 0) return null;
  return (
    <View
      style={{
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: colors.danger,
        paddingHorizontal: 5,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#FFF', fontSize: FontSize.micro, fontWeight: FontWeight.bold }}>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}

export function Spinner({ size = 22 }: { size?: number }) {
  const { colors } = useTheme();
  const spin = useMemo(() => new Animated.Value(0), []);
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 900, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2.5,
        borderColor: colors.borderStrong,
        borderTopColor: colors.text,
        transform: [{ rotate }],
      }}
    />
  );
}
