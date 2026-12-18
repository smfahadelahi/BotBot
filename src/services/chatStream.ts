/**
 * A `ReplySink` that writes streamed bot replies straight into the store.
 * Used by the chat screen for both mock and real (SSE) backends, and by the
 * mock API itself when a card resolution continues a conversation.
 */

import type { Dispatch } from 'react';

import type { ReplySink } from '@/api/types';
import type { CardPayload, Routine } from '@/types/models';
import { messagesFor, selectConversation } from '@/store/selectors';
import type { Action, AppState } from '@/store/state';
import { now, uid } from '@/utils/time';

export function cardPreview(card: CardPayload): string {
  switch (card.kind) {
    case 'approval':
      return card.state === 'pending' ? 'Waiting for your approval' : 'Approval resolved';
    case 'draft':
      return card.state === 'pending' ? 'Draft ready for review' : card.state === 'sent' ? 'Draft sent' : 'Draft discarded';
    case 'permission':
      return card.state === 'pending' ? `Needs ${card.app} permission` : `${card.app} permission ${card.state}`;
    case 'usage':
      return 'Usage update';
    case 'routine':
      return 'Routine created';
    case 'voicechat':
      return 'Voice chat';
    case 'computer':
      return card.summary;
    case 'file':
      return card.summary;
    default:
      return 'Update';
  }
}

export interface SinkOptions {
  dispatch: Dispatch<Action>;
  getState(): AppState;
  conversationId: string;
  /** True when the user is looking at this conversation (suppresses unread). */
  active: boolean;
}

export function createDispatchSink(opts: SinkOptions): ReplySink & { preview(): string; begun(): boolean } {
  const { dispatch, getState, conversationId, active } = opts;
  let messageId = '';
  let acc = '';
  let lastPreview = '';

  const setPreview = (value: string) => {
    lastPreview = value;
  };

  return {
    begin() {
      messageId = uid('msg');
      acc = '';
      dispatch({
        type: 'APPEND_MESSAGE',
        message: {
          id: messageId,
          conversationId,
          role: 'bot',
          text: '',
          createdAt: now(),
          streaming: true,
        },
      });
      dispatch({ type: 'SET_TYPING', conversationId, typing: true });
    },
    delta(text: string) {
      acc += text;
      dispatch({ type: 'PATCH_MESSAGE', id: messageId, patch: { text: acc } });
      if (acc.trim()) setPreview(acc.trim());
    },
    meta(text: string) {
      dispatch({
        type: 'APPEND_MESSAGE',
        message: { id: uid('msg'), conversationId, role: 'system', text, createdAt: now() },
      });
    },
    card(card: CardPayload) {
      const id = uid('msg');
      dispatch({
        type: 'APPEND_MESSAGE',
        message: { id, conversationId, role: 'bot', text: '', card, createdAt: now() },
      });
      setPreview(cardPreview(card));
    },
    files(text: string | undefined, attachments) {
      dispatch({
        type: 'APPEND_MESSAGE',
        message: {
          id: uid('msg'),
          conversationId,
          role: 'bot',
          text: text ?? '',
          attachments,
          createdAt: now(),
        },
      });
      setPreview(text?.trim() || attachments[0]?.name || 'Sent files');
    },
    usage(by: number) {
      const usage = getState().usage;
      const percent = Math.min(100, usage.percent + by);
      dispatch({ type: 'SET_USAGE', usage: { ...usage, percent, limitReached: percent >= 100 } });
    },
    routine(routine: Routine) {
      dispatch({ type: 'ADD_ROUTINE', routine });
      dispatch({
        type: 'APPEND_MESSAGE',
        message: {
          id: uid('msg'),
          conversationId,
          role: 'bot',
          text: '',
          card: { kind: 'routine', routineId: routine.id, summary: `${routine.name} · ${routine.schedule}` },
          createdAt: now(),
        },
      });
      setPreview(`Routine created · ${routine.schedule}`);
    },
    computer(status, summary) {
      dispatch({ type: 'SET_COMPUTER', patch: { status, summary } });
      dispatch({
        type: 'APPEND_MESSAGE',
        message: {
          id: uid('msg'),
          conversationId,
          role: 'bot',
          text: '',
          card: { kind: 'computer', status, summary },
          createdAt: now(),
        },
      });
      setPreview(summary);
    },
    end() {
      if (messageId) {
        dispatch({ type: 'PATCH_MESSAGE', id: messageId, patch: { streaming: false } });
      }
      dispatch({ type: 'SET_TYPING', conversationId, typing: false });
      const conv = selectConversation(getState(), conversationId);
      if (conv) {
        const preview = (lastPreview || acc.trim() || conv.lastPreview || '').slice(0, 140);
        dispatch({
          type: 'PATCH_CONVERSATION',
          id: conversationId,
          patch: {
            updatedAt: now(),
            lastPreview: preview || conv.lastPreview,
            unread: active ? 0 : conv.unread + (preview ? 1 : 0),
          },
        });
      }
      messageId = '';
    },
    fail(message: string) {
      if (messageId) {
        dispatch({
          type: 'PATCH_MESSAGE',
          id: messageId,
          patch: { streaming: false, status: 'failed', text: acc.trim() || message },
        });
      }
      dispatch({ type: 'SET_TYPING', conversationId, typing: false });
      messageId = '';
    },
    preview() {
      return lastPreview;
    },
    begun() {
      return messageId !== '';
    },
  };
}

/** Preview text for a conversation row derived from its latest message. */
export function previewFromMessages(state: AppState, conversationId: string): string | undefined {
  const msgs = messagesFor(state, conversationId);
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (m.role === 'system') continue;
    if (m.card) return cardPreview(m.card);
    if (m.text.trim()) return m.text.trim();
    if (m.attachments?.length) return m.attachments[0].name;
  }
  return undefined;
}
