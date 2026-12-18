/** Message composer: input, attachments, dictation, voice chat, drafts. */

import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Banner } from '@/components/Feedback';
import { useHaptics } from '@/hooks/useHaptics';
import { DictationSession, type DictationMode } from '@/services/dictation';
import { FontSize, FontWeight, Radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { useStore } from '@/store/StoreProvider';
import { getApi } from '@/api';
import type { Attachment, Message } from '@/types/models';
import { uid } from '@/utils/time';

export interface ComposerProps {
  conversationId: string;
  botName: string;
  replyTo: Message | null;
  quote: string | null;
  onClearReply: () => void;
  onClearQuote: () => void;
  onSend: (text: string, attachments: Attachment[]) => Promise<void>;
  onOpenVoiceChat: () => void;
  onUsageDetails: () => void;
  disabled?: boolean;
}

export function Composer({
  conversationId,
  botName,
  replyTo,
  quote,
  onClearReply,
  onClearQuote,
  onSend,
  onOpenVoiceChat,
  onUsageDetails,
  disabled,
}: ComposerProps) {
  const { colors } = useTheme();
  const { state, dispatch } = useStore();
  const haptics = useHaptics();
  const conversation = state.conversations.find((c) => c.id === conversationId);
  const [text, setText] = useState(conversation?.draft ?? '');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [attachOpen, setAttachOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [dictationError, setDictationError] = useState<string | null>(null);
  const [dictationMode, setDictationMode] = useState<DictationMode | null>(null);
  const dictationRef = useRef<DictationSession | null>(null);
  const inputRef = useRef<React.ElementRef<typeof TextInput>>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pulse = useMemo(() => new Animated.Value(0.5), []);

  // Insert quoted text ("Add to chat") into the composer.
  useEffect(() => {
    if (quote) {
      setText((prev) => (prev ? `${prev} ${quote}` : quote));
      onClearQuote();
      inputRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote]);

  useEffect(() => {
    if (dictating) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 500, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0.5, duration: 500, useNativeDriver: true }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    }
    pulse.setValue(0.5);
    return undefined;
  }, [dictating, pulse]);

  // Persist draft per conversation (debounced), like the reference app.
  const changeText = (value: string) => {
    setText(value);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void getApi().setDraft(conversationId, value.length > 0 ? value : undefined);
      const conv = getStateRef();
      if (conv?.draft !== (value.length > 0 ? value : undefined)) {
        dispatch({ type: 'PATCH_CONVERSATION', id: conversationId, patch: { draft: value.length > 0 ? value : undefined } });
      }
    }, 350);
  };

  const getStateRef = () => state.conversations.find((c) => c.id === conversationId);

  const canSend = text.trim().length > 0 || attachments.length > 0;

  const handleSend = async () => {
    if (!canSend || sending || disabled) return;
    const body = text.trim();
    const atts = attachments;
    setSending(true);
    setText('');
    setAttachments([]);
    onClearReply();
    dispatch({ type: 'PATCH_CONVERSATION', id: conversationId, patch: { draft: undefined } });
    haptics('success');
    try {
      await onSend(body, atts);
    } finally {
      setSending(false);
    }
  };

  const startDictation = async () => {
    setDictationError(null);
    setDictating(true);
    const session = new DictationSession({
      onPartial: (partial) => setText(partial),
      onFinal: (finalText) => {
        setDictating(false);
        dictationRef.current = null;
        setText((prev) => (prev ? `${prev} ${finalText}` : finalText));
        inputRef.current?.focus();
      },
      onError: (message) => {
        setDictating(false);
        dictationRef.current = null;
        setDictationError(message);
      },
    });
    dictationRef.current = session;
    try {
      const mode = await session.start();
      setDictationMode(mode);
    } catch {
      setDictating(false);
      setDictationError('Dictation could not start.');
    }
  };

  const stopDictation = () => {
    void dictationRef.current?.stop();
  };

  const cancelDictation = () => {
    dictationRef.current?.cancel();
    dictationRef.current = null;
    setDictating(false);
    setText(conversation?.draft ?? '');
  };

  const pickImage = async (fromCamera: boolean) => {
    setAttachOpen(false);
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setDictationError(fromCamera ? 'Camera access is denied.' : 'Photo library access is denied.');
        return;
      }
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.85 })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.85, allowsMultipleSelection: true, selectionLimit: 5 });
      if (result.canceled) return;
      const picked: Attachment[] = result.assets.map((a) => ({
        id: uid('att'),
        kind: 'image',
        name: a.fileName ?? `photo-${Date.now()}.jpg`,
        uri: a.uri,
        size: a.fileSize,
        mimeType: a.mimeType ?? 'image/jpeg',
      }));
      setAttachments((prev) => [...prev, ...picked]);
    } catch {
      setDictationError('Could not attach that photo.');
    }
  };

  const pickFile = async () => {
    setAttachOpen(false);
    try {
      const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
      if (result.canceled) return;
      const picked: Attachment[] = result.assets.map((a) => ({
        id: uid('att'),
        kind: 'file',
        name: a.name,
        uri: a.uri,
        size: a.size ?? undefined,
        mimeType: a.mimeType ?? undefined,
      }));
      setAttachments((prev) => [...prev, ...picked]);
    } catch {
      setDictationError('Could not attach that file.');
    }
  };

  const hasText = text.trim().length > 0;

  return (
    <View>
      {state.usage.limitReached ? (
        <Banner
          tone="warning"
          text="You've hit your weekly usage limit. Bots will pause until it resets."
          actionLabel="Details"
          onAction={onUsageDetails}
          style={{ marginBottom: 6 }}
        />
      ) : null}
      {replyTo ? (
        <View style={[styles.quoteBar, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Ionicons name="arrow-undo" size={14} color={colors.textSecondary} />
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={{ color: colors.textSecondary, fontSize: FontSize.micro, fontWeight: FontWeight.semibold }}>
              Replying to {replyTo.role === 'user' ? 'yourself' : botName}
            </Text>
            <Text numberOfLines={1} style={{ color: colors.text, fontSize: FontSize.caption }}>
              {replyTo.text || replyTo.card?.kind || 'Attachment'}
            </Text>
          </View>
          <Pressable onPress={onClearReply} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
          </Pressable>
        </View>
      ) : null}

      {attachments.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 74 }} contentContainerStyle={{ gap: 8, paddingVertical: 6 }}>
          {attachments.map((a) => (
            <View
              key={a.id}
              style={{
                width: 64,
                height: 64,
                borderRadius: 14,
                backgroundColor: colors.surfaceAlt,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name={a.kind === 'image' ? 'image' : 'document-text'} size={22} color={colors.text} />
              <Pressable
                onPress={() => setAttachments((prev) => prev.filter((x) => x.id !== a.id))}
                style={{
                  position: 'absolute',
                  top: -6,
                  right: -6,
                  backgroundColor: colors.text,
                  borderRadius: 10,
                  width: 20,
                  height: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                hitSlop={6}
              >
                <Ionicons name="close" size={12} color={colors.onPrimary} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {dictationError ? <Banner tone="danger" text={dictationError} onAction={() => setDictationError(null)} actionLabel="Dismiss" /> : null}

      <View style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.borderStrong }]}>
        {dictating ? (
          <>
            <Animated.View
              style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor: colors.danger,
                marginLeft: 6,
                opacity: pulse,
              }}
            />
            <Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontSize: FontSize.body, marginLeft: 10 }}>
              {text || (dictationMode === 'web-speech' ? 'Listening…' : 'Recording…')}
            </Text>
            <Pressable onPress={cancelDictation} hitSlop={8} style={styles.iconBtn}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
            <Pressable onPress={stopDictation} hitSlop={8} style={[styles.iconBtn, { backgroundColor: colors.primary, borderRadius: 18, padding: 6 }]}>
              <Ionicons name="stop" size={16} color={colors.onPrimary} />
            </Pressable>
          </>
        ) : (
          <>
            <Pressable onPress={() => setAttachOpen(true)} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Attach">
              <Ionicons name="add" size={24} color={colors.text} />
            </Pressable>
            <TextInput
              ref={inputRef}
              value={text}
              onChangeText={changeText}
              placeholder={`Ask ${botName}`}
              placeholderTextColor={colors.textTertiary}
              style={{ flex: 1, color: colors.text, fontSize: FontSize.chat, maxHeight: 120, paddingVertical: 10 }}
              multiline
              editable={!disabled}
              onSubmitEditing={() => {
                if (!hasText) return;
                if (Platform.OS === 'web') void handleSend();
              }}
              blurOnSubmit={false}
            />
            {!hasText && attachments.length === 0 ? (
              <Pressable
                onPress={() => {
                  haptics('select');
                  onOpenVoiceChat();
                }}
                hitSlop={8}
                style={styles.iconBtn}
                accessibilityLabel="Start voice chat"
              >
                <Ionicons name="radio-outline" size={21} color={colors.text} />
              </Pressable>
            ) : null}
            {hasText ? (
              <Pressable
                onPress={() => void handleSend()}
                disabled={sending}
                hitSlop={8}
                style={[styles.iconBtn, { backgroundColor: colors.primary, borderRadius: 18, padding: 6, opacity: sending ? 0.5 : 1 }]}
                accessibilityLabel="Send"
              >
                <Ionicons name="arrow-up" size={18} color={colors.onPrimary} />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => {
                  haptics('select');
                  void startDictation();
                }}
                hitSlop={8}
                style={styles.iconBtn}
                accessibilityLabel="Start dictation"
              >
                <Ionicons name="mic" size={21} color={colors.text} />
              </Pressable>
            )}
          </>
        )}
      </View>

      {/* Attach sheet (inline popover-style, avoids nested modals) */}
      {attachOpen ? (
        <View style={[styles.attachMenu, { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: '#000' }]}>
          <Pressable onPress={() => void pickImage(true)} style={styles.attachItem}>
            <Ionicons name="camera" size={20} color={colors.text} />
            <Text style={{ color: colors.text, fontSize: FontSize.body, marginLeft: 10 }}>Take photo</Text>
          </Pressable>
          <Pressable onPress={() => void pickImage(false)} style={styles.attachItem}>
            <Ionicons name="image" size={20} color={colors.text} />
            <Text style={{ color: colors.text, fontSize: FontSize.body, marginLeft: 10 }}>Photo library</Text>
          </Pressable>
          <Pressable onPress={() => void pickFile()} style={styles.attachItem}>
            <Ionicons name="document" size={20} color={colors.text} />
            <Text style={{ color: colors.text, fontSize: FontSize.body, marginLeft: 10 }}>Choose file</Text>
          </Pressable>
          <Pressable onPress={() => setAttachOpen(false)} style={styles.attachItem}>
            <Ionicons name="close" size={20} color={colors.textSecondary} />
            <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, marginLeft: 10 }}>Cancel</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: 6,
    minHeight: 50,
  },
  iconBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
  },
  quoteBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 6,
  },
  attachMenu: {
    position: 'absolute',
    left: 8,
    bottom: 64,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingVertical: 6,
    minWidth: 210,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
    zIndex: 30,
  },
  attachItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
});
