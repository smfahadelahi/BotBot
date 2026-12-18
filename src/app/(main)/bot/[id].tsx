/** Bot profile: identity, notifications, routines and library. */

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApi } from '@/api';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/Feedback';
import { ScreenHeader } from '@/components/Header';
import { ListGroup, Row } from '@/components/List';
import { Sheet, SheetRow } from '@/components/Sheet';
import { useHaptics } from '@/hooks/useHaptics';
import { useTheme } from '@/theme/ThemeProvider';
import { AVATAR_COLOR_LIST, AVATAR_SHAPE_LIST, FontSize, FontWeight, Radius, Spacing } from '@/theme/tokens';
import { libraryFor, routinesFor, selectBot } from '@/store/selectors';
import { useStore } from '@/store/StoreProvider';
import type { AvatarColor, AvatarShape, LibraryItem } from '@/types/models';
import { bucketFor, listTimestamp } from '@/utils/time';

export default function BotProfile() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const haptics = useHaptics();
  const params = useLocalSearchParams<{ id: string }>();
  const botId = typeof params.id === 'string' ? params.id : '';
  const { state, dispatch } = useStore();

  const bot = selectBot(state, botId);
  const routines = useMemo(() => routinesFor(state, botId), [state, botId]);
  const library = useMemo(() => libraryFor(state, botId), [state, botId]);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editShape, setEditShape] = useState<AvatarShape>('circle');
  const [editColor, setEditColor] = useState<AvatarColor>('blue');
  const [editFace, setEditFace] = useState(true);
  const [saving, setSaving] = useState(false);
  const [libraryLimit, setLibraryLimit] = useState(6);
  const [previewItem, setPreviewItem] = useState<LibraryItem | null>(null);

  if (!bot) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Bot" onBack={() => router.back()} />
        <EmptyState icon="person-outline" title="Bot not found" message="It may have been deleted." />
      </View>
    );
  }

  const openEdit = () => {
    setEditName(bot.name);
    setEditTitle(bot.title);
    setEditShape(bot.avatar.shape);
    setEditColor(bot.avatar.color);
    setEditFace(bot.avatar.face);
    setEditOpen(true);
  };

  const saveEdit = async () => {
    setSaving(true);
    try {
      await getApi().updateBot(bot.id, {
        name: editName.trim() || bot.name,
        title: editTitle.trim() || bot.title,
        avatar: { shape: editShape, color: editColor, face: editFace },
      });
      setEditOpen(false);
      haptics('success');
    } finally {
      setSaving(false);
    }
  };

  const buckets: { key: 'today' | 'week' | 'older'; label: string }[] = [
    { key: 'today', label: 'Today' },
    { key: 'week', label: 'This week' },
    { key: 'older', label: 'Older' },
  ];
  const visibleLibrary = library.slice(0, libraryLimit);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title={bot.name}
        subtitle={bot.title}
        onBack={() => router.back()}
        right={
          <Pressable onPress={openEdit} hitSlop={8} accessibilityLabel="Edit Bot">
            <Text style={{ color: colors.text, fontSize: FontSize.body, fontWeight: FontWeight.semibold }}>Edit</Text>
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + 40 }}>
        {/* Identity */}
        <View style={{ alignItems: 'center', paddingTop: Spacing.xl }}>
          <Avatar spec={bot.avatar} size={92} badge={bot.primary} />
          <Text style={{ color: colors.text, fontSize: FontSize.headline, fontWeight: FontWeight.bold, marginTop: Spacing.md }}>
            {bot.name}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.body, marginTop: 2 }}>{bot.title}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: FontSize.caption, textAlign: 'center', marginTop: Spacing.sm, lineHeight: 19, maxWidth: 340 }}>
            {bot.description}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginTop: Spacing.md }}>
            {bot.skills.map((skill) => (
              <View
                key={skill}
                style={{
                  backgroundColor: colors.surfaceAlt,
                  borderRadius: Radius.pill,
                  paddingHorizontal: Spacing.md,
                  paddingVertical: 5,
                }}
              >
                <Text style={{ color: colors.textSecondary, fontSize: FontSize.micro, fontWeight: FontWeight.medium }}>{skill}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Routines */}
        <ListGroup title="Routines">
          {routines.length === 0 ? (
            <Row title="No routines yet" subtitle="Add one to run work on a schedule" />
          ) : (
            routines.map((routine) => (
              <View key={routine.id}>
                <Row
                  title={routine.name}
                  subtitle={`${routine.schedule} · next ${listTimestamp(routine.nextRun)}`}
                  chevron
                  onPress={() => router.push({ pathname: '/routine/[id]', params: { id: routine.id } })}
                  right={
                    <Pressable
                      onPress={() => void getApi().setRoutineActive(routine.id, !routine.active)}
                      hitSlop={8}
                      accessibilityLabel={routine.active ? 'Pause routine' : 'Activate routine'}
                      style={{
                        backgroundColor: routine.active ? colors.success : colors.surfacePressed,
                        borderRadius: Radius.pill,
                        paddingHorizontal: 12,
                        paddingVertical: 5,
                        marginRight: Spacing.sm,
                      }}
                    >
                      <Text style={{ color: routine.active ? '#FFF' : colors.textSecondary, fontSize: FontSize.micro, fontWeight: FontWeight.semibold }}>
                        {routine.active ? 'Active' : 'Paused'}
                      </Text>
                    </Pressable>
                  }
                />
              </View>
            ))
          )}
          {routines.length > 0 ? (
            <Row
              title="Add routine"
              icon="add"
              onPress={() => router.push({ pathname: '/chat/[id]', params: { id: `conv_${bot.id.replace('bot_', '')}` } })}
            />
          ) : null}
        </ListGroup>

        {/* Library */}
        <View style={{ marginTop: Spacing.xl }}>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: FontSize.micro,
              fontWeight: FontWeight.semibold,
              letterSpacing: 0.7,
              textTransform: 'uppercase',
              marginBottom: Spacing.sm,
              marginLeft: Spacing.xs,
            }}
          >
            Library
          </Text>
          {library.length === 0 ? (
            <View style={{ backgroundColor: colors.surface, borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
              <EmptyState icon="albums-outline" title="Nothing here yet" message="Pages, images and files from your chats land here." />
            </View>
          ) : (
            buckets.map((bucket) => {
              const items = visibleLibrary.filter((item) => bucketFor(item.createdAt) === bucket.key);
              if (items.length === 0) return null;
              return (
                <View key={bucket.key} style={{ marginBottom: Spacing.md }}>
                  <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, marginBottom: 6, marginLeft: Spacing.xs }}>
                    {bucket.label}
                  </Text>
                  <View style={{ backgroundColor: colors.surface, borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' }}>
                    {items.map((item, idx) => (
                      <Pressable
                        key={item.id}
                        onPress={() => setPreviewItem(item)}
                        onLongPress={() => setPreviewItem(item)}
                        style={({ pressed }) => ({
                          flexDirection: 'row',
                          alignItems: 'center',
                          padding: Spacing.md,
                          backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
                          borderTopWidth: idx > 0 ? StyleSheet.hairlineWidth : 0,
                          borderTopColor: colors.border,
                        })}
                      >
                        <View style={[styles.libIcon, { backgroundColor: colors.surfaceAlt }]}>
                          <Ionicons
                            name={
                              item.kind === 'image'
                                ? 'image'
                                : item.kind === 'page'
                                  ? 'reader'
                                  : item.kind === 'link'
                                    ? 'link'
                                    : item.kind === 'video'
                                      ? 'videocam'
                                      : 'document-text'
                            }
                            size={18}
                            color={colors.text}
                          />
                        </View>
                        <View style={{ flex: 1, marginLeft: Spacing.md, minWidth: 0 }}>
                          <Text numberOfLines={1} style={{ color: colors.text, fontSize: FontSize.body, fontWeight: FontWeight.medium }}>
                            {item.name}
                          </Text>
                          <Text style={{ color: colors.textSecondary, fontSize: FontSize.micro, marginTop: 2 }}>
                            {listTimestamp(item.createdAt)}
                          </Text>
                        </View>
                        {item.visibility ? (
                          <View
                            style={{
                              backgroundColor: colors.surfaceAlt,
                              borderRadius: Radius.sm,
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                            }}
                          >
                            <Text style={{ color: colors.textSecondary, fontSize: FontSize.micro, textTransform: 'capitalize' }}>
                              {item.visibility}
                            </Text>
                          </View>
                        ) : null}
                      </Pressable>
                    ))}
                  </View>
                </View>
              );
            })
          )}
          {library.length > libraryLimit ? (
            <Button label="Show more" variant="secondary" size="sm" onPress={() => setLibraryLimit((l) => l + 8)} />
          ) : null}
        </View>

        {/* Settings rows */}
        <ListGroup title="Bot settings">
          <Row
            title="Notifications"
            subtitle="Get notified when this Bot finishes or is waiting for you"
            right={
              <Switch
                value={bot.notifications}
                onValueChange={(v) => void getApi().updateBot(bot.id, { notifications: v })}
              />
            }
          />
          <Row
            title="Pin to top"
            right={<Switch value={bot.pinned} onValueChange={(v) => dispatch({ type: 'PATCH_BOT', id: bot.id, patch: { pinned: v } })} />}
          />
          <Row
            title="Open computer"
            subtitle="Watch or take over the shared computer"
            chevron
            onPress={() => router.push('/computer')}
          />
        </ListGroup>

        <ListGroup title="Danger zone">
          <Row
            title="Replace Primary Bot…"
            subtitle={bot.primary ? 'This is your primary Bot' : 'Make this your main point of contact'}
            onPress={() => {
              if (bot.primary) return;
              dispatch({ type: 'SET_BOTS', bots: state.bots.map((b) => ({ ...b, primary: b.id === bot.id })) });
            }}
          />
          <Row
            title="Share as Template"
            onPress={() => {
              const template = `BotBot template — ${bot.name}\n${bot.description}`;
              void Share.share({ message: template }).catch(() => undefined);
            }}
          />
          <Row
            title="Delete Bot"
            danger
            onPress={() => {
              const doDelete = () => void getApi().deleteBot(bot.id).then(() => router.replace('/home'));
              if (Platform.OS === 'web') {
                if (typeof window !== 'undefined' && window.confirm(`Delete ${bot.name}? This removes its conversations, routines and library.`)) {
                  doDelete();
                }
              } else {
                Alert.alert(`Delete ${bot.name}?`, 'This removes its conversations, routines and library.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: doDelete },
                ]);
              }
            }}
          />
        </ListGroup>
      </ScrollView>

      {/* Edit sheet */}
      <Sheet visible={editOpen} onClose={() => setEditOpen(false)} title="Edit Bot">
        <View style={{ alignItems: 'center', marginBottom: Spacing.lg }}>
          <Avatar spec={{ shape: editShape, color: editColor, face: editFace }} size={84} />
        </View>
        <EditField label="Name" value={editName} onChangeText={setEditName} />
        <EditField label="Title" value={editTitle} onChangeText={setEditTitle} placeholder="What this Bot does" />

        <Text style={editLabel(colors.textSecondary)}>Shape</Text>
        <View style={styles.chipRow}>
          {AVATAR_SHAPE_LIST.map((shape) => (
            <Pressable
              key={shape}
              onPress={() => setEditShape(shape)}
              style={[styles.chip, { borderColor: editShape === shape ? colors.text : colors.border, backgroundColor: editShape === shape ? colors.surfaceAlt : colors.surface }]}
            >
              <Avatar spec={{ shape, color: editColor, face: false }} size={30} />
            </Pressable>
          ))}
        </View>

        <Text style={[editLabel(colors.textSecondary), { marginTop: Spacing.md }]}>Color</Text>
        <View style={styles.chipRow}>
          {AVATAR_COLOR_LIST.map((color) => (
            <Pressable
              key={color}
              onPress={() => setEditColor(color)}
              style={[
                styles.chip,
                { borderColor: editColor === color ? colors.text : colors.border, borderWidth: editColor === color ? 2 : 1 },
              ]}
            >
              <Avatar spec={{ shape: editShape, color, face: false }} size={30} />
            </Pressable>
          ))}
        </View>

        <View style={{ height: Spacing.lg }} />
        <Button label="Save" onPress={() => void saveEdit()} loading={saving} testID="btn-save-bot" />
        <View style={{ height: Spacing.sm }} />
        <Button label="Cancel" variant="ghost" onPress={() => setEditOpen(false)} />
      </Sheet>

      {/* Library preview */}
      <Sheet visible={previewItem !== null} onClose={() => setPreviewItem(null)} title={previewItem?.name}>
        {previewItem ? (
          <View style={{ gap: Spacing.sm, paddingBottom: Spacing.xl }}>
            <SheetRow
              icon="open-outline"
              label="Open"
              onPress={() => {
                if (previewItem.uri && !previewItem.uri.startsWith('mock://') && previewItem.kind !== 'file') {
                  void Share.share({ message: previewItem.uri }).catch(() => undefined);
                }
                setPreviewItem(null);
              }}
            />
            <SheetRow
              icon="share-outline"
              label="Share"
              onPress={() => {
                void Share.share({ message: previewItem.uri ?? previewItem.name }).catch(() => undefined);
                setPreviewItem(null);
              }}
            />
            <SheetRow
              icon="copy-outline"
              label="Copy link"
              onPress={() => {
                void import('expo-clipboard').then((c) => c.setStringAsync(previewItem.uri ?? previewItem.name));
                setPreviewItem(null);
              }}
            />
            <SheetRow
              icon="globe-outline"
              label="Open in web"
              onPress={() => {
                if (previewItem.uri) void import('expo-web-browser').then((wb) => wb.openBrowserAsync(previewItem.uri!));
                setPreviewItem(null);
              }}
            />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

function Switch({ value, onValueChange }: { value: boolean; onValueChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      style={{
        width: 50,
        height: 30,
        borderRadius: 15,
        backgroundColor: value ? colors.success : colors.surfacePressed,
        padding: 3,
        justifyContent: 'center',
        alignItems: value ? 'flex-end' : 'flex-start',
      }}
    >
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFF', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 }} />
    </Pressable>
  );
}

function EditField({ label, value, onChangeText, placeholder }: { label: string; value: string; onChangeText: (t: string) => void; placeholder?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ marginBottom: Spacing.md }}>
      <Text style={editLabel(colors.textSecondary)}>{label}</Text>
      <View
        style={{
          backgroundColor: colors.surfaceAlt,
          borderRadius: Radius.md,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          paddingHorizontal: Spacing.md,
          height: 46,
          justifyContent: 'center',
        }}
      >
        <TextInputLike value={value} onChangeText={onChangeText} placeholder={placeholder} />
      </View>
    </View>
  );
}

function TextInputLike({ value, onChangeText, placeholder }: { value: string; onChangeText: (t: string) => void; placeholder?: string }) {
  const { colors } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.textTertiary}
      style={{ color: colors.text, fontSize: FontSize.body, padding: 0 }}
    />
  );
}

const editLabel = (color: string) => ({
  color,
  fontSize: FontSize.caption,
  fontWeight: FontWeight.medium,
  marginBottom: Spacing.sm,
  marginLeft: Spacing.xs,
});

const styles = StyleSheet.create({
  libIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chip: {
    borderRadius: Radius.md,
    borderWidth: 1.5,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
