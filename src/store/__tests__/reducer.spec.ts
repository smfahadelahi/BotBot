/**
 * Store reducer: hydration, message lifecycle, bots, computer, settings.
 */

import { initialState, reducer } from '../state';
import type { Bot } from '@/types/models';
import type { AppState } from '../state';

const base = (): AppState => ({ ...initialState(), hydrated: true });

describe('store reducer', () => {
  it('HYDRATE merges persisted data but keeps runtime-only state', () => {
    const next = reducer(base(), {
      type: 'HYDRATE',
      payload: {
        version: 1,
        session: {
          token: 'tok',
          user: { id: 'u1', name: 'Ada', email: 'a@b.c', plan: 'free', createdAt: 1 },
        },
        bots: [],
        conversations: [],
        messages: [],
        routines: [],
        library: [],
        rules: [],
        devices: [],
        drafts: {},
        hidden: {},
        settings: {
          appearance: 'dark',
          accent: 'bot',
          language: 'ko',
          haptics: true,
          notifications: true,
          spellcheck: true,
          autoReview: true,
          timezoneAuto: false,
          timezone: 'Asia/Seoul',
        },
        usage: { percent: 12, limitReached: false, resets: [] },
      } as never,
    });
    expect(next.session.token).toBe('tok');
    expect(next.settings.appearance).toBe('dark');
    expect(next.settings.language).toBe('ko');
    // runtime values survive hydration
    expect(next.online).toBe(true);
    expect(next.typing).toEqual([]);
  });

  it('APPEND_MESSAGE adds messages', () => {
    let state = base();
    state = reducer(state, {
      type: 'APPEND_MESSAGE',
      message: { id: 'm1', conversationId: 'c1', role: 'user', text: 'hi', createdAt: 1 },
    });
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0].text).toBe('hi');
  });

  it('PATCH_CONVERSATION clears the unread count', () => {
    let state: AppState = {
      ...base(),
      conversations: [
        { id: 'c1', type: 'dm', botIds: ['b1'], unread: 3, pinned: false, hidden: false, updatedAt: 1 },
        { id: 'c2', type: 'dm', botIds: ['b2'], unread: 2, pinned: false, hidden: false, updatedAt: 1 },
      ],
    };
    state = reducer(state, { type: 'PATCH_CONVERSATION', id: 'c1', patch: { unread: 0 } });
    expect(state.conversations[0].unread).toBe(0);
    expect(state.conversations[1].unread).toBe(2);
  });

  it('PATCH_MESSAGE merges fields', () => {
    let state = base();
    state = reducer(state, { type: 'APPEND_MESSAGE', message: { id: 'm1', conversationId: 'c1', role: 'bot', text: '', status: 'sending', createdAt: 1 } });
    state = reducer(state, { type: 'PATCH_MESSAGE', id: 'm1', patch: { text: 'streamed', status: 'sent' } });
    expect(state.messages[0]).toMatchObject({ text: 'streamed', status: 'sent' });
  });

  it('SET_COMPUTER merges the computer patch', () => {
    let state = base();
    state = reducer(state, { type: 'SET_COMPUTER', patch: { status: 'working', summary: 'Building' } });
    expect(state.computer).toMatchObject({ status: 'working', summary: 'Building' });
    state = reducer(state, { type: 'SET_COMPUTER', patch: { status: 'done' } });
    expect(state.computer).toMatchObject({ status: 'done', summary: 'Building' });
  });

  it('PATCH_BOT mutates only the target bot', () => {
    const mk = (id: string, name: string): Bot => ({
      id,
      name,
      title: '',
      description: '',
      avatar: { shape: 'circle', color: 'red', face: true },
      primary: false,
      notifications: true,
      skills: [],
      createdAt: 1,
      hidden: false,
      pinned: false,
    });
    let state: AppState = { ...base(), bots: [mk('b1', 'One'), mk('b2', 'Two')] };
    state = reducer(state, { type: 'PATCH_BOT', id: 'b1', patch: { pinned: true } });
    expect(state.bots[0].pinned).toBe(true);
    expect(state.bots[1].pinned).toBe(false);
  });

  it('CLEAR_ACCOUNT_DATA wipes server-owned data but keeps device settings', () => {
    let state: AppState = {
      ...base(),
      session: { signedIn: true, onboarded: true, user: { id: 'u1', name: 'Ada', email: 'a@b.c', plan: 'premium', linkedProvider: false }, token: 'tok' },
      bots: [{ id: 'b1', name: 'One', title: '', description: '', avatar: { shape: 'circle', color: 'red', face: true }, primary: false, notifications: true, skills: [], createdAt: 1, hidden: false, pinned: false }],
      conversations: [{ id: 'c1', type: 'dm', botIds: ['b1'], unread: 4, pinned: false, hidden: false, updatedAt: 1 }],
      messages: [{ id: 'm1', conversationId: 'c1', role: 'user', text: 'hi', createdAt: 1 }],
      usage: { percent: 64, resets: [], limitReached: false },
      sync: 'ok',
    };
    state = reducer(state, { type: 'CLEAR_ACCOUNT_DATA' });
    expect(state.bots).toEqual([]);
    expect(state.conversations).toEqual([]);
    expect(state.messages).toEqual([]);
    expect(state.usage.percent).toBe(0);
    expect(state.session.signedIn).toBe(false);
    expect(state.session.user).toBeNull();
    expect(state.session.token).toBeUndefined();
    expect(state.sync).toBe('idle');
    // device preferences survive
    expect(state.settings.timezone).toBe('Asia/Seoul');
  });

  it('RESET restores a fresh seed state', () => {
    let state = reducer(base(), { type: 'APPEND_MESSAGE', message: { id: 'x', conversationId: 'c', role: 'user', text: 'z', createdAt: 1 } });
    state = reducer(state, { type: 'RESET' });
    expect(state.messages.find((m) => m.id === 'x')).toBeUndefined();
    expect(state.conversations).toEqual([]); // re-fetched from the API after reset
    expect(state.routines.length).toBeGreaterThan(0); // seed routines
    expect(state.session.user).toBeNull();
    expect(state.session.signedIn).toBe(false);
    expect(state.computer.status).toBe('idle');
  });
});
