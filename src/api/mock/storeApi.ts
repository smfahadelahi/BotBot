/**
 * Mock backend: implements the full `Api` interface against the React store.
 * This is what runs when EXPO_PUBLIC_MOCK_MODE=true — the app is completely
 * functional offline, including streamed replies, cards, approvals and usage.
 */

import { ApiError } from '@/api/errors';
import type { Api, AuthChallenge, AuthResult, ReplySink, SendInput } from '@/api/types';
import { buildScript, cardResolutionEvents, type ScriptContext } from '@/engine/buildScript';
import { createDispatchSink } from '@/services/chatStream';
import { getStore } from '@/store/bridge';
import {
  libraryFor,
  messagesFor,
  selectBot,
  selectConversation,
} from '@/store/selectors';
import type { EngineEvent, Message, Routine } from '@/types/models';
import { now, uid } from '@/utils/time';

import { seedUser } from './seed';

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!domain) return email;
  const head = user.slice(0, Math.min(2, user.length));
  return `${head}${'*'.repeat(Math.max(3, user.length - head.length))}@${domain}`;
}

/** Runs a scripted sequence of engine events through a sink. */
async function runEvents(events: EngineEvent[], sink: ReplySink, signal?: AbortSignal): Promise<void> {
  for (const ev of events) {
    if (signal?.aborted) throw abortError();
    switch (ev.kind) {
      case 'wait':
        await delay(ev.ms);
        break;
      case 'meta':
        await delay(ev.delayMs ?? 420);
        sink.meta(ev.text);
        break;
      case 'say': {
        const chunks = ev.text.split(/(\s+)/);
        for (const chunk of chunks) {
          if (signal?.aborted) throw abortError();
          await delay(chunk.trim() ? 22 : 0);
          sink.delta(chunk);
        }
        break;
      }
      case 'card':
        sink.card(ev.card);
        break;
      case 'files':
        sink.files(ev.text, ev.attachments);
        break;
      case 'usage-delta':
        if (ev.by > 0) sink.usage(ev.by);
        break;
      case 'routine-created':
        sink.routine(ev.routine);
        break;
      case 'computer':
        sink.computer(ev.status, ev.summary);
        break;
    }
  }
}

