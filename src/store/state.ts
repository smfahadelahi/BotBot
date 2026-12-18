/**
 * Root application state + reducer. Runtime-only fields (online, typing,
 * hydration) live alongside the persisted payload.
 */

import { seedRoutines, seedUser } from '@/api/mock/seed';
import type {
  AppPermission,
  Bot,
  Conversation,
  CustomRule,
  Device,
  LibraryItem,
  Message,
  PersistedState,
  Routine,
  Session,
  Settings,
  Usage,
  User,
} from '@/types/models';

export const PERSIST_VERSION = 3;

export interface ComputerState {
  status: 'idle' | 'working' | 'needs-you' | 'done' | 'offline';
  summary: string;
}

export interface AppState extends PersistedState {
  hydrated: boolean;
  online: boolean;
  /** Conversation ids where the bot is currently producing a reply. */
  typing: string[];
  /** Shared cloud computer status (shown in the computer viewer). */
  computer: ComputerState;
  /** Live-mode backend sync status (runtime only, never persisted). */
  sync: SyncStatus;
}

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'error';

export type Action =
  | { type: 'HYDRATE'; payload: PersistedState }
  | { type: 'SET_SYNC'; sync: SyncStatus }
  | { type: 'CLEAR_ACCOUNT_DATA' }
  | { type: 'RESET' }
  | { type: 'SET_ONLINE'; online: boolean }
  | { type: 'SET_HYDRATED'; hydrated: boolean }
  | { type: 'SESSION'; patch: Partial<Session> }
  | { type: 'SET_USER'; user: User | null }
  | { type: 'SET_BOTS'; bots: Bot[] }
  | { type: 'ADD_BOT'; bot: Bot }
  | { type: 'PATCH_BOT'; id: string; patch: Partial<Bot> }
  | { type: 'DELETE_BOT'; id: string }
  | { type: 'SET_CONVERSATIONS'; conversations: Conversation[] }
  | { type: 'UPSERT_CONVERSATION'; conversation: Conversation }
  | { type: 'PATCH_CONVERSATION'; id: string; patch: Partial<Conversation> }
  | { type: 'SET_MESSAGES'; conversationId: string; messages: Message[] }
  | { type: 'APPEND_MESSAGE'; message: Message }
  | { type: 'APPEND_MESSAGES'; messages: Message[] }
  | { type: 'PATCH_MESSAGE'; id: string; patch: Partial<Message> }
  | { type: 'REMOVE_MESSAGE'; id: string }
  | { type: 'SET_ROUTINES'; routines: Routine[] }
  | { type: 'ADD_ROUTINE'; routine: Routine }
  | { type: 'PATCH_ROUTINE'; id: string; patch: Partial<Routine> }
  | { type: 'DELETE_ROUTINE'; id: string }
  | { type: 'SET_LIBRARY'; library: LibraryItem[] }
  | { type: 'ADD_LIBRARY_ITEMS'; items: LibraryItem[] }
  | { type: 'SET_DEVICES'; devices: Device[] }
  | { type: 'PATCH_DEVICE'; id: string; patch: Partial<Device> }
  | { type: 'REMOVE_DEVICE'; id: string }
  | { type: 'SET_PERMISSIONS'; permissions: AppPermission[] }
  | { type: 'PATCH_PERMISSION'; id: string; patch: Partial<AppPermission> }
  | { type: 'SET_RULES'; rules: CustomRule[] }
  | { type: 'ADD_RULE'; rule: CustomRule }
  | { type: 'DELETE_RULE'; id: string }
  | { type: 'SET_USAGE'; usage: Usage }
  | { type: 'PATCH_SETTINGS'; patch: Partial<Settings> }
  | { type: 'SET_TYPING'; conversationId: string; typing: boolean }
  | { type: 'SET_COMPUTER'; patch: Partial<ComputerState> };

function emptySession(): Session {
  return { signedIn: false, onboarded: false, user: null };
}

export function createSeedState(): AppState {
  return {
    version: PERSIST_VERSION,
    session: emptySession(),
    bots: [],
    conversations: [],
    messages: [],
    routines: seedRoutines(),
    library: [],
    devices: [],
    appPermissions: [],
    usage: { percent: 0, resets: [], limitReached: false },
    rules: [],
    settings: {
      appearance: 'system',
      accent: 'bot',
      language: 'en',
      haptics: true,
      notifications: true,
      spellcheck: true,
      autoReview: true,
      timezoneAuto: true,
      timezone: 'Asia/Seoul',
    },
    hydrated: false,
    sync: 'idle',
    online: true,
    typing: [],
    computer: { status: 'idle', summary: 'Ready' },
  };
}

export function initialState(): AppState {
  return { ...createSeedState(), session: emptySession() };
}

