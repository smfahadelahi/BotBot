/** Chat message rendering: bubbles, cards, attachments, voice memos, actions. */

import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatBytes, formatDuration } from '@/utils/time';
import { Sheet } from '@/components/Sheet';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import type { Attachment, Message } from '@/types/models';

import { CardView } from './Cards';

export function TypingDots({ color }: { color: string }) {
  const values = useMemo(() => [new Animated.Value(0.3), new Animated.Value(0.3), new Animated.Value(0.3)], []);
  useEffect(() => {
    const loops = values.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 160),
          Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0.3, duration: 300, useNativeDriver: true }),
          Animated.delay(300 - i * 160 > 0 ? 300 - i * 160 : 0),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', height: 18 }}>
      {values.map((v, i) => (
        <Animated.View
          key={i}
          style={{
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: color,
            marginHorizontal: 2.5,
            opacity: v,
          }}
        />
      ))}
    </View>
  );
}

function VoiceMemo({ message, own }: { message: Message; own: boolean }) {
  const { colors } = useTheme();
  const memo = message.voiceMemo!;
  const [playing, setPlaying] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const progress = useMemo(() => new Animated.Value(0), []);

  const stop = () => {
    Speech.stop();
    setPlaying(false);
    progress.stopAnimation();
    progress.setValue(0);
  };

  const play = () => {
    if (playing) {
      stop();
      return;
    }
    setPlaying(true);
    setShowTranscript(true);
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: memo.durationSec * 1000,
      useNativeDriver: false,
    }).start();
    Speech.speak(memo.transcript, {
      onDone: stop,
      onError: stop,
      onStopped: stop,
      rate: 1.0,
    });
  };

  useEffect(() => () => { void Speech.stop(); }, []);

  const width = 132;
  return (
    <View>
      <Pressable
        onPress={play}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: own ? colors.bubbleUser : colors.bubbleBot,
          borderRadius: Radius.xl,
          paddingHorizontal: Spacing.md,
          paddingVertical: Spacing.sm,
        }}
      >
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 15,
            backgroundColor: own ? 'rgba(255,255,255,0.18)' : colors.surfacePressed,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: Spacing.sm,
          }}
        >
          <Ionicons name={playing ? 'pause' : 'play'} size={15} color={own ? '#FFF' : colors.text} />
        </View>
        <View style={{ width }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            {Array.from({ length: 14 }).map((_, i) => (
              <View
                key={i}
                style={{
                  width: 3,
                  height: 6 + ((i * 5) % 12),
                  borderRadius: 2,
                  backgroundColor: own ? 'rgba(255,255,255,0.55)' : colors.textTertiary,
                  opacity: 0.8,
                }}
              />
            ))}
          </View>
          <Text style={{ color: own ? 'rgba(255,255,255,0.8)' : colors.textSecondary, fontSize: FontSize.micro, marginTop: 4 }}>
            {formatDuration(memo.durationSec)}
          </Text>
        </View>
      </Pressable>
      {showTranscript ? (
        <Pressable onPress={() => setShowTranscript(false)}>
          <Text
            style={{
              color: own ? colors.textSecondary : colors.textSecondary,
              fontSize: FontSize.caption,
              marginTop: Spacing.xs,
              lineHeight: 18,
              maxWidth: 260,
            }}
          >
            {memo.transcript}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function AttachmentRow({ attachment, onPress, own }: { attachment: Attachment; onPress: () => void; own: boolean }) {
  const { colors } = useTheme();
  const isImage = attachment.kind === 'image';
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: own ? colors.bubbleUser : colors.surface,
        borderWidth: isImage ? 0 : StyleSheet.hairlineWidth * 2,
        borderColor: colors.border,
        borderRadius: Radius.lg,
        padding: Spacing.sm + 2,
        marginTop: Spacing.xs,
        opacity: pressed ? 0.75 : 1,
        minWidth: 190,
        maxWidth: 280,
      })}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          backgroundColor: own ? 'rgba(255,255,255,0.16)' : colors.surfaceAlt,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: Spacing.sm,
        }}
      >
        <Ionicons
          name={isImage ? 'image' : attachment.kind === 'audio' ? 'mic' : 'document-text'}
          size={18}
          color={own ? '#FFF' : colors.text}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: own ? '#FFF' : colors.text, fontSize: FontSize.caption, fontWeight: FontWeight.medium }}>
          {attachment.name}
        </Text>
        <Text style={{ color: own ? 'rgba(255,255,255,0.7)' : colors.textSecondary, fontSize: FontSize.micro, marginTop: 2 }}>
          {formatBytes(attachment.size) || attachment.kind.toUpperCase()}
        </Text>
      </View>
      <Ionicons name={own ? 'arrow-up' : 'download-outline'} size={16} color={own ? 'rgba(255,255,255,0.8)' : colors.textTertiary} />
    </Pressable>
  );
}

