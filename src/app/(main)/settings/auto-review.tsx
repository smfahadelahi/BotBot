/** Auto review: master switch + custom allow / ask-first rules. */

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { ApiError } from '@/api/errors';
import { Banner } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { ScreenHeader } from '@/components/Header';
import { ListGroup } from '@/components/List';
import { Segmented } from '@/components/inputs';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import type { CustomRule } from '@/types/models';

export default function AutoReview() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state } = useStore();

  const [text, setText] = useState('');
  const [mode, setMode] = useState<CustomRule['mode']>('ask');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addRule = async () => {
    if (!text.trim() || busy) {
      if (!text.trim()) setError('Describe the action in plain words first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await getApi().addRule({ text: text.trim(), mode });
      setText('');
    } catch (err) {
      setError(err instanceof ApiError ? err.userMessage : "Couldn't save the rule.");
    } finally {
      setBusy(false);
    }
  };

  const askRules = state.rules.filter((r) => r.mode === 'ask');
  const allowRules = state.rules.filter((r) => r.mode === 'allow');

  const renderRule = (rule: CustomRule) => (
    <Pressable
      key={rule.id}
      onLongPress={() => void getApi().deleteRule(rule.id)}
      style={({ pressed }) => ({
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
      })}
      accessibilityHint="Long press to delete"
    >
      <Text style={{ color: colors.text, fontSize: FontSize.body, lineHeight: 21 }}>{rule.text}</Text>
      <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, marginTop: 4 }}>
        {rule.mode === 'ask' ? 'Always stops for approval' : 'Runs automatically when review agrees'} · long-press to delete
      </Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Auto review" onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, lineHeight: 22, marginTop: Spacing.lg }}>
          Auto review checks each action before it happens. Most actions run on their own; the ones you care about stop for
          your yes. Built-in safety checks always apply.
        </Text>

        <ListGroup title="Auto review">
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: FontSize.body, fontWeight: FontWeight.medium }}>
                Review sensitive actions
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 }}>
                {state.settings.autoReview ? 'On — custom rules apply' : 'Off — rules are hidden but kept'}
              </Text>
            </View>
            <Switch
              value={state.settings.autoReview}
              onChange={(v) => void getApi().setAutoReview(v)}
            />
          </View>
        </ListGroup>

        {error ? (
          <View style={{ marginTop: Spacing.lg }}>
            <Banner tone="danger" text={error} actionLabel="Dismiss" onAction={() => setError(null)} />
          </View>
        ) : null}

        <ListGroup title="New rule" footer="Write one short, narrow rule around a known action and scope — e.g. “Ask first before sending any external email”.">
          <View style={{ padding: Spacing.lg }}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="When BotBot wants to…"
              placeholderTextColor={colors.textTertiary}
              multiline
              style={{
                color: colors.text,
                fontSize: FontSize.body,
                backgroundColor: colors.surfaceAlt,
                borderRadius: Radius.md,
                padding: Spacing.md,
                minHeight: 76,
                textAlignVertical: 'top',
              }}
              testID="input-rule"
            />
            <View style={{ marginTop: Spacing.md }}>
              <Segmented<CustomRule['mode']>
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'allow', label: 'Allow automatically' },
                  { value: 'ask', label: 'Ask first' },
                ]}
              />
            </View>
            <View style={{ marginTop: Spacing.md }}>
              <Button label="Add rule" onPress={() => void addRule()} loading={busy} />
            </View>
          </View>
        </ListGroup>

        <ListGroup title={`Ask first · ${askRules.length}`}>
          {askRules.length === 0 ? (
            <View style={{ padding: Spacing.lg }}>
              <Text style={{ color: colors.textTertiary, fontSize: FontSize.caption }}>No ask-first rules yet.</Text>
            </View>
          ) : (
            askRules.map(renderRule)
          )}
        </ListGroup>

        <ListGroup title={`Allow automatically · ${allowRules.length}`} footer="Up to 20 rules of each kind, 1,000 characters each. Ask first wins when both match.">
          {allowRules.length === 0 ? (
            <View style={{ padding: Spacing.lg }}>
              <Text style={{ color: colors.textTertiary, fontSize: FontSize.caption }}>No allow rules yet.</Text>
            </View>
          ) : (
            allowRules.map(renderRule)
          )}
        </ListGroup>

        <View style={{ marginTop: Spacing.lg }}>
          <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, lineHeight: 17 }}>
            Rules are saved to your account, so the same rules apply on every device.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function Switch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      style={{
        width: 50,
        height: 30,
        borderRadius: 15,
        backgroundColor: value ? colors.success : colors.surfacePressed,
        padding: 3,
        justifyContent: 'center',
        alignItems: value ? 'flex-end' : 'flex-start',
      }}
    >
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFF' }} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
});
