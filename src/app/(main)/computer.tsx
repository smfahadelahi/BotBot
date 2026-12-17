/** The shared cloud computer: watch it work, take over, hand control back. */

import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { createDispatchSink } from '@/services/chatStream';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { primaryBot } from '@/store/selectors';
import { useStore } from '@/store/StoreProvider';
import { Spinner } from '@/components/Feedback';

function findComputerConversation(state: ReturnType<typeof useStore>['state']): string | undefined {
  for (let i = state.messages.length - 1; i >= 0; i--) {
    const m = state.messages[i];
    if (m.card?.kind === 'computer') return m.conversationId;
  }
  const bot = primaryBot(state);
  if (!bot) return undefined;
  return state.conversations.find((c) => c.type === 'dm' && c.botIds[0] === bot.id)?.id;
}

export default function Computer() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();

  const [takeover, setTakeover] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [inspect, setInspect] = useState(false);
  const [retryFlash, setRetryFlash] = useState(false);
  const progress = useMemo(() => new Animated.Value(0), []);
  const status = state.online ? state.computer.status : 'offline';

  useEffect(() => {
    if (status !== 'working') return;
    progress.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, { toValue: 1, duration: 2600, useNativeDriver: false }),
        Animated.timing(progress, { toValue: 0, duration: 0, useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [status, progress]);

  const progressWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ['8%', '94%'] });

  const conversationId = findComputerConversation(state);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const sendToBot = async (text: string) => {
    if (!text.trim() || !conversationId || sending) return;
    setSending(true);
    try {
      const api = getApi();
      const msg = await api.sendMessage(conversationId, { text: text.trim() });
      const sink = createDispatchSink({
        dispatch,
        getState: () => stateRef.current,
        conversationId,
        active: false,
      });
      await api.streamReply(conversationId, msg.id, sink);
      setInput('');
      setTakeover(false);
      dispatch({ type: 'SET_COMPUTER', patch: { status: 'working', summary: 'Control handed back — resuming the task' } });
    } catch {
      // The composer in chat will show any failure; keep takeover open here.
    } finally {
      setSending(false);
    }
  };

  const handBack = () => {
    setTakeover(false);
    dispatch({ type: 'SET_COMPUTER', patch: { status: 'working', summary: 'Control handed back — resuming the task' } });
    if (conversationId) {
      dispatch({
        type: 'APPEND_MESSAGE',
        message: {
          id: `msg_hb_${Date.now().toString(36)}`,
          conversationId,
          role: 'system',
          text: 'You took over the computer and handed control back',
          createdAt: Date.now(),
        },
      });
    }
  };

  const retry = () => {
    setRetryFlash(true);
    setTimeout(() => setRetryFlash(false), 700);
  };

  const chip =
    status === 'offline'
      ? { label: 'Unreachable', color: colors.danger }
      : status === 'needs-you'
        ? { label: 'Needs you', color: colors.warning }
        : status === 'working'
          ? { label: 'Working', color: colors.success }
          : status === 'done'
            ? { label: 'Done', color: colors.success }
            : { label: 'Ready', color: colors.textSecondary };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: FontSize.title, fontWeight: FontWeight.semibold, flex: 1, marginLeft: Spacing.sm }}>
          Bot computer
        </Text>
        <View style={[styles.chip, { backgroundColor: `${chip.color}1A` }]}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: chip.color, marginRight: 6 }} />
          <Text style={{ color: chip.color, fontSize: FontSize.micro, fontWeight: FontWeight.semibold }}>{chip.label}</Text>
        </View>
      </View>

      {status === 'offline' ? (
        <View style={styles.center}>
          <View style={[styles.bigIcon, { backgroundColor: colors.dangerBg }]}>
            <Ionicons name="cloud-offline" size={34} color={colors.danger} />
          </View>
          <Text style={[styles.centerTitle, { color: colors.text }]}>Couldn't reach BotBot's computer</Text>
          <Text style={[styles.centerBody, { color: colors.textSecondary }]}>
            The computer may be reconnecting, or your network is blocking it. Your Bots, conversations and files are safe —
            chats are stored separately from the computer.
          </Text>
          <Pressable
            onPress={retry}
            style={({ pressed }) => [
              styles.retryBtn,
              {
                backgroundColor: pressed || retryFlash ? colors.primaryPressed : colors.primary,
                opacity: retryFlash ? 0.7 : 1,
              },
            ]}
            accessibilityRole="button"
          >
            <Text style={{ color: colors.onPrimary, fontSize: FontSize.body, fontWeight: FontWeight.semibold }}>
              {retryFlash ? 'Retrying…' : 'Retry'}
            </Text>
          </Pressable>
          <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, marginTop: Spacing.md }}>
            Still down? Recovery runs from the desktop app.
          </Text>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 140 }}>
            {/* Browser window */}
            <View style={[styles.window, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={[styles.windowBar, { backgroundColor: colors.surfaceAlt }]}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <View style={[styles.dot, { backgroundColor: '#FF5F57' }]} />
                  <View style={[styles.dot, { backgroundColor: '#FEBC2E' }]} />
                  <View style={[styles.dot, { backgroundColor: '#28C840' }]} />
                </View>
                <View style={[styles.urlPill, { backgroundColor: colors.surface }]}>
                  <Ionicons name="lock-closed" size={10} color={colors.textTertiary} />
                  <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: FontSize.micro, marginLeft: 5, flex: 1 }}>
                    {state.computer.summary === 'Ready' ? 'about:blank' : 'portal.vendor.com/session'}
                  </Text>
                </View>
              </View>

              <View style={[styles.windowBody, { backgroundColor: colors.surface }]}>
                {status === 'idle' ? (
                  <View style={{ alignItems: 'center', paddingVertical: Spacing.xxl }}>
                    <View style={[styles.bigIcon, { backgroundColor: colors.surfaceAlt }]}>
                      <Ionicons name="desktop" size={30} color={colors.textSecondary} />
                    </View>
                    <Text style={{ color: colors.text, fontSize: FontSize.title, fontWeight: FontWeight.semibold, marginTop: Spacing.md }}>
                      Your computer is ready
                    </Text>
                    <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, textAlign: 'center', marginTop: 6, maxWidth: 280, lineHeight: 19 }}>
                      Ask a Bot to open a website or run a task — you'll watch it happen here live.
                    </Text>
                  </View>
                ) : (
                  <View style={{ padding: Spacing.lg }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md }}>
                      <View style={[styles.liveDot, { backgroundColor: status === 'working' ? colors.success : colors.info }]} />
                      <Text style={{ color: colors.textSecondary, fontSize: FontSize.micro, fontWeight: FontWeight.semibold, marginLeft: 7 }}>
                        {status === 'working' ? 'LIVE' : status === 'done' ? 'FINISHED' : 'PAUSED FOR YOU'}
                      </Text>
                    </View>
                    <Text style={{ color: colors.text, fontSize: FontSize.body, lineHeight: 22, fontWeight: FontWeight.medium }}>
                      {state.computer.summary}
                    </Text>

                    {status === 'working' ? (
                      <>
                        <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
                          <Animated.View style={[styles.fill, { width: progressWidth, backgroundColor: colors.success }]} />
                        </View>
                        <View style={{ gap: Spacing.sm, marginTop: Spacing.lg }}>
                          {['Opening the target page', state.computer.summary, 'Waiting for the next step'].map((step, i) => (
                            <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <View
                                style={{
                                  width: 18,
                                  height: 18,
                                  borderRadius: 9,
                                  backgroundColor: i === 0 ? colors.successBg : colors.surfaceAlt,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  marginRight: 9,
                                }}
                              >
                                {i === 0 ? (
                                  <Ionicons name="checkmark" size={12} color={colors.success} />
                                ) : i === 1 && status === 'working' ? (
                                  <Spinner size={10} />
                                ) : (
                                  <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong }} />
                                )}
                              </View>
                              <Text style={{ color: i <= 1 ? colors.text : colors.textTertiary, fontSize: FontSize.caption }}>{step}</Text>
                            </View>
                          ))}
                        </View>
                      </>
                    ) : null}

                    {status === 'needs-you' ? (
                      <View style={[styles.needBox, { backgroundColor: colors.warningBg, borderColor: colors.warning }]}>
                        <Ionicons name="hand-left" size={18} color={colors.warning} />
                        <Text style={{ color: colors.warning, fontSize: FontSize.caption, flex: 1, marginLeft: Spacing.sm, lineHeight: 18 }}>
                          The site is asking for something only you can provide — a password, 2FA code or CAPTCHA.
                        </Text>
                      </View>
                    ) : null}

                    {status === 'done' ? (
                      <View style={[styles.needBox, { backgroundColor: colors.successBg, borderColor: colors.success }]}>
                        <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                        <Text style={{ color: colors.success, fontSize: FontSize.caption, flex: 1, marginLeft: Spacing.sm }}>
                          Task finished. Results are waiting in the chat.
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
            </View>

            {/* Inspect panel */}
            {inspect ? (
              <View style={[styles.inspect, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, fontWeight: FontWeight.bold, letterSpacing: 0.6 }}>
                  INSPECT SCREEN
                </Text>
                <Row2 label="Window" value={status === 'idle' ? 'Desktop' : 'vendor portal — session'} colors={colors} />
                <Row2 label="Resolution" value="1280 × 800" colors={colors} />
                <Row2 label="Last action" value={state.computer.summary} colors={colors} />
                <Row2 label="Control" value={takeover ? 'You' : 'Bot'} colors={colors} />
                <Row2 label="Snapshot" value="updated just now" colors={colors} />
              </View>
            ) : null}

            <Pressable onPress={() => setInspect((v) => !v)} style={{ alignSelf: 'center', marginTop: Spacing.lg }} hitSlop={8}>
              <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, fontWeight: FontWeight.medium }}>
                {inspect ? 'Hide screen details' : 'Inspect screen'}
              </Text>
            </Pressable>
          </ScrollView>

          {/* Takeover controls */}
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
            <View
              style={{
                backgroundColor: colors.bg,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.border,
                padding: Spacing.lg,
                paddingBottom: insets.bottom + Spacing.lg,
              }}
            >
              {takeover ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm }}>
                    <View style={[styles.liveDot, { backgroundColor: colors.warning }]} />
                    <Text style={{ color: colors.warning, fontSize: FontSize.micro, fontWeight: FontWeight.bold, marginLeft: 7, letterSpacing: 0.5 }}>
                      YOU HAVE CONTROL — BOT IS PAUSED
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
                    <View
                      style={{
                        flex: 1,
                        backgroundColor: colors.surfaceAlt,
                        borderRadius: Radius.pill,
                        borderWidth: StyleSheet.hairlineWidth * 2,
                        borderColor: colors.border,
                        paddingHorizontal: Spacing.md,
                        height: 46,
                        justifyContent: 'center',
                      }}
                    >
                      <TextInput
                        value={input}
                        onChangeText={setInput}
                        placeholder="Type on the screen for the Bot…"
                        placeholderTextColor={colors.textTertiary}
                        style={{ color: colors.text, fontSize: FontSize.body, padding: 0 }}
                        onSubmitEditing={() => void sendToBot(input)}
                        returnKeyType="send"
                      />
                    </View>
                    <Pressable
                      onPress={() => void sendToBot(input)}
                      disabled={!input.trim() || sending}
                      style={{
                        backgroundColor: colors.primary,
                        borderRadius: Radius.pill,
                        paddingHorizontal: Spacing.lg,
                        height: 46,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: !input.trim() || sending ? 0.4 : 1,
                      }}
                    >
                      {sending ? <Spinner size={16} /> : <Text style={{ color: colors.onPrimary, fontWeight: FontWeight.semibold, fontSize: FontSize.caption }}>Send</Text>}
                    </Pressable>
                  </View>
                  <Pressable
                    onPress={handBack}
                    style={{
                      marginTop: Spacing.sm,
                      backgroundColor: colors.surfaceAlt,
                      borderRadius: Radius.pill,
                      height: 46,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexDirection: 'row',
                      gap: 8,
                    }}
                  >
                    <Ionicons name="return-down-forward" size={17} color={colors.text} />
                    <Text style={{ color: colors.text, fontWeight: FontWeight.semibold, fontSize: FontSize.body }}>I'm done</Text>
                  </Pressable>
                </>
              ) : (
                <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
                  <Pressable
                    onPress={() => setTakeover(true)}
                    disabled={status === 'idle' || status === 'done'}
                    style={{
                      flex: 1,
                      backgroundColor: colors.primary,
                      borderRadius: Radius.pill,
                      height: 50,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexDirection: 'row',
                      gap: 8,
                      opacity: status === 'idle' || status === 'done' ? 0.4 : 1,
                    }}
                    accessibilityLabel="Take over the screen"
                  >
                    <Ionicons name="hand-left" size={18} color={colors.onPrimary} />
                    <Text style={{ color: colors.onPrimary, fontWeight: FontWeight.semibold, fontSize: FontSize.body }}>Take over</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => router.back()}
                    style={{
                      backgroundColor: colors.surfaceAlt,
                      borderRadius: Radius.pill,
                      paddingHorizontal: Spacing.xl,
                      height: 50,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ color: colors.text, fontWeight: FontWeight.semibold, fontSize: FontSize.body }}>Open chat</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </KeyboardAvoidingView>
        </>
      )}
    </View>
  );
}

