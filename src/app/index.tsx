/** Entry redirect: auth → onboarding → home. */

import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useStore } from '@/store/StoreProvider';
import { useTheme } from '@/theme/ThemeProvider';

export default function Index() {
  const { state } = useStore();
  const { colors } = useTheme();

  if (!state.hydrated) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }
  if (!state.session.signedIn) return <Redirect href="/sign-in" />;
  if (!state.session.onboarded) return <Redirect href="/onboarding" />;
  return <Redirect href="/home" />;
}
