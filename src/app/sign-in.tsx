/** Sign in / sign up — brand screen + email flow (browser round-trip). */

import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { ApiError } from '@/api/errors';
import { resolveBackend } from '@/services/aiSettings';
import { Avatar } from '@/components/Avatar';
import { Banner } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import type { AvatarSpec } from '@/types/models';

const STICKERS: { spec: AvatarSpec; top: number; left: number; size: number; rotate: number }[] = [
  { spec: { shape: 'circle', color: 'green', face: true }, top: 90, left: 44, size: 64, rotate: -8 },
  { spec: { shape: 'diamond', color: 'orange', face: true }, top: 74, left: 240, size: 58, rotate: 12 },
  { spec: { shape: 'drop', color: 'blue', face: true }, top: 300, left: 296, size: 54, rotate: 0 },
  { spec: { shape: 'clover', color: 'purple', face: false }, top: 470, left: 56, size: 58, rotate: 0 },
  { spec: { shape: 'blob', color: 'pink', face: true }, top: 470, left: 288, size: 52, rotate: -14 },
  { spec: { shape: 'square', color: 'red', face: false }, top: 176, left: 330, size: 46, rotate: 18 },
  { spec: { shape: 'circle', color: 'teal', face: false }, top: 400, left: 180, size: 40, rotate: 0 },
];

export default function SignIn() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { dispatch } = useStore();

  const [mode, setMode] = useState<'choose' | 'email'>('choose');
  const [intent, setIntent] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (loading) return;
    setError(null);
    setLoading(true);
    dispatch({ type: 'SESSION', patch: { authLoading: true, pendingEmail: email.trim() } });
    try {
      const challenge = await getApi().signIn(email);
      dispatch({ type: 'SESSION', patch: { challengeId: challenge.challengeId, authLoading: false } });
      router.push({ pathname: '/verify', params: { masked: challenge.maskedDest, intent } });
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError('unknown', 'Sign in failed');
      setError(apiErr.userMessage);
      dispatch({ type: 'SESSION', patch: { authLoading: false } });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {/* Decorative shape stickers */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {STICKERS.map((s, i) => (
            <View
              key={i}
              style={{
                position: 'absolute',
                top: s.top + insets.top,
                left: s.left,
                transform: [{ rotate: `${s.rotate}deg` }],
                opacity: 0.95,
              }}
            >
              <Avatar spec={s.spec} size={s.size} />
            </View>
          ))}
        </View>

        <View style={[styles.center, { paddingTop: insets.top + 150 }]}>
          <Text style={{ color: colors.text, fontSize: 40, fontWeight: FontWeight.bold, letterSpacing: -1 }}>BotBot</Text>
          <Text style={styles.subtitle}>
            Your team of always-on Bots{`\n`}that gets work done.
          </Text>

          <View style={{ height: 44 }} />

          {mode === 'choose' ? (
            <View style={{ alignSelf: 'stretch', gap: Spacing.md }}>
              <Button label="Log in" upper onPress={() => { setIntent('login'); setMode('email'); }} size="lg" testID="btn-login" />
              <Button
                label="Sign up"
                variant="secondary"
                upper
                onPress={() => { setIntent('signup'); setMode('email'); }}
                size="lg"
                testID="btn-signup"
              />
            </View>
          ) : (
            <View style={{ alignSelf: 'stretch' }}>
              {error ? <Banner tone="danger" text={error} actionLabel="Dismiss" onAction={() => setError(null)} /> : null}
              <TextField
                placeholder="you@company.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                value={email}
                onChangeText={setEmail}
                onSubmitEditing={() => void submit()}
                returnKeyType="go"
                icon="mail-outline"
                containerStyle={{ marginBottom: Spacing.md }}
                testID="input-email"
              />
              <Button
                label={intent === 'login' ? 'Continue' : 'Create account'}
                onPress={() => void submit()}
                loading={loading}
                size="lg"
                testID="btn-continue"
              />
              <Pressable onPress={() => { setMode('choose'); setError(null); }} style={{ marginTop: Spacing.lg }} hitSlop={8}>
                <Text style={styles.link}>Back</Text>
              </Pressable>
            </View>
          )}

          <View style={{ height: 30 }} />
          {resolveBackend() !== 'server' ? (
            <Text style={styles.hint}>Local sign-in — any email and any 6-digit code work.</Text>
          ) : (
            <Text style={styles.hint}>We'll email you a sign-in link and code.</Text>
          )}
          <Text style={[styles.hint, { marginTop: 6, maxWidth: 300 }]}>
            By continuing you agree to the BotBot Terms and acknowledge the Privacy Policy.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 36,
  },
  subtitle: {
    color: '#6E6E78',
    fontSize: FontSize.body + 1,
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 23,
  },
  link: {
    color: '#6E6E78',
    fontSize: FontSize.body,
    fontWeight: FontWeight.medium,
    textAlign: 'center',
  },
  hint: {
    color: '#9A9AA4',
    fontSize: FontSize.micro + 1,
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 17,
  },
});
