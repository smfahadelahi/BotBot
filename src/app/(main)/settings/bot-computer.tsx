/** Bot computer: disk space, reset from snapshot, status notes. */

import { useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { ScreenHeader } from '@/components/Header';
import { ListGroup, Row } from '@/components/List';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';

const DISK_USED = 38; // percent of the shared computer's disk

export default function BotComputer() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state } = useStore();
  const [resetting, setResetting] = useState(false);
  const [reset, setReset] = useState(false);

  const doReset = () => {
    const run = () => {
      setResetting(true);
      // Reset rebuilds the computer from the last saved snapshot.
      setTimeout(() => {
        setResetting(false);
        setReset(true);
      }, 1600);
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Reset the computer from its last saved snapshot? Running work is interrupted.')) run();
    } else {
      Alert.alert(
        'Reset computer?',
        'Builds a new computer from your last saved data. Running work is interrupted and very recent changes may be lost.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Reset', style: 'destructive', onPress: run },
        ],
      );
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Bot computer" onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        {reset ? (
          <View style={{ marginTop: Spacing.lg }}>
            <Banner tone="success" text="Computer reset complete — it's back on the latest version from your snapshot." />
          </View>
        ) : null}

        <View style={{ alignItems: 'center', paddingTop: Spacing.lg }}>
          <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]}>
            <Text style={{ fontSize: 40 }}>🖥️</Text>
          </View>
          <Text style={{ color: colors.text, fontSize: FontSize.title, fontWeight: FontWeight.bold, marginTop: Spacing.md }}>
            Shared computer
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, textAlign: 'center', marginTop: 4, maxWidth: 300, lineHeight: 19 }}>
            Every Bot on your account works on this one computer — same files, same browser sessions, same logins.
          </Text>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 7,
              marginTop: Spacing.md,
              backgroundColor: state.online ? colors.successBg : colors.warningBg,
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 999,
            }}
          >
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: state.online ? colors.success : colors.warning }} />
            <Text style={{ color: state.online ? colors.success : colors.warning, fontSize: FontSize.micro, fontWeight: FontWeight.semibold }}>
              {state.online ? 'Connected' : 'Reconnecting'}
            </Text>
          </View>
        </View>

        <ListGroup title="Disk space">
          <View style={{ padding: Spacing.lg }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text style={{ color: colors.text, fontSize: FontSize.body, fontWeight: FontWeight.medium }}>
                {DISK_USED}% of 80 GB used
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption }}>{(80 * (100 - DISK_USED)) / 100} GB free</Text>
            </View>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
              <View style={{ width: `${DISK_USED}%`, height: 10, backgroundColor: colors.info }} />
            </View>
          </View>
          <Row title="Files & logins" value="Saved" />
          <Row title="Installed apps" value="2 packages" />
        </ListGroup>

        <ListGroup
          title="Maintenance"
          footer="Updating and recovering the computer run from the desktop app. Reset is available here as a last resort."
        >
          <Row title="Update computer" subtitle="Refreshes BotBot software — keeps files and logins" value="Desktop only" />
          <Row title="Recover computer" subtitle="Rebuilds from saved data on the latest version" value="Desktop only" />
          <Row title="Reset computer" subtitle="From last saved snapshot" danger onPress={doReset} />
        </ListGroup>

        <View style={{ marginTop: Spacing.xl }}>
          <Button
            label={resetting ? 'Resetting…' : 'Reset computer'}
            variant="secondary"
            onPress={doReset}
            loading={resetting}
          />
          <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, textAlign: 'center', marginTop: Spacing.md, lineHeight: 17 }}>
            Don't reset during an outage — wait for Reconnecting to clear first.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
});
