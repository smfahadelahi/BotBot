/** Device detail: rename, execution policy, remove computer. */

import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { Banner } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { ScreenHeader } from '@/components/Header';
import { ListGroup, Row } from '@/components/List';
import { Segmented } from '@/components/inputs';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import type { Device } from '@/types/models';
import { relativeFromNow } from '@/utils/time';

type Exec = NonNullable<Device['execution']>;

export default function DeviceDetail() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const deviceId = typeof params.id === 'string' ? params.id : '';
  const { state } = useStore();
  const device = state.devices.find((d) => d.id === deviceId);

  const [name, setName] = useState(device?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!device) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Device" onBack={() => router.back()} />
        <Banner tone="danger" text="This device is no longer signed in." />
      </View>
    );
  }

  const saveName = async () => {
    if (!name.trim() || name.trim() === device.name) return;
    setSaving(true);
    setError(null);
    try {
      await getApi().renameDevice(device.id, name.trim());
    } catch {
      setError("Couldn't rename the device.");
    } finally {
      setSaving(false);
    }
  };

  const removeComputer = () => {
    const doRemove = () => {
      void getApi()
        .removeComputer(device.id)
        .then(() => router.back());
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Remove ${device.name}?`)) doRemove();
    } else {
      Alert.alert(`Remove ${device.name}?`, 'Restarting BotBot on that computer adds it back.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: doRemove },
      ]);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={device.name} subtitle={device.kind === 'phone' ? 'Phone' : 'Computer'} onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        {error ? (
          <View style={{ marginTop: Spacing.lg }}>
            <Banner tone="danger" text={error} actionLabel="Dismiss" onAction={() => setError(null)} />
          </View>
        ) : null}

        <View style={{ alignItems: 'center', paddingTop: Spacing.lg }}>
          <View style={[styles.icon, { backgroundColor: device.online ? colors.successBg : colors.surfaceAlt }]}>
            <Text style={{ fontSize: 36 }}>{device.kind === 'phone' ? '📱' : '💻'}</Text>
          </View>
          <Text style={{ color: colors.text, fontSize: FontSize.title, fontWeight: FontWeight.semibold, marginTop: Spacing.md }}>
            {device.name}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: 3 }}>
            {device.current ? 'This device · ' : ''}
            {device.online ? 'Online now' : `Last opened ${relativeFromNow(device.lastSeen)}`}
          </Text>
        </View>

        <ListGroup title="Name">
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, gap: Spacing.sm }}>
            <TextInput
              value={name}
              onChangeText={setName}
              style={{
                flex: 1,
                color: colors.text,
                fontSize: FontSize.body,
                backgroundColor: colors.surfaceAlt,
                borderRadius: Radius.md,
                paddingHorizontal: Spacing.md,
                height: 44,
              }}
              placeholder="Device name"
              placeholderTextColor={colors.textTertiary}
            />
            <Pressable
              onPress={() => void saveName()}
              disabled={saving || !name.trim() || name.trim() === device.name}
              style={{
                backgroundColor: colors.primary,
                borderRadius: Radius.pill,
                paddingHorizontal: Spacing.lg,
                height: 44,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: saving || !name.trim() || name.trim() === device.name ? 0.4 : 1,
              }}
            >
              <Text style={{ color: colors.onPrimary, fontSize: FontSize.caption, fontWeight: FontWeight.semibold }}>
                {saving ? '…' : 'Save'}
              </Text>
            </Pressable>
          </View>
        </ListGroup>

        {device.kind === 'computer' ? (
          <ListGroup
            title="Execution on this device"
            footer="Controls whether Bots can run commands on this computer. Your team's limit can rule out some choices."
          >
            <View style={{ padding: Spacing.lg }}>
              <Segmented<Exec>
                value={device.execution ?? 'ask'}
                onChange={(execution) => void getApi().setExecution(device.id, execution)}
                options={[
                  { value: 'ask', label: 'Ask every time' },
                  { value: 'always', label: 'Always allow' },
                  { value: 'never', label: 'Never allow' },
                ]}
              />
            </View>
          </ListGroup>
        ) : (
          <ListGroup title="Tools on this device" footer="Bots reach this phone only while BotBot is open.">
            <Row title="Phone tools" value="Calendar · Contacts · Alarms" />
            <Row title="Removal" value="Phones can't be removed" />
          </ListGroup>
        )}

        {device.kind === 'computer' && !device.online ? (
          <View style={{ marginTop: Spacing.xl }}>
            <Button label="Remove computer" variant="secondary" onPress={removeComputer} />
            <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, textAlign: 'center', marginTop: Spacing.md }}>
              Only removable while offline.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
});
