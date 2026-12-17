/**
 * Environment configuration: literal EXPO_PUBLIC_ reads, defaults, integrity.
 *
 * `process.env` is mutated per-test — env.ts reads it at module load, so the
 * module registry is reset and re-required each time.
 */

describe('env config', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
    jest.resetModules();
  });

  const loadEnvModule = () => {
    jest.resetModules();
     
    return require('../../config/env') as typeof import('../../config/env');
  };

  it('defaults to mock mode with no backend configured', () => {
    delete process.env.EXPO_PUBLIC_MOCK_MODE;
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    const { env } = loadEnvModule();
    expect(env.mockMode).toBe(true);
    expect(env.apiBaseUrl).toBe('');
    expect(env.timeoutSec).toBe(30);
  });

  it('parses explicit values and strips trailing slashes', () => {
    process.env.EXPO_PUBLIC_MOCK_MODE = 'false';
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.botbot.example/v1///';
    process.env.EXPO_PUBLIC_API_TIMEOUT = '45';
    const { env } = loadEnvModule();
    expect(env.mockMode).toBe(false);
    expect(env.apiBaseUrl).toBe('https://api.botbot.example/v1');
    expect(env.timeoutSec).toBe(45);
  });

  it('requires a base URL when mock mode is off', () => {
    process.env.EXPO_PUBLIC_MOCK_MODE = 'false';
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    const { assertEnvIntegrity } = loadEnvModule();
    expect(assertEnvIntegrity().join(' ')).toContain('EXPO_PUBLIC_API_BASE_URL');
  });

  it('rejects non-http base URLs', () => {
    process.env.EXPO_PUBLIC_MOCK_MODE = 'false';
    process.env.EXPO_PUBLIC_API_BASE_URL = 'ftp://nope';
    const { assertEnvIntegrity } = loadEnvModule();
    expect(assertEnvIntegrity().join(' ')).toContain('http(s)://');
  });

  it('has no integrity problems in default mock mode', () => {
    delete process.env.EXPO_PUBLIC_MOCK_MODE;
    const { assertEnvIntegrity } = loadEnvModule();
    expect(assertEnvIntegrity()).toEqual([]);
  });
});
