/** Conversation screen: streamed replies, cards, attachments, voice chat. */

import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { ApiError } from '@/api/errors';
import { Avatar } from '@/components/Avatar';
import { Banner, EmptyState } from '@/components/Feedback';
import { IconButton, ScreenHeader } from '@/components/Header';
import { Sheet, SheetRow } from '@/components/Sheet';
import { MessageBubble } from '@/components/messages/MessageBubble';
import { Composer } from '@/components/composer/Composer';
import { VoiceChatOverlay } from '@/components/composer/VoiceChatOverlay';
import { createDispatchSink } from '@/services/chatStream';
import { directReply } from '@/services/directChat';
import { resolveBackend } from '@/services/aiSettings';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { messagesFor, routinesFor, selectBot, selectConversation } from '@/store/selectors';
import { useStore } from '@/store/StoreProvider';
import type { Attachment, Message } from '@/types/models';
import { chatTimestamp, now, uid } from '@/utils/time';

type Row = { kind: 'date'; id: string; ts: number } | { kind: 'message'; id: string; message: Message };

function buildRows(messages: Message[]): Row[] {
  const rows: Row[] = [];
  let lastDay = '';
  for (const m of messages) {
    const day = new Date(m.createdAt).toDateString();
    if (day !== lastDay) {
      lastDay = day;
      rows.push({ kind: 'date', id: `date_${day}`, ts: m.createdAt });
    }
    rows.push({ kind: 'message', id: m.id, message: m });
  }
  return rows;
}

