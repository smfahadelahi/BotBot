/** Pure selectors — shared by screens, tests and the API layer. */

import type { AppState } from './state';
import type { Bot, Conversation, Message } from '@/types/models';

export function selectBot(state: AppState, id: string | undefined): Bot | undefined {
  if (!id) return undefined;
  return state.bots.find((b) => b.id === id);
}

export function selectConversation(state: AppState, id: string | undefined): Conversation | undefined {
  if (!id) return undefined;
  return state.conversations.find((c) => c.id === id);
}

export function messagesFor(state: AppState, conversationId: string | undefined): Message[] {
  if (!conversationId) return [];
  return state.messages
    .filter((m) => m.conversationId === conversationId)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}

export function conversationsFor(state: AppState): Conversation[] {
  return [...state.conversations].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export function visibleConversations(state: AppState): Conversation[] {
  return conversationsFor(state).filter((c) => !c.hidden);
}

export function primaryBot(state: AppState): Bot | undefined {
  return state.bots.find((b) => b.primary) ?? state.bots.find((b) => !b.hidden);
}

export function totalUnread(state: AppState): number {
  return state.conversations.reduce((sum, c) => (c.hidden ? sum : sum + c.unread), 0);
}

export function routinesFor(state: AppState, botId: string) {
  return state.routines.filter((r) => r.botId === botId);
}

export function libraryFor(state: AppState, botId: string) {
  return state.library
    .filter((l) => l.botId === botId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function isTyping(state: AppState, conversationId: string | undefined): boolean {
  if (!conversationId) return false;
  return state.typing.includes(conversationId);
}
