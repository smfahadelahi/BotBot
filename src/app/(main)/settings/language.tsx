/** Language selection (menus + new Bot replies follow this choice). */

import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/Header';
import { ListGroup } from '@/components/List';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import { applySettingsPatch } from '@/services/settingsSync';

const LANGUAGES: { code: string; label: string; native: string }[] = [
  { code: 'system', label: 'System', native: 'Follow device' },
  { code: 'en', label: 'English', native: 'English' },
  { code: 'ko', label: 'Korean', native: '한국어' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
  { code: 'zh-CN', label: 'Chinese (Simplified)', native: '简体中文' },
  { code: 'zh-TW', label: 'Chinese (Traditional)', native: '繁體中文' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'pt-BR', label: 'Portuguese (Brazil)', native: 'Português' },
  { code: 'it', label: 'Italian', native: 'Italiano' },
  { code: 'nl', label: 'Dutch', native: 'Nederlands' },
  { code: 'ru', label: 'Russian', native: 'Русский' },
  { code: 'tr', label: 'Turkish', native: 'Türkçe' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'id', label: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'vi', label: 'Vietnamese', native: 'Tiếng Việt' },
];

export default function Language() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch } = useStore();
  const current = state.settings.language;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Language" onBack={() => router.back()} centered />
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        <ListGroup title="App language" footer="Changes the app's menus and messages. New Bots reply in this language unless you write to them in another one.">
          {LANGUAGES.map((lang) => {
            const active = current === lang.code;
            return (
              <Pressable
                key={lang.code}
                onPress={() => applySettingsPatch(dispatch, { language: lang.code })}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: Spacing.lg,
                  paddingVertical: Spacing.md,
                  backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
                })}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: FontSize.body, fontWeight: active ? FontWeight.semibold : FontWeight.regular }}>
                    {lang.label}
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: 1 }}>{lang.native}</Text>
                </View>
                {active ? <Text style={{ color: colors.primary, fontSize: 18, fontWeight: FontWeight.bold }}>✓</Text> : null}
              </Pressable>
            );
          })}
        </ListGroup>
      </ScrollView>
    </View>
  );
}

