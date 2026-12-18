/**
 * Mock backend: auth, chat streaming, card resolution, routines, devices.
 * This is the reference contract that a real backend must satisfy.
 */

import { createStoreApi } from '../mock/storeApi';
import { ApiError } from '../errors';
import { registerStore, unregisterStore } from '@/store/bridge';
import { initialState, reducer } from '@/store/state';
import {
  seedAppPermissions,
  seedBots,
  seedConversations,
  seedDevices,
  seedLibrary,
  seedMessages,
  seedRules,
  seedRoutines,
  seedSettings,
  seedUsage,
  seedUser,
} from '@/api/mock/seed';
import type { Api, ReplySink } from '../types';
import type { Message } from '@/types/models';

function collectingSink(cards: { kind: string }[]): ReplySink {
  return {
    begin: () => {},
    delta: () => {},
    meta: () => {},
    card: (c) => cards.push({ kind: c.kind }),
    files: () => {},
    usage: () => {},
    routine: () => {},
    computer: () => {},
    end: () => {},
    fail: () => {},
  };
}

describe('mock API', () => {
  let api: Api;

  beforeEach(() => {
    // Mirror StoreProvider's first-run seed so the mock backend has data.
    const bots = seedBots();
    let state = reducer(initialState(), {
      type: 'HYDRATE',
      payload: {
        version: 1,
        session: { signedIn: true, onboarded: true, user: seedUser() },
        bots,
        conversations: seedConversations(bots),
        messages: seedMessages(),
        routines: seedRoutines(),
        library: seedLibrary(),
        devices: seedDevices(),
        appPermissions: seedAppPermissions(),
        usage: seedUsage(),
        rules: seedRules(),
        settings: seedSettings(),
      } as never,
    });
    registerStore({
      getState: () => state,
      dispatch: (action) => {
        state = reducer(state, action);
      },
    });
    api = createStoreApi();
  });

  afterEach(() => {
    unregisterStore();
  });

  it('signs in with a valid code and rejects wrong codes', async () => {
    const challenge = await api.signIn('ada@example.com');
    expect(challenge.challengeId).toBeTruthy();
    expect(challenge.maskedDest).toContain('***');

    // Mock mode accepts any 6-digit code; malformed codes are rejected.
    await expect(api.verifyCode(challenge.challengeId, '123')).rejects.toMatchObject({ code: 'bad_request' });

    const result = await api.verifyCode(challenge.challengeId, '000000');
    expect(result.token).toBeTruthy();
    expect(result.user).toHaveProperty('email');
  });

  it('rejects malformed emails', async () => {
    await expect(api.signIn('nope')).rejects.toBeInstanceOf(ApiError);
  });

  it('streams a reply that produces messages', async () => {
    await api.signIn('ada@example.com');
    await api.verifyCode('chal', '000000');

    const bots = await api.listBots();
    const bot = bots.find((b) => b.name.includes('Atlas')) ?? bots[0];
    const convs = await api.listConversations();
    const conv = convs.find((c) => c.botIds.includes(bot.id))!;

    const sent = await api.sendMessage(conv.id, { text: 'hello there' });
    expect(sent.role).toBe('user');

    const cards: { kind: string }[] = [];
    let sawText = false;
    await api.streamReply(conv.id, sent.id, {
      ...collectingSink(cards),
      delta: () => {
        sawText = true;
      },
    });

    expect(sawText).toBe(true);

    const messages = await api.listMessages(conv.id);
    expect(messages.some((m) => m.role === 'user' && m.text === 'hello there')).toBe(true);
    expect(messages.some((m) => m.role === 'bot')).toBe(true);
  });

  it('runs card continuations on resolveCard', async () => {
    await api.signIn('ada@example.com');
    await api.verifyCode('chal', '000000');

    const conv = (await api.listConversations())[0];
    expect(conv).toBeDefined();
    const sent = await api.sendMessage(conv.id, { text: 'transfer $500 to the vendor account' });

    const cards: { kind: string }[] = [];
    await api.streamReply(conv.id, sent.id, collectingSink(cards));

    const approvalCard = cards.find((c) => c.kind === 'approval');
    expect(approvalCard).toBeDefined();

    // The card lives on an assistant message — resolve by message id.
    const before = await api.listMessages(conv.id);
    const cardMessage: Message | undefined = before.find((m) => m.card?.kind === 'approval');
    expect(cardMessage).toBeDefined();

    const beforeCount = before.length;
    await api.resolveCard(conv.id, cardMessage!.id, 'allow');
    const after = await api.listMessages(conv.id);
    expect(after.length).toBeGreaterThan(beforeCount);

    await expect(api.resolveCard(conv.id, 'missing-message', 'deny')).rejects.toBeInstanceOf(ApiError);
  }, 30000);

  it('creates routines and lists library items', async () => {
    await api.signIn('ada@example.com');
    await api.verifyCode('chal', '000000');

    const bot = (await api.listBots())[0];
    const routine = await api.createRoutine({
      botId: bot.id,
      name: 'Morning brief',
      schedule: 'daily at 7:30 am',
      instruction: 'Summarize my calendar for the day',
    });
    expect(routine).toHaveProperty('id');

    const routines = await api.listRoutines();
    expect(routines.some((r) => r.id === routine.id)).toBe(true);

    await api.setRoutineActive(routine.id, false);
    const after = (await api.listRoutines()).find((r) => r.id === routine.id)!;
    expect(after.active).toBe(false);

    await api.deleteRoutine(routine.id);
    expect((await api.listRoutines()).some((r) => r.id === routine.id)).toBe(false);

    const library = await api.listLibrary(bot.id);
    expect(Array.isArray(library)).toBe(true);
  });

  it('manages settings, usage, devices and feedback', async () => {
    await api.signIn('ada@example.com');
    await api.verifyCode('chal', '000000');

    const settings = await api.getSettings();
    expect(settings).toHaveProperty('appearance');
    await api.saveSettings({ appearance: 'dark' });
    expect((await api.getSettings()).appearance).toBe('dark');

    const usage = await api.getUsage();
    expect(usage).toHaveProperty('percent');
    const afterReset = await api.useReset();
    expect(afterReset.resets.length).toBeLessThanOrEqual(usage.resets.length);

    const devices = await api.listDevices();
    expect(devices.some((d) => d.current)).toBe(true);
    const computer = devices.find((d) => d.kind === 'computer')!;
    await api.setExecution(computer.id, 'always');
    expect((await api.listDevices()).find((d) => d.id === computer.id)!.execution).toBe('always');

    await expect(api.sendFeedback('great app')).resolves.toBeUndefined();
  });

  it('manages auto-review rules', async () => {
    await api.signIn('ada@example.com');
    await api.verifyCode('chal', '000000');

    const rule = await api.addRule({ text: 'Ask before sending any external email', mode: 'ask' });
    expect((await api.listRules()).some((r) => r.id === rule.id)).toBe(true);

    await api.deleteRule(rule.id);
    expect((await api.listRules()).some((r) => r.id === rule.id)).toBe(false);

    await api.setAutoReview(false);
    expect((await api.getSettings()).autoReview).toBe(false);
  });
});
