/** Send feedback — reaches the team (mock: stored locally, confirmed). */

import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { ApiError } from '@/api/errors';
import { Banner } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { ScreenHeader } from '@/components/Header';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';

const TOPICS = ['Bug', 'Idea', 'Praise', 'Other'] as const;

export default function Feedback() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [topic, setTopic] = useState<(typeof TOPICS)[number]>('Bug');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (!text.trim() || sending) {
      if (!text.trim()) setError('Tell us a little more first.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      await getApi().sendFeedback(`[${topic}] ${text.trim()}`);
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.userMessage : "Couldn't send feedback.");
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Send feedback" onBack={() => router.back()} centered />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: colors.successBg, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 34 }}>🙏</Text>
          </View>
          <Text style={{ color: colors.text, fontSize: FontSize.headline, fontWeight: FontWeight.bold, marginTop: Spacing.lg }}>
            Thanks — feedback sent
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, textAlign: 'center', marginTop: Spacing.sm, lineHeight: 22 }}>
            We read everything that comes in. If it's a bug, expect a follow-up when it's fixed.
          </Text>
          <View style={{ alignSelf: 'stretch', marginTop: Spacing.xxl }}>
            <Button label="Done" size="lg" onPress={() => router.back()} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Send feedback" onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, lineHeight: 22, marginTop: Spacing.sm }}>
          Something broken? An idea? Tell us exactly what happened — version and device details are attached automatically.
        </Text>

        <View style={{ flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.lg }}>
          {TOPICS.map((t) => {
            const active = topic === t;
            return (
              <PressableTopic key={t} label={t} active={active} onPress={() => setTopic(t)} colors={colors} />
            );
          })}
        </View>

        {error ? (
          <View style={{ marginTop: Spacing.lg }}>
            <Banner tone="danger" text={error} actionLabel="Dismiss" onAction={() => setError(null)} />
          </View>
        ) : null}

        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="What happened? What did you expect?"
          placeholderTextColor={colors.textTertiary}
          multiline
          style={{
            color: colors.text,
            fontSize: FontSize.body,
            backgroundColor: colors.surfaceAlt,
            borderRadius: Radius.lg,
            borderWidth: 1,
            borderColor: colors.border,
            padding: Spacing.md,
            minHeight: 170,
            textAlignVertical: 'top',
            marginTop: Spacing.lg,
          }}
          testID="input-feedback"
        />

        <View style={{ marginTop: Spacing.lg }}>
          <Button label="Send feedback" onPress={() => void submit()} loading={sending} size="lg" testID="btn-feedback" />
        </View>

        <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, textAlign: 'center', marginTop: Spacing.md, lineHeight: 17 }}>
          BotBot 1.0.0 · com.botbot.app
        </Text>
      </ScrollView>
    </View>
  );
}

function PressableTopic({
  label,
  active,
  onPress,
  colors,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  colors: { text: string; onPrimary: string; primary: string; border: string };
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      style={{
        paddingHorizontal: Spacing.lg,
        paddingVertical: 9,
        borderRadius: Radius.pill,
        backgroundColor: active ? colors.primary : 'transparent',
        borderWidth: active ? 0 : 1,
        borderColor: colors.border,
      }}
    >
      <Text style={{ color: active ? colors.onPrimary : colors.text, fontSize: FontSize.caption, fontWeight: FontWeight.medium }}>
        {label}
      </Text>
    </Pressable>
  );
}
