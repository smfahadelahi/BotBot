/** Appearance: system/light/dark, accent, and related feel settings. */

import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ListGroup, Row } from '@/components/List';
import { Switch } from './index';
import { ScreenHeader } from '@/components/Header';
import { Segmented } from '@/components/inputs';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import { applySettingsPatch } from '@/services/settingsSync';
import type { AccentMode, AppearanceMode } from '@/types/models';

export default function Appearance() {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();
  const settings = state.settings;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Appearance" onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        <View style={{ marginTop: Spacing.lg }}>
          <Text style={label(colors.textSecondary)}>Theme</Text>
          <Segmented<AppearanceMode>
            value={settings.appearance}
            onChange={(appearance) => applySettingsPatch(dispatch, { appearance })}
            options={[
              { value: 'system', label: `System${scheme ? ` (${scheme})` : ''}` },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </View>

        <View style={{ marginTop: Spacing.xl }}>
          <Text style={label(colors.textSecondary)}>Accent</Text>
          <Segmented<AccentMode>
            value={settings.accent}
            onChange={(accent) => applySettingsPatch(dispatch, { accent })}
            options={[
              { value: 'bot', label: 'Bot color' },
              { value: 'black', label: 'Black' },
            ]}
          />
          <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, marginTop: Spacing.sm, marginLeft: Spacing.xs }}>
            Colors your 1:1 Bot messages and cards with each Bot's color, or keeps them black.
          </Text>
        </View>

        <ListGroup title="Preview" style={{ marginTop: Spacing.xl }}>
          <View style={{ padding: Spacing.lg, gap: Spacing.sm }}>
            <View style={{ alignItems: 'flex-end' }}>
              <View style={[styles.bubble, { backgroundColor: colors.bubbleUser, borderTopRightRadius: 6 }]}>
                <Text style={{ color: colors.bubbleUserText, fontSize: FontSize.chat }}>Check my inbox at 8am</Text>
              </View>
            </View>
            <View style={{ alignItems: 'flex-start' }}>
              <View style={[styles.bubble, { backgroundColor: colors.bubbleBot, borderTopLeftRadius: 6 }]}>
                <Text style={{ color: colors.bubbleBotText, fontSize: FontSize.chat }}>
                  Done — I'll only nudge you about what's urgent.
                </Text>
              </View>
            </View>
          </View>
        </ListGroup>

        <ListGroup title="Input">
          <Row
            title="Check spelling while typing"
            subtitle="Underlines misspelled words as you type"
            right={<Switch value={settings.spellcheck} onChange={(v) => applySettingsPatch(dispatch, { spellcheck: v })} />}
          />
          <Row
            title="Haptics"
            subtitle="Subtle vibration on taps and confirmations"
            right={<Switch value={settings.haptics} onChange={(v) => applySettingsPatch(dispatch, { haptics: v })} />}
          />
        </ListGroup>
      </ScrollView>
    </View>
  );
}

const label = (color: string) => ({
  color,
  fontSize: FontSize.caption,
  fontWeight: FontWeight.medium,
  marginBottom: Spacing.sm,
  marginLeft: Spacing.xs,
});

const styles = StyleSheet.create({
  bubble: {
    borderRadius: 18,
    paddingHorizontal: Spacing.md + 2,
    paddingVertical: Spacing.sm + 2,
    maxWidth: 270,
  },
});
