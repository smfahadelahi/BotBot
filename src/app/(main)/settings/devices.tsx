/** Manage your devices — phones and computers signed in to BotBot. */

import { Ionicons } from '@expo/vector-icons';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/Header';
import { ListGroup, Row } from '@/components/List';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import { relativeFromNow } from '@/utils/time';

export default function Devices() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state } = useStore();

  const ordered = [...state.devices].sort((a, b) => {
    if (a.current !== b.current) return a.current ? -1 : 1;
    if (a.online !== b.online) return a.online ? -1 : 1;
    return b.lastSeen - a.lastSeen;
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Manage your devices" onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, lineHeight: 22, marginTop: Spacing.lg }}>
          The device you're holding comes first, then devices that are online.
        </Text>

        <ListGroup title="Devices" footer="Phones can't be removed. Computers can be removed while they're offline.">
          {ordered.map((device) => (
            <Row
              key={device.id}
              title={device.name}
              subtitle={
                [
                  device.current ? 'This device' : device.online ? 'Online now' : `Last opened ${relativeFromNow(device.lastSeen)}`,
                  device.kind === 'computer' ? `Execution: ${device.execution === 'ask' ? 'Ask every time' : device.execution === 'always' ? 'Always allow' : 'Never allow'}` : 'Phone',
                ].join(' · ')
              }
              icon={device.kind === 'phone' ? 'phone-portrait' : 'desktop'}
              iconColor={device.online ? colors.success : colors.textTertiary}
              chevron
              onPress={() => router.push({ pathname: '/settings/device/[id]', params: { id: device.id } })}
            />
          ))}
        </ListGroup>

        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: Spacing.xl, paddingHorizontal: Spacing.xs, gap: 10 }}>
          <Ionicons name="shield-checkmark" size={18} color={colors.success} />
          <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, flex: 1, lineHeight: 17 }}>
            Every Bot on your account shares one computer. Removing a computer here signs it out of BotBot.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
