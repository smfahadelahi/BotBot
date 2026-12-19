/**
 * Direct chat with an AI provider from the app — no BotBot server in the
 * middle. Used when Settings → API mode is Live with a provider + key.
 *
 * Wire formats:
 *  - openai / gemini / anthropic? no → OpenAI-compatible `/chat/completions`
 *    (OpenAI, Google's OpenAI-compatible Gemini endpoint, OpenRouter, any
 *    custom endpoint)
 *  - anthropic → native `/v1/messages`
 *
 * Replies are non-streaming (the typing indicator covers the wait); the
 * full answer is emitted as one `delta` through the existing ReplySink so
 * the chat UI, persistence and previews behave exactly like demo/server
 * replies.
 */

import { ApiError, type ApiErrorCode } from '@/api/errors';
import type { ReplySink } from '@/api/types';
import type { Bot, Message } from '@/types/models';

import { getAiSettings, PROVIDERS, type AiSettings } from './aiSettings';

const REQUEST_TIMEOUT_MS = 60_000;
const HISTORY_LIMIT = 16;

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** System prompt built from the Bot's role (name/title/description/skills). */
export function buildSystemPrompt(bot: Bot): string {
  return [
    `You are ${bot.name}${bot.title ? `, ${bot.title.toLowerCase()}` : ''} — a teammate in the BotBot messaging app.`,
    bot.description,
    `Your skills: ${bot.skills.join(', ')}.`,
    'Reply as this teammate in plain text (no markdown tables). Be concise and concrete; ask a question only when you truly need the user’s decision.',
  ].join(' ');
}

/** Map store messages → provider turns (recent, text-only, no failures). */
export function toChatTurns(messages: Message[], text: string): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const m of messages) {
    if (m.status === 'failed' || m.streaming) continue;
    if (m.role === 'user' && m.text.trim()) turns.push({ role: 'user', content: m.text.trim() });
    else if (m.role === 'bot' && !m.card && m.text.trim()) turns.push({ role: 'assistant', content: m.text.trim() });
  }
  const recent = turns.slice(-HISTORY_LIMIT);
  // The in-flight message may already be the last store entry — avoid
  // sending it twice.
  const trimmed = text.trim();
  const last = recent[recent.length - 1];
  if (last && last.role === 'user' && last.content === trimmed) recent.pop();
  recent.push({ role: 'user', content: trimmed });
  return recent;
}

/** ApiError whose banner copy is the specific message (not the code default). */
function userError(code: ApiErrorCode, text: string): ApiError {
  return new ApiError(code, text, 0, undefined, text);
}

function providerError(provider: string, status: number, detail: string): ApiError {
  const short = detail.slice(0, 180);
  const detailSuffix = short ? ` Provider detail: ${short}` : '';
  if (status === 401 || status === 403) {
    return userError(
      'unauthorized',
      `${provider} rejected the API key — update it in Settings → API mode.${detailSuffix}`,
    );
  }
  if (status === 429) {
    return userError(
      'rate_limited',
      `${provider} rate-limited the request — wait a moment and try again.${detailSuffix}`,
    );
  }
  if (status >= 500) {
    return userError('server', `${provider} is having issues right now — try again shortly.${detailSuffix}`);
  }
  return userError('bad_request', short ? `${provider}: ${short}` : `${provider} rejected the request.`);
}

interface WireRequest {
  url: string;
  headers: Record<string, string>;
  body: unknown;
  parse(json: unknown): string;
}

function buildWire(cfg: AiSettings, system: string, turns: ChatTurn[], maxTokens: number): WireRequest {
  const base = cfg.baseUrl.trim().replace(/\/+$/, '');
  const apiKey = cfg.apiKey.trim();
  const model = cfg.model.trim();
  const preset = PROVIDERS[cfg.provider];
  const label = preset.label;

  if (cfg.provider === 'anthropic') {
    return {
      url: `${base}/messages`,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: { model, max_tokens: maxTokens, system, messages: turns },
      parse(json) {
        const content = (json as { content?: { type: string; text?: string }[] }).content;
        const text = content?.find((c) => c.type === 'text')?.text;
        if (!text) throw new ApiError('server', `${label} returned an empty response.`);
        return text;
      },
    };
  }

  // OpenAI-compatible (OpenAI, Gemini-via-OpenAI-endpoint, OpenRouter, custom)
  return {
    url: `${base}/chat/completions`,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: {
      model,
      max_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, ...turns],
    },
    parse(json) {
      const text = (json as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content;
      if (!text) throw new ApiError('server', `${label} returned an empty response.`);
      return text;
    },
  };
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as { error?: { message?: string }; message?: string };
    return json.error?.message ?? json.message ?? '';
  } catch {
    return '';
  }
}

