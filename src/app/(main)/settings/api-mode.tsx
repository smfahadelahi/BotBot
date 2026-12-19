/**
 * Settings → API mode: choose Demo (bundled agent) or Live (a real AI
 * provider called directly from the app) and manage credentials — no
 * `.env` editing required.
 *
 * The API key is stored in expo-secure-store (Keychain/Keystore) on
 * native, AsyncStorage on web. Everything else persists via AsyncStorage.
 */

import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { env } from '@/config/env';
import { Button } from '@/components/Button';
import { Banner } from '@/components/Feedback';
import { ScreenHeader } from '@/components/Header';
import { ListGroup, Row } from '@/components/List';
import { Segmented, TextField } from '@/components/inputs';
import {
  backendLabel,
  getAiSettings,
  PROVIDERS,
  PROVIDER_LIST,
  resolveBackend,
  saveAiSettings,
  type AiMode,
  type AiProvider,
} from '@/services/aiSettings';
import { testProviderConnection } from '@/services/directChat';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';

type TestResult = { ok: boolean; message: string } | null;

export default function ApiMode() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const initial = getAiSettings();
  const [mode, setMode] = useState<AiMode>(initial.mode);
  const [provider, setProvider] = useState<AiProvider>(initial.provider);
  const [apiKey, setApiKey] = useState(initial.apiKey);
  const [model, setModel] = useState(initial.model);
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<TestResult>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Re-read when the screen regains focus (e.g. returning from elsewhere).
  useEffect(() => {
    const s = getAiSettings();
    setMode(s.mode);
    setProvider(s.provider);
    setApiKey(s.apiKey);
    setModel(s.model);
    setBaseUrl(s.baseUrl);
  }, []);

  const preset = PROVIDERS[provider];
  const backend = resolveBackend();

  const persist = async (patch: Parameters<typeof saveAiSettings>[0]) => {
    try {
      await saveAiSettings(patch);
      setSaveError(null);
    } catch {
      setSaveError(
        'apiKey' in patch
          ? 'Unable to save the API key to secure storage. Check your device storage settings and try again.'
          : 'Unable to save API settings. Check your device storage settings and try again.',
      );
    }
  };

  const changeMode = (next: AiMode) => {
    setMode(next);
    setResult(null);
    persist({ mode: next });
  };

  const changeProvider = (next: AiProvider) => {
    const p = PROVIDERS[next];
    setProvider(next);
    // Reset model/base to the provider's defaults (user can edit after).
    setModel(p.models[0]);
    setBaseUrl(p.baseUrl);
    setResult(null);
    persist({ provider: next, model: p.models[0], baseUrl: p.baseUrl });
  };

  const runTest = async () => {
    if (testing) return;
    setTesting(true);
    setResult(null);
    try {
      const { latencyMs, model: used } = await testProviderConnection({ provider, apiKey, model, baseUrl });
      setResult({ ok: true, message: `Connected — ${used} responded in ${latencyMs} ms.` });
    } catch (err) {
      const message =
        err && typeof err === 'object' && 'userMessage' in err
          ? String((err as { userMessage: string }).userMessage)
          : 'Could not reach the provider — check your connection and key.';
      setResult({ ok: false, message });
    } finally {
      setTesting(false);
    }
  };

  const sectionLabel = {
    fontSize: FontSize.caption,
    fontWeight: FontWeight.semibold,
    color: colors.textTertiary,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.4,
    marginBottom: Spacing.sm,
    marginTop: Spacing.sm,
  };
  const hintStyle = {
    fontSize: FontSize.micro,
    color: colors.textTertiary,
    lineHeight: 17,
    marginTop: -Spacing.sm + 2,
    marginBottom: Spacing.md,
  };

  const statusLine =
    backend === 'demo'
      ? 'Chat uses the bundled demo agent — everything works offline, no key needed.'
      : backend === 'direct'
        ? `Chat calls ${preset.label} (${model}) directly from this app.`
        : backend === 'server'
          ? `Chat uses your BotBot server at ${env.apiBaseUrl}.`
          : 'Live mode is on, but no API key or server is configured — messages cannot be delivered yet.';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="API mode" onBack={() => router.back()} centered />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Demo / Live switch */}
        <View style={{ marginBottom: Spacing.lg }}>
          <Segmented<AiMode>
            options={[
              { value: 'demo', label: 'Demo mode' },
              { value: 'live', label: 'Live mode' },
            ]}
            value={mode}
            onChange={changeMode}
          />
        </View>

        <View
          style={{
            flexDirection: 'row',
            gap: Spacing.sm,
            alignItems: 'flex-start',
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: StyleSheet.hairlineWidth,
            borderRadius: Radius.lg,
            padding: Spacing.md,
            marginBottom: Spacing.lg,
          }}
        >
          <Ionicons
            name={backend === 'demo' ? 'flask-outline' : backend === 'unconfigured' ? 'warning-outline' : 'flash-outline'}
            size={18}
            color={backend === 'unconfigured' ? colors.warning : colors.primary}
            style={{ marginTop: 1 }}
          />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: FontSize.caption, fontWeight: FontWeight.semibold }}>
              {backendLabel()}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, lineHeight: 18, marginTop: 2 }}>
              {statusLine}
            </Text>
          </View>
        </View>

        {mode === 'demo' ? (
          <View>
            <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, lineHeight: 22 }}>
              The demo agent replies offline in under a second with scripted workflows — approvals, drafts,
              routines and file deliveries all work. Switch to Live mode to talk to a real AI provider.
            </Text>
            <Button
              label="Continue with demo"
              variant="secondary"
              style={{ marginTop: Spacing.xl }}
              onPress={() => router.back()}
            />
          </View>
        ) : (
          <View>
            {/* Provider */}
            <Text style={sectionLabel}>Provider</Text>
            <ListGroup>
              {PROVIDER_LIST.map((id) => (
                <Row
                  key={id}
                  title={PROVIDERS[id].label}
                  subtitle={PROVIDERS[id].models.slice(0, 3).join(' · ')}
                  right={provider === id ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : null}
                  onPress={() => changeProvider(id)}
                />
              ))}
            </ListGroup>

            {/* API key */}
            <Text style={sectionLabel}>API key</Text>
            <TextField
              label={preset.label}
              value={apiKey}
              onChangeText={(t) => {
                setApiKey(t);
                persist({ apiKey: t });
              }}
              placeholder={preset.keyHint}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry={!showKey}
              textContentType="none"
              right={
                <Pressable
                  onPress={() => setShowKey((v) => !v)}
                  hitSlop={10}
                  accessibilityLabel={showKey ? 'Hide API key' : 'Show API key'}
                >
                  <Ionicons name={showKey ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textSecondary} />
                </Pressable>
              }
            />
            <Text style={hintStyle}>
              Stored in the {env.mockMode ? 'device keychain' : 'Keychain/Keystore'} via expo-secure-store — never in
              source or logs.
            </Text>

            {saveError ? (
              <Banner tone="warning" text={saveError} style={{ marginBottom: Spacing.lg }} />
            ) : null}

            {/* Model */}
            <Text style={sectionLabel}>Model</Text>
            <TextField
              label="Model ID"
              value={model}
              onChangeText={(t) => {
                setModel(t);
                persist({ model: t });
              }}
              placeholder={preset.models[0]}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <View style={styles.pills}>
              {preset.models.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => {
                    setModel(m);
                    persist({ model: m });
                  }}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: model === m ? colors.primary : colors.surface,
                      borderColor: model === m ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: model === m ? colors.onPrimary : colors.text,
                      fontSize: FontSize.micro,
                      fontWeight: FontWeight.medium,
                    }}
                  >
                    {m}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Custom base URL (OpenRouter / any OpenAI-compatible endpoint) */}
            {provider === 'openrouter' ? (
              <>
                <Text style={sectionLabel}>Endpoint</Text>
                <TextField
                  label="Base URL (OpenAI-compatible)"
                  value={baseUrl}
                  onChangeText={(t) => {
                    setBaseUrl(t);
                    persist({ baseUrl: t });
                  }}
                  placeholder="https://openrouter.ai/api/v1"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                />
                <Text style={hintStyle}>
                  Point this at any OpenAI-compatible gateway (OpenRouter, LiteLLM, Ollama, a proxy…).
                </Text>
              </>
            ) : null}

            {result ? (
              <Banner
                tone={result.ok ? 'success' : 'danger'}
                text={result.message}
                actionLabel="Dismiss"
                onAction={() => setResult(null)}
                style={{ marginBottom: Spacing.lg }}
              />
            ) : null}

            <Button
              label="Test connection"
              variant="secondary"
              icon="pulse-outline"
              loading={testing}
              disabled={!apiKey.trim()}
              onPress={runTest}
            />
            {!apiKey.trim() ? (
              <Text style={[hintStyle, { textAlign: 'center' }]}>Enter your API key to test the connection.</Text>
            ) : null}

            {backend === 'unconfigured' ? (
              <Banner
                tone="warning"
                text="Add your API key above — until then, chats show an error instead of replying."
                style={{ marginTop: Spacing.lg }}
              />
            ) : null}

            <Button
              label="Done"
              style={{ marginTop: Spacing.xl }}
              onPress={() => router.back()}
            />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
    marginTop: -Spacing.sm,
  },
  pill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
});
