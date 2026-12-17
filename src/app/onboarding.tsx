/** First-run experience: tour → pick your first Bot → provisioning. */

import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { EmptyState, Spinner } from '@/components/Feedback';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import type { Bot } from '@/types/models';

const TOUR = [
  {
    icon: '💼',
    title: 'Hand off real work',
    body: 'Bots sign in to the tools and websites you already use and finish multi-step jobs end to end.',
  },
  {
    icon: '💬',
    title: 'Message them like teammates',
    body: 'Text from your phone, get a result back — not another chat draft. Approvals come to you when needed.',
  },
  {
    icon: '🔁',
    title: 'They keep working 24/7',
    body: 'Routines run in the cloud after you close the app. Show a workflow once, they repeat it forever.',
  },
];

type Step = 'tour' | 'pick' | 'provision';

export default function Onboarding() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();
  const { width } = useWindowDimensions();

  const [step, setStep] = useState<Step>('tour');
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(state.bots[0]?.id ?? null);
  const [provisionIdx, setProvisionIdx] = useState(0);
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  const templates = state.bots.filter((b) => !b.hidden).slice(0, 6);
  const selected: Bot | undefined = state.bots.find((b) => b.id === selectedId);

  const provisionSteps = [
    `Creating ${selected?.name ?? 'your Bot'}…`,
    'Setting up your computer…',
    'Connecting your tools…',
    'All ready',
  ];

  useEffect(() => {
    if (step !== 'provision') return;
    if (provisionIdx >= provisionSteps.length - 1) {
      const t = setTimeout(() => {
        if (selected) {
          dispatch({ type: 'PATCH_BOT', id: selected.id, patch: { primary: true } });
          for (const bot of state.bots) {
            if (bot.id !== selected.id && bot.primary) {
              dispatch({ type: 'PATCH_BOT', id: bot.id, patch: { primary: false } });
            }
          }
        }
        dispatch({ type: 'SESSION', patch: { onboarded: true } });
        router.replace('/home');
      }, 700);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setProvisionIdx((i) => i + 1), provisionIdx === 0 ? 1000 : 1300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, provisionIdx]);

  const goToPage = (next: number) => {
    setPage(next);
    scrollRef.current?.scrollTo({ x: next * width, animated: true });
  };

  if (step === 'tour') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm }}>
          <Pressable
            onPress={() => setStep('pick')}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Skip tour"
          >
            <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, fontWeight: FontWeight.medium }}>Skip</Text>
          </Pressable>
        </View>

        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ height: 380 }}
        >
          {TOUR.map((item) => (
            <View key={item.title} style={{ width, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 }}>
              <View
                style={{
                  width: 96,
                  height: 96,
                  borderRadius: 48,
                  backgroundColor: colors.surfaceAlt,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: Spacing.xl,
                }}
              >
                <Text style={{ fontSize: 44 }}>{item.icon}</Text>
              </View>
              <Text style={{ color: colors.text, fontSize: FontSize.headline, fontWeight: FontWeight.bold, textAlign: 'center' }}>
                {item.title}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, textAlign: 'center', marginTop: Spacing.md, lineHeight: 23 }}>
                {item.body}
              </Text>
            </View>
          ))}
        </ScrollView>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 7, marginTop: Spacing.xl }}>
          {TOUR.map((_, i) => (
            <View
              key={i}
              style={{
                width: i === page ? 20 : 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: i === page ? colors.text : colors.borderStrong,
              }}
            />
          ))}
        </View>

        <View style={{ paddingHorizontal: Spacing.xl, marginTop: 'auto', paddingBottom: insets.bottom + Spacing.xl }}>
          <Button
            label={page === TOUR.length - 1 ? 'Choose your first Bot' : 'Next'}
            size="lg"
            onPress={() => (page === TOUR.length - 1 ? setStep('pick') : goToPage(page + 1))}
            testID="btn-tour-next"
          />
        </View>
      </View>
    );
  }

  if (step === 'pick') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
        <ScrollView contentContainerStyle={{ padding: Spacing.xl, paddingBottom: 40 }}>
          <Text style={{ color: colors.text, fontSize: 30, fontWeight: FontWeight.bold, letterSpacing: -0.6 }}>
            Meet your first Bot
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, marginTop: Spacing.sm, lineHeight: 22 }}>
            Pick a teammate to start. You can add more Bots any time from the home screen.
          </Text>

          {templates.length === 0 ? (
            <EmptyState icon="person-add-outline" title="No Bots yet" message="Create your first Bot to get started." />
          ) : (
            <View style={{ gap: Spacing.md, marginTop: Spacing.xl }}>
              {templates.map((bot) => {
                const active = selectedId === bot.id;
                return (
                  <Pressable
                    key={bot.id}
                    onPress={() => setSelectedId(bot.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    style={({ pressed }) => [
                      styles.pickRow,
                      {
                        backgroundColor: colors.surface,
                        borderColor: active ? colors.text : colors.border,
                        borderWidth: active ? 2 : StyleSheet.hairlineWidth * 2,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <Avatar spec={bot.avatar} size={48} badge={bot.primary} />
                    <View style={{ flex: 1, marginLeft: Spacing.md }}>
                      <Text style={{ color: colors.text, fontSize: FontSize.body + 1, fontWeight: FontWeight.semibold }}>
                        {bot.name}
                      </Text>
                      <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 }}>
                        {bot.title}
                      </Text>
                    </View>
                    <View
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 12,
                        borderWidth: 2,
                        borderColor: active ? colors.text : colors.borderStrong,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: active ? colors.text : 'transparent',
                      }}
                    >
                      {active ? <Text style={{ color: colors.onPrimary, fontSize: 13, fontWeight: FontWeight.bold }}>✓</Text> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>

        <View
          style={{
            paddingHorizontal: Spacing.xl,
            paddingBottom: insets.bottom + Spacing.lg,
            paddingTop: Spacing.md,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.border,
            backgroundColor: colors.bg,
          }}
        >
          <Button label="Continue" size="lg" disabled={!selected} onPress={() => { setProvisionIdx(0); setStep('provision'); }} testID="btn-pick-continue" />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top, justifyContent: 'center', paddingHorizontal: Spacing.xl }}>
      <View style={{ alignItems: 'center' }}>
        <Avatar spec={selected?.avatar ?? { shape: 'circle', color: 'black', face: true }} size={88} />
        <Text style={{ color: colors.text, fontSize: FontSize.headline, fontWeight: FontWeight.bold, marginTop: Spacing.lg }}>
          Setting things up
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: 6 }}>
          This only takes a moment
        </Text>

        <View style={{ marginTop: Spacing.xxl, alignSelf: 'stretch', gap: Spacing.md }}>
          {provisionSteps.map((label, i) => {
            const done = i < provisionIdx;
            const active = i === provisionIdx;
            return (
              <View
                key={label}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: colors.surface,
                  borderRadius: Radius.lg,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                  padding: Spacing.md,
                  opacity: i > provisionIdx ? 0.45 : 1,
                }}
              >
                <View style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }}>
                  {done ? (
                    <Text style={{ color: colors.success, fontSize: 18, fontWeight: FontWeight.bold }}>✓</Text>
                  ) : active ? (
                    <Spinner size={18} />
                  ) : (
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.borderStrong }} />
                  )}
                </View>
                <Text
                  style={{
                    color: done || active ? colors.text : colors.textSecondary,
                    fontSize: FontSize.body,
                    marginLeft: Spacing.md,
                    fontWeight: active ? FontWeight.medium : FontWeight.regular,
                  }}
                >
                  {label}
                </Text>
              </View>
            );
          })}
        </View>

        <Animated.View style={{ marginTop: Spacing.xxl }}>
          <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro }}>
            Your Bots keep working in the cloud after you close the app.
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.lg,
    padding: Spacing.md,
  },
});
