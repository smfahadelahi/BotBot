/** Settings — grouped index of every configuration screen. */

import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { ApiError } from '@/api/errors';
import { clearPersisted } from '@/store/persistence';
import { applySettingsPatch } from '@/services/settingsSync';
import { env } from '@/config/env';
import { ListGroup, Row } from '@/components/List';
import { ScreenHeader } from '@/components/Header';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';

export default function Settings() {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();
  const user = state.session.user;
  const plan = user?.plan ?? 'free';

  const signOut = () => {
    const doSignOut = () => {
      // Best-effort server logout; local cleanup always runs so the user is
      // never stuck signed in on a flaky network.
      void getApi()
        .signOut()
        .catch(() => undefined)
        .then(() => {
          if (env.mockMode) {
            // Demo mode keeps local data so the demo resumes where it left off.
            dispatch({ type: 'SESSION', patch: { signedIn: false, user: null, token: undefined } });
          } else {
            // Live mode: wipe the account data + its storage so the next user
            // on this device starts clean.
            void clearPersisted();
            dispatch({ type: 'CLEAR_ACCOUNT_DATA' });
          }
          router.replace('/sign-in');
        });
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Sign out of BotBot?')) doSignOut();
    } else {
      Alert.alert('Sign out?', 'Your local data stays on this device.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: doSignOut },
      ]);
    }
  };

  const testConnection = () => {
    if (env.mockMode) {
      Alert.alert(
        'Demo mode',
        'BotBot is running against the bundled demo agent — everything works without a server.\n\nTo go live: set EXPO_PUBLIC_MOCK_MODE=false and EXPO_PUBLIC_API_BASE_URL in .env (see README).',
      );
      return;
    }
    Alert.alert('Live API', `Checking ${env.apiBaseUrl} …`);
    getApi()
      .me()
      .then((u) => Alert.alert('Connected', `Signed in as ${u.name} · ${u.email}`))
      .catch((err) =>
        Alert.alert('Connection failed', err instanceof ApiError ? err.userMessage : 'Could not reach the server.'),
      );
  };

  const appearanceLabel =
    state.settings.appearance === 'system' ? `System (${scheme})` : state.settings.appearance === 'dark' ? 'Dark' : 'Light';
  const languageLabel =
    state.settings.language === 'en' ? 'English' : state.settings.language === 'ko' ? '한국어' : 'System';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Settings" onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        {/* Account card */}
        <Pressable
          onPress={() => router.push('/settings/account')}
          style={({ pressed }) => [
            styles.account,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <View style={styles.avatar}>
            <Text style={{ color: colors.onPrimary, fontSize: FontSize.title, fontWeight: FontWeight.bold }}>
              {(user?.name ?? 'You')
                .split(/\s+/)
                .map((w) => w[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1, marginLeft: Spacing.md }}>
            <Text style={{ color: colors.text, fontSize: FontSize.body + 1, fontWeight: FontWeight.semibold }}>
              {user?.name ?? 'Not signed in'}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: 1 }}>
              {user?.email ?? ''} · {plan}
            </Text>
          </View>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption }}>Manage</Text>
        </Pressable>

        <ListGroup title="Bot">
          <Row
            title="Auto-review"
            subtitle={state.settings.autoReview ? 'On — sensitive actions ask first' : 'Off — Bots act without checking'}
            chevron
            onPress={() => router.push('/settings/auto-review')}
          />
          <Row
            title="Time zone"
            value={state.settings.timezoneAuto ? 'Automatic' : state.settings.timezone}
            chevron
            onPress={() => router.push('/settings/auto-review')}
          />
          <Row title="Connect apps" subtitle="Calendar, Contacts, Location, Alarms" chevron onPress={() => router.push('/settings/connect-apps')} />
          <Row title="Manage your devices" subtitle={`${state.devices.length} devices`} chevron onPress={() => router.push('/settings/devices')} />
          <Row title="Bot computer" subtitle="Disk space, reset" chevron onPress={() => router.push('/settings/bot-computer')} />
        </ListGroup>

        <ListGroup title="Preferences">
          <Row title="Appearance" value={appearanceLabel} chevron onPress={() => router.push('/settings/appearance')} />
          <Row title="Language" value={languageLabel} chevron onPress={() => router.push('/settings/language')} />
          <Row title="Haptics" right={<Switch value={state.settings.haptics} onChange={(v) => applySettingsPatch(dispatch, { haptics: v })} />} />
          <Row title="Notifications" value={state.settings.notifications ? 'On' : 'Off'} chevron onPress={() => router.push('/settings/notifications')} />
          <Row title="Check spelling while typing" right={<Switch value={state.settings.spellcheck} onChange={(v) => applySettingsPatch(dispatch, { spellcheck: v })} />} />
        </ListGroup>

        <ListGroup title="Usage & plans">
          <Row title="Weekly usage" value={`${state.usage.percent}%`} chevron onPress={() => router.push('/settings/usage')} />
          <Row title="Upgrade plan" subtitle={plan === 'free' ? 'Bots need an eligible plan' : `Currently on ${plan}`} chevron onPress={() => router.push('/paywall')} />
        </ListGroup>

        <ListGroup title="About">
          <Row title="Send feedback" chevron onPress={() => router.push('/settings/feedback')} />
          <Row title="Version" value="1.0.0 (1)" />
          <Row
            title="API mode"
            value={env.mockMode ? 'Demo' : 'Live'}
            subtitle={env.mockMode ? 'Bundled demo agent — no server' : env.apiBaseUrl}
            chevron
            onPress={testConnection}
          />
          <Row title="Sign out" danger onPress={signOut} />
        </ListGroup>

        <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, textAlign: 'center', marginTop: Spacing.xl, lineHeight: 17 }}>
          BotBot · AI agents that do real work.{'\n'}Made with the BotBot reference experience.
        </Text>
      </ScrollView>
    </View>
  );
}

export function Switch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      style={{
        width: 50,
        height: 30,
        borderRadius: 15,
        backgroundColor: value ? colors.success : colors.surfacePressed,
        padding: 3,
        justifyContent: 'center',
        alignItems: value ? 'flex-end' : 'flex-start',
      }}
    >
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFF' }} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: Spacing.lg,
    marginTop: Spacing.md,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#111116',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
