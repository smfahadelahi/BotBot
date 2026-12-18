/** Notifications: master switch + per-Bot control. */

import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { Avatar } from '@/components/Avatar';
import { Banner } from '@/components/Feedback';
import { ScreenHeader } from '@/components/Header';
import { ListGroup, Row } from '@/components/List';
import { Switch } from './index';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import { applySettingsPatch } from '@/services/settingsSync';

export default function Notifications() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();
  const master = state.settings.notifications;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Notifications" onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        {!master ? (
          <View style={{ marginTop: Spacing.lg }}>
            <Banner
              tone="warning"
              text="Notifications are off. BotBot won't tell you when a Bot finishes or waits for you."
              actionLabel="Turn on"
              onAction={() => applySettingsPatch(dispatch, { notifications: true })}
            />
          </View>
        ) : null}

        <ListGroup
          title="General"
          footer="While you use BotBot on desktop, alerts from Bots you own go there instead of the phone."
        >
          <Row
            title="Push notifications"
            subtitle="Results, questions and approval requests"
            right={<Switch value={master} onChange={(v) => applySettingsPatch(dispatch, { notifications: v })} />}
          />
        </ListGroup>

        <ListGroup title="Per Bot" footer="Get notified when this Bot finishes or is waiting for you.">
          {state.bots
            .filter((b) => !b.hidden)
            .map((bot) => (
              <Row
                key={bot.id}
                title={bot.name}
                subtitle={bot.title}
                right={
                  <Switch
                    value={bot.notifications}
                    onChange={(v) => void getApi().updateBot(bot.id, { notifications: v })}
                  />
                }
              />
            ))}
        </ListGroup>

        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: Spacing.xl, paddingHorizontal: Spacing.xs }}>
          <Avatar spec={{ shape: 'circle', color: 'green', face: true }} size={26} />
          <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, marginLeft: Spacing.sm, flex: 1 }}>
            Approval requests always come through immediately when BotBot is open — even with Bots muted.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
