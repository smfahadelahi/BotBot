/** Main app stack — all post-auth screens. */

import { Stack } from 'expo-router';

import { useTheme } from '@/theme/ThemeProvider';

export default function MainLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="home" />
      <Stack.Screen name="search" />
      <Stack.Screen name="chat/[id]" />
      <Stack.Screen name="bot/[id]" />
      <Stack.Screen name="routine/[id]" />
      <Stack.Screen name="new-bot" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="new-group" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="computer" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="share" />
      <Stack.Screen name="settings/index" />
      <Stack.Screen name="settings/account" />
      <Stack.Screen name="settings/appearance" />
      <Stack.Screen name="settings/language" />
      <Stack.Screen name="settings/notifications" />
      <Stack.Screen name="settings/connect-apps" />
      <Stack.Screen name="settings/devices" />
      <Stack.Screen name="settings/device/[id]" />
      <Stack.Screen name="settings/usage" />
      <Stack.Screen name="settings/bot-computer" />
      <Stack.Screen name="settings/auto-review" />
      <Stack.Screen name="settings/feedback" />
    </Stack>
  );
}
