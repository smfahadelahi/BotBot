/**
 * Direct provider chat: system-prompt building, history mapping, wire
 * formats (OpenAI-compatible + Anthropic), error mapping and the
 * ReplySink lifecycle (begin → delta → end / fail).
 */

import { ApiError } from '@/api/errors';
import type { ReplySink } from '@/api/types';
import type { Bot, Message } from '@/types/models';

import { saveAiSettings } from '../aiSettings';
import { buildSystemPrompt, completeChat, directReply, testProviderConnection, toChatTurns } from '../directChat';

const bot: Bot = {
  id: 'bot_chief',
  name: 'Chief of Staff',
  title: 'Your right hand',
  description: 'Coordinates your day and triages your inbox.',
  avatar: { shape: 'circle', color: 'blue', face: true },
  primary: true,
  notifications: true,
  skills: ['Inbox & ops', 'Scheduling'],
  createdAt: 1,
  hidden: false,
  pinned: true,
};

function msg(partial: Partial<Message> & Pick<Message, 'role' | 'text'>): Message {
  return {
    id: `m_${Math.random().toString(36).slice(2)}`,
    conversationId: 'c1',
    createdAt: 1,
    status: 'sent',
    ...partial,
  } as Message;
}

function makeSink(): ReplySink & { begun: () => boolean; events: string[] } {
  const events: string[] = [];
  const sink = {
    events,
    begin: () => events.push('begin'),
    delta: (t: string) => events.push(`delta:${t}`),
    meta: () => events.push('meta'),
    card: () => events.push('card'),
    files: () => events.push('files'),
    usage: () => events.push('usage'),
    routine: () => events.push('routine'),
    computer: () => events.push('computer'),
    end: () => events.push('end'),
    fail: (m: string) => events.push(`fail:${m}`),
    begun: () => events.includes('begin'),
  };
  return sink as unknown as ReplySink & { begun: () => boolean; events: string[] };
}

const fetchMock = jest.fn();

