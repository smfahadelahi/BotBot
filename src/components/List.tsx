/** Grouped list rows — the backbone of every settings/profile screen. */

import { Ionicons } from '@expo/vector-icons';
import { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export interface ListGroupProps {
  title?: string;
  footer?: string;
  children: ReactNode;
  style?: ViewStyle;
}

export function ListGroup({ title, footer, children, style }: ListGroupProps) {
  const { colors } = useTheme();
  const items = Children.toArray(children);
  return (
    <View style={[{ marginTop: Spacing.xl }, style]}>
      {title ? (
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: FontSize.micro,
            fontWeight: FontWeight.semibold,
            letterSpacing: 0.7,
            textTransform: 'uppercase',
            marginBottom: Spacing.sm,
            marginLeft: Spacing.lg,
          }}
        >
          {title}
        </Text>
      ) : null}
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: Radius.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          overflow: 'hidden',
        }}
      >
        {items.map((child, index) =>
          isValidElement(child) ? (
            <View key={child.key ?? index}>
              {index > 0 && (
                <View
                  style={{
                    height: StyleSheet.hairlineWidth,
                    backgroundColor: colors.border,
                    marginLeft: Spacing.lg,
                  }}
                />
              )}
              {child}
            </View>
          ) : (
            <View key={index}>{child}</View>
          ),
        )}
      </View>
      {footer ? (
        <Text
          style={{
            color: colors.textTertiary,
            fontSize: FontSize.caption,
            marginTop: Spacing.sm,
            marginHorizontal: Spacing.lg,
            lineHeight: 18,
          }}
        >
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export interface RowProps {
  title: string;
  subtitle?: string;
  /** Small right-aligned gray text (value column). */
  value?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  right?: ReactNode;
  chevron?: boolean;
  danger?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  titleColor?: string;
  testID?: string;
}

export function Row({
  title,
  subtitle,
  value,
  icon,
  iconColor,
  right,
  chevron,
  danger,
  onPress,
  onLongPress,
  disabled,
  titleColor,
  testID,
}: RowProps) {
  const { colors } = useTheme();
  const content = (
    <View style={styles.row}>
      {icon ? (
        <View
          style={[
            styles.iconWrap,
            { backgroundColor: iconColor ? `${iconColor}1F` : colors.surfaceAlt },
          ]}
        >
          <Ionicons name={icon} size={18} color={iconColor ?? colors.text} />
        </View>
      ) : null}
      <View style={{ flex: 1, paddingRight: Spacing.md }}>
        <Text
          style={{
            color: danger ? colors.danger : titleColor ?? colors.text,
            fontSize: FontSize.body,
            fontWeight: FontWeight.medium,
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: FontSize.caption,
              marginTop: 2,
              lineHeight: 18,
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginRight: right ? Spacing.sm : 0 }}>
          {value}
        </Text>
      ) : null}
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={17} color={colors.textTertiary} /> : null}
    </View>
  );

  if (!onPress && !onLongPress) return content;

  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      onLongPress={disabled ? undefined : onLongPress}
      disabled={disabled}
      android_ripple={{ color: colors.surfacePressed }}
      style={({ pressed }) => ({ opacity: disabled ? 0.5 : pressed ? 0.6 : 1, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md + 2,
    minHeight: 52,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
});