export function createStoreApi(): Api {
  const store = () => getStore();

  const requireConv = (id: string) => {
    const conv = selectConversation(store().getState(), id);
    if (!conv) throw new ApiError('not_found', 'Conversation not found');
    return conv;
  };

  return {
    async signIn(email: string): Promise<AuthChallenge> {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        throw new ApiError('bad_request', 'Enter a valid email address');
      }
      await delay(650);
      return { challengeId: uid('chal'), maskedDest: maskEmail(email.trim().toLowerCase()) };
    },

    async verifyCode(challengeId: string, code: string): Promise<AuthResult> {
      if (!challengeId) throw new ApiError('bad_request', 'Sign in again to get a new code');
      if (!/^\d{6}$/.test(code)) throw new ApiError('bad_request', 'Enter the 6-digit code');
      await delay(700);
      return { token: 'mock-session-token', user: seedUser() };
    },

    async signOut(): Promise<void> {
      await delay(200);
    },

    async me() {
      await delay(150);
      const user = store().getState().session.user;
      if (!user) throw new ApiError('unauthorized', 'Not signed in');
      return user;
    },

    async listBots() {
      await delay(80);
      return store().getState().bots;
    },

    async createBot(input) {
      await delay(500);
      const bot = {
        id: uid('bot'),
        name: input.name.trim(),
        title: input.title.trim() || 'New teammate',
        description: `${input.name.trim()} is ready for work. Give it a job with a clear finish line to get started.`,
        avatar: input.avatar,
        primary: false,
        notifications: true,
        skills: ['General'],
        createdAt: now(),
        hidden: false,
        pinned: false,
      };
      store().dispatch({ type: 'ADD_BOT', bot });
      return bot;
    },

    async updateBot(id, patch) {
      await delay(250);
      const state = store().getState();
      const bot = selectBot(state, id);
      if (!bot) throw new ApiError('not_found', 'Bot not found');
      store().dispatch({ type: 'PATCH_BOT', id, patch });
      return { ...bot, ...patch };
    },

    async deleteBot(id) {
      await delay(350);
      store().dispatch({ type: 'DELETE_BOT', id });
    },

    async listConversations() {
      await delay(80);
      return store().getState().conversations;
    },

    async listMessages(conversationId) {
      await delay(60);
      return messagesFor(store().getState(), conversationId);
    },

    async createConversation(input) {
      await delay(300);
      const state = store().getState();
      if (input.type === 'dm') {
        const existing = state.conversations.find(
          (c) => c.type === 'dm' && c.botIds.length === 1 && c.botIds[0] === input.botIds[0],
        );
        if (existing) return existing;
      }
      const conversation = {
        id: uid('conv'),
        type: input.type,
        botIds: input.botIds,
        title: input.title,
        unread: 0,
        pinned: false,
        hidden: false,
        updatedAt: now(),
      };
      store().dispatch({ type: 'UPSERT_CONVERSATION', conversation });
      return conversation;
    },

    async sendMessage(conversationId: string, input: SendInput): Promise<Message> {
      requireConv(conversationId);
      const online = store().getState().online;
      await delay(online ? 180 : 60);
      const message: Message = {
        id: uid('msg'),
        conversationId,
        role: 'user',
        text: input.text,
        createdAt: now(),
        status: online ? 'sent' : 'queued',
        attachments: undefined,
      };
      store().dispatch({ type: 'APPEND_MESSAGE', message });
      store().dispatch({
        type: 'PATCH_CONVERSATION',
        id: conversationId,
        patch: {
          updatedAt: now(),
          lastPreview: input.text.slice(0, 140),
          unread: 0,
        },
      });
      if (!store().getState().usage.limitReached) {
        const usage = store().getState().usage;
        const percent = Math.min(100, usage.percent + 1);
        store().dispatch({ type: 'SET_USAGE', usage: { ...usage, percent, limitReached: percent >= 100 } });
      }
      return message;
    },

    async setDraft(conversationId, draft) {
      store().dispatch({ type: 'PATCH_CONVERSATION', id: conversationId, patch: { draft } });
    },

    async setPinned(conversationId, pinned) {
      await delay(120);
      store().dispatch({ type: 'PATCH_CONVERSATION', id: conversationId, patch: { pinned } });
    },

    async setHidden(conversationId, hidden) {
      await delay(120);
      store().dispatch({
        type: 'PATCH_CONVERSATION',
        id: conversationId,
        patch: hidden ? { hidden: true, unread: 0 } : { hidden: false },
      });
    },

    async markRead(conversationId) {
      store().dispatch({ type: 'PATCH_CONVERSATION', id: conversationId, patch: { unread: 0 } });
    },

    async retryMessage(messageId) {
      await delay(200);
      store().dispatch({ type: 'PATCH_MESSAGE', id: messageId, patch: { status: 'sending' } });
      await delay(300);
      store().dispatch({ type: 'PATCH_MESSAGE', id: messageId, patch: { status: 'sent' } });
    },

    async streamReply(conversationId, userMessageId, sink, signal) {
      const state = store().getState();
      if (!state.online) throw new ApiError('offline', "You're offline");
      const conv = selectConversation(state, conversationId);
      const bot = selectBot(state, conv?.botIds[0]);
      const userMsg = state.messages.find((m) => m.id === userMessageId);
      if (!conv || !bot || !userMsg) throw new ApiError('not_found', 'Conversation not found');
      if (signal?.aborted) throw abortError();

      const ctx: ScriptContext = {
        bot,
        conversation: conv,
        text: userMsg.text,
        history: messagesFor(state, conversationId),
        usage: state.usage,
      };
      const script = buildScript(ctx);

      sink.begin();
      try {
        await runEvents(script, sink, signal);
        if (signal?.aborted) {
          sink.end();
          return;
        }
        sink.end();
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          sink.end();
          return;
        }
        sink.fail(err instanceof Error ? err.message : 'Reply failed');
        throw err;
      }
    },

    async resolveCard(conversationId, messageId, action) {
      const state = store().getState();
      const msg = state.messages.find((m) => m.id === messageId);
      if (!msg || !msg.card) throw new ApiError('not_found', 'Card not found');
      const card = msg.card;
      const online = state.online;
      if (!online) throw new ApiError('offline', "You're offline — reconnect to answer this card");

      // Optimistically patch the card's state so buttons lock immediately.
      const patched = { ...card } as NonNullable<Message['card']>;
      let events: EngineEvent[] = [];

      if (card.kind === 'approval') {
        if (card.state !== 'pending') return;
        (patched as typeof card).state = action === 'allow' ? 'approved' : 'denied';
        events = cardResolutionEvents(card, action === 'allow' ? 'allow' : 'deny');
      } else if (card.kind === 'permission') {
        if (card.state !== 'pending') return;
        (patched as typeof card).state = action === 'allow' ? 'granted' : 'denied';
        events = cardResolutionEvents(card, action === 'allow' ? 'allow' : 'deny');
        if (action === 'allow') {
          const perm = state.appPermissions.find((p) => p.name === card.app);
          if (perm) store().dispatch({ type: 'PATCH_PERMISSION', id: perm.id, patch: { state: 'allowed' } });
        }
      } else if (card.kind === 'draft') {
        if (card.state !== 'pending') return;
        (patched as typeof card).state = action === 'send' ? 'sent' : 'discarded';
        events = cardResolutionEvents(card, action === 'send' ? 'send' : 'discard');
      } else if (card.kind === 'usage') {
        if (action === 'reset') {
          const usage = store().getState().usage;
          if (usage.resets.length === 0) throw new ApiError('bad_request', 'No resets available');
          store().dispatch({
            type: 'SET_USAGE',
            usage: { percent: 0, limitReached: false, resets: usage.resets.slice(1) },
          });
          events = cardResolutionEvents(card, 'reset');
        }
      } else {
        return;
      }

      store().dispatch({ type: 'PATCH_MESSAGE', id: messageId, patch: { card: patched } });

      await delay(150);
      const sink = createDispatchSink({
        dispatch: store().dispatch,
        getState: store().getState,
        conversationId,
        active: true,
      });
      sink.begin();
      try {
        await runEvents(events, sink);
        sink.end();
      } catch (err) {
        sink.fail(err instanceof Error ? err.message : 'Action failed');
        throw err;
      }
    },

    async listRoutines() {
      await delay(80);
      return store().getState().routines;
    },

    async setRoutineActive(routineId, active) {
      await delay(200);
      store().dispatch({ type: 'PATCH_ROUTINE', id: routineId, patch: { active } });
    },

    async deleteRoutine(routineId) {
      await delay(250);
      store().dispatch({ type: 'DELETE_ROUTINE', id: routineId });
    },

    async createRoutine(input) {
      await delay(400);
      const routine: Routine = {
        id: uid('rtn'),
        botId: input.botId,
        name: input.name,
        schedule: input.schedule,
        nextRun: now() + 24 * 3600_000,
        instruction: input.instruction,
        active: true,
        runs: [],
      };
      store().dispatch({ type: 'ADD_ROUTINE', routine });
      return routine;
    },

    async listLibrary(botId) {
      await delay(120);
      return libraryFor(store().getState(), botId);
    },

    async getSettings() {
      await delay(60);
      return store().getState().settings;
    },

    async saveSettings(patch) {
      await delay(150);
      store().dispatch({ type: 'PATCH_SETTINGS', patch });
    },

    async getUsage() {
      await delay(80);
      return store().getState().usage;
    },

    async useReset() {
      await delay(450);
      const usage = store().getState().usage;
      if (usage.resets.length === 0) throw new ApiError('bad_request', 'No resets available');
      const next = { percent: 0, limitReached: false, resets: usage.resets.slice(1) };
      store().dispatch({ type: 'SET_USAGE', usage: next });
      return next;
    },

    async listDevices() {
      await delay(100);
      return store().getState().devices;
    },

    async renameDevice(id, name) {
      await delay(200);
      store().dispatch({ type: 'PATCH_DEVICE', id, patch: { name } });
    },

    async setExecution(id, execution) {
      await delay(200);
      store().dispatch({ type: 'PATCH_DEVICE', id, patch: { execution } });
    },

    async removeComputer(id) {
      await delay(300);
      store().dispatch({ type: 'REMOVE_DEVICE', id });
    },

    async listAppPermissions() {
      await delay(80);
      return store().getState().appPermissions;
    },

    async setAppPermission(id, state) {
      await delay(250);
      store().dispatch({ type: 'PATCH_PERMISSION', id, patch: { state } });
    },

    async listRules() {
      await delay(80);
      return store().getState().rules;
    },

    async addRule(input) {
      await delay(300);
      if (input.text.trim().length === 0) throw new ApiError('bad_request', 'Describe the rule first');
      const rule = { id: uid('rule'), text: input.text.trim(), mode: input.mode };
      store().dispatch({ type: 'ADD_RULE', rule });
      return rule;
    },

    async deleteRule(id) {
      await delay(200);
      store().dispatch({ type: 'DELETE_RULE', id });
    },

    async setAutoReview(enabled) {
      await delay(150);
      store().dispatch({ type: 'PATCH_SETTINGS', patch: { autoReview: enabled } });
    },

    async purchasePlan(plan) {
      await delay(1400);
      const user = store().getState().session.user;
      if (!user) throw new ApiError('unauthorized', 'Sign in first');
      const next = { ...user, plan };
      store().dispatch({ type: 'SET_USER', user: next });
      return next;
    },

    async linkProviderAccount() {
      await delay(1200);
      const user = store().getState().session.user;
      if (!user) throw new ApiError('unauthorized', 'Sign in first');
      const next = { ...user, linkedProvider: true };
      store().dispatch({ type: 'SET_USER', user: next });
      return next;
    },

    async sendFeedback(text) {
      if (text.trim().length < 3) throw new ApiError('bad_request', 'Tell us a little more');
      await delay(700);
    },

    async deleteAccount() {
      await delay(900);
      const { clearPersisted } = await import('@/store/persistence');
      await clearPersisted();
      store().dispatch({ type: 'RESET' });
    },
  };
}