const patchIn = <T extends { id: string }>(list: T[], id: string, patch: Partial<T>): T[] =>
  list.map((item) => (item.id === id ? { ...item, ...patch } : item));

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'HYDRATE':
      return {
        ...state,
        ...action.payload,
        version: PERSIST_VERSION,
        hydrated: true,
        online: state.online,
        typing: state.typing,
        computer: state.computer,
      };
    case 'SET_HYDRATED':
      return { ...state, hydrated: action.hydrated };
    case 'SET_SYNC':
      return { ...state, sync: action.sync };
    case 'CLEAR_ACCOUNT_DATA':
      // Live-mode sign-out: drop server-owned data + session, keep device prefs.
      return {
        ...state,
        bots: [],
        conversations: [],
        messages: [],
        routines: [],
        library: [],
        devices: [],
        appPermissions: [],
        rules: [],
        usage: { percent: 0, resets: [], limitReached: false },
        session: { ...state.session, signedIn: false, onboarded: false, user: null, token: undefined, challengeId: undefined, pendingEmail: undefined },
        sync: 'idle',
      };
    case 'RESET':
      return { ...initialState(), hydrated: true, online: state.online, computer: state.computer };
    case 'SET_ONLINE':
      return { ...state, online: action.online };
    case 'SESSION':
      return { ...state, session: { ...state.session, ...action.patch } };
    case 'SET_USER':
      return { ...state, session: { ...state.session, user: action.user } };

    case 'SET_BOTS':
      return { ...state, bots: action.bots };
    case 'ADD_BOT':
      return { ...state, bots: [action.bot, ...state.bots] };
    case 'PATCH_BOT':
      return { ...state, bots: patchIn(state.bots, action.id, action.patch) };
    case 'DELETE_BOT': {
      const convIds = state.conversations.filter((c) => c.botIds.includes(action.id)).map((c) => c.id);
      return {
        ...state,
        bots: state.bots.filter((b) => b.id !== action.id),
        conversations: state.conversations.filter((c) => !c.botIds.includes(action.id)),
        messages: state.messages.filter((m) => !convIds.includes(m.conversationId)),
        routines: state.routines.filter((r) => r.botId !== action.id),
        library: state.library.filter((l) => l.botId !== action.id),
      };
    }

    case 'SET_CONVERSATIONS':
      return { ...state, conversations: action.conversations };
    case 'UPSERT_CONVERSATION': {
      const exists = state.conversations.some((c) => c.id === action.conversation.id);
      return {
        ...state,
        conversations: exists
          ? state.conversations.map((c) => (c.id === action.conversation.id ? action.conversation : c))
          : [action.conversation, ...state.conversations],
      };
    }
    case 'PATCH_CONVERSATION':
      return { ...state, conversations: patchIn(state.conversations, action.id, action.patch) };

    case 'SET_MESSAGES':
      return {
        ...state,
        messages: [...state.messages.filter((m) => m.conversationId !== action.conversationId), ...action.messages],
      };
    case 'APPEND_MESSAGE':
      return { ...state, messages: [...state.messages, action.message] };
    case 'APPEND_MESSAGES':
      return { ...state, messages: [...state.messages, ...action.messages] };
    case 'PATCH_MESSAGE':
      return { ...state, messages: state.messages.map((m) => (m.id === action.id ? { ...m, ...action.patch } : m)) };
    case 'REMOVE_MESSAGE':
      return { ...state, messages: state.messages.filter((m) => m.id !== action.id) };

    case 'SET_ROUTINES':
      return { ...state, routines: action.routines };
    case 'ADD_ROUTINE':
      return { ...state, routines: [action.routine, ...state.routines] };
    case 'PATCH_ROUTINE':
      return { ...state, routines: patchIn(state.routines, action.id, action.patch) };
    case 'DELETE_ROUTINE':
      return { ...state, routines: state.routines.filter((r) => r.id !== action.id) };

    case 'SET_LIBRARY':
      return { ...state, library: action.library };
    case 'ADD_LIBRARY_ITEMS':
      return { ...state, library: [...action.items, ...state.library] };

    case 'SET_DEVICES':
      return { ...state, devices: action.devices };
    case 'PATCH_DEVICE':
      return { ...state, devices: patchIn(state.devices, action.id, action.patch) };
    case 'REMOVE_DEVICE':
      return { ...state, devices: state.devices.filter((d) => d.id !== action.id) };

    case 'SET_PERMISSIONS':
      return { ...state, appPermissions: action.permissions };
    case 'PATCH_PERMISSION':
      return { ...state, appPermissions: patchIn(state.appPermissions, action.id, action.patch) };

    case 'SET_RULES':
      return { ...state, rules: action.rules };
    case 'ADD_RULE':
      return { ...state, rules: [...state.rules, action.rule] };
    case 'DELETE_RULE':
      return { ...state, rules: state.rules.filter((r) => r.id !== action.id) };

    case 'SET_USAGE':
      return { ...state, usage: action.usage };
    case 'PATCH_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.patch } };

    case 'SET_TYPING': {
      const typing = action.typing
        ? Array.from(new Set([...state.typing, action.conversationId]))
        : state.typing.filter((id) => id !== action.conversationId);
      return { ...state, typing };
    }
    case 'SET_COMPUTER':
      return { ...state, computer: { ...state.computer, ...action.patch } };
    default:
      return state;
  }
}

/** The subset of state that is written to disk. */
export function toPersisted(state: AppState): PersistedState {
  return {
    version: PERSIST_VERSION,
    session: state.session,
    bots: state.bots,
    conversations: state.conversations,
    messages: state.messages,
    routines: state.routines,
    library: state.library,
    devices: state.devices,
    appPermissions: state.appPermissions,
    usage: state.usage,
    rules: state.rules,
    settings: state.settings,
  };
}

export { seedUser };