/** One-shot completion against the configured provider. Throws ApiError. */
export async function completeChat(
  input: { system: string; turns: ChatTurn[]; maxTokens?: number; signal?: AbortSignal },
  cfgOverride?: Partial<AiSettings>,
): Promise<string> {
  const current = getAiSettings();
  const cfg: AiSettings = {
    ...current,
    ...cfgOverride,
    apiKey: (cfgOverride?.apiKey ?? current.apiKey).trim(),
    model: (cfgOverride?.model ?? current.model).trim(),
    baseUrl: (cfgOverride?.baseUrl ?? current.baseUrl).trim(),
  };
  const preset = PROVIDERS[cfg.provider];
  if (!cfg.apiKey.trim()) {
    throw new ApiError('unauthorized', 'No API key set — add one in Settings → API mode.');
  }

  const wire = buildWire(cfg, input.system, input.turns, input.maxTokens ?? 1024);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  input.signal?.addEventListener('abort', () => controller.abort(), { once: true });

  let res: Response;
  try {
    res = await fetch(wire.url, {
      method: 'POST',
      headers: wire.headers,
      body: JSON.stringify(wire.body),
      signal: controller.signal,
    });
  } catch (err) {
    if (controller.signal.aborted) {
      throw userError('timeout', 'The provider timed out after 60 seconds — try again.');
    }
    const detail = err instanceof Error ? err.message : String(err);
    throw userError('network', `Couldn't reach ${preset.label}: ${detail}`);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw providerError(preset.label, res.status, await readErrorMessage(res));
  }
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw userError('server', `${preset.label} returned an unreadable response.`);
  }
  return wire.parse(json);
}

/**
 * Stream a bot reply for the current conversation through the configured
 * provider, writing into the same ReplySink the demo/server flows use.
 * Throws ApiError (already surfaced via sink.fail) so the chat screen can
 * also raise a banner — replies never fail silently.
 */
export async function directReply(opts: {
  bot: Bot;
  messages: Message[];
  text: string;
  sink: ReplySink;
  signal?: AbortSignal;
}): Promise<void> {
  const { bot, messages, text, sink } = opts;
  const cfg = getAiSettings();
  if (!cfg.apiKey.trim()) {
    const err = userError('unauthorized', 'No API key set — add one in Settings → API mode.');
    sink.fail(err.userMessage);
    throw err;
  }

  sink.begin();
  try {
    const answer = await completeChat(
      { system: buildSystemPrompt(bot), turns: toChatTurns(messages, text), signal: opts.signal },
      {},
    );
    sink.delta(answer);
    sink.end();
  } catch (err) {
    const apiErr = err instanceof ApiError ? err : userError('unknown', 'The provider failed — try again.');
    sink.fail(apiErr.userMessage);
    throw apiErr;
  }
}

/** Verify the current form's credentials with a minimal completion. */
export async function testProviderConnection(cfgOverride: Partial<AiSettings>): Promise<{ latencyMs: number; model: string }> {
  const started = Date.now();
  const current = getAiSettings();
  const cfg: AiSettings = {
    ...current,
    ...cfgOverride,
    apiKey: (cfgOverride.apiKey ?? current.apiKey).trim(),
    model: (cfgOverride.model ?? current.model).trim(),
    baseUrl: (cfgOverride.baseUrl ?? current.baseUrl).trim(),
  };
  await completeChat(
    {
      system: 'You are a connectivity check. Reply with the single word: OK',
      turns: [{ role: 'user', content: 'ping' }],
      maxTokens: 256,
    },
    cfg,
  );
  return { latencyMs: Date.now() - started, model: cfg.model };
}
