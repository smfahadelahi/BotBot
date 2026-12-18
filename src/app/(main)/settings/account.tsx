/** Account: identity, plan linking, deletion. */

import { useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { Banner } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { ScreenHeader } from '@/components/Header';
import { ListGroup, Row } from '@/components/List';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';

export default function Account() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();
  const user = state.session.user;

  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [name, setName] = useState(user?.name ?? '');
  const [nameSaved, setNameSaved] = useState(false);

  const saveName = () => {
    const trimmed = name.trim();
    if (!user || !trimmed || trimmed === user.name) return;
    dispatch({ type: 'SET_USER', user: { ...user, name: trimmed } });
    setNameSaved(true);
    setTimeout(() => setNameSaved(false), 2000);
  };

  const linkAccount = async () => {
    setLinking(true);
    setLinkError(null);
    try {
      const next = await getApi().linkProviderAccount();
      dispatch({ type: 'SET_USER', user: next });
    } catch {
      setLinkError("Couldn't link the account. Check your connection and retry.");
    } finally {
      setLinking(false);
    }
  };

  const deleteAccount = () => {
    const doDelete = () => {
      void getApi()
        .deleteAccount()
        .then(() => router.replace('/sign-in'));
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Permanently delete your account and all BotBot data? This cannot be undone.')) doDelete();
    } else {
      Alert.alert(
        'Delete account?',
        'This permanently removes your Bots, conversations and routines. It cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: doDelete },
        ],
      );
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Account" onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        <View style={{ alignItems: 'center', paddingTop: Spacing.lg }}>
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Text style={{ color: colors.onPrimary, fontSize: 30, fontWeight: FontWeight.bold }}>
              {(user?.name ?? 'You')
                .split(/\s+/)
                .map((w) => w[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </Text>
          </View>
          <Text style={{ color: colors.text, fontSize: FontSize.headline, fontWeight: FontWeight.bold, marginTop: Spacing.md }}>
            {user?.name ?? 'Not signed in'}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, marginTop: 2 }}>{user?.email ?? ''}</Text>
        </View>

        {linkError ? (
          <View style={{ marginTop: Spacing.lg }}>
            <Banner tone="danger" text={linkError} actionLabel="Dismiss" onAction={() => setLinkError(null)} />
          </View>
        ) : null}

        <ListGroup title="Profile">
          <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.md }}>
            <TextField
              label="Display name"
              value={name}
              onChangeText={setName}
              placeholder="Your name"
              maxLength={40}
              autoCapitalize="words"
              containerStyle={{ marginBottom: Spacing.sm }}
            />
            <Button
              label={nameSaved ? 'Saved ✓' : 'Save name'}
              size="sm"
              variant={nameSaved ? 'secondary' : 'primary'}
              disabled={!name.trim() || name.trim() === (user?.name ?? '')}
              onPress={saveName}
              style={{ alignSelf: 'flex-start' }}
            />
          </View>
        </ListGroup>

        <ListGroup title="Plan">
          <Row
            title="Current plan"
            value={(user?.plan ?? 'free').toUpperCase()}
            chevron
            onPress={() => router.push('/paywall')}
          />
          <Row title="Manage subscription" subtitle="Opens Google Play subscriptions" chevron onPress={() => router.push('/paywall')} />
        </ListGroup>

        <ListGroup title="Linked accounts">
          <Row
            title="Link provider account"
            subtitle={user?.linkedProvider ? 'Linked — extra usage applies' : 'Use an eligible provider subscription'}
            right={
              user?.linkedProvider ? (
                <Text style={{ color: colors.success, fontSize: FontSize.caption, fontWeight: FontWeight.semibold }}>Linked</Text>
              ) : (
                <Button label="Link" size="sm" variant="secondary" loading={linking} onPress={() => void linkAccount()} />
              )
            }
          />
        </ListGroup>

        <ListGroup title="Session">
          <Row title="Sign out" onPress={() => router.back()} />
        </ListGroup>

        <ListGroup title="Danger zone" footer="Deleting your account removes every Bot, conversation, routine and file from BotBot. This can't be undone.">
          <Row title="Delete account" danger onPress={deleteAccount} />
        </ListGroup>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
