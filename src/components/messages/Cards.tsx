/** Interactive in-chat cards: approval, draft, permission, usage, routine, computer. */

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { Banner } from '@/components/Feedback';
import { FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import type { CardPayload } from '@/types/models';
import { formatClock } from '@/utils/time';

export interface CardShellProps {
  children: React.ReactNode;
  tint?: 'default' | 'warning' | 'info' | 'success';
  label: string;
  resolving?: boolean;
}

export function CardShell({ children, tint = 'default', label, resolving }: CardShellProps) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const labelColor =
    tint === 'warning' ? colors.warning : tint === 'info' ? colors.info : tint === 'success' ? colors.success : colors.textSecondary;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: labelColor }]}>{label}</Text>
        {resolving ? <View style={[styles.dot, { backgroundColor: colors.textTertiary }]} /> : null}
      </View>
      {children}
    </View>
  );
}

export interface CardViewProps {
  card: CardPayload;
  messageId: string;
  resolving?: boolean;
  onAction: (messageId: string, action: string) => void;
}

function ResultLine({ icon, text, tone }: { icon: keyof typeof Ionicons.glyphMap; text: string; tone: 'success' | 'muted' | 'danger' }) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const color = tone === 'success' ? colors.success : tone === 'danger' ? colors.danger : colors.textSecondary;
  return (
    <View style={styles.resultRow}>
      <Ionicons name={icon} size={16} color={color} />
      <Text style={{ color, fontSize: FontSize.caption, flex: 1, marginLeft: Spacing.sm, lineHeight: 18 }}>{text}</Text>
    </View>
  );
}

