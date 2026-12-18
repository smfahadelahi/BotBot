/** Home — the Bot list: pinned Bots, conversation rows, search & create. */

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { Avatar } from '@/components/Avatar';
import { Badge, EmptyState, Skeleton } from '@/components/Feedback';
import { IconButton, ScreenHeader } from '@/components/Header';
import { Sheet, SheetRow } from '@/components/Sheet';
import { useHaptics } from '@/hooks/useHaptics';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { totalUnread, visibleConversations } from '@/store/selectors';
import { useStore } from '@/store/StoreProvider';
import { syncAccountData } from '@/services/bootstrap';
import { resolveBackend } from '@/services/aiSettings';
import type { Bot, Conversation } from '@/types/models';
import { listTimestamp } from '@/utils/time';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function Home() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const haptics = useHaptics();
  const { state, dispatch } = useStore();
  const [refreshing, setRefreshing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [rowActions, setRowActions] = useState<Conversation | null>(null);
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const listRef = useRef<FlatList<Conversation>>(null);

  const conversations = useMemo(
    () => visibleConversations(state).sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    }),
    [state],
  );
  const pinnedBots = useMemo(
    () => conversations.filter((c) => c.pinned && c.type === 'dm').map((c) => state.bots.find((b) => b.id === c.botIds[0])).filter(Boolean) as Bot[],
    [conversations, state.bots],
  );
  const hidden = state.conversations.filter((c) => c.hidden);
  const unread = totalUnread(state);
  const firstUnreadId = conversations.find((c) => c.unread > 0)?.id;

  const onRefresh = async () => {
    if (resolveBackend() !== 'server') return;
    setRefreshing(true);
    await syncAccountData(dispatch);
    setRefreshing(false);
  };

  const openConversation = async (conversation: Conversation) => {
    haptics('select');
    if (conversation.unread > 0) await getApi().markRead(conversation.id);
    router.push({ pathname: '/chat/[id]', params: { id: conversation.id } });
  };

  const botFor = (conversation: Conversation): Bot | undefined =>
    state.bots.find((b) => b.id === conversation.botIds[0]);

  if (!state.hydrated) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 60, paddingHorizontal: Spacing.lg }}>
        <Skeleton width={160} height={26} />
        <View style={{ flexDirection: 'row', gap: 20, marginTop: 28 }}>
          {[64, 64, 64].map((s, i) => (
            <View key={i} style={{ alignItems: 'center', gap: 8 }}>
              <Skeleton width={s} height={s} radius={20} />
              <Skeleton width={54} height={10} />
            </View>
          ))}
        </View>
        <View style={{ gap: 18, marginTop: 34 }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Skeleton width={46} height={46} radius={14} />
              <View style={{ flex: 1, gap: 7 }}>
                <Skeleton width={`${55 + ((i * 13) % 30)}%`} height={13} />
                <Skeleton width={`${70 - ((i * 9) % 25)}%`} height={11} />
              </View>
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title=""
        borderless
        avatar={
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityLabel="Account and settings"
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: colors.onPrimary, fontSize: FontSize.caption, fontWeight: FontWeight.bold }}>
                {initials(state.session.user?.name ?? 'You')}
              </Text>
            </View>
          </Pressable>
        }
        right={
          <>
            <IconButton icon="search" label="Search" onPress={() => router.push('/search')} />
            <IconButton
              icon="add"
              label="Create"
              onPress={() => {
                haptics('select');
                setCreateOpen(true);
              }}
            />
          </>
        }
      />

      {!state.online ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.warningBg,
            paddingVertical: 6,
          }}
        >
          <Ionicons name="cloud-offline" size={14} color={colors.warning} />
          <Text style={{ color: colors.warning, fontSize: FontSize.micro, marginLeft: 6, fontWeight: FontWeight.medium }}>
            You're offline — showing cached conversations
          </Text>
        </View>
      ) : null}

      {resolveBackend() === 'server' && state.sync === 'error' ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: colors.warningBg,
            paddingVertical: 7,
          }}
        >
          <Ionicons name="cloud-offline" size={14} color={colors.warning} />
          <Text style={{ color: colors.warning, fontSize: FontSize.micro, fontWeight: FontWeight.medium }}>
            Couldn't refresh from the server
          </Text>
          <Pressable onPress={() => void onRefresh()} accessibilityRole="button">
            <Text style={{ color: colors.warning, fontSize: FontSize.micro, fontWeight: FontWeight.bold, textDecorationLine: 'underline' }}>
              Retry
            </Text>
          </Pressable>
        </View>
      ) : null}

      {conversations.length === 0 ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          <EmptyState
            icon="sparkles-outline"
            title={state.bots.length === 0 ? 'Create your first Bot' : 'No conversations yet'}
            message={
              state.bots.length === 0
                ? 'Bots are teammates that take real work off your plate. Give one a job to get started.'
                : 'Start a conversation with a Bot or create a new one.'
            }
            action={
              <Pressable
                onPress={() => router.push('/new-bot')}
                style={{
                  backgroundColor: colors.primary,
                  borderRadius: Radius.pill,
                  paddingVertical: 14,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: colors.onPrimary, fontSize: FontSize.body, fontWeight: FontWeight.semibold }}>
                  New Bot
                </Text>
              </Pressable>
            }
          />
        </ScrollView>
      ) : (
        <FlatList
          ref={listRef}
          data={conversations}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.textTertiary} />
          }
          ListHeaderComponent={
            pinnedBots.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: Spacing.lg, gap: Spacing.lg, paddingVertical: Spacing.sm }}
              >
                {pinnedBots.map((bot) => {
                  const conv = conversations.find((c) => c.botIds[0] === bot.id);
                  return (
                    <Pressable
                      key={bot.id}
                      onPress={() => conv && void openConversation(conv)}
                      style={({ pressed }) => ({ alignItems: 'center', width: 76, opacity: pressed ? 0.7 : 1 })}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${bot.name}`}
                    >
                      <Avatar spec={bot.avatar} size={64} badge={bot.primary} />
                      <Text numberOfLines={1} style={{ color: colors.text, fontSize: FontSize.micro, marginTop: 6, fontWeight: FontWeight.medium }}>
                        {bot.name}
                      </Text>
                      {conv && conv.unread > 0 ? (
                        <View style={{ position: 'absolute', top: -2, right: 12 }}>
                          <Badge count={conv.unread} />
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : undefined
          }
          renderItem={({ item }) => {
            const bot = botFor(item);
            if (!bot) return null;
            const time = listTimestamp(item.updatedAt);
            return (
              <Pressable
                onPress={() => void openConversation(item)}
                onLongPress={() => setRowActions(item)}
                android_ripple={{ color: colors.surfaceAlt }}
                style={({ pressed }) => [
                  styles.row,
                  { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Open conversation with ${bot.name}`}
              >
                <Avatar spec={bot.avatar} size={46} mode="tile" />
                <View style={{ flex: 1, marginLeft: Spacing.md, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontSize: FontSize.body + 1, fontWeight: FontWeight.semibold }}>
                    {item.type === 'group' ? item.title : bot.name}
                  </Text>
                  <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 }}>
                    {item.lastPreview ?? bot.title}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', marginLeft: Spacing.sm, minWidth: 54 }}>
                  <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro }}>{time}</Text>
                  {item.unread > 0 ? (
                    <View style={{ marginTop: 5 }}>
                      <Badge count={item.unread} />
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />
      )}

      {/* Jump-to-unread pill */}
      {unread > 0 && conversations.length > 0 && firstUnreadId ? (
        <Pressable
          onPress={() => {
            const conv = conversations.find((c) => c.id === firstUnreadId);
            if (conv) void openConversation(conv);
          }}
          style={({ pressed }) => [
            styles.unreadPill,
            {
              bottom: insets.bottom + Spacing.xl,
              backgroundColor: colors.primary,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`${unread} unread messages`}
        >
          <Ionicons name="arrow-down" size={15} color={colors.onPrimary} />
          <Text style={{ color: colors.onPrimary, fontSize: FontSize.caption, fontWeight: FontWeight.semibold, marginLeft: 7 }}>
            {unread} unread message{unread > 1 ? 's' : ''}
          </Text>
        </Pressable>
      ) : null}

      {hidden.length > 0 ? (
        <Pressable
          onPress={() => setHiddenOpen(true)}
          style={({ pressed }) => [styles.hiddenLink, { bottom: insets.bottom + Spacing.xl, opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, fontWeight: FontWeight.medium }}>
            Show Hidden Bots ({hidden.length})
          </Text>
        </Pressable>
      ) : null}

      {/* Create menu */}
      <Sheet visible={createOpen} onClose={() => setCreateOpen(false)} title="Create">
        <SheetRow
          icon="add-circle-outline"
          label="New Bot"
          subtitle="Spin up a new AI teammate"
          onPress={() => {
            setCreateOpen(false);
            router.push('/new-bot');
          }}
        />
        <SheetRow
          icon="people-outline"
          label="New Group Chat"
          subtitle="Put several Bots in one thread"
          onPress={() => {
            setCreateOpen(false);
            router.push('/new-group');
          }}
        />
      </Sheet>

      {/* Conversation actions */}
      <Sheet visible={rowActions !== null} onClose={() => setRowActions(null)} title={rowActions ? (state.bots.find((b) => b.id === rowActions.botIds[0])?.name ?? 'Conversation') : ''}>
        {rowActions ? (
          <>
            <SheetRow
              icon={rowActions.pinned ? 'pin-outline' : 'pin'}
              label={rowActions.pinned ? 'Unpin' : 'Pin'}
              onPress={() => {
                void getApi().setPinned(rowActions.id, !rowActions.pinned);
                setRowActions(null);
              }}
            />
            <SheetRow
              icon="eye-off-outline"
              label="Hide"
              subtitle="Keeps the history — restore any time"
              onPress={() => {
                void getApi().setHidden(rowActions.id, true);
                setRowActions(null);
              }}
            />
            <SheetRow
              icon="checkmark-done-outline"
              label="Mark as read"
              onPress={() => {
                void getApi().markRead(rowActions.id);
                setRowActions(null);
              }}
            />
            <SheetRow
              icon="person-outline"
              label="Open Bot profile"
              onPress={() => {
                const botId = rowActions.botIds[0];
                setRowActions(null);
                router.push({ pathname: '/bot/[id]', params: { id: botId } });
              }}
            />
          </>
        ) : null}
      </Sheet>

      {/* Hidden bots */}
      <Sheet visible={hiddenOpen} onClose={() => setHiddenOpen(false)} title="Hidden Bots">
        {hidden.map((conv) => {
          const bot = state.bots.find((b) => b.id === conv.botIds[0]);
          return (
            <SheetRow
              key={conv.id}
              icon="eye-outline"
              label={bot?.name ?? 'Conversation'}
              subtitle={bot?.title}
              onPress={() => {
                void getApi().setHidden(conv.id, false);
                setHiddenOpen(false);
              }}
              right={<Text style={{ color: colors.textSecondary, fontSize: FontSize.caption }}>Unhide</Text>}
            />
          );
        })}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    minHeight: 70,
  },
  unreadPill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: Radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  hiddenLink: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    backgroundColor: 'rgba(127,127,127,0.12)',
    borderRadius: Radius.pill,
  },
});
