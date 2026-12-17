/** Global search across messages, bots, groups, files and routines. */

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { EmptyState } from '@/components/Feedback';
import { ScreenHeader } from '@/components/Header';
import { SearchField, Segmented } from '@/components/inputs';
import { useTheme } from '@/theme/ThemeProvider';
import { FontSize, FontWeight, Spacing } from '@/theme/tokens';
import { useStore } from '@/store/StoreProvider';
import type { Conversation } from '@/types/models';
import { listTimestamp } from '@/utils/time';

type Tab = 'all' | 'messages' | 'bots' | 'groups' | 'files' | 'routines';

interface MsgHit {
  kind: 'message';
  id: string;
  conversationId: string;
  title: string;
  snippet: string;
  ts: number;
}
interface BotHit {
  kind: 'bot';
  id: string;
  title: string;
  subtitle: string;
}
interface GroupHit {
  kind: 'group';
  id: string;
  title: string;
  subtitle: string;
  ts: number;
}
interface FileHit {
  kind: 'file';
  id: string;
  botId: string;
  title: string;
  subtitle: string;
  ts: number;
}
interface RoutineHit {
  kind: 'routine';
  id: string;
  botId: string;
  title: string;
  subtitle: string;
}

type Hit = MsgHit | BotHit | GroupHit | FileHit | RoutineHit;

