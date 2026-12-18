/** Text fields, search fields and segmented controls (pill styling). */

import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export interface TextFieldProps extends TextInputProps {
  label?: string;
  containerStyle?: ViewStyle;
  icon?: keyof typeof Ionicons.glyphMap;
  right?: ReactNode;
}

export function TextField({ label, containerStyle, icon, right, style, ...rest }: TextFieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ marginBottom: Spacing.lg }, containerStyle]}>
      {label ? (
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: FontSize.caption,
            fontWeight: FontWeight.medium,
            marginBottom: Spacing.sm,
            marginLeft: Spacing.xs,
          }}
        >
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.field,
          {
            backgroundColor: colors.surfaceAlt,
            borderColor: focused ? colors.text : 'transparent',
            borderRadius: Radius.pill,
          },
        ]}
      >
        {icon ? <Ionicons name={icon} size={18} color={colors.textSecondary} style={{ marginRight: Spacing.sm }} /> : null}
        <TextInput
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          placeholderTextColor={colors.textTertiary}
          style={[
            {
              flex: 1,
              color: colors.text,
              fontSize: FontSize.body,
              paddingVertical: rest.multiline ? Spacing.md : 0,
              minHeight: rest.multiline ? 96 : undefined,
              textAlignVertical: rest.multiline ? 'top' : 'center',
            },
            style,
          ]}
        />
        {right}
      </View>
    </View>
  );
}

export interface SearchFieldProps {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  onSubmitEditing?: () => void;
}

export function SearchField({ value, onChangeText, placeholder = 'Search', autoFocus, onSubmitEditing }: SearchFieldProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.field,
        { backgroundColor: colors.surfaceAlt, borderColor: colors.border, borderRadius: Radius.pill, flex: 1 },
      ]}
    >
      <Ionicons name="search" size={18} color={colors.textSecondary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={onSubmitEditing}
        style={{ flex: 1, color: colors.text, fontSize: FontSize.body, marginLeft: Spacing.sm }}
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityLabel="Clear search">
          <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
        </Pressable>
      )}
    </View>
  );
}

export interface SegmentedProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: colors.surfaceAlt,
        borderRadius: Radius.pill,
        padding: 3,
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={{
              flex: 1,
              paddingVertical: Spacing.sm,
              borderRadius: Radius.pill,
              backgroundColor: active ? colors.surface : 'transparent',
              borderWidth: active ? StyleSheet.hairlineWidth : 0,
              borderColor: colors.border,
              alignItems: 'center',
            }}
          >
            <Text
              style={{
                color: active ? colors.text : colors.textSecondary,
                fontSize: FontSize.caption,
                fontWeight: active ? FontWeight.semibold : FontWeight.medium,
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface KeyboardAccessoryProps {
  keyboardType?: KeyboardTypeOptions;
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: Spacing.lg,
    minHeight: 46,
  },
});
