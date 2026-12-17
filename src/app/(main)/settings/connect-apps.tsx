/** Connect apps — phone-tool permissions (Calendar, Contacts, Location, Alarms). */

import { Linking, Platform, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { Banner } from '@/components/Feedback';
import { ScreenHeader } from '@/components/Header';
import { ListGroup, Row } from '@/components/List';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import type { AppPermission } from '@/types/models';

function stateLabel(s: AppPermission['state']) {
  return s === 'allowed' ? 'Allowed' : s === 'denied' ? 'Denied' : 'Off';
}

export default function ConnectApps() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state } = useStore();

  const setState = (id: string, next: AppPermission['state']) => {
    void getApi().setAppPermission(id, next);
  };

  const openSystemSettings = () => {
    if (Platform.OS !== 'web') void Linking.openSettings();
  };

  const denied = state.appPermissions.filter((p) => p.state === 'denied');

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Connect apps" onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, lineHeight: 22, marginTop: Spacing.lg }}>
          Let your Bots use a few apps on this phone when you ask. Bots only reach the phone while BotBot is open, and only
          in your own chats.
        </Text>

        {denied.length > 0 ? (
          <View style={{ marginTop: Spacing.lg }}>
            <Banner
              tone="warning"
              text={`${denied.map((d) => d.name).join(', ')} permission${denied.length > 1 ? 's were' : ' was'} turned down. Bots can't use ${denied.length > 1 ? 'them' : 'it'} until you allow ${denied.length > 1 ? 'them' : 'it'}.`}
              actionLabel={Platform.OS === 'web' ? undefined : 'Open Settings'}
              onAction={Platform.OS === 'web' ? undefined : openSystemSettings}
            />
          </View>
        ) : null}

        <ListGroup title="This device" footer="Choose what a Bot may do. “Ask first” approval rules still apply on top of these.">
          {state.appPermissions.map((perm) => (
            <Row
              key={perm.id}
              title={perm.name}
              subtitle={perm.detail}
              value={stateLabel(perm.state)}
              right={
                perm.state === 'allowed' ? (
                  <Text
                    onPress={() => setState(perm.id, 'unset')}
                    style={{ color: colors.textSecondary, fontSize: FontSize.caption, fontWeight: FontWeight.medium, marginLeft: Spacing.sm }}
                    accessibilityRole="button"
                  >
                    Revoke
                  </Text>
                ) : perm.state === 'denied' ? (
                  <Text
                    onPress={openSystemSettings}
                    style={{ color: colors.warning, fontSize: FontSize.caption, fontWeight: FontWeight.semibold, marginLeft: Spacing.sm }}
                    accessibilityRole="button"
                  >
                    Open Settings
                  </Text>
                ) : (
                  <Text
                    onPress={() => setState(perm.id, 'allowed')}
                    style={{ color: colors.primary, fontSize: FontSize.caption, fontWeight: FontWeight.semibold, marginLeft: Spacing.sm }}
                    accessibilityRole="button"
                  >
                    Allow
                  </Text>
                )
              }
            />
          ))}
        </ListGroup>

        <ListGroup title="How it works" footer="Answers happen on the phone the card names. If BotBot is closed, the Bot asks you to open it and try again.">
          <Row title="Approval every time" subtitle="Each use shows Allow once / Deny in the chat" />
          <Row title="No background access" subtitle="Bots can't reach your phone while the app is closed" />
        </ListGroup>

        <View style={{ marginTop: Spacing.xl }}>
          <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, lineHeight: 17 }}>
            Team admins can lock these choices to “Always allow”, “Ask every time” or “Never allow”.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
