/** Paywall — monthly individual plans (mock in-app purchase flow). */

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { ApiError } from '@/api/errors';
import { Banner } from '@/components/Feedback';
import { Button } from '@/components/Button';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import type { PlanId } from '@/types/models';

const PLANS: { id: PlanId; name: string; price: string; blurb: string; features: string[] }[] = [
  {
    id: 'premium',
    name: 'Premium',
    price: '$10',
    blurb: 'For solo work',
    features: ['2 Bots', 'Daily routines', 'Shared computer (light use)', 'Email support'],
  },
  {
    id: 'super',
    name: 'Super',
    price: '$25',
    blurb: 'Most popular',
    features: ['Unlimited Bots', 'Unlimited routines', 'Priority computer', 'Voice chat', 'Priority support'],
  },
  {
    id: 'ultra',
    name: 'Ultra',
    price: '$50',
    blurb: 'For heavy automation',
    features: ['Everything in Super', 'Parallel computer screens', 'Team seats add-on', 'Dedicated support'],
  },
];

export default function Paywall() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();
  const current = state.session.user?.plan ?? 'free';

  const [selected, setSelected] = useState<PlanId>('super');
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const purchase = async () => {
    if (buying) return;
    setBuying(true);
    setError(null);
    try {
      const user = await getApi().purchasePlan(selected);
      dispatch({ type: 'SET_USER', user });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.userMessage : 'Purchase failed. You have not been charged.');
    } finally {
      setBuying(false);
    }
  };

  if (done) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.successBg, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark" size={42} color={colors.success} />
          </View>
          <Text style={{ color: colors.text, fontSize: FontSize.headline, fontWeight: FontWeight.bold, marginTop: Spacing.lg }}>
            You're on {PLANS.find((p) => p.id === selected)?.name}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, textAlign: 'center', marginTop: Spacing.sm, lineHeight: 22 }}>
            All features are unlocked. Manage or cancel anytime in Google Play → Payments & subscriptions.
          </Text>
          <View style={{ alignSelf: 'stretch', marginTop: Spacing.xxl }}>
            <Button label="Start working" size="lg" onPress={() => router.back()} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm }}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={{ color: colors.textSecondary, fontSize: FontSize.micro, marginLeft: 'auto' }}>
          {current !== 'free' ? `Current plan: ${current}` : 'No active plan'}
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: Spacing.xl, paddingBottom: insets.bottom + 40 }}>
        <Text style={{ color: colors.text, fontSize: 32, fontWeight: FontWeight.bold, letterSpacing: -0.8 }}>
          Give your Bots{'\n'}more to work with
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, marginTop: Spacing.sm, lineHeight: 22 }}>
          Monthly individual plans — billed through Google Play. Upgrade, downgrade or cancel any time.
        </Text>

        {error ? (
          <View style={{ marginTop: Spacing.lg }}>
            <Banner tone="danger" text={error} actionLabel="Dismiss" onAction={() => setError(null)} />
          </View>
        ) : null}

        <View style={{ gap: Spacing.md, marginTop: Spacing.xl }}>
          {PLANS.map((plan) => {
            const active = selected === plan.id;
            const isCurrent = current === plan.id;
            return (
              <Pressable
                key={plan.id}
                onPress={() => setSelected(plan.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.plan,
                  {
                    backgroundColor: colors.surface,
                    borderColor: active ? colors.text : colors.border,
                    borderWidth: active ? 2 : StyleSheet.hairlineWidth * 2,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ color: colors.text, fontSize: FontSize.title, fontWeight: FontWeight.bold }}>{plan.name}</Text>
                      {plan.id === 'super' ? (
                        <View style={{ backgroundColor: colors.infoBg, borderRadius: Radius.sm, paddingHorizontal: 7, paddingVertical: 2 }}>
                          <Text style={{ color: colors.info, fontSize: FontSize.micro - 1, fontWeight: FontWeight.bold }}>
                            {plan.blurb.toUpperCase()}
                          </Text>
                        </View>
                      ) : (
                        <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro }}>{plan.blurb}</Text>
                      )}
                    </View>
                    <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: 3 }}>
                      {plan.features.slice(0, 3).join(' · ')}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: colors.text, fontSize: FontSize.title, fontWeight: FontWeight.bold }}>{plan.price}</Text>
                    <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro }}>/month</Text>
                  </View>
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      borderWidth: 2,
                      borderColor: active ? colors.text : colors.borderStrong,
                      backgroundColor: active ? colors.text : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginLeft: Spacing.md,
                    }}
                  >
                    {active ? <Text style={{ color: colors.onPrimary, fontSize: 13, fontWeight: FontWeight.bold }}>✓</Text> : null}
                  </View>
                </View>
                {active ? (
                  <View style={{ marginTop: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: Spacing.md, gap: 6 }}>
                    {plan.features.map((f) => (
                      <View key={f} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="checkmark-circle" size={15} color={colors.success} />
                        <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption }}>{f}</Text>
                      </View>
                    ))}
                    {isCurrent ? (
                      <Text style={{ color: colors.info, fontSize: FontSize.caption, fontWeight: FontWeight.medium, marginTop: 4 }}>
                        Your current plan
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <View style={{ height: Spacing.xl }} />
        <Button
          label={current === selected ? 'Manage plan' : `Continue with ${PLANS.find((p) => p.id === selected)?.name}`}
          size="lg"
          loading={buying}
          onPress={() => void purchase()}
          testID="btn-purchase"
        />
        <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, textAlign: 'center', marginTop: Spacing.md, lineHeight: 17 }}>
          Payment is charged to your Google Play account. Subscriptions renew monthly until cancelled in{'\n'}
          Play Store → Payments & subscriptions.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  plan: {
    borderRadius: Radius.lg,
    padding: Spacing.lg,
  },
});