export default function Chat() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const conversationId = typeof params.id === 'string' ? params.id : '';
  const { state, dispatch } = useStore();

  const conversation = selectConversation(state, conversationId);
  const bot = selectBot(state, conversation?.botIds[0]);
  const messages = messagesFor(state, conversationId);

  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [quote, setQuote] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [resolvingCardId, setResolvingCardId] = useState<string | undefined>(undefined);
  const [cardError, setCardError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<Attachment | null>(null);
  const [sending, setSending] = useState(false);

  const listRef = useRef<FlatList<Row>>(null);
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Server backend: load this conversation's history from the server on mount.
  useEffect(() => {
    if (resolveBackend() !== 'server') return;
    let cancelled = false;
    getApi()
      .listMessages(conversationId)
      .then((msgs) => {
        if (cancelled) return;
        const queued = stateRef.current.messages.filter(
          (m) => m.conversationId === conversationId && m.status === 'queued' && !msgs.some((x) => x.id === m.id),
        );
        dispatch({ type: 'SET_MESSAGES', conversationId, messages: [...msgs, ...queued] });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // Mark read on open.
  useEffect(() => {
    if (conversationId && conversation && conversation.unread > 0) {
      void getApi().markRead(conversationId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  const isTyping = state.typing.includes(conversationId);

  // Keep the view pinned to the newest message.
  useEffect(() => {
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 120);
    return () => clearTimeout(t);
  }, [messages.length, isTyping]);

  const runStream = useCallback(
    async (userMessageId: string) => {
      if (!bot || !conversation) return;
      const sink = createDispatchSink({
        dispatch,
        getState: () => stateRef.current,
        conversationId,
        active: true,
      });
      const backend = resolveBackend();
      try {
        if (backend === 'unconfigured') {
          throw new ApiError(
            'unauthorized',
            'No AI provider configured — open Settings → API mode to add a key, or switch to Demo mode.',
          );
        }
        if (backend === 'direct') {
          const userMsg = stateRef.current.messages.find((m) => m.id === userMessageId);
          await directReply({
            bot,
            messages: messagesFor(stateRef.current, conversationId),
            text: userMsg?.text ?? '',
            sink,
          });
          return;
        }
        await getApi().streamReply(conversationId, userMessageId, sink);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'offline') return; // queued for reconnect
        // Never fail silently: guarantee a failed bubble exists, then raise a banner.
        const message = err instanceof ApiError ? err.userMessage : "Couldn't get a reply. Try again.";
        if (sink.begun()) {
          sink.fail(message);
        } else {
          dispatch({
            type: 'APPEND_MESSAGE',
            message: {
              id: `msg_fail_${Date.now().toString(36)}`,
              conversationId,
              role: 'bot',
              text: message,
              createdAt: Date.now(),
              status: 'failed',
            },
          });
        }
        setCardError(message);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversationId, bot?.id],
  );

  // Flush queued messages when connectivity returns.
  const wasOnline = useRef(state.online);
  useEffect(() => {
    if (!wasOnline.current && state.online) {
      const queued = state.messages.filter((m) => m.conversationId === conversationId && m.role === 'user' && m.status === 'queued');
      for (const m of queued) {
        chainRef.current = chainRef.current.then(() => runStream(m.id));
      }
    }
    wasOnline.current = state.online;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.online]);


  const handleSend = async (text: string, attachments: Attachment[]) => {
    if (!conversation || sending) return;
    setSending(true);
    try {
      const api = getApi();
      const online = stateRef.current.online;
      const backend = resolveBackend();
      const message: Message =
        backend === 'server' || backend === 'demo'
          ? await api.sendMessage(conversationId, { text })
          : (() => {
              // Direct / unconfigured: no backend owns the user message — store it locally.
              const local: Message = {
                id: uid('msg'),
                conversationId,
                role: 'user',
                text,
                createdAt: now(),
                status: online ? 'sent' : 'queued',
              };
              dispatch({ type: 'APPEND_MESSAGE', message: local });
              dispatch({
                type: 'PATCH_CONVERSATION',
                id: conversationId,
                patch: { updatedAt: now(), lastPreview: text.slice(0, 140), unread: 0 },
              });
              return local;
            })();
      if (attachments.length > 0) {
        dispatch({
          type: 'APPEND_MESSAGE',
          message: {
            id: `msg_att_${Date.now().toString(36)}`,
            conversationId,
            role: 'user',
            text: '',
            attachments,
            createdAt: Date.now(),
            status: online ? 'sent' : 'queued',
          },
        });
      }
      if (online) {
        chainRef.current = chainRef.current.then(() => runStream(message.id));
        await chainRef.current;
      }
    } catch (err) {
      const message = err instanceof ApiError ? err.userMessage : "Couldn't send. Try again.";
      dispatch({
        type: 'APPEND_MESSAGE',
        message: {
          id: `msg_fail_${Date.now().toString(36)}`,
          conversationId,
          role: 'user',
          text,
          createdAt: Date.now(),
          status: 'failed',
        },
      });
      setCardError(message);
    } finally {
      setSending(false);
    }
  };

  // Server backend: pull authoritative history (merging any locally-queued
  // offline messages so nothing is lost).
  const refreshFromServer = async () => {
    if (resolveBackend() !== 'server') return;
    try {
      const msgs = await getApi().listMessages(conversationId);
      const queued = stateRef.current.messages.filter(
        (m) => m.conversationId === conversationId && m.status === 'queued' && !msgs.some((x) => x.id === m.id),
      );
      dispatch({ type: 'SET_MESSAGES', conversationId, messages: [...msgs, ...queued] });
    } catch {
      // Offline — keep the local view; the reconnect flush handles sends.
    }
  };

  const handleCardAction = async (messageId: string, action: string) => {
    setResolvingCardId(messageId);
    setCardError(null);
    try {
      await getApi().resolveCard(conversationId, messageId, action);
      // In live mode the continuation messages live on the server — pull them.
      await refreshFromServer();
    } catch (err) {
      setCardError(err instanceof ApiError ? err.userMessage : 'That action failed. Try again.');
    } finally {
      setResolvingCardId(undefined);
    }
  };

  const handleRetry = (message: Message) => {
    if (message.role === 'user') {
      if (message.status === 'queued') return;
      chainRef.current = chainRef.current.then(async () => {
        await getApi().retryMessage(message.id);
        if (stateRef.current.online) await runStream(message.id);
      });
    } else {
      // Failed bot reply: drop it and re-run the stream from the last user message.
      const lastUser = [...stateRef.current.messages]
        .filter((m) => m.conversationId === conversationId && m.role === 'user')
        .reverse()
        .find((m) => m.createdAt <= message.createdAt);
      dispatch({ type: 'REMOVE_MESSAGE', id: message.id });
      if (lastUser) chainRef.current = chainRef.current.then(() => runStream(lastUser.id));
    }
  };

  const handleReact = (message: Message, emoji: string) => {
    const current = message.reactions ?? [];
    const next = current.includes(emoji) ? current.filter((r) => r !== emoji) : [...current, emoji];
    dispatch({ type: 'PATCH_MESSAGE', id: message.id, patch: { reactions: next } });
  };

  const rows = buildRows(messages);
  const botRoutine = bot ? routinesFor(state, bot.id).find((r) => r.active) : undefined;
  const subtitle = bot
    ? [bot.title, botRoutine ? `Next run ${botRoutine.schedule.toLowerCase()}` : `${bot.skills.length} skills`].filter(Boolean).join(' · ')
    : '';

  if (!conversation || !bot) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Conversation" onBack={() => router.back()} />
        <EmptyState icon="chatbubble-ellipses-outline" title="Conversation not found" message="It may have been deleted." />
      </View>
    );
  }

  const pendingCards = messages.filter(
    (m) => m.card && ((m.card.kind === 'approval' || m.card.kind === 'permission' || m.card.kind === 'draft') && m.card.state === 'pending'),
  ).length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title={conversation.type === 'group' ? conversation.title ?? 'Group' : bot.name}
        subtitle={subtitle}
        onBack={() => router.back()}
        avatar={<Avatar spec={bot.avatar} size={36} badge={bot.primary} />}
        right={
          <>
            <IconButton icon="desktop-outline" label="Open computer" onPress={() => router.push('/computer')} />
            <IconButton icon="ellipsis-horizontal" label="More options" onPress={() => setMenuOpen(true)} />
          </>
        }
      />

      {!state.online ? (
        <Banner tone="warning" text="You're offline — replies will resume when you reconnect." />
      ) : null}
      {cardError ? <Banner tone="danger" text={cardError} actionLabel="Dismiss" onAction={() => setCardError(null)} /> : null}
      {state.usage.limitReached ? (
        <Banner
          tone="warning"
          text={`Weekly usage limit reached (${state.usage.percent}%).`}
          actionLabel="Manage"
          onAction={() => router.push('/settings/usage')}
        />
      ) : null}

      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={(row) => row.id}
        contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, flexGrow: 1 }}
        renderItem={({ item }) =>
          item.kind === 'date' ? (
            <View style={styles.dateRow}>
              <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, fontWeight: FontWeight.medium }}>
                {chatTimestamp(item.ts)}
              </Text>
            </View>
          ) : (
            <MessageBubble
              message={item.message}
              botName={bot.name}
              onReply={setReplyTo}
              onQuote={(m) => setQuote(m.text || 'Attachment')}
              onReact={handleReact}
              onRetry={handleRetry}
              onCardAction={(id, action) => void handleCardAction(id, action)}
              onOpenAttachment={setViewer}
              resolvingCardId={resolvingCardId}
            />
          )
        }
        ListEmptyComponent={
          <View style={{ paddingTop: 60 }}>
            <EmptyState
              icon="hand-left-outline"
              title={`Start working with ${bot.name}`}
              message={bot.description}
            />
          </View>
        }
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
      />

      {pendingCards > 0 ? (
        <Text style={{ color: colors.textSecondary, fontSize: FontSize.micro, textAlign: 'center', marginBottom: 6 }}>
          {pendingCards} item{pendingCards > 1 ? 's' : ''} waiting for your approval
        </Text>
      ) : null}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <View style={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.sm, paddingTop: Spacing.xs }}>
          <Composer
            conversationId={conversationId}
            botName={bot.name}
            replyTo={replyTo}
            quote={quote}
            onClearReply={() => setReplyTo(null)}
            onClearQuote={() => setQuote(null)}
            onSend={handleSend}
            onOpenVoiceChat={() => setVoiceOpen(true)}
            onUsageDetails={() => router.push('/settings/usage')}
            disabled={sending}
          />
        </View>
      </KeyboardAvoidingView>

      <VoiceChatOverlay
        visible={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        conversationId={conversationId}
        botName={bot.name}
        botAvatar={bot.avatar}
      />

      {/* Bot menu */}
      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)} title={bot.name}>
        <SheetRow icon="person-outline" label="View profile" onPress={() => { setMenuOpen(false); router.push({ pathname: '/bot/[id]', params: { id: bot.id } }); }} />
        <SheetRow
          icon={bot.notifications ? 'notifications-outline' : 'notifications-off-outline'}
          label={bot.notifications ? 'Turn off notifications' : 'Turn on notifications'}
          subtitle="Get notified when this Bot finishes or waits for you"
          onPress={() => {
            void getApi().updateBot(bot.id, { notifications: !bot.notifications });
            setMenuOpen(false);
          }}
        />
        <SheetRow
          icon="star-outline"
          label={bot.primary ? 'Primary Bot' : 'Replace Primary Bot…'}
          subtitle={bot.primary ? 'This Bot is your main point of contact' : 'Make this your main point of contact'}
          onPress={() => {
            setMenuOpen(false);
            if (bot.primary) return;
            dispatch({ type: 'SET_BOTS', bots: state.bots.map((b) => ({ ...b, primary: b.id === bot.id })) });
          }}
        />
        <SheetRow
          icon="share-outline"
          label="Share as Template"
          onPress={() => {
            setMenuOpen(false);
            const template = `BotBot template — ${bot.name}\n${bot.description}\nSkills: ${bot.skills.join(', ')}`;
            if (Platform.OS === 'web' && navigator.share) {
              void navigator.share({ title: bot.name, text: template }).catch(() => undefined);
            } else {
              void Share.share({ message: template }).catch(() => undefined);
            }
          }}
        />
        <SheetRow
          icon="trash-outline"
          label="Delete Bot"
          danger
          onPress={() => {
            setMenuOpen(false);
            const doDelete = () => {
              void getApi().deleteBot(bot.id).then(() => router.replace('/home'));
            };
            if (Platform.OS === 'web') {
              if (typeof window !== 'undefined' && window.confirm(`Delete ${bot.name}? This removes its conversations, routines and library.`)) {
                doDelete();
              }
            } else {
              Alert.alert(`Delete ${bot.name}?`, 'This removes its conversations, routines and library.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: doDelete },
              ]);
            }
          }}
        />
      </Sheet>

      {/* Attachment viewer */}
      <Modal visible={viewer !== null} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.92)' }]} onPress={() => setViewer(null)}>
          <View style={{ paddingTop: insets.top + Spacing.md, paddingHorizontal: Spacing.lg }}>
            <Pressable onPress={() => setViewer(null)} hitSlop={10} style={{ alignSelf: 'flex-end' }}>
              <Ionicons name="close" size={28} color="#FFF" />
            </Pressable>
          </View>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl }}>
            {viewer && !viewer.uri.startsWith('mock://') ? (
              // Real attachment (photo picked on device / remote URL)
              <PreviewImage uri={viewer.uri} />
            ) : viewer ? (
              <View style={{ alignItems: 'center', gap: Spacing.md }}>
                <View style={{ width: 88, height: 88, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={viewer.kind === 'image' ? 'image' : 'document-text'} size={40} color="#FFF" />
                </View>
                <Text style={{ color: '#FFF', fontSize: FontSize.title, fontWeight: FontWeight.semibold, textAlign: 'center' }}>
                  {viewer.name}
                </Text>
                <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: FontSize.caption, textAlign: 'center' }}>
                  Stored in this conversation · open on a device with the file to view
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

function PreviewImage({ uri }: { uri: string }) {
  // Local device photos render directly via RN Image.
  return (
    <Image
      source={{ uri }}
      style={{ width: '100%', height: '70%', borderRadius: 16, resizeMode: 'contain' }}
      accessibilityLabel="Attachment preview"
    />
  );
}

const styles = StyleSheet.create({
  dateRow: {
    alignItems: 'center',
    marginVertical: Spacing.md,
  },
});