export interface MessageBubbleProps {
  message: Message;
  botName: string;
  onReply: (message: Message) => void;
  onQuote: (message: Message) => void;
  onReact: (message: Message, emoji: string) => void;
  onRetry: (message: Message) => void;
  onCardAction: (messageId: string, action: string) => void;
  onOpenAttachment: (attachment: Attachment) => void;
  resolvingCardId?: string;
}

const QUICK_REACTIONS = ['👍', '❤️', '🎉', '🙏', '👀', '🔥'];

export function MessageBubble({
  message,
  botName,
  onReply,
  onQuote,
  onReact,
  onRetry,
  onCardAction,
  onOpenAttachment,
  resolvingCardId,
}: MessageBubbleProps) {
  const { colors } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const own = message.role === 'user';

  if (message.role === 'system') {
    return (
      <View style={styles.systemRow}>
        <Ionicons name="ellipsis-horizontal-circle" size={13} color={colors.textTertiary} />
        <Text style={{ color: colors.textSecondary, fontSize: FontSize.micro, marginLeft: 6, flexShrink: 1 }}>{message.text}</Text>
      </View>
    );
  }

  const bubbleColor = own ? colors.bubbleUser : colors.bubbleBot;
  const textColor = own ? colors.bubbleUserText : colors.bubbleBotText;
  const showTyping = Boolean(message.streaming) && !message.text && !message.card;

  return (
    <View style={{ marginTop: Spacing.sm, alignItems: own ? 'flex-end' : 'flex-start' }}>
      {message.replyTo ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.surfaceAlt,
            borderRadius: Radius.sm,
            paddingHorizontal: Spacing.sm,
            paddingVertical: 3,
            marginBottom: 3,
            maxWidth: 260,
          }}
        >
          <Ionicons name="arrow-undo" size={11} color={colors.textTertiary} />
          <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: FontSize.micro, marginLeft: 4 }}>
            {message.replyTo.author}: {message.replyTo.text}
          </Text>
        </View>
      ) : null}

      <Pressable
        onLongPress={() => setMenuOpen(true)}
        delayLongPress={280}
        style={({ pressed }) => ({
          opacity: pressed ? 0.85 : 1,
          maxWidth: '84%',
          alignSelf: own ? 'flex-end' : 'flex-start',
        })}
      >
        {message.voiceMemo ? (
          <VoiceMemo message={message} own={own} />
        ) : message.text || showTyping ? (
          <View
            style={{
              backgroundColor: bubbleColor,
              borderRadius: Radius.xl,
              borderTopRightRadius: own ? 6 : Radius.xl,
              borderTopLeftRadius: own ? Radius.xl : 6,
              paddingHorizontal: Spacing.md + 2,
              paddingVertical: Spacing.sm + 2,
            }}
          >
            {showTyping ? (
              <TypingDots color={textColor} />
            ) : (
              <Text style={{ color: textColor, fontSize: FontSize.chat, lineHeight: 22 }}>{message.text}</Text>
            )}
            {message.streaming && message.text ? (
              <Text style={{ color: textColor, fontSize: FontSize.chat, opacity: 0.6 }}>▍</Text>
            ) : null}
          </View>
        ) : null}
      </Pressable>

      {message.attachments?.length ? (
        <View style={{ maxWidth: 290, alignSelf: own ? 'flex-end' : 'flex-start' }}>
          {message.attachments.map((a) => (
            <AttachmentRow key={a.id} attachment={a} own={own} onPress={() => onOpenAttachment(a)} />
          ))}
        </View>
      ) : null}

      {message.card ? (
        <View style={{ maxWidth: 320, alignSelf: 'stretch', marginLeft: own ? 40 : 0 }}>
          <CardView
            card={message.card}
            messageId={message.id}
            resolving={resolvingCardId === message.id}
            onAction={onCardAction}
          />
        </View>
      ) : null}

      {message.reactions?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4, gap: 4 }}>
          {message.reactions.map((r) => (
            <Pressable
              key={r}
              onPress={() => onReact(message, r)}
              style={{
                backgroundColor: colors.surfaceAlt,
                borderRadius: Radius.pill,
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
              }}
            >
              <Text style={{ fontSize: FontSize.caption }}>{r}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {message.status === 'failed' ? (
        <Pressable onPress={() => onRetry(message)} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
          <Ionicons name="alert-circle" size={13} color={colors.danger} />
          <Text style={{ color: colors.danger, fontSize: FontSize.micro, marginLeft: 4, fontWeight: FontWeight.medium }}>
            {own ? "Not sent — tap to retry" : "Reply failed — tap to retry"}
          </Text>
        </Pressable>
      ) : message.status === 'queued' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
          <Ionicons name="time-outline" size={13} color={colors.textTertiary} />
          <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, marginLeft: 4 }}>Queued — sends when you're back online</Text>
        </View>
      ) : null}

      {!own && !message.card ? (
        <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro - 1, marginTop: 3, marginLeft: 4 }}>
          {botName}
        </Text>
      ) : null}

      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)} title="Message actions">
        <Pressable
          onPress={() => {
            setMenuOpen(false);
            onReply(message);
          }}
          style={menuRow}
        >
          <Ionicons name="arrow-undo" size={20} color={colors.text} />
          <Text style={menuText(colors.text)}>Reply</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setMenuOpen(false);
            onQuote(message);
          }}
          style={menuRow}
        >
          <Ionicons name="add-circle-outline" size={20} color={colors.text} />
          <Text style={menuText(colors.text)}>Add to chat</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setMenuOpen(false);
            if (Platform.OS === 'web' && navigator.clipboard) void navigator.clipboard.writeText(message.text);
            else void import('expo-clipboard').then((c) => c.setStringAsync(message.text));
          }}
          style={menuRow}
        >
          <Ionicons name="copy-outline" size={20} color={colors.text} />
          <Text style={menuText(colors.text)}>Copy text</Text>
        </Pressable>
        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: Spacing.sm }} />
        <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginLeft: Spacing.lg, marginBottom: Spacing.sm }}>
          React
        </Text>
        <View style={{ flexDirection: 'row', paddingHorizontal: Spacing.lg, gap: Spacing.sm }}>
          {QUICK_REACTIONS.map((emoji) => (
            <Pressable
              key={emoji}
              onPress={() => {
                setMenuOpen(false);
                onReact(message, emoji);
              }}
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                backgroundColor: colors.surfaceAlt,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 22 }}>{emoji}</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  systemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.xl,
  },
});

const menuRow = { flexDirection: 'row' as const, alignItems: 'center' as const, paddingVertical: 14, paddingHorizontal: 16 };
const menuText = (color: string) => ({ color, fontSize: FontSize.body, marginLeft: 14, fontWeight: FontWeight.medium });
