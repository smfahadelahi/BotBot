/** Create a new Bot: name, title, avatar shape & color. */

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { ApiError } from '@/api/errors';
import { Avatar } from '@/components/Avatar';
import { Banner } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { ScreenHeader } from '@/components/Header';
import { useTheme } from '@/theme/ThemeProvider';
import { AVATAR_COLOR_LIST, AVATAR_SHAPE_LIST, FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import type { AvatarColor, AvatarShape } from '@/types/models';

const NAME_SUGGESTIONS = ['Inbox Manager', 'Sales Outbound', 'Talent Scout', 'Expense Manager'];

export default function NewBot() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [shape, setShape] = useState<AvatarShape>('drop');
  const [color, setColor] = useState<AvatarColor>('blue');
  const [face, setFace] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    if (!name.trim() || creating) {
      if (!name.trim()) setError('Give your Bot a name first.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const bot = await getApi().createBot({
        name: name.trim(),
        title: title.trim() || 'Ready for work',
        avatar: { shape, color, face },
      });
      // Open its conversation right away, like the reference app.
      const conversation = await getApi().createConversation({ botIds: [bot.id], type: 'dm' });
      router.replace({ pathname: '/chat/[id]', params: { id: conversation.id } });
    } catch (err) {
      setError(err instanceof ApiError ? err.userMessage : "Couldn't create the Bot. Try again.");
      setCreating(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="New Bot" centered onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: Spacing.xl, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: Spacing.xl }}>
          <Avatar spec={{ shape, color, face }} size={96} />
        </View>

        {error ? <Banner tone="danger" text={error} actionLabel="Dismiss" onAction={() => setError(null)} /> : null}

        <Text style={label(colors.textSecondary)}>Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. Follow-up Fiend"
          placeholderTextColor={colors.textTertiary}
          style={[input(colors), { marginBottom: Spacing.sm }]}
          autoCapitalize="words"
          testID="input-bot-name"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: Spacing.lg }}>
          <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
            {NAME_SUGGESTIONS.map((s) => (
              <Pressable
                key={s}
                onPress={() => setName(s)}
                style={{
                  backgroundColor: colors.surfaceAlt,
                  borderRadius: Radius.pill,
                  paddingHorizontal: Spacing.md,
                  paddingVertical: 6,
                }}
              >
                <Text style={{ color: colors.textSecondary, fontSize: FontSize.micro }}>{s}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        <Text style={label(colors.textSecondary)}>Title</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="What this Bot does (shown under the name)"
          placeholderTextColor={colors.textTertiary}
          style={[input(colors), { marginBottom: Spacing.lg }]}
        />

        <Text style={label(colors.textSecondary)}>Shape</Text>
        <View style={styles.chipRow}>
          {AVATAR_SHAPE_LIST.map((s) => (
            <Pressable key={s} onPress={() => setShape(s)} style={[styles.chip, { borderColor: shape === s ? colors.text : colors.border, backgroundColor: shape === s ? colors.surfaceAlt : colors.surface }]}>
              <Avatar spec={{ shape: s, color, face: false }} size={34} />
            </Pressable>
          ))}
        </View>

        <Text style={[label(colors.textSecondary), { marginTop: Spacing.md }]}>Color</Text>
        <View style={styles.chipRow}>
          {AVATAR_COLOR_LIST.map((c) => (
            <Pressable key={c} onPress={() => setColor(c)} style={[styles.chip, { borderColor: color === c ? colors.text : colors.border, borderWidth: color === c ? 2 : 1, backgroundColor: colors.surface }]}>
              <Avatar spec={{ shape, color: c, face: false }} size={34} />
            </Pressable>
          ))}
        </View>

        <Pressable onPress={() => setFace((f) => !f)} style={{ flexDirection: 'row', alignItems: 'center', marginTop: Spacing.lg }} accessibilityRole="checkbox" accessibilityState={{ checked: face }}>
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 6,
              borderWidth: 2,
              borderColor: face ? colors.text : colors.borderStrong,
              backgroundColor: face ? colors.text : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {face ? <Text style={{ color: colors.onPrimary, fontSize: 12, fontWeight: FontWeight.bold }}>✓</Text> : null}
          </View>
          <Text style={{ color: colors.text, fontSize: FontSize.body, marginLeft: Spacing.md }}>Show a little face</Text>
        </Pressable>

        <View style={{ height: Spacing.xxl }} />
        <Button label="Create Bot" onPress={() => void create()} loading={creating} size="lg" testID="btn-create-bot" />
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chip: { borderRadius: Radius.md, borderWidth: 1.5, padding: 7, alignItems: 'center', justifyContent: 'center' },
});
