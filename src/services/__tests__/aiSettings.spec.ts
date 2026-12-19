/**
 * Runtime AI settings: backend resolution (demo/direct/server/unconfigured)
 * and persistence split (prefs → AsyncStorage, key → SecureStore).
 *
 * env is reloaded per case via jest.resetModules because the default mode
 * derives from EXPO_PUBLIC_MOCK_MODE at module load.
 */

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const ORIGINAL_ENV = { ...process.env };

type AiModule = typeof import('../aiSettings');
type AsyncMock = { getItem: jest.Mock; setItem: jest.Mock; removeItem: jest.Mock };
type SecureMock = { getItemAsync: jest.Mock; setItemAsync: jest.Mock; deleteItemAsync: jest.Mock };

/** Mock instances live in the module registry — resetModules() creates new ones. */
function currentMocks(): { async: AsyncMock; secure: SecureMock } {
  const asyncMod = require('@react-native-async-storage/async-storage') as { default: AsyncMock };
  const secureMod = require('expo-secure-store') as SecureMock;
  return { async: asyncMod.default, secure: secureMod };
}

function load(envPatch: Record<string, string | undefined> = {}): AiModule {
  jest.resetModules();
  process.env = { ...ORIGINAL_ENV };
  delete process.env.EXPO_PUBLIC_MOCK_MODE;
  delete process.env.EXPO_PUBLIC_API_BASE_URL;
  for (const [k, v] of Object.entries(envPatch)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  const ai = require('../aiSettings') as AiModule;
  const mocks = currentMocks();
  mocks.async.getItem.mockResolvedValue(null);
  mocks.secure.getItemAsync.mockResolvedValue(null);
  mocks.async.setItem.mockClear();
  mocks.secure.setItemAsync.mockClear();
  return ai;
}

describe('resolveBackend', () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    jest.resetModules();
    jest.restoreAllMocks();
  });

  it('defaults to demo when EXPO_PUBLIC_MOCK_MODE is true/unset', () => {
    const ai = load();
    expect(ai.getAiSettings().mode).toBe('demo');
    expect(ai.resolveBackend()).toBe('demo');
    expect(ai.backendLabel()).toBe('Demo');
  });

  it('defaults to live (and server) when built for live mode with a base URL', () => {
    const ai = load({ EXPO_PUBLIC_MOCK_MODE: 'false', EXPO_PUBLIC_API_BASE_URL: 'https://api.test' });
    expect(ai.getAiSettings().mode).toBe('live');
    expect(ai.resolveBackend()).toBe('server');
    expect(ai.backendLabel()).toBe('Live · Server');
  });

  it('uses a UI-configured key as direct backend (UI wins over env)', () => {
    const ai = load({ EXPO_PUBLIC_MOCK_MODE: 'true' });
    void ai.saveAiSettings({ mode: 'live', apiKey: 'sk-test' });
    expect(ai.resolveBackend()).toBe('direct');
    expect(ai.backendLabel()).toBe('Live · OpenAI');
  });

  it('reports unconfigured when live with no key and no server URL', () => {
    const ai = load();
    void ai.saveAiSettings({ mode: 'live' });
    expect(ai.resolveBackend()).toBe('unconfigured');
    expect(ai.backendLabel()).toBe('Live · Not set');
  });

  it('prefers the key over an env server URL', () => {
    const ai = load({ EXPO_PUBLIC_MOCK_MODE: 'false', EXPO_PUBLIC_API_BASE_URL: 'https://api.test' });
    void ai.saveAiSettings({ apiKey: 'sk-x' });
    expect(ai.resolveBackend()).toBe('direct');
  });
});

describe('persistence', () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    jest.resetModules();
    jest.restoreAllMocks();
  });

  it('stores prefs in AsyncStorage and the key in SecureStore', async () => {
    const ai = load();
    const mocks = currentMocks();
    await ai.saveAiSettings({ mode: 'live', provider: 'anthropic', model: 'claude-3-5-sonnet-latest', baseUrl: 'https://api.anthropic.com/v1', apiKey: '  sk-ant-test \n' });

    expect(mocks.async.setItem).toHaveBeenCalledWith(
      'botbot:ai:v1',
      JSON.stringify({
        mode: 'live',
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-latest',
        baseUrl: 'https://api.anthropic.com/v1',
      }),
    );
    expect(mocks.secure.setItemAsync).toHaveBeenCalledWith('botbot:ai:key:v1', 'sk-ant-test');
    expect(ai.getAiSettings().apiKey).toBe('sk-ant-test');
    // The key must NOT be part of the prefs blob.
    const prefsBlob = mocks.async.setItem.mock.calls[0][1] as string;
    expect(prefsBlob).not.toContain('sk-ant-test');
  });

  it('hydrates mode/provider/model/baseUrl + key back into the cache', async () => {
    const ai = load();
    const mocks = currentMocks();
    mocks.async.getItem.mockImplementation(async (k: string) =>
      k === 'botbot:ai:v1'
        ? JSON.stringify({ mode: 'live', provider: 'gemini', model: 'gemini-2.5-pro', baseUrl: 'https://example.invalid' })
        : null,
    );
    mocks.secure.getItemAsync.mockResolvedValue('AIza-test');
    await ai.loadAiSettings();

    expect(ai.getAiSettings()).toMatchObject({
      mode: 'live',
      provider: 'gemini',
      model: 'gemini-2.5-pro',
      baseUrl: 'https://example.invalid',
      apiKey: 'AIza-test',
    });
    expect(ai.resolveBackend()).toBe('direct');
  });

  it('clears the stored key when the user empties the field', async () => {
    const ai = load();
    const mocks = currentMocks();
    await ai.saveAiSettings({ apiKey: '' });
    expect(mocks.secure.deleteItemAsync).toHaveBeenCalledWith('botbot:ai:key:v1');
  });

  it('propagates secure-storage failures when saving the key', async () => {
    const ai = load();
    const mocks = currentMocks();
    mocks.secure.setItemAsync.mockRejectedValue(new Error('secure storage unavailable'));

    await expect(ai.saveAiSettings({ apiKey: 'sk-test' })).rejects.toThrow('secure storage unavailable');
  });

  it('provider presets expose models and endpoints for all four providers', () => {
    const ai = load();
    for (const id of ai.PROVIDER_LIST) {
      const preset = ai.PROVIDERS[id];
      expect(preset.label.length).toBeGreaterThan(0);
      expect(preset.models.length).toBeGreaterThan(0);
      expect(preset.baseUrl.startsWith('https://')).toBe(true);
    }
    expect(ai.PROVIDERS.openai.models).toContain('gpt-4o-mini');
    expect(ai.PROVIDERS.gemini.models).toContain('gemini-2.5-flash');
    expect(ai.PROVIDERS.anthropic.models).toEqual([
      'claude-sonnet-4-0',
      'claude-3-5-haiku-20241022',
      'claude-opus-4-0',
    ]);
    expect(ai.PROVIDERS.openrouter.baseUrl).toContain('openrouter');
  });
});
