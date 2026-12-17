/**
 * The single API surface the UI talks to. Two implementations exist:
 *  - `storeApi`  → bundled mock backend (EXPO_PUBLIC_MOCK_MODE=true)
 *  - `httpApi`   → real REST/SSE backend (EXPO_PUBLIC_API_BASE_URL)
 */

import type {
  AppPermission,
  Bot,
  CardPayload,
  Conversation,
  CustomRule,
  Device,
  EngineEvent,
  LibraryItem,
  Message,
  Routine,
  Settings,
  Usage,
  User,
} from '@/types/models';

export interface AuthChallenge {
  challengeId: string;
  /** Where the sign-in link / code was sent, masked for display. */
  maskedDest: string;
}

export interface AuthResult {
  token: string;
  user: User;
}

/**
 * Sink for a streamed bot reply. Both implementations (mock + SSE) write
 * through this interface, so the chat screen behaves identically either way.
 */
export interface ReplySink {
  /** Create the (empty) streaming bot message. */
  begin(): void;
  /** Incremental text of the bot's answer. */
  delta(text: string): void;
  /** Meta lines: tool activity, progress notes. */
  meta(text: string): void;
  /** Interactive cards (approval, draft, permission…). */
  card(card: CardPayload): void;
  /** File / media results produced by the bot. */
  files(text: string | undefined, attachments: Extract<EngineEvent, { kind: 'files' }>['attachments']): void;
  /** Usage consumption notification. */
  usage(by: number): void;
  /** Routine created by the bot. */
  routine(routine: Routine): void;
  /** Computer status change. */
  computer(status: 'working' | 'needs-you' | 'done', summary: string): void;
  /** Finish the reply (clears streaming + updates the conversation row). */
  end(): void;
  /** Surface a failure on the streaming message (retry affordance). */
  fail(message: string): void;
}

export interface SendInput {
  text: string;
  attachmentIds?: string[];
}

export interface Api {
  // auth
  signIn(email: string): Promise<AuthChallenge>;
  verifyCode(challengeId: string, code: string): Promise<AuthResult>;
  signOut(): Promise<void>;
  me(): Promise<User>;

  // bots
  listBots(): Promise<Bot[]>;
  createBot(input: { name: string; title: string; avatar: Bot['avatar'] }): Promise<Bot>;
  updateBot(id: string, patch: Partial<Bot>): Promise<Bot>;
  deleteBot(id: string): Promise<void>;

  // conversations & messages
  listConversations(): Promise<Conversation[]>;
  listMessages(conversationId: string): Promise<Message[]>;
  createConversation(input: { botIds: string[]; title?: string; type: Conversation['type'] }): Promise<Conversation>;
  sendMessage(conversationId: string, input: SendInput): Promise<Message>;
  setDraft(conversationId: string, draft: string | undefined): Promise<void>;
  setPinned(conversationId: string, pinned: boolean): Promise<void>;
  setHidden(conversationId: string, hidden: boolean): Promise<void>;
  markRead(conversationId: string): Promise<void>;
  retryMessage(messageId: string): Promise<void>;

  /** Streams the bot's reply for the given user message. */
  streamReply(
    conversationId: string,
    userMessageId: string,
    sink: ReplySink,
    signal?: AbortSignal,
  ): Promise<void>;

  /** Resolves a pending card (approve/deny/send/discard/grant…). */
  resolveCard(conversationId: string, messageId: string, action: string): Promise<void>;

  // routines
  listRoutines(): Promise<Routine[]>;
  setRoutineActive(routineId: string, active: boolean): Promise<void>;
  deleteRoutine(routineId: string): Promise<void>;
  createRoutine(input: { botId: string; name: string; schedule: string; instruction: string }): Promise<Routine>;

  // library
  listLibrary(botId: string): Promise<LibraryItem[]>;

  // settings & account
  getSettings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  getUsage(): Promise<Usage>;
  useReset(): Promise<Usage>;
  listDevices(): Promise<Device[]>;
  renameDevice(id: string, name: string): Promise<void>;
  setExecution(id: string, execution: Device['execution']): Promise<void>;
  removeComputer(id: string): Promise<void>;
  listAppPermissions(): Promise<AppPermission[]>;
  setAppPermission(id: string, state: AppPermission['state']): Promise<void>;
  listRules(): Promise<CustomRule[]>;
  addRule(input: { text: string; mode: CustomRule['mode'] }): Promise<CustomRule>;
  deleteRule(id: string): Promise<void>;
  setAutoReview(enabled: boolean): Promise<void>;
  purchasePlan(plan: User['plan']): Promise<User>;
  linkProviderAccount(): Promise<User>;
  sendFeedback(text: string): Promise<void>;
  deleteAccount(): Promise<void>;
}