function Row2({ label, value, colors }: { label: string; value: string; colors: { text: string; textSecondary: string; border: string } }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
      <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption }}>{label}</Text>
      <Text numberOfLines={1} style={{ color: colors.text, fontSize: FontSize.caption, maxWidth: 190, textAlign: 'right' }}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E8E8ED',
    minHeight: 54,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl },
  bigIcon: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  centerTitle: { fontSize: FontSize.headline, fontWeight: FontWeight.bold, marginTop: Spacing.lg, textAlign: 'center' },
  centerBody: { fontSize: FontSize.body, textAlign: 'center', marginTop: Spacing.sm, lineHeight: 22, maxWidth: 330 },
  retryBtn: {
    marginTop: Spacing.xl,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.xxl,
    paddingVertical: 14,
  },
  window: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  windowBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    gap: Spacing.md,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  urlPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: StyleSheet.hairlineWidth,
  },
  windowBody: { minHeight: 260, backgroundColor: '#FFFFFF' },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  track: { height: 7, borderRadius: 4, overflow: 'hidden', marginTop: Spacing.lg },
  fill: { height: 7, borderRadius: 4 },
  needBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.md,
    marginTop: Spacing.lg,
  },
  inspect: {
    marginTop: Spacing.lg,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: Spacing.lg,
  },
});
