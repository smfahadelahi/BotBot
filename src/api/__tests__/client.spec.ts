/**
 * HTTP client: timeouts, retries with backoff, error parsing, SSE streaming.
 *
 * The client reads env at module load, so each test resets the module
 * registry and points EXPO_PUBLIC_API_BASE_URL at a fake host.
 */


function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    statusText: '',
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

const ORIGINAL_ENV = { ...process.env };

function loadClient(): typeof import('../client') {
  jest.resetModules();
  process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.test';
  process.env.EXPO_PUBLIC_API_KEY = 'test-key';
  process.env.EXPO_PUBLIC_API_TIMEOUT = '1';
   
  return require('../client') as typeof import('../client');
}

describe('request()', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    jest.restoreAllMocks();
    jest.resetModules();
  });

  it('parses successful JSON and sets auth headers', async () => {
    const { request } = loadClient();
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));
    const data = await request<{ ok: boolean }>('/v1/ping');
    expect(data).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/v1/ping');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-key');
    expect(init.method).toBe('GET');
  });

  it('maps 401 to unauthorized ApiError with server message', async () => {
    const { request } = loadClient();
    fetchMock.mockResolvedValue(jsonResponse({ message: 'Session expired' }, 401));
    await expect(request('/v1/x')).rejects.toMatchObject({
      code: 'unauthorized',
      status: 401,
      message: 'Session expired',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1); // never retry auth failures
  });

  it('retries transient 5xx GETs then succeeds', async () => {
    const { request } = loadClient();
    fetchMock
      .mockResolvedValueOnce(jsonResponse({}, 500))
      .mockResolvedValueOnce(jsonResponse({}, 503))
      .mockResolvedValueOnce(jsonResponse({ done: 1 }));
    const data = await request<{ done: number }>('/v1/flaky', { retries: 2 });
    expect(data).toEqual({ done: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not retry POST by default (non-idempotent)', async () => {
    const { request } = loadClient();
    fetchMock.mockResolvedValue(jsonResponse({}, 500));
    await expect(request('/v1/write', { method: 'POST' })).rejects.toMatchObject({ code: 'server' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up after the retry budget and reports server error', async () => {
    const { request } = loadClient();
    fetchMock.mockResolvedValue(jsonResponse({}, 500));
    await expect(request('/v1/down', { retries: 2 })).rejects.toMatchObject({ code: 'server' });
    expect(fetchMock).toHaveBeenCalledTimes(3); // initial + 2 retries
  });

  it('maps network failure to network ApiError without retrying forever', async () => {
    const { request } = loadClient();
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(request('/v1/x', { retries: 0 })).rejects.toMatchObject({ code: 'network' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('aborts slow requests after the timeout', async () => {
    const { request } = loadClient();
    fetchMock.mockImplementation(
      (_url: string, init?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Timeout', 'TimeoutError')),
          );
        }),
    );
    await expect(request('/v1/slow', { retries: 0, timeoutMs: 40 })).rejects.toMatchObject({ code: 'timeout' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  }, 5000);

  it('prefers the live session token over the static env key', async () => {
    const { request } = loadClient();
    // Register a store bridge whose session carries a token — same module
    // registry as the freshly-loaded client above.
    const bridge = require('@/store/bridge') as typeof import('@/store/bridge');
    const stateModule = require('@/store/state') as typeof import('@/store/state');
    let st = stateModule.initialState();
    st = stateModule.reducer(st, {
      type: 'SESSION',
      patch: { signedIn: true, token: 'session-token-abc' },
    });
    bridge.registerStore({ getState: () => st, dispatch: (a) => { st = stateModule.reducer(st, a); } });

    try {
      fetchMock.mockResolvedValue(jsonResponse({ ok: true }));
      await request('/v1/ping');
      const [, init] = fetchMock.mock.calls[0];
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer session-token-abc');
    } finally {
      bridge.unregisterStore();
    }
  });

  it('falls back to the env API key when no session exists', async () => {
    const { request } = loadClient();
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));
    await request('/v1/ping');
    const [, init] = fetchMock.mock.calls[0];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-key');
  });

  it('backoffDelay grows exponentially with jitter', () => {
    const { backoffDelay } = loadClient();
    const d0 = backoffDelay(0);
    const d2 = backoffDelay(2);
    expect(d0).toBeGreaterThanOrEqual(300);
    expect(d0).toBeLessThan(500);
    expect(d2).toBeGreaterThanOrEqual(1200);
    expect(d2).toBeLessThan(1400);
  });
});

describe('streamRequest()', () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    jest.resetModules();
  });

  it('parses SSE frames and yields event + raw data', async () => {
    const { streamRequest } = loadClient();
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('event: delta\ndata: {"delta":"Hel"}\n\n'));
        controller.enqueue(encoder.encode('event: done\ndata: {}\n\n'));
        controller.close();
      },
    });
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      body: stream,
    }) as unknown as typeof fetch;

    const events: { event: string; data: string }[] = [];
    await streamRequest('/v1/chat', { method: 'POST' }, (e) => events.push(e));

    expect(events).toEqual([
      { event: 'delta', data: '{"delta":"Hel"}' },
      { event: 'done', data: '{}' },
    ]);
  });

  it('throws ApiError on non-OK stream responses', async () => {
    const { streamRequest } = loadClient();
    globalThis.fetch = jest.fn().mockResolvedValue(jsonResponse({ message: 'overloaded' }, 503)) as unknown as typeof fetch;
    await expect(streamRequest('/v1/chat', { method: 'POST' }, () => {})).rejects.toMatchObject({
      code: 'server',
    });
  });
});
