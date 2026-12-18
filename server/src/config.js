/**
 * Server configuration — everything comes from the environment.
 * See `.env.example` for documentation of each variable.
 */

function str(value, fallback) {
  return value === undefined || value === '' ? fallback : value;
}

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return value === 'true' || value === '1' || value === 'yes';
}

export function loadConfig(env = process.env) {
  const provider = str(env.LLM_PROVIDER, 'mock').toLowerCase();
  return {
    port: Number.parseInt(str(env.PORT, '3000'), 10),
    /**
     * JSON file for persistence.
     * undefined → './data.json'; empty string → in-memory only (tests).
     */
    dataFile: env.DATA_FILE === undefined ? './data.json' : env.DATA_FILE,
    /**
     * Optional static API key. When set, every request must present it
     * (or a valid session token) as `Authorization: Bearer …`.
     * When empty, the server runs open (local development).
     */
    apiKey: str(env.API_KEY, ''),
    /** 'open' accepts any 6-digit code; 'code' requires AUTH_CODE. */
    authMode: str(env.AUTH_MODE, 'open') === 'code' ? 'code' : 'open',
    authCode: str(env.AUTH_CODE, '000000'),
    llm: {
      provider: ['mock', 'openai', 'anthropic', 'xai'].includes(provider) ? provider : 'mock',
      apiKey: str(env.LLM_API_KEY, ''),
      model: str(env.LLM_MODEL, ''),
      baseUrl: str(env.LLM_BASE_URL, ''),
    },
    /** Multiplier for scripted reply delays (tests set 0 for speed). */
    replySpeed: Number.parseFloat(str(env.REPLY_SPEED, '1')),
    /** Where /auth/browser redirects back to (custom scheme). */
    authRedirectScheme: str(env.AUTH_REDIRECT_SCHEME, 'botbot://auth'),
  };
}
