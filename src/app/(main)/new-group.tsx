/** Create a group chat with several Bots. */

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { ApiError } from '@/api/errors';
import { Avatar } from '@/components/Avatar';
import { Banner, EmptyState } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { ScreenHeader } from '@/components/Header';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';

export default function NewGroup() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state } = useStore();

  const [title, setTitle] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bots = state.bots.filter((b) => !b.hidden);

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const create = async () => {
    if (selected.length < 2 || creating) {
      setError(selected.length < 2 ? 'Pick at least two Bots for a group.' : null);
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const conversation = await getApi().createConversation({
        botIds: selected,
        type: 'group',
        title: title.trim() || 'New group',
      });
      router.replace({ pathname: '/chat/[id]', params: { id: conversation.id } });
    } catch (err) {
      setError(err instanceof ApiError ? err.userMessage : "Couldn't create the group. Try again.");
      setCreating(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="New Group Chat" centered onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: Spacing.xl, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        {error ? <Banner tone="danger" text={error} actionLabel="Dismiss" onAction={() => setError(null)} /> : null}

        <Text style={label(colors.textSecondary)}>Group name</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Launch crew"
          placeholderTextColor={colors.textTertiary}
          style={input(colors)}
          testID="input-group-name"
        />

        <Text style={[label(colors.textSecondary), { marginTop: Spacing.lg }]}>
          Bots ({selected.length} selected)
        </Text>

        {bots.length === 0 ? (
          <EmptyState icon="people-outline" title="No Bots yet" message="Create a Bot first, then bring several together in a group." />
        ) : (
          <View style={{ gap: Spacing.sm }}>
            {bots.map((bot) => {
              const active = selected.includes(bot.id);
              return (
                <Pressable
                  key={bot.id}
                  onPress={() => toggle(bot.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: active }}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      backgroundColor: colors.surface,
                      borderColor: active ? colors.text : colors.border,
                      borderWidth: active ? 2 : StyleSheet.hairlineWidth * 2,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Avatar spec={bot.avatar} size={42} mode="tile" />
                  <View style={{ flex: 1, marginLeft: Spacing.md }}>
                    <Text style={{ color: colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold }}>{bot.name}</Text>
                    <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: 1 }}>{bot.title}</Text>
                  </View>
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      borderWidth: 2,
                      borderColor: active ? colors.text : colors.borderStrong,
                      backgroundColor: active ? colors.text : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {active ? <Text style={{ color: colors.onPrimary, fontSize: 13, fontWeight: FontWeight.bold }}>✓</Text> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={{ height: Spacing.xxl }} />
        <Button
          label={selected.length < 2 ? 'Select at least 2 Bots' : 'Create group'}
          onPress={() => void create()}
          loading={creating}
          disabled={selected.length < 2}
          size="lg"
          testID="btn-create-group"
        />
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

const input = (colors: { surfaceAlt: string; border: string; text: string; textTertiary: string }) => ({
  backgroundColor: colors.surfaceAlt,
  borderRadius: Radius.md,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: colors.border,
  color: colors.text,
  fontSize: FontSize.body + 1,
  paddingHorizontal: Spacing.md,
  height: 50,
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.lg,
    padding: Spacing.md,
  },
});
