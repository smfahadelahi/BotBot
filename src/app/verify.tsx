/** Verification code screen (+ "use the browser instead" fallback). */

import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';

import { getApi } from '@/api';
import { ApiError } from '@/api/errors';
import { env } from '@/config/env';
import { resolveBackend } from '@/services/aiSettings';
import { Banner, Spinner } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';

const BOXES = 6;

export default function Verify() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();
  const params = useLocalSearchParams<{ masked?: string; intent?: string }>();
  const masked = typeof params.masked === 'string' ? params.masked : state.session.pendingEmail ?? 'your email';

  const [code, setCode] = useState('');
  const inputRef = useRef<React.ElementRef<typeof TextInput>>(null);
  const [loading, setLoading] = useState<'code' | 'browser' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const finishSignIn = (token: string, user: NonNullable<typeof state.session.user>) => {
    dispatch({ type: 'SESSION', patch: { signedIn: true, token, user, challengeId: undefined, pendingEmail: undefined } });
    if (!state.session.onboarded) router.replace('/onboarding');
    else router.replace('/home');
  };

  const verify = async () => {
    if (loading) return;
    setError(null);
    setLoading('code');
    try {
      const result = await getApi().verifyCode(state.session.challengeId ?? '', code);
      finishSignIn(result.token, result.user);
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError('unknown', 'Verification failed');
      setError(apiErr.userMessage);
      setLoading(null);
    }
  };

  const signInWithBrowser = async () => {
    if (loading) return;
    setError(null);
    setLoading('browser');
    try {
      if (resolveBackend() !== 'server') {
        await new Promise((r) => setTimeout(r, 1400));
        const result = await getApi().verifyCode(state.session.challengeId ?? 'browser', '000000');
        finishSignIn(result.token, result.user);
        return;
      }
      const result = await WebBrowser.openAuthSessionAsync(
        `${env.apiBaseUrl}/auth/browser?email=${encodeURIComponent(state.session.pendingEmail ?? '')}`,
        'botbot://auth',
      );
      if (result.type === 'success' && result.url) {
        const url = new URL(result.url);
        const token = url.searchParams.get('token');
        const challenge = url.searchParams.get('challengeId') ?? '';
        if (token) {
          const verified = await getApi().verifyCode(challenge, 'browser');
          finishSignIn(token, verified.user);
          return;
        }
      }
      setError('Browser sign-in was cancelled.');
      setLoading(null);
    } catch {
      setError('Browser sign-in failed. Try the code instead.');
      setLoading(null);
    }
  };

  const digits = code.padEnd(BOXES, ' ').slice(0, BOXES).split('');

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ paddingTop: insets.top + Spacing.xl, paddingHorizontal: Spacing.xl, flex: 1 }}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Back">
          <Text style={{ color: colors.text, fontSize: 28, lineHeight: 30 }}>‹</Text>
        </Pressable>

        <Text style={[styles.title, { color: colors.text }]}>Enter your verification code</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>
          We sent a 6-digit code to {masked}. It expires in 10 minutes.
        </Text>

        <Pressable onPress={() => inputRef.current?.focus()} accessibilityLabel="Verification code">
        <View style={styles.boxesRow}>
          {digits.map((d, i) => (
            <View
              key={i}
              style={[
                styles.box,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: i === code.length ? colors.text : colors.border,
                },
              ]}
            >
              <Text style={{ color: colors.text, fontSize: 22, fontWeight: FontWeight.semibold }}>
                {d.trim() ? d : ''}
              </Text>
            </View>
          ))}
        </View>
        </Pressable>

        {/* Hidden input driving the boxes */}
        <TextInput
          ref={inputRef}
          value={code}
          onChangeText={(t) => {
            setError(null);
            setCode(t.replace(/\D/g, '').slice(0, BOXES));
          }}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoFocus
          maxLength={BOXES}
          style={styles.hiddenInput}
          accessibilityLabel="Verification code"
        />

        {error ? <Banner tone="danger" text={error} actionLabel="Dismiss" onAction={() => setError(null)} /> : null}

        <View style={{ height: Spacing.lg }} />
        <Button
          label="Verify"
          onPress={() => void verify()}
          loading={loading === 'code'}
          disabled={code.length !== BOXES || loading !== null}
          size="lg"
          testID="btn-verify"
        />

        <View style={{ alignItems: 'center', marginTop: Spacing.xl, gap: Spacing.md }}>
          {loading === 'browser' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Spinner size={18} />
              <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption }}>Waiting for browser…</Text>
            </View>
          ) : (
            <>
              <Pressable onPress={() => void signInWithBrowser()} hitSlop={8} disabled={loading !== null}>
                <Text style={{ color: colors.text, fontSize: FontSize.body, fontWeight: FontWeight.medium }}>
                  Use the browser instead
                </Text>
              </Pressable>
              <Pressable onPress={() => router.back()} hitSlop={8} disabled={loading !== null}>
                <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption }}>Use a different email</Text>
              </Pressable>
            </>
          )}
        </View>

        {resolveBackend() !== 'server' ? (
          <Text style={[styles.hint, { color: colors.textTertiary }]}>Local sign-in — any 6-digit code works.</Text>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 26, fontWeight: FontWeight.bold, marginTop: Spacing.xl, letterSpacing: -0.5 },
  sub: { fontSize: FontSize.body, marginTop: Spacing.sm, lineHeight: 22 },
  boxesRow: { flexDirection: 'row', gap: 8, marginTop: Spacing.xxl, justifyContent: 'space-between' },
  box: {
    flex: 1,
    height: 60,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenInput: {
    position: 'absolute',
    top: 260,
    left: 0,
    width: 12,
    height: 12,
    opacity: 0.01,
  },
  hint: { textAlign: 'center', fontSize: FontSize.micro, marginTop: Spacing.xl },
});