export function CardView({ card, messageId, resolving, onAction }: CardViewProps) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const [expanded, setExpanded] = useState(false);

  if (card.kind === 'approval') {
    return (
      <CardShell label={card.title.toUpperCase()} tint="warning" resolving={resolving}>
        <Text style={styles.detail}>{card.detail}</Text>
        {card.warnings.map((w) => (
          <View key={w} style={[styles.warnChip, { backgroundColor: colors.warningBg }]}>
            <Ionicons name="alert" size={13} color={colors.warning} />
            <Text style={{ color: colors.warning, fontSize: FontSize.micro, marginLeft: 6, fontWeight: FontWeight.medium }}>{w}</Text>
          </View>
        ))}
        <View style={[styles.scopeBox, { backgroundColor: colors.surfaceAlt }]}>
          <Text style={styles.scopeLabel}>WHAT HAPPENS</Text>
          <Text style={styles.scopeText}>{card.scope}</Text>
        </View>
        {card.state === 'pending' ? (
          <>
            <View style={styles.actions}>
              <Button
                label={card.variant === 'rule' ? 'Allow' : 'Allow once'}
                size="sm"
                onPress={() => onAction(messageId, 'allow')}
                style={{ flex: 1 }}
                loading={resolving}
              />
              <View style={{ width: Spacing.sm }} />
              <Button
                label={card.variant === 'rule' ? 'Not now' : 'Deny'}
                variant="secondary"
                size="sm"
                onPress={() => onAction(messageId, 'deny')}
                style={{ flex: 1 }}
                disabled={resolving}
              />
            </View>
            {card.ruleHint ? (
              <Text style={styles.ruleHint}>Rule offered: “{card.ruleHint}” — always allow next time</Text>
            ) : null}
          </>
        ) : card.state === 'approved' ? (
          <ResultLine icon="checkmark-circle" text="Approved — the action ran." tone="success" />
        ) : card.state === 'denied' ? (
          <ResultLine icon="close-circle" text="Denied — nothing was done." tone="muted" />
        ) : (
          <ResultLine icon="time" text="Expired — the bot did not act." tone="muted" />
        )}
      </CardShell>
    );
  }

  if (card.kind === 'draft') {
    return (
      <CardShell label={`${card.channel === 'slack' ? 'SLACK' : 'EMAIL'} DRAFT · NEEDS APPROVAL`} tint="info" resolving={resolving}>
        <Text style={styles.detail}>
          <Text style={styles.metaKey}>To: </Text>
          {card.to}
        </Text>
        {card.subject ? (
          <Text style={styles.detail}>
            <Text style={styles.metaKey}>Subject: </Text>
            {card.subject}
          </Text>
        ) : null}
        <Pressable onPress={() => setExpanded((e) => !e)}>
          <Text style={[styles.body, expanded ? null : styles.bodyClamped]}>{card.body}</Text>
          <Text style={styles.expandHint}>{expanded ? 'Show less' : 'Show more'}</Text>
        </Pressable>
        {card.files?.length ? (
          <View style={{ marginTop: Spacing.xs }}>
            {card.files.map((f) => (
              <View key={f.id} style={[styles.fileRow, { backgroundColor: colors.surfaceAlt }]}>
                <Ionicons name="document-attach" size={16} color={colors.textSecondary} />
                <Text style={{ color: colors.text, fontSize: FontSize.caption, marginLeft: Spacing.sm }} numberOfLines={1}>
                  {f.name}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {card.state === 'pending' ? (
          <View style={styles.actions}>
            <Button label="Send" size="sm" onPress={() => onAction(messageId, 'send')} style={{ flex: 1 }} loading={resolving} />
            <View style={{ width: Spacing.sm }} />
            <Button
              label="Discard"
              variant="secondary"
              size="sm"
              onPress={() => onAction(messageId, 'discard')}
              style={{ flex: 1 }}
              disabled={resolving}
            />
          </View>
        ) : card.state === 'sent' ? (
          <ResultLine icon="checkmark-circle" text={`Sent to ${card.to}`} tone="success" />
        ) : (
          <ResultLine icon="trash-outline" text="Discarded — nothing was sent." tone="muted" />
        )}
      </CardShell>
    );
  }

  if (card.kind === 'permission') {
    return (
      <CardShell label="BOTBOT NEEDS PERMISSION" tint="warning" resolving={resolving}>
        <View style={styles.permissionHead}>
          <View style={[styles.permIcon, { backgroundColor: colors.warningBg }]}>
            <Ionicons name="phone-portrait" size={18} color={colors.warning} />
          </View>
          <View style={{ flex: 1, marginLeft: Spacing.md }}>
            <Text style={styles.permissionApp}>{card.app}</Text>
            <Text style={styles.permissionDevice}>on {card.device}</Text>
          </View>
        </View>
        <Text style={styles.detail}>{card.detail}</Text>
        {card.state === 'pending' ? (
          <>
            <Text style={styles.countdown}>The bot waits up to 5 minutes for your answer.</Text>
            <View style={styles.actions}>
              <Button label="Allow" size="sm" onPress={() => onAction(messageId, 'allow')} style={{ flex: 1 }} loading={resolving} />
              <View style={{ width: Spacing.sm }} />
              <Button
                label="Not now"
                variant="secondary"
                size="sm"
                onPress={() => onAction(messageId, 'deny')}
                style={{ flex: 1 }}
                disabled={resolving}
              />
            </View>
          </>
        ) : card.state === 'granted' ? (
          <ResultLine icon="checkmark-circle" text={`${card.app} allowed — the bot continued.`} tone="success" />
        ) : (
          <ResultLine icon="close-circle" text={`${card.app} not allowed — the bot stopped.`} tone="muted" />
        )}
      </CardShell>
    );
  }

  if (card.kind === 'usage') {
    return (
      <CardShell label="WEEKLY USAGE" tint={card.percent >= 100 ? 'warning' : 'default'} resolving={resolving}>
        <View style={styles.usageRow}>
          <Text style={styles.usagePercent}>{card.percent}%</Text>
          <Text style={styles.detail}>of weekly usage used · resets {formatClock(card.resetAt)}</Text>
        </View>
        <View style={[styles.progressTrack, { backgroundColor: colors.surfaceAlt }]}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.min(100, card.percent)}%`,
                backgroundColor: card.percent >= 100 ? colors.warning : colors.success,
              },
            ]}
          />
        </View>
        {card.percent >= 100 ? (
          <Banner tone="warning" text="You've hit your weekly limit. New messages won't run until it resets." style={{ marginHorizontal: 0 }} />
        ) : null}
        {card.hasReset && card.percent >= 100 ? (
          <Button label="Use reset" size="sm" onPress={() => onAction(messageId, 'reset')} loading={resolving} />
        ) : null}
      </CardShell>
    );
  }

  if (card.kind === 'routine') {
    return (
      <Pressable onPress={() => router.push(`/routine/${card.routineId}`)} style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}>
        <CardShell label="ROUTINE CREATED" tint="success">
          <View style={styles.permissionHead}>
            <View style={[styles.permIcon, { backgroundColor: colors.successBg }]}>
              <Ionicons name="repeat" size={18} color={colors.success} />
            </View>
            <View style={{ flex: 1, marginLeft: Spacing.md }}>
              <Text style={styles.permissionApp}>{card.summary}</Text>
              <Text style={styles.permissionDevice}>Tap to open routine details</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </View>
        </CardShell>
      </Pressable>
    );
  }

  if (card.kind === 'computer') {
    const icon: keyof typeof Ionicons.glyphMap =
      card.status === 'needs-you' ? 'hand-left' : card.status === 'done' ? 'checkmark-circle' : 'desktop';
    const tone = card.status === 'needs-you' ? 'warning' : card.status === 'done' ? 'success' : 'info';
    return (
      <CardShell label="BOT COMPUTER" tint={tone === 'warning' ? 'warning' : tone === 'success' ? 'success' : 'info'}>
        <View style={styles.permissionHead}>
          <View
            style={[
              styles.permIcon,
              { backgroundColor: tone === 'warning' ? colors.warningBg : tone === 'success' ? colors.successBg : colors.infoBg },
            ]}
          >
            <Ionicons name={icon} size={18} color={tone === 'warning' ? colors.warning : tone === 'success' ? colors.success : colors.info} />
          </View>
          <View style={{ flex: 1, marginLeft: Spacing.md }}>
            <Text style={styles.permissionApp}>{card.summary}</Text>
            <Text style={styles.permissionDevice}>
              {card.status === 'working' ? 'Working in the shared browser…' : card.status === 'needs-you' ? 'It needs you on the screen' : 'Task finished'}
            </Text>
          </View>
        </View>
        <Button label="Open computer" variant="secondary" size="sm" onPress={() => router.push('/computer')} />
      </CardShell>
    );
  }

  if (card.kind === 'file') {
    return (
      <CardShell label="RESULT">
        <Text style={styles.detail}>{card.summary}</Text>
      </CardShell>
    );
  }

  if (card.kind === 'voicechat') {
    return (
      <CardShell label={`VOICE CHAT · ${card.durationSec}s`}>
        {card.transcript.slice(0, 4).map((line, i) => (
          <Text key={i} style={styles.detail}>
            <Text style={styles.metaKey}>{line.speaker === 'you' ? 'You: ' : 'Bot: '}</Text>
            {line.text}
          </Text>
        ))}
        <Text style={styles.expandHint}>Full transcript saved in this conversation</Text>
      </CardShell>
    );
  }

  return null;
}

const makeStyles = (colors: { text: string; textSecondary: string; textTertiary: string }) =>
  StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: Spacing.md + 2,
    marginTop: Spacing.sm,
    alignSelf: 'stretch',
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.sm },
  label: { fontSize: FontSize.micro, fontWeight: FontWeight.bold, letterSpacing: 0.6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  detail: { color: colors.text, fontSize: FontSize.caption + 1, lineHeight: 19, marginBottom: 4 },
  metaKey: { fontWeight: FontWeight.semibold },
  warnChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    marginTop: Spacing.xs,
  },
  scopeBox: { borderRadius: Radius.sm, padding: Spacing.sm, marginTop: Spacing.sm },
  scopeLabel: { fontSize: FontSize.micro - 1, fontWeight: FontWeight.bold, color: colors.textTertiary, letterSpacing: 0.5, marginBottom: 3 },
  scopeText: { fontSize: FontSize.caption, color: colors.text, lineHeight: 18 },
  actions: { flexDirection: 'row', marginTop: Spacing.md },
  ruleHint: { fontSize: FontSize.micro, color: colors.textTertiary, marginTop: Spacing.sm, lineHeight: 16 },
  body: { color: colors.text, fontSize: FontSize.caption + 1, lineHeight: 20 },
  bodyClamped: { maxHeight: 84, overflow: 'hidden' },
  expandHint: { color: colors.textSecondary, fontSize: FontSize.micro, marginTop: Spacing.xs, fontWeight: FontWeight.medium },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.sm,
    padding: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  permissionHead: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm },
  permIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  permissionApp: { fontSize: FontSize.body, fontWeight: FontWeight.semibold, color: colors.text },
  permissionDevice: { fontSize: FontSize.caption, color: colors.textSecondary, marginTop: 1 },
  countdown: { fontSize: FontSize.micro, color: colors.textTertiary, marginBottom: Spacing.xs, marginTop: Spacing.xs },
  usageRow: { flexDirection: 'row', alignItems: 'baseline', marginBottom: Spacing.sm },
  usagePercent: { fontSize: FontSize.headline, fontWeight: FontWeight.bold, color: colors.text, marginRight: Spacing.sm },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden', marginBottom: Spacing.sm },
  progressFill: { height: 8, borderRadius: 4 },
  resultRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: Spacing.sm },
});
