/** Normalized API errors — every failure surfaces as an `ApiError`. */

export type ApiErrorCode =
  | 'network'
  | 'timeout'
  | 'offline'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'rate_limited'
  | 'server'
  | 'bad_request'
  | 'unknown';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly requestId?: string;
  /** Explicit user-facing copy — wins over the per-code default below. */
  readonly explicitUserMessage?: string;

  constructor(code: ApiErrorCode, message: string, status = 0, requestId?: string, userMessage?: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.requestId = requestId;
    this.explicitUserMessage = userMessage;
  }

  /** Short, user-presentable copy for banners and toasts. */
  get userMessage(): string {
    if (this.explicitUserMessage) return this.explicitUserMessage;
    switch (this.code) {
      case 'offline':
        return "You're offline. Messages will send when you reconnect.";
      case 'timeout':
        return 'The request timed out. Please try again.';
      case 'network':
        return "Couldn't reach BotBot. Check your connection and retry.";
      case 'unauthorized':
        return 'Your session expired. Please sign in again.';
      case 'rate_limited':
        return 'Too many requests. Wait a moment and try again.';
      case 'server':
        return 'BotBot had a problem on its end. Please retry.';
      case 'not_found':
        return 'That no longer exists.';
      case 'forbidden':
        return "You don't have access to that.";
      case 'bad_request':
        return 'That request could not be processed.';
      default:
        return 'Something went wrong. Please try again.';
    }
  }

  static fromStatus(status: number, message: string, requestId?: string): ApiError {
    if (status === 401) return new ApiError('unauthorized', message, status, requestId);
    if (status === 403) return new ApiError('forbidden', message, status, requestId);
    if (status === 404) return new ApiError('not_found', message, status, requestId);
    if (status === 429) return new ApiError('rate_limited', message, status, requestId);
    if (status >= 500) return new ApiError('server', message, status, requestId);
    if (status >= 400) return new ApiError('bad_request', message, status, requestId);
    return new ApiError('unknown', message, status, requestId);
  }
}

export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof Error) {
    if (err.name === 'AbortError' || err.name === 'TimeoutError') {
      return new ApiError('timeout', err.message);
    }
    return new ApiError('network', err.message);
  }
  return new ApiError('unknown', String(err));
}
