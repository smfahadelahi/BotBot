/**
 * Live-mode bootstrap sync: pulls server lists into the store, maps auth
 * failures to 'unauthorized' and other failures to 'error'.
 *
 * env.mockMode must be false for the sync to run, so the module registry is
 * reset with EXPO_PUBLIC_MOCK_MODE=false before each load.
 */

import type { Api } from '@/api/types';
import type { Action } from '@/store/state';

const ORIGINAL_ENV = { ...process.env };

describe('syncAccountData', () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    jest.resetModules();
    jest.restoreAllMocks();
  });

  function load(makeOverrides?: (ApiError: typeof import('@/api/errors').ApiError) => Partial<Api>) {
    jest.resetModules();
    process.env.EXPO_PUBLIC_MOCK_MODE = 'false';
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.test';

    const apiModule = require('@/api') as typeof import('@/api');
    const bootstrap = require('../bootstrap') as typeof import('../bootstrap');
    const { ApiError } = require('@/api/errors') as typeof import('@/api/errors');
    const mockOverrides = makeOverrides ? makeOverrides(ApiError) : {};

    const fixture = {
      me: async () => ({ id: 'u1', name: 'Ada', email: 'a@b.c', plan: 'premium', linkedProvider: false }),
      listBots: async () => [{ id: 'b1', name: 'Atlas', title: '', description: '', avatar: { shape: 'circle', color: 'red', face: true }, primary: true, notifications: true, skills: [], createdAt: 1, hidden: false, pinned: false }],
      listConversations: async () => [{ id: 'c1', type: 'dm', botIds: ['b1'], unread: 2, pinned: false, hidden: false, updatedAt: 5 }],
      listRoutines: async () => [],
      listDevices: async () => [],
      getSettings: async () => ({ appearance: 'dark', accent: 'bot', language: 'en', haptics: true, notifications: true, spellcheck: true, autoReview: true, timezoneAuto: true, timezone: 'UTC' }),
      getUsage: async () => ({ percent: 42, resets: [], limitReached: false }),
      listRules: async () => [],
      listAppPermissions: async () => [],
      listLibrary: async () => [],
      ...mockOverrides,
    } as unknown as Api;

    apiModule.__setApi(fixture);
    return bootstrap;
  }

  it('dispatches SET_* actions for every list and reports ok', async () => {
    const { syncAccountData } = load();
    const actions: Action[] = [];
    const result = await syncAccountData((a) => actions.push(a) as unknown as void);

    expect(result).toBe('ok');
    const types = actions.map((a) => a.type);
    expect(types).toContain('SET_USER');
    expect(types).toContain('SET_BOTS');
    expect(types).toContain('SET_CONVERSATIONS');
    expect(types).toContain('SET_ROUTINES');
    expect(types).toContain('SET_DEVICES');
    expect(types).toContain('SET_USAGE');
    expect(types).toContain('SET_RULES');
    expect(types).toContain('SET_PERMISSIONS');
    expect(types).toContain('SET_LIBRARY');
    expect(types[types.length - 1]).toBe('SET_SYNC');

    const bots = actions.find((a) => a.type === 'SET_BOTS') as { bots: { name: string }[] };
    expect(bots.bots[0].name).toBe('Atlas');
    const usage = actions.find((a) => a.type === 'SET_USAGE') as { usage: { percent: number } };
    expect(usage.usage.percent).toBe(42);
  });

  it('reports unauthorized without dispatching an error sync', async () => {
    // The ApiError ctor is injected from the same module registry as
    // bootstrap (load() resets modules), so instanceof checks line up.
    const { syncAccountData } = load((ApiError) => ({
      me: async () => {
        throw new ApiError('unauthorized', 'Session expired');
      },
    }));
    const actions: Action[] = [];
    const result = await syncAccountData((a) => actions.push(a) as unknown as void);

    expect(result).toBe('unauthorized');
    expect(actions.some((a) => a.type === 'SET_SYNC')).toBe(false);
  });

  it('reports error and marks sync failed on network problems', async () => {
    const { syncAccountData } = load(() => ({
      me: async () => {
        throw new TypeError('fetch failed');
      },
    }));
    const actions: Action[] = [];
    const result = await syncAccountData((a) => actions.push(a) as unknown as void);

    expect(result).toBe('error');
    const sync = actions.find((a) => a.type === 'SET_SYNC') as { sync: string };
    expect(sync.sync).toBe('error');
  });
});
