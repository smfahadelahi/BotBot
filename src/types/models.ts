/**
 * BotBot core data models.
 * Every structure here is JSON-serializable so the whole store can be
 * persisted to disk and hydrated on next launch (offline-first).
 */

export type AvatarShape = 'circle' | 'drop' | 'diamond' | 'clover' | 'blob' | 'square';
export type AvatarColor =
  | 'green'
  | 'orange'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'red'
  | 'teal'
  | 'black';

export interface AvatarSpec {
  shape: AvatarShape;
  color: AvatarColor;
  /** Draw the little white cartoon face (eyes + smile). */
  face: boolean;
}

export interface Bot {
  id: string;
  name: string;
  /** Short role line shown under the name, e.g. "Inbox & ops". */
  title: string;
  /** Longer description shown on the profile. */
  description: string;
  avatar: AvatarSpec;
  /** Whether this bot is the user's primary bot. */
  primary: boolean;
  notifications: boolean;
  skills: string[];
  createdAt: number;
  hidden: boolean;
  pinned: boolean;
}

export type ConversationType = 'dm' | 'group';

export interface Attachment {
  id: string;
  kind: 'image' | 'file' | 'video' | 'audio';
  name: string;
  uri: string;
  size?: number;
  mimeType?: string;
}

export type ApprovalState = 'pending' | 'approved' | 'denied' | 'expired';
export type ApprovalVariant = 'allow-once' | 'allow' | 'rule';

export interface ApprovalCard {
  kind: 'approval';
  title: string;
  detail: string;
  warnings: string[];
  variant: ApprovalVariant;
  state: ApprovalState;
  /** Plain-language description of what happens on approve (shown in details). */
  scope: string;
  ruleHint?: string;
  onAllow?: EngineEvent[];
  onDeny?: EngineEvent[];
}

export type DraftChannel = 'email' | 'slack';

export interface DraftCard {
  kind: 'draft';
  channel: DraftChannel;
  to: string;
  subject?: string;
  body: string;
  files?: Attachment[];
  state: 'pending' | 'sent' | 'discarded';
}

export interface PermissionCard {
  kind: 'permission';
  app: string;
  device: string;
  detail: string;
  state: 'pending' | 'granted' | 'denied';
  onAllow?: EngineEvent[];
  onDeny?: EngineEvent[];
}

export interface UsageCard {
  kind: 'usage';
  percent: number;
  resetAt: number;
  hasReset: boolean;
}

export interface RoutineCard {
  kind: 'routine';
  routineId: string;
  summary: string;
}

export interface VoiceChatCard {
  kind: 'voicechat';
  durationSec: number;
  transcript: { speaker: 'you' | 'bot'; text: string }[];
}

export interface ComputerCard {
  kind: 'computer';
  status: 'working' | 'needs-you' | 'done';
  summary: string;
  onOpen?: boolean;
}

export interface FileCard {
  kind: 'file';
  summary: string;
}

export type CardPayload =
  | ApprovalCard
  | DraftCard
  | PermissionCard
  | UsageCard
  | RoutineCard
  | VoiceChatCard
  | ComputerCard
  | FileCard;

/**
 * Scripted events the agent can emit while replying (used by the mock backend
 * and mapped 1:1 onto SSE frames by the real backend).
 */
export type EngineEvent =
  | { kind: 'say'; text: string }
  | { kind: 'meta'; text: string; delayMs?: number }
  | { kind: 'wait'; ms: number }
  | { kind: 'card'; card: CardPayload }
  | { kind: 'files'; text?: string; attachments: Attachment[] }
  | { kind: 'usage-delta'; by: number }
  | { kind: 'routine-created'; routine: Routine }
  | { kind: 'computer'; status: 'working' | 'needs-you' | 'done'; summary: string };

export type MessageRole = 'user' | 'bot' | 'system';
export type MessageStatus = 'sending' | 'sent' | 'failed' | 'queued';

export interface Message {
  id: string;
  conversationId: string;
  role: MessageRole;
  text: string;
  createdAt: number;
  status?: MessageStatus;
  attachments?: Attachment[];
  card?: CardPayload;
  /** Transcript for voice memos the bot sent. */
  voiceMemo?: { durationSec: number; transcript: string };
  replyTo?: { id: string; text: string; author: string };
  reactions?: string[];
  /** True while the bot answer is being streamed in. */
  streaming?: boolean;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  botIds: string[];
  /** For group chats. */
  title?: string;
  unread: number;
  pinned: boolean;
  hidden: boolean;
  /** Saved composer draft (per conversation, like the reference app). */
  draft?: string;
  updatedAt: number;
  lastPreview?: string;
}

export interface RoutineRun {
  id: string;
  at: number;
  status: 'success' | 'failed' | 'running';
  summary: string;
}

export interface Routine {
  id: string;
  botId: string;
  name: string;
  /** Human schedule, e.g. "Every weekday at 8:00 AM". */
  schedule: string;
  nextRun: number;
  instruction: string;
  active: boolean;
  runs: RoutineRun[];
}

export type LibraryKind = 'page' | 'image' | 'video' | 'file' | 'link';
export type LibraryVisibility = 'private' | 'team' | 'public';

export interface LibraryItem {
  id: string;
  botId: string;
  conversationId: string;
  kind: LibraryKind;
  name: string;
  uri?: string;
  visibility?: LibraryVisibility;
  createdAt: number;
  size?: number;
}

export interface Device {
  id: string;
  name: string;
  kind: 'phone' | 'computer';
  online: boolean;
  lastSeen: number;
  current: boolean;
  /** Only computers have an execution policy. */
  execution?: 'ask' | 'always' | 'never';
}

export interface AppPermission {
  id: string;
  name: string;
  detail: string;
  state: 'allowed' | 'denied' | 'unset';
}

export interface UsageReset {
  id: string;
  expiresAt: number;
}

export interface Usage {
  percent: number;
  resets: UsageReset[];
  limitReached: boolean;
}

export interface CustomRule {
  id: string;
  text: string;
  mode: 'allow' | 'ask';
}

export type AppearanceMode = 'system' | 'light' | 'dark';
export type AccentMode = 'bot' | 'black';

export interface Settings {
  appearance: AppearanceMode;
  accent: AccentMode;
  language: string;
  haptics: boolean;
  notifications: boolean;
  spellcheck: boolean;
  autoReview: boolean;
  timezoneAuto: boolean;
  timezone: string;
}

export type PlanId = 'free' | 'premium' | 'super' | 'ultra';

export interface User {
  id: string;
  name: string;
  email: string;
  plan: PlanId;
  linkedProvider: boolean;
}

export interface Session {
  signedIn: boolean;
  onboarded: boolean;
  pendingEmail?: string;
  challengeId?: string;
  /** Bearer token for the real backend (never present in mock mode). */
  token?: string;
  /** True while waiting for the (mock) browser OAuth round-trip. */
  authLoading?: boolean;
  user: User | null;
}

/** Everything the app persists between launches. */
export interface PersistedState {
  version: number;
  session: Session;
  bots: Bot[];
  conversations: Conversation[];
  messages: Message[];
  routines: Routine[];
  library: LibraryItem[];
  devices: Device[];
  appPermissions: AppPermission[];
  usage: Usage;
  rules: CustomRule[];
  settings: Settings;
}
