/**
 * Live voice chat with a Bot.
 * The user's side uses dictation (Web Speech API on web, recorded audio +
 * backend/mock transcription on native); the bot's side is spoken aloud with
 * the system TTS (expo-speech). The full transcript is saved back into the
 * conversation as a voice-chat card when you hang up.
 */

import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { createDispatchSink } from '@/services/chatStream';
import { DictationSession } from '@/services/dictation';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import type { AvatarSpec } from '@/types/models';
import { Avatar } from '@/components/Avatar';
import { Spinner } from '@/components/Feedback';

export interface VoiceChatOverlayProps {
  visible: boolean;
  onClose: () => void;
  conversationId: string;
  botName: string;
  botAvatar: AvatarSpec;
}

type CallState = 'calling' | 'connected' | 'failed';

interface Line {
  speaker: 'you' | 'bot';
  text: string;
}

const GREETINGS = [
  'Hey, I am listening — what do you need?',
  'Voice chat is live. What should we work on?',
  'Good to hear from you. What is first?',
];

export function VoiceChatOverlay({ visible, onClose, conversationId, botName, botAvatar }: VoiceChatOverlayProps) {
  const { colors } = useTheme();
  const { state, dispatch } = useStore();
  const insets = useSafeAreaInsets();

  const [callState, setCallState] = useState<CallState>('calling');
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [thinking, setThinking] = useState(false);
  const [showTranscript, setShowTranscript] = useState(true);
  const [micError, setMicError] = useState<string | null>(null);

  const dictationRef = useRef<DictationSession | null>(null);
  const busyRef = useRef(false);
  const linesRef = useRef<Line[]>([]);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
    linesRef.current = lines;
  }, [state, lines]);
  const startTs = useRef(0);

  // Start / tear down the call.
  useEffect(() => {
    if (!visible) return;
    setCallState('calling');
    setSeconds(0);
    setLines([]);
    setMuted(false);
    setThinking(false);
    setMicError(null);
    busyRef.current = false;
    startTs.current = Date.now();

    const connect = setTimeout(() => {
      if (!state.online) {
        setCallState('failed');
        return;
      }
      setCallState('connected');
      const greeting = GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
      setLines([{ speaker: 'bot', text: greeting }]);
      Speech.speak(`${botName} says: ${greeting}`, { rate: 1.05 });
    }, 1400);

    return () => {
      clearTimeout(connect);
      Speech.stop();
      dictationRef.current?.cancel();
      dictationRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Call timer.
  useEffect(() => {
    if (callState !== 'connected') return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [callState]);

  const speakReply = (text: string) => {
    Speech.speak(text, { rate: 1.02, onDone: () => setThinking(false), onError: () => setThinking(false) });
  };

  const handleUserUtterance = async (text: string) => {
    if (!text.trim() || busyRef.current) return;
    busyRef.current = true;
    setThinking(true);
    setLines((prev) => [...prev, { speaker: 'you', text: text.trim() }]);

    try {
      const api = getApi();
      const userMsg = await api.sendMessage(conversationId, { text: text.trim() });
      let acc = '';
      const sink = createDispatchSink({
        dispatch,
        getState: () => stateRef.current,
        conversationId,
        active: true,
      });
      const origDelta = sink.delta.bind(sink);
      sink.delta = (t: string) => {
        acc += t;
        origDelta(t);
      };
      await api.streamReply(conversationId, userMsg.id, sink);
      if (acc.trim()) {
        setLines((prev) => [...prev, { speaker: 'bot', text: acc.trim() }]);
        speakReply(acc.trim());
      } else {
        setThinking(false);
      }
    } catch {
      setThinking(false);
      const offline = !stateRef.current.online;
      setMicError(offline ? "You're offline — the call can't reach the bot right now." : 'The bot could not answer. Try again.');
    } finally {
      busyRef.current = false;
    }
  };

  const startTalking = () => {
    if (muted || busyRef.current || callState !== 'connected') return;
    Speech.stop();
    setMicError(null);
    const session = new DictationSession({
      onPartial: () => undefined,
      onFinal: (text) => {
        dictationRef.current = null;
        void handleUserUtterance(text);
      },
      onError: (message) => {
        dictationRef.current = null;
        setMicError(message);
      },
    });
    dictationRef.current = session;
    void session.start();
  };

  const hangUp = () => {
    Speech.stop();
    dictationRef.current?.cancel();
    dictationRef.current = null;
    const durationSec = Math.max(1, Math.round((Date.now() - startTs.current) / 1000));
    const transcript = linesRef.current;
    if (transcript.length > 0) {
      dispatch({
        type: 'APPEND_MESSAGE',
        message: {
          id: `msg_vc_${Date.now().toString(36)}`,
          conversationId,
          role: 'bot',
          text: '',
          createdAt: Date.now(),
          card: { kind: 'voicechat', durationSec, transcript },
        },
      });
    }
    onClose();
  };

  if (!visible) return null;

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, zIndex: 60, paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl }]}>
      <View style={{ alignItems: 'center', paddingHorizontal: Spacing.xl }}>
        <Avatar spec={botAvatar} size={96} />
        <Text style={{ color: colors.text, fontSize: FontSize.largeTitle, fontWeight: FontWeight.bold, marginTop: Spacing.lg }}>
          {botName}
        </Text>
        <Text style={{ color: callState === 'failed' ? colors.danger : colors.textSecondary, fontSize: FontSize.body, marginTop: 4 }}>
          {callState === 'calling'
            ? 'Calling…'
            : callState === 'failed'
              ? 'Voice chat failed — connection lost'
              : `${mm}:${ss}${muted ? ' · muted' : ''}`}
        </Text>
        {callState === 'calling' ? (
          <View style={{ marginTop: Spacing.lg }}>
            <Spinner size={26} />
          </View>
        ) : null}
      </View>

      {callState === 'connected' && showTranscript ? (
        <ScrollView
          style={{ flex: 1, marginTop: Spacing.xl }}
          contentContainerStyle={{ paddingHorizontal: Spacing.xl, paddingBottom: Spacing.lg }}
        >
          {lines.map((line, i) => (
            <View
              key={i}
              style={{
                alignSelf: line.speaker === 'you' ? 'flex-end' : 'flex-start',
                backgroundColor: line.speaker === 'you' ? colors.bubbleUser : colors.bubbleBot,
                borderRadius: Radius.xl,
                paddingHorizontal: Spacing.md,
                paddingVertical: Spacing.sm,
                marginTop: Spacing.sm,
                maxWidth: '85%',
              }}
            >
              <Text style={{ color: line.speaker === 'you' ? colors.bubbleUserText : colors.bubbleBotText, fontSize: FontSize.body, lineHeight: 20 }}>
                {line.text}
              </Text>
            </View>
          ))}
          {thinking ? (
            <Text style={{ color: colors.textTertiary, fontSize: FontSize.caption, marginTop: Spacing.md }}>
              {botName} is thinking…
            </Text>
          ) : null}
          {micError ? (
            <Text style={{ color: colors.danger, fontSize: FontSize.caption, marginTop: Spacing.md }}>{micError}</Text>
          ) : null}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }} />
      )}

      {callState === 'connected' ? (
        <View style={{ alignItems: 'center', gap: Spacing.lg }}>
          <Pressable
            onPress={startTalking}
            disabled={muted || thinking}
            style={({ pressed }) => ({
              width: 84,
              height: 84,
              borderRadius: 42,
              backgroundColor: muted || thinking ? colors.surfacePressed : colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.85 : 1,
            })}
            accessibilityLabel="Tap to talk"
          >
            <Ionicons name={muted ? 'mic-off' : 'mic'} size={34} color={muted ? colors.textSecondary : colors.onPrimary} />
          </Pressable>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption }}>
            {muted ? 'Unmute to talk' : thinking ? `${botName} is answering…` : 'Tap to talk'}
          </Text>
          <View style={{ flexDirection: 'row', gap: Spacing.xl }}>
            <Pressable onPress={() => setMuted((m) => !m)} style={[styles.round, { backgroundColor: colors.surfaceAlt }]} accessibilityLabel="Mute">
              <Ionicons name={muted ? 'mic-off' : 'mic'} size={22} color={colors.text} />
            </Pressable>
            <Pressable onPress={() => setShowTranscript((s) => !s)} style={[styles.round, { backgroundColor: colors.surfaceAlt }]} accessibilityLabel="Show transcript">
              <Ionicons name="text" size={22} color={colors.text} />
            </Pressable>
            <Pressable onPress={hangUp} style={[styles.round, { backgroundColor: colors.danger }]} accessibilityLabel="Hang up">
              <Ionicons name="call" size={22} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
            </Pressable>
          </View>
        </View>
      ) : callState === 'failed' ? (
        <View style={{ alignItems: 'center', paddingHorizontal: Spacing.xl, gap: Spacing.md }}>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, textAlign: 'center' }}>
            The call could not connect. Check your internet connection and try again.
          </Text>
          <Pressable
            onPress={() => setCallState('calling')}
            style={[styles.round, { backgroundColor: colors.primary, width: 72, height: 72, borderRadius: 36 }]}
            accessibility-label="Retry"
          >
            <Ionicons name="refresh" size={26} color={colors.onPrimary} />
          </Pressable>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, fontWeight: FontWeight.medium }}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  round: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
