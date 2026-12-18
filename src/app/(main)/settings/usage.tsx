/** Weekly usage, limit resets and referrals. */

import { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { env } from '@/config/env';
import { ApiError } from '@/api/errors';
import { Banner } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { ScreenHeader } from '@/components/Header';
import { ListGroup, Row } from '@/components/List';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import { relativeFromNow } from '@/utils/time';

export default function Usage() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();
  const usage = state.usage;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live mode: show real usage from the server instead of the cached value.
  useEffect(() => {
    if (env.mockMode) return;
    getApi()
      .getUsage()
      .then((next) => dispatch({ type: 'SET_USAGE', usage: next }))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const useReset = () => {
    const doUse = () => {
      setBusy(true);
      setError(null);
      getApi()
        .useReset()
        .then((next) => dispatch({ type: 'SET_USAGE', usage: next }))
        .catch((err) => setError(err instanceof ApiError ? err.userMessage : 'Could not apply the reset.'))
        .finally(() => setBusy(false));
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Use a usage limit reset now? It brings this week back to 0%.')) doUse();
    } else {
      Alert.alert('Use usage limit reset?', 'Your weekly usage goes back to 0% immediately.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Confirm', onPress: doUse },
      ]);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Usage" onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        {error ? (
          <View style={{ marginTop: Spacing.lg }}>
            <Banner tone="danger" text={error} actionLabel="Dismiss" onAction={() => setError(null)} />
          </View>
        ) : null}

        <View style={{ marginTop: Spacing.lg, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: Spacing.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={{ color: colors.text, fontSize: 34, fontWeight: FontWeight.bold }}>
              {usage.percent}%
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption }}>of weekly usage</Text>
          </View>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.surfaceAlt, marginTop: Spacing.md, overflow: 'hidden' }}>
            <View
              style={{
                width: `${Math.min(100, usage.percent)}%`,
                height: 10,
                borderRadius: 5,
                backgroundColor: usage.limitReached ? colors.warning : colors.success,
              }}
            />
          </View>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: Spacing.sm, lineHeight: 19 }}>
            {usage.limitReached
              ? "You've hit this week's limit. Bots pause until it resets — or use a reset below."
              : 'Usage resets automatically every week. Phone and desktop share the same usage.'}
          </Text>
          {usage.limitReached ? (
            <View style={{ marginTop: Spacing.md }}>
              <Button label="Use reset now" size="sm" onPress={useReset} loading={busy} disabled={usage.resets.length === 0} />
            </View>
          ) : null}
        </View>

        <ListGroup
          title="Usage limit resets"
          footer={usage.resets.length === 0 ? 'No resets available — refer a friend to earn one.' : undefined}
        >
          {usage.resets.length === 0 ? (
            <Row title="Refer a friend" subtitle="Earn a reset for every friend who joins" chevron />
          ) : (
            usage.resets.map((reset) => (
              <Row key={reset.id} title="Usage limit reset" value={`Expires ${relativeFromNow(reset.expiresAt)}`} icon="refresh" />
            ))
          )}
          {usage.resets.length > 0 ? <Row title="Refer a friend" subtitle="Earn more resets" chevron /> : null}
        </ListGroup>

        <ListGroup title="Plan">
          <Row
            title="Upgrade for more weekly usage"
            subtitle={`Current plan: ${(state.session.user?.plan ?? 'free').toUpperCase()}`}
            chevron
            onPress={() => router.push('/paywall')}
          />
        </ListGroup>

        <View style={{ marginTop: Spacing.xl }}>
          <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, lineHeight: 17 }}>
            On-demand usage can be enabled from the web billing dashboard after you subscribe.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
