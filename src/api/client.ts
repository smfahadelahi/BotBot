/**
 * Thin HTTP client used by the real (non-mock) backend integration.
 * - bearer auth + JSON by default
 * - per-request timeout via AbortController
 * - exponential-backoff retry (idempotent requests / 429 / 5xx only)
 * - centralized error parsing into `ApiError`
 */

import { env } from '@/config/env';
import { getStore, hasStore } from '@/store/bridge';

import { ApiError, toApiError } from './errors';

export type QueryParams = Record<string, string | number | boolean | undefined>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  query?: QueryParams;
  timeoutMs?: number;
  /** Max additional attempts after the first try (default: 2 for GET, 0 otherwise). */
  retries?: number;
  signal?: AbortSignal;
}

const DEFAULT_TIMEOUT_MS = () => env.timeoutSec * 1000;

/**
 * Authorization header for outgoing requests: the live session token (set
 * after verifyCode) wins; the static EXPO_PUBLIC_API_KEY is the fallback
 * (bootstrap calls, or when no session exists yet).
 */
export function authHeader(): Record<string, string> {
  let value = env.apiKey;
  try {
    if (hasStore()) {
      const token = getStore().getState().session.token;
      if (token) value = token;
    }
  } catch {
    // Bridge not registered yet (very early boot) — fall back to the env key.
  }
  return value ? { Authorization: `Bearer ${value}` } : {};
}

function buildUrl(path: string, query?: QueryParams): string {
  const base = env.apiBaseUrl.replace(/\/+$/, '');
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const parts: string[] = [];
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined) continue;
    parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  }
  return parts.length > 0 ? `${url}?${parts.join('&')}` : url;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function backoffDelay(attempt: number): number {
  // 300ms, 600ms, 1200ms… + up to 200ms jitter
  return 300 * 2 ** attempt + Math.floor(Math.random() * 200);
}

async function parseErrorBody(res: Response): Promise<{ message: string; requestId?: string }> {
  const requestId = res.headers.get('x-request-id') ?? undefined;
  try {
    const text = await res.text();
    try {
      const json = JSON.parse(text) as { message?: string; error?: string; detail?: string };
      return { message: json.message ?? json.error ?? json.detail ?? text.slice(0, 300), requestId };
    } catch {
      return { message: text.slice(0, 300) || res.statusText, requestId };
    }
  } catch {
    return { message: res.statusText || 'Request failed', requestId };
  }
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const isIdempotent = method === 'GET';
  const maxRetries = options.retries ?? (isIdempotent ? 2 : 0);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS();

  let lastError: ApiError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), timeoutMs);
    const onExternalAbort = () => controller.abort(options.signal?.reason);
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...authHeader(),
        ...options.headers,
      };

      const res = await fetch(buildUrl(path, options.query), {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      if (!res.ok) {
        const { message, requestId } = await parseErrorBody(res);
        const err = ApiError.fromStatus(res.status, message, requestId);
        // Retry only transient classes.
        const transient = res.status === 429 || res.status >= 500;
        if (transient && attempt < maxRetries) {
          lastError = err;
          await sleep(backoffDelay(attempt));
          continue;
        }
        throw err;
      }

      if (res.status === 204) return undefined as T;
      const text = await res.text();
      if (!text) return undefined as T;
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new ApiError('server', 'Malformed response from server', res.status);
      }
    } catch (err) {
      const apiErr = toApiError(err);
      // Offline / aborts are not retryable here.
      if (apiErr.code === 'timeout' || apiErr.code === 'network') {
        if (attempt < maxRetries && !options.signal?.aborted) {
          lastError = apiErr;
          await sleep(backoffDelay(attempt));
          continue;
        }
        if (apiErr.code === 'timeout') {
          throw new ApiError('timeout', 'Request timed out');
        }
        throw new ApiError('network', apiErr.message);
      }
      throw apiErr;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  throw lastError ?? new ApiError('unknown', 'Request failed');
}

/**
 * Consumes a `text/event-stream` response, invoking `onEvent` per frame.
 * Used for real streamed bot replies.
 */
export async function streamRequest(
  path: string,
  options: RequestOptions,
  onEvent: (event: { event: string; data: string }) => void,
): Promise<void> {
  const method = options.method ?? 'POST';
  const timeoutMs = options.timeoutMs ?? Math.max(DEFAULT_TIMEOUT_MS(), 120_000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), timeoutMs);
  options.signal?.addEventListener('abort', () => controller.abort(), { once: true });

  try {
    const res = await fetch(buildUrl(path, options.query), {
      method,
      headers: {
        Accept: 'text/event-stream',
        'Content-Type': 'application/json',
        ...authHeader(),
        ...options.headers,
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      const { message, requestId } = await parseErrorBody(res);
      throw ApiError.fromStatus(res.status, message, requestId);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';
      for (const frame of frames) {
        let event = 'message';
        const dataLines: string[] = [];
        for (const line of frame.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
        }
        if (dataLines.length > 0) onEvent({ event, data: dataLines.join('\n') });
      }
    }
  } catch (err) {
    throw toApiError(err);
  } finally {
    clearTimeout(timer);
  }
}
