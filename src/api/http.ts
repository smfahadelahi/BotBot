/**
 * Real backend implementation of the `Api` interface.
 * Plain REST calls for CRUD + SSE for streamed replies. All configuration
 * comes from the environment (see `.env.example`).
 */

import { request, streamRequest } from './client';
import { ApiError } from './errors';
import type { Api, AuthChallenge, AuthResult, ReplySink } from './types';
import type {
  AppPermission,
  Bot,
  Conversation,
  CustomRule,
  Device,
  LibraryItem,
  Message,
  Routine,
  Settings,
  Usage,
  User,
} from '@/types/models';

export function createHttpApi(): Api {
  return {
    signIn: (email) => request<AuthChallenge>('/auth/challenge', { method: 'POST', body: { email } }),

    verifyCode: (challengeId, code) =>
      request<AuthResult>('/auth/verify', { method: 'POST', body: { challengeId, code } }),

    signOut: async () => {
      await request<void>('/auth/session', { method: 'DELETE' });
    },

    me: () => request<User>('/me'),

    listBots: () => request<Bot[]>('/bots'),

    createBot: (input) => request<Bot>('/bots', { method: 'POST', body: input }),

    updateBot: (id, patch) => request<Bot>(`/bots/${id}`, { method: 'PATCH', body: patch }),

    deleteBot: async (id) => {
      await request<void>(`/bots/${id}`, { method: 'DELETE' });
    },

    listConversations: () => request<Conversation[]>('/conversations'),

    listMessages: (conversationId) => request<Message[]>(`/conversations/${conversationId}/messages`),

    createConversation: (input) =>
      request<Conversation>('/conversations', { method: 'POST', body: input }),

    sendMessage: (conversationId, input) =>
      request<Message>(`/conversations/${conversationId}/messages`, { method: 'POST', body: input }),

    setDraft: async (conversationId, draft) => {
      await request<void>(`/conversations/${conversationId}/draft`, { method: 'PUT', body: { draft } });
    },

    setPinned: async (conversationId, pinned) => {
      await request<void>(`/conversations/${conversationId}`, { method: 'PATCH', body: { pinned } });
    },

    setHidden: async (conversationId, hidden) => {
      await request<void>(`/conversations/${conversationId}`, { method: 'PATCH', body: { hidden } });
    },

    markRead: async (conversationId) => {
      await request<void>(`/conversations/${conversationId}/read`, { method: 'POST' });
    },

    retryMessage: async (messageId) => {
      await request<void>(`/messages/${messageId}/retry`, { method: 'POST' });
    },

    async streamReply(conversationId, userMessageId, sink: ReplySink, signal) {
      let started = false;
      await streamRequest(
        `/conversations/${conversationId}/messages/${userMessageId}/reply`,
        { method: 'POST', signal },
        ({ event, data }) => {
          if (!started) {
            sink.begin();
            started = true;
          }
          switch (event) {
            case 'delta':
              sink.delta(data);
              break;
            case 'meta':
              sink.meta(data);
              break;
            case 'card':
              sink.card(JSON.parse(data));
              break;
            case 'files':
              sink.files(JSON.parse(data).text, JSON.parse(data).attachments);
              break;
            case 'usage':
              sink.usage(Number(data));
              break;
            case 'routine':
              sink.routine(JSON.parse(data));
              break;
            case 'computer': {
              const parsed = JSON.parse(data) as { status: 'working' | 'needs-you' | 'done'; summary: string };
              sink.computer(parsed.status, parsed.summary);
              break;
            }
            case 'done':
              sink.end();
              started = false;
              break;
            case 'error':
              sink.fail(data);
              throw new ApiError('server', data);
            default:
              break;
          }
        },
      );
      if (started) {
        // Stream closed without an explicit `done` frame — finalize cleanly.
        sink.end();
      }
    },

    resolveCard: async (conversationId, messageId, action) => {
      await request<void>(`/conversations/${conversationId}/messages/${messageId}/cards`, {
        method: 'POST',
        body: { action },
      });
    },

    listRoutines: () => request<Routine[]>('/routines'),

    setRoutineActive: async (routineId, active) => {
      await request<void>(`/routines/${routineId}`, { method: 'PATCH', body: { active } });
    },

    deleteRoutine: async (routineId) => {
      await request<void>(`/routines/${routineId}`, { method: 'DELETE' });
    },

    createRoutine: (input) => request<Routine>('/routines', { method: 'POST', body: input }),

    listLibrary: (botId) => request<LibraryItem[]>(`/bots/${botId}/library`),

    getSettings: () => request<Settings>('/settings'),

    saveSettings: async (patch) => {
      await request<void>('/settings', { method: 'PATCH', body: patch });
    },

    getUsage: () => request<Usage>('/usage'),

    useReset: () => request<Usage>('/usage/reset', { method: 'POST' }),

    listDevices: () => request<Device[]>('/devices'),

    renameDevice: async (id, name) => {
      await request<void>(`/devices/${id}`, { method: 'PATCH', body: { name } });
    },

    setExecution: async (id, execution) => {
      await request<void>(`/devices/${id}/execution`, { method: 'PUT', body: { execution } });
    },

    removeComputer: async (id) => {
      await request<void>(`/devices/${id}`, { method: 'DELETE' });
    },

    listAppPermissions: () => request<AppPermission[]>('/phone-permissions'),

    setAppPermission: async (id, state) => {
      await request<void>(`/phone-permissions/${id}`, { method: 'PUT', body: { state } });
    },

    listRules: () => request<CustomRule[]>('/rules'),

    addRule: (input) => request<CustomRule>('/rules', { method: 'POST', body: input }),

    deleteRule: async (id) => {
      await request<void>(`/rules/${id}`, { method: 'DELETE' });
    },

    setAutoReview: async (enabled) => {
      await request<void>('/settings/auto-review', { method: 'PUT', body: { enabled } });
    },

    purchasePlan: (plan) => request<User>('/billing/purchase', { method: 'POST', body: { plan } }),

    linkProviderAccount: () => request<User>('/account/link', { method: 'POST' }),

    sendFeedback: async (text) => {
      await request<void>('/feedback', { method: 'POST', body: { text } });
    },

    deleteAccount: async () => {
      await request<void>('/account', { method: 'DELETE' });
    },
  };
}