beforeEach(() => {
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockReset();
  // directReply reads the key from the runtime cache.
  void saveAiSettings({ apiKey: 'sk-test', provider: 'openai', model: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1' });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('buildSystemPrompt', () => {
  it('uses the agent role: name, title, description and skills', () => {
    const prompt = buildSystemPrompt(bot);
    expect(prompt).toContain('Chief of Staff');
    expect(prompt).toContain('your right hand');
    expect(prompt).toContain('Coordinates your day');
    expect(prompt).toContain('Inbox & ops');
  });
});

describe('toChatTurns', () => {
  it('maps user/bot text, drops cards/systems/failures and appends the new text', () => {
    const turns = toChatTurns(
      [
        msg({ role: 'system', text: 'Working…' }),
        msg({ role: 'user', text: 'Hello' }),
        msg({ role: 'bot', text: 'Hi — what needs attention?' }),
        msg({ role: 'bot', text: '', card: { kind: 'usage', percent: 10, resetAt: 1, hasReset: false } as Message['card'] }),
        msg({ role: 'user', text: 'broken', status: 'failed' }),
        msg({ role: 'user', text: 'Draft an email to Dana' }),
      ],
      'pull the invoices',
    );
    expect(turns).toEqual([
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi — what needs attention?' },
      { role: 'user', content: 'Draft an email to Dana' },
      { role: 'user', content: 'pull the invoices' },
    ]);
  });
});

describe('completeChat', () => {
  it('calls the OpenAI-compatible endpoint with Bearer auth and parses the reply', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'All set.' } }] }),
    });

    const text = await completeChat(
      { system: 'sys', turns: [{ role: 'user', content: 'hi' }] },
      {
        provider: 'openai',
        apiKey: '  sk-x \n',
        model: ' gpt-4o-mini ',
        baseUrl: ' https://api.openai.com/v1/ ',
      },
    );

    expect(text).toBe('All set.');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer sk-x');
    const body = JSON.parse(init.body);
    expect(body.messages[0]).toEqual({ role: 'system', content: 'sys' });
    expect(body.model).toBe('gpt-4o-mini');
  });

  it('uses the Anthropic Messages API shape for the anthropic provider', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ content: [{ type: 'text', text: 'Claude here.' }] }),
    });

    const text = await completeChat(
      { system: 'sys', turns: [{ role: 'user', content: 'hi' }] },
      { provider: 'anthropic', apiKey: 'sk-ant-x', model: 'claude-3-5-sonnet-latest', baseUrl: 'https://api.anthropic.com/v1' },
    );

    expect(text).toBe('Claude here.');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers['x-api-key']).toBe('sk-ant-x');
    expect(init.headers['anthropic-version']).toBe('2023-06-01');
    const body = JSON.parse(init.body);
    expect(body.system).toBe('sys');
    expect(body.model).toBe('claude-3-5-sonnet-latest');
  });

  it('throws a clear ApiError when no key is configured', async () => {
    await expect(
      completeChat({ system: 's', turns: [] }, { apiKey: '   ' }),
    ).rejects.toMatchObject({ code: 'unauthorized' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('includes provider error details for authentication failures', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: { message: 'bad key' } }) });

    await expect(
      completeChat({ system: 's', turns: [] }, { provider: 'openai', apiKey: 'sk-wrong', model: 'gpt-4o', baseUrl: 'https://api.openai.com/v1' }),
    ).rejects.toMatchObject({
      code: 'unauthorized',
      userMessage: expect.stringContaining('Settings → API mode'),
    });
    await expect(
      completeChat(
        { system: 's', turns: [] },
        { provider: 'openai', apiKey: 'sk-wrong', model: 'gpt-4o', baseUrl: 'https://api.openai.com/v1' },
      ),
    ).rejects.toMatchObject({ userMessage: expect.stringContaining('bad key') });
  });

  it('includes provider error details for rate limits', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 429, json: async () => ({ error: { message: 'quota exceeded' } }) });

    await expect(
      completeChat(
        { system: 's', turns: [] },
        { provider: 'openai', apiKey: 'sk-x', model: 'gpt-4o', baseUrl: 'https://api.openai.com/v1' },
      ),
    ).rejects.toMatchObject({ code: 'rate_limited', userMessage: expect.stringContaining('quota exceeded') });
  });

  it('maps network failure to a reachability message', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    await expect(
      completeChat({ system: 's', turns: [] }, { provider: 'gemini', apiKey: 'AIza', model: 'gemini-2.5-flash', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' }),
    ).rejects.toMatchObject({
      code: 'network',
      userMessage: expect.stringContaining("Couldn't reach Google Gemini: Network request failed"),
    });
  });

  it('testProviderConnection reports latency on success', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'OK' } }] }),
    });
    const result = await testProviderConnection({ provider: 'openai', apiKey: 'sk-x', model: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1' });
    expect(result.model).toBe('gpt-4o-mini');
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).max_tokens).toBe(256);
  });
});

describe('directReply', () => {
  it('drives the sink: begin → delta → end', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'Here is your answer.' } }] }),
    });
    const sink = makeSink();

    await directReply({
      bot,
      messages: [msg({ role: 'user', text: 'Hello' })],
      text: 'Hello',
      sink,
    });

    expect(sink.events[0]).toBe('begin');
    expect(sink.events).toContain('delta:Here is your answer.');
    expect(sink.events[sink.events.length - 1]).toBe('end');
  });

  it('fails the sink and rethrows when the provider rejects the key', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
    const sink = makeSink();

    await expect(
      directReply({
        bot,
        messages: [],
        text: 'hi',
        sink,
      }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(sink.events[0]).toBe('begin');
    expect(sink.events.some((e) => e.startsWith('fail:'))).toBe(true);
    expect(sink.events).not.toContain('end');
  });

  it('fails the sink before begin when no key is set (chat shows a banner)', async () => {
    void saveAiSettings({ apiKey: '' });
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) });
    const sink = makeSink();

    await expect(
      directReply({ bot, messages: [], text: 'hi', sink }),
    ).rejects.toMatchObject({ code: 'unauthorized' });

    expect(sink.events[0]).toMatch(/^fail:/);
    expect(sink.begun()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
