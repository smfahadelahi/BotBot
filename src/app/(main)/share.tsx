/**
 * Share target: receive text/files from other apps (deep link
 * `botbot://share?text=…`) and send them to a Bot without leaving the flow.
 */

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { ApiError } from '@/api/errors';
import { Avatar } from '@/components/Avatar';
import { Banner } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { ScreenHeader } from '@/components/Header';
import { SearchField } from '@/components/inputs';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { primaryBot, visibleConversations } from '@/store/selectors';
import { useStore } from '@/store/StoreProvider';

export default function ShareTarget() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state } = useStore();
  const params = useLocalSearchParams<{ text?: string }>();
  const incomingText = typeof params.text === 'string' ? params.text : '';

  const primary = primaryBot(state);
  const defaultConv =
    visibleConversations(state).find((c) => c.type === 'dm' && primary && c.botIds[0] === primary.id) ??
    visibleConversations(state)[0];

  const [targetId, setTargetId] = useState<string | undefined>(defaultConv?.id);
  const [note, setNote] = useState(incomingText);
  const [query, setQuery] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const conversations = visibleConversations(state).filter((c) => {
    if (!query.trim()) return true;
    const bot = state.bots.find((b) => b.id === c.botIds[0]);
    const name = c.type === 'group' ? c.title ?? 'Group' : bot?.name ?? '';
    return name.toLowerCase().includes(query.trim().toLowerCase());
  });

  const target = state.conversations.find((c) => c.id === targetId);
  const targetBot = target ? state.bots.find((b) => b.id === target.botIds[0]) : undefined;

  const send = async () => {
    if (!target || !note.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      await getApi().sendMessage(target.id, { text: note.trim() });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.userMessage : "Couldn't send. Try again.");
    } finally {
      setSending(false);
    }
  };

  if (sent && target) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Sent" centered onBack={() => router.back()} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: colors.successBg, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 34 }}>✅</Text>
          </View>
          <Text style={{ color: colors.text, fontSize: FontSize.headline, fontWeight: FontWeight.bold, marginTop: Spacing.lg }}>
            Sent to {targetBot?.name ?? 'your Bot'}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, textAlign: 'center', marginTop: Spacing.sm }}>
            They'll pick it up right away — you can keep watching from the conversation.
          </Text>
          <View style={{ alignSelf: 'stretch', marginTop: Spacing.xl, gap: Spacing.sm }}>
            <Button
              label="Open conversation"
              onPress={() => router.replace({ pathname: '/chat/[id]', params: { id: target.id } })}
              size="lg"
            />
            <Button label="Done" variant="ghost" onPress={() => router.replace('/home')} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <KeyboardSafe>
      <ScreenHeader title="Send to BotBot" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        {error ? <Banner tone="danger" text={error} actionLabel="Dismiss" onAction={() => setError(null)} /> : null}

        <View style={[styles.toRow, { backgroundColor: colors.surface, borderColor: target ? colors.text : colors.border }]}>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginRight: Spacing.sm }}>To:</Text>
          {target && targetBot ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <Avatar spec={targetBot.avatar} size={26} />
              <Text style={{ color: colors.text, fontSize: FontSize.body, fontWeight: FontWeight.medium, marginLeft: 8 }}>
                {target.type === 'group' ? target.title : targetBot.name}
              </Text>
              <Pressable onPress={() => setTargetId(undefined)} hitSlop={8} style={{ marginLeft: 'auto' }}>
                <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption }}>Change</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={{ color: colors.textTertiary, fontSize: FontSize.body }}>Pick a Bot</Text>
          )}
        </View>

        {!target ? (
          <View style={{ marginTop: Spacing.md }}>
            <SearchField value={query} onChangeText={setQuery} placeholder="Search Bots" />
            <View style={{ gap: Spacing.sm, marginTop: Spacing.md }}>
              {conversations.map((conv) => {
                const bot = state.bots.find((b) => b.id === conv.botIds[0]);
                const name = conv.type === 'group' ? conv.title ?? 'Group' : bot?.name ?? 'Conversation';
                return (
                  <Pressable
                    key={conv.id}
                    onPress={() => setTargetId(conv.id)}
                    style={({ pressed }) => [
                      styles.pickRow,
                      { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.8 : 1 },
                    ]}
                  >
                    {bot ? <Avatar spec={bot.avatar} size={40} mode="tile" /> : null}
                    <View style={{ flex: 1, marginLeft: Spacing.md }}>
                      <Text style={{ color: colors.text, fontSize: FontSize.body, fontWeight: FontWeight.medium }}>{name}</Text>
                      <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: FontSize.micro, marginTop: 2 }}>
                        {conv.lastPreview ?? bot?.title ?? ''}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          <>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Add a note</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="What should the Bot do with this?"
              placeholderTextColor={colors.textTertiary}
              multiline
              style={[styles.note, { backgroundColor: colors.surfaceAlt, color: colors.text, borderColor: colors.border }]}
              testID="input-share-note"
            />
            <Button label="Send" onPress={() => void send()} loading={sending} size="lg" disabled={!note.trim()} testID="btn-share-send" />
            {!incomingText ? (
              <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, textAlign: 'center', marginTop: Spacing.md }}>
                Shared content from other apps lands here automatically.
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>
    </KeyboardSafe>
  );
}

function KeyboardSafe({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ flex: 1, backgroundColor: colors.bg }}>{children}</View>;
}

const styles = StyleSheet.create({
  toRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.md,
    minHeight: 54,
  },
  label: { fontSize: FontSize.caption, fontWeight: FontWeight.medium, marginTop: Spacing.lg, marginBottom: Spacing.sm, marginLeft: Spacing.xs },
  note: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: Spacing.md,
    minHeight: 140,
    fontSize: FontSize.body,
    textAlignVertical: 'top',
    marginBottom: Spacing.lg,
  },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: Spacing.md,
  },
});