export default function Search() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state } = useStore();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<Tab>('all');

  const q = query.trim().toLowerCase();

  const hits = useMemo<Hit[]>(() => {
    if (!q) return [];
    const out: Hit[] = [];

    if (tab === 'all' || tab === 'bots') {
      for (const bot of state.bots) {
        if (bot.hidden) continue;
        if (bot.name.toLowerCase().includes(q) || bot.title.toLowerCase().includes(q) || bot.description.toLowerCase().includes(q)) {
          out.push({ kind: 'bot', id: bot.id, title: bot.name, subtitle: bot.title });
        }
      }
    }

    if (tab === 'all' || tab === 'groups') {
      for (const conv of state.conversations) {
        if (conv.type !== 'group') continue;
        const title = conv.title ?? 'Group';
        if (title.toLowerCase().includes(q)) {
          out.push({ kind: 'group', id: conv.id, title, subtitle: `${conv.botIds.length} Bots`, ts: conv.updatedAt });
        }
      }
    }

    if (tab === 'all' || tab === 'messages') {
      const byConv = new Map<string, Conversation>();
      for (const conv of state.conversations) byConv.set(conv.id, conv);
      for (const m of state.messages) {
        if (m.role === 'system') continue;
        const text = m.text || m.card?.kind || '';
        if (!text.toLowerCase().includes(q)) continue;
        const conv = byConv.get(m.conversationId);
        if (!conv || conv.hidden) continue;
        const bot = state.bots.find((b) => b.id === conv.botIds[0]);
        out.push({
          kind: 'message',
          id: m.id,
          conversationId: m.conversationId,
          title: conv.type === 'group' ? conv.title ?? 'Group' : bot?.name ?? 'Conversation',
          snippet: text.replace(/\s+/g, ' ').slice(0, 120),
          ts: m.createdAt,
        });
      }
    }

    if (tab === 'all' || tab === 'files') {
      for (const item of state.library) {
        if (item.name.toLowerCase().includes(q)) {
          const bot = state.bots.find((b) => b.id === item.botId);
          out.push({ kind: 'file', id: item.id, botId: item.botId, title: item.name, subtitle: bot?.name ?? '', ts: item.createdAt });
        }
      }
    }

    if (tab === 'all' || tab === 'routines') {
      for (const r of state.routines) {
        if (r.name.toLowerCase().includes(q) || r.instruction.toLowerCase().includes(q)) {
          const bot = state.bots.find((b) => b.id === r.botId);
          out.push({ kind: 'routine', id: r.id, botId: r.botId, title: r.name, subtitle: `${r.schedule} · ${bot?.name ?? ''}` });
        }
      }
    }

    return out;
  }, [q, tab, state]);

  const openHit = (hit: Hit) => {
    switch (hit.kind) {
      case 'message':
        router.push({ pathname: '/chat/[id]', params: { id: hit.conversationId } });
        break;
      case 'bot':
        router.push({ pathname: '/bot/[id]', params: { id: hit.id } });
        break;
      case 'group':
        router.push({ pathname: '/chat/[id]', params: { id: hit.id } });
        break;
      case 'file':
        router.push({ pathname: '/bot/[id]', params: { id: hit.botId } });
        break;
      case 'routine':
        router.push({ pathname: '/routine/[id]', params: { id: hit.id } });
        break;
    }
  };

  const renderHit = (hit: Hit) => {
    const icon =
      hit.kind === 'message'
        ? 'chatbubble-outline'
        : hit.kind === 'bot'
          ? 'sparkles-outline'
          : hit.kind === 'group'
            ? 'people-outline'
            : hit.kind === 'file'
              ? 'document-outline'
              : 'repeat-outline';
    const bot =
      hit.kind === 'file' || hit.kind === 'routine'
        ? state.bots.find((b) => b.id === (hit as { botId: string }).botId)
        : undefined;

    return (
      <Pressable
        key={`${hit.kind}_${hit.id}`}
        onPress={() => openHit(hit)}
        style={({ pressed }) => [styles.hitRow, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
        accessibilityRole="button"
      >
        {bot ? (
          <Avatar spec={bot.avatar} size={40} mode="tile" />
        ) : (
          <View style={[styles.hitIcon, { backgroundColor: colors.surfaceAlt }]}>
            <HitGlyph name={icon as any} color={colors.text} />
          </View>
        )}
        <View style={{ flex: 1, marginLeft: Spacing.md, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: colors.text, fontSize: FontSize.body, fontWeight: FontWeight.medium }}>
            {hit.title}
          </Text>
          <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: FontSize.caption, marginTop: 2 }}>
            {hit.kind === 'message' ? hit.snippet : hit.subtitle}
          </Text>
        </View>
        {'ts' in hit ? (
          <Text style={{ color: colors.textTertiary, fontSize: FontSize.micro, marginLeft: Spacing.sm }}>
            {listTimestamp(hit.ts)}
          </Text>
        ) : null}
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Search" onBack={() => router.back()} centered />
      <View style={{ paddingHorizontal: Spacing.lg, paddingTop: Spacing.md }}>
        <SearchField value={query} onChangeText={setQuery} placeholder="Messages, Bots, files, routines…" autoFocus />
        <View style={{ marginTop: Spacing.md }}>
          <Segmented<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { value: 'all', label: 'All' },
              { value: 'messages', label: 'Messages' },
              { value: 'bots', label: 'Bots' },
              { value: 'groups', label: 'Groups' },
              { value: 'files', label: 'Files' },
              { value: 'routines', label: 'Routines' },
            ]}
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 40, paddingTop: Spacing.sm }}
        keyboardShouldPersistTaps="handled"
      >
        {!q ? (
          <EmptyState icon="search-outline" title="Search BotBot" message="Find anything you've worked on: messages, Bots, files and routines." />
        ) : hits.length === 0 ? (
          <EmptyState icon="file-tray-outline" title="No results" message={`Nothing matches “${query.trim()}”. Try another word.`} />
        ) : (
          <View>
            <Text style={{ color: colors.textSecondary, fontSize: FontSize.micro, marginLeft: Spacing.lg, marginBottom: Spacing.xs, fontWeight: FontWeight.semibold }}>
              {hits.length} RESULT{hits.length > 1 ? 'S' : ''}
            </Text>
            {hits.map(renderHit)}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function HitGlyph({ name, color }: { name: keyof typeof import('@expo/vector-icons').Ionicons.glyphMap; color: string }) {
  return <Ionicons name={name} size={18} color={color} />;
}

const styles = StyleSheet.create({
  hitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    minHeight: 62,
  },
  hitIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
