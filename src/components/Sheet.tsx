/** Bottom sheet modal used for menus, pickers and confirmations. */

import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** Renders a full-height sheet (search-style). */
  full?: boolean;
}

export function Sheet({ visible, onClose, title, children, full }: SheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose} accessibilityLabel="Close" />
      <View
        style={[
          styles.panel,
          {
            backgroundColor: colors.bg,
            paddingBottom: insets.bottom + Spacing.md,
            maxHeight: full ? '94%' : '82%',
            height: full ? '94%' : undefined,
          },
        ]}
      >
        <View style={[styles.grabber, { backgroundColor: colors.borderStrong }]} />
        {title ? (
          <View style={styles.headerRow}>
            <Text style={{ color: colors.text, fontSize: FontSize.title, fontWeight: FontWeight.semibold, flex: 1 }} numberOfLines={1}>
              {title}
            </Text>
            <Pressable onPress={onClose} hitSlop={10} style={[styles.close, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name="close" size={18} color={colors.text} />
            </Pressable>
          </View>
        ) : null}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: Spacing.lg }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

export function SheetRow({
  icon,
  label,
  subtitle,
  danger,
  onPress,
  right,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
  subtitle?: string;
  danger?: boolean;
  onPress?: () => void;
  right?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: Spacing.md + 2,
        paddingHorizontal: Spacing.lg,
        backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
        borderRadius: Radius.md,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={20}
          color={danger ? colors.danger : colors.text}
          style={{ marginRight: Spacing.md, width: 24 }}
        />
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={{ color: danger ? colors.danger : colors.text, fontSize: FontSize.body, fontWeight: FontWeight.medium }}>
          {label}
        </Text>
        {subtitle ? (
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 }}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: Spacing.sm,
    opacity: 0.6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingBottom: Spacing.md,
    paddingTop: Spacing.xs,
  },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
