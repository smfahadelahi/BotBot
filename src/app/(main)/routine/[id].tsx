/** Routine detail: schedule, instruction, run history, edit & delete. */

import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/Feedback';
import { ScreenHeader } from '@/components/Header';
import { ListGroup, Row } from '@/components/List';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { selectBot } from '@/store/selectors';
import { useStore } from '@/store/StoreProvider';
import { chatTimestamp } from '@/utils/time';

export default function RoutineDetail() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const routineId = typeof params.id === 'string' ? params.id : '';
  const { state } = useStore();
  const routine = state.routines.find((r) => r.id === routineId);
  const bot = selectBot(state, routine?.botId);

  const [busy, setBusy] = useState(false);

  if (!routine || !bot) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Routine" onBack={() => router.back()} />
        <EmptyState icon="repeat-outline" title="Routine not found" message="It may have been deleted." />
      </View>
    );
  }

  const deleteRoutine = () => {
    const doDelete = () => {
      setBusy(true);
      void getApi()
        .deleteRoutine(routine.id)
        .then(() => router.back());
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Delete “${routine.name}”?`)) doDelete();
    } else {
      Alert.alert(`Delete “${routine.name}”?`, 'The schedule and run history are removed.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  const editRoutine = () => {
    // Editing happens in chat — exactly like the reference app.
    const conversationId = `conv_${bot.id.replace('bot_', '')}`;
    void getApi().setDraft(conversationId, `Edit routine “${routine.name}”: `);
    router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Routine" subtitle={bot.name} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        <View style={{ alignItems: 'center', paddingTop: Spacing.xl }}>
          <View style={[styles.icon, { backgroundColor: colors.successBg }]}>
            <Text style={{ fontSize: 34 }}>🔁</Text>
          </View>
          <Text style={{ color: colors.text, fontSize: FontSize.headline, fontWeight: FontWeight.bold, marginTop: Spacing.md, textAlign: 'center' }}>
            {routine.name}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: Spacing.sm }}>
            <Avatar spec={bot.avatar} size={22} />
            <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption }}>{bot.name}</Text>
          </View>
        </View>

        <ListGroup title="Schedule">
          <Row title="When to run" value={routine.schedule} />
          <Row
            title="Next run"
            value={chatTimestamp(routine.nextRun)}
          />
          <Row
            title="Active"
            right={
              <Pressable
                onPress={() => {
                  setBusy(true);
                  void getApi()
                    .setRoutineActive(routine.id, !routine.active)
                    .finally(() => setBusy(false));
                }}
                accessibilityRole="switch"
                accessibilityState={{ checked: routine.active }}
                style={{
                  width: 50,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: routine.active ? colors.success : colors.surfacePressed,
                  padding: 3,
                  justifyContent: 'center',
                  alignItems: routine.active ? 'flex-end' : 'flex-start',
                }}
              >
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFF' }} />
              </Pressable>
            }
          />
        </ListGroup>

        <ListGroup title="Instruction">
          <View style={{ padding: Spacing.lg }}>
            <Text style={{ color: colors.text, fontSize: FontSize.body, lineHeight: 22 }}>{routine.instruction}</Text>
          </View>
        </ListGroup>

        <ListGroup title={`Run history · ${routine.runs.length}`}>
          {routine.runs.length === 0 ? (
            <Row title="No runs yet" subtitle="A new routine waits for its next scheduled time" />
          ) : (
            routine.runs.map((run) => (
              <Row
                key={run.id}
                title={run.summary}
                subtitle={chatTimestamp(run.at)}
                icon={run.status === 'success' ? 'checkmark-circle' : run.status === 'failed' ? 'close-circle' : 'time'}
                iconColor={run.status === 'success' ? colors.success : run.status === 'failed' ? colors.danger : colors.warning}
              />
            ))
          )}
        </ListGroup>

        <View style={{ marginTop: Spacing.xl, gap: Spacing.sm }}>
          <Button label="Edit routine" variant="secondary" onPress={editRoutine} />
          <Button label="Delete routine" variant="ghost" onPress={deleteRoutine} loading={busy} />
        </View>

        <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, textAlign: 'center', marginTop: Spacing.md }}>
          Testing a routine runs from the desktop app.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
