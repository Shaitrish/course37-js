/**
 * One error type for everything the SDK throws.
 *
 * The /v1 API answers errors in a few shapes ({ error: "snake_code" }, zod
 * validation bodies, Nest's defaults, plain 500s, and HTML from a proxy when the
 * server is down); normalizeError() turns each into a stable `code`.
 */

/** Known codes. Any other string the API sends is passed through as-is. */
export type Course37ErrorCode =
  // client side
  | 'network_error'
  | 'timeout'
  | 'aborted'
  | 'invalid_response'
  | 'not_signed_in'
  | 'secret_key_in_browser'
  | 'invalid_api_key'
  // key guard
  | 'missing_api_key'
  | 'organization_inactive'
  | 'api_disabled'
  | 'origin_not_allowed'
  | 'headless_mode_required'
  | 'insufficient_scope'
  | 'rate_limited'
  // student auth
  | 'missing_student_token'
  | 'invalid_student_token'
  | 'session_ended'
  | 'not_a_student'
  | 'not_in_organization'
  | 'invalid_identifier'
  | 'registrations_closed'
  | 'otp_not_sent'
  | 'otp_expired'
  | 'invalid_otp'
  | 'invalid_credentials'
  | 'device_limit_reached'
  | 'reset_failed'
  | 'invalid_refresh_token'
  | 'refresh_token_used'
  | 'refresh_token_reused'
  | 'refresh_token_expired'
  // learning
  | 'not_enrolled'
  | 'lesson_locked'
  | 'use_curriculum'
  | 'validation_failed'
  // by HTTP status
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'service_unavailable'
  | 'internal_error'
  | (string & {});

export interface RateLimitInfo {
  limit: number | null;
  remaining: number | null;
  /** Unix seconds when the window resets. */
  reset: number | null;
}

export class Course37Error extends Error {
  readonly name = 'Course37Error';
  /** HTTP status (0 when the request never got an answer). */
  readonly status: number;
  readonly code: Course37ErrorCode;
  /** Validation issues and the like. */
  readonly details?: unknown;
  /** Extra fields the API sent (e.g. maxDevices, lesson). */
  readonly extras: Record<string, unknown>;
  /** Seconds to wait before retrying (429), when the API said so. */
  readonly retryAfter: number | null;
  readonly rateLimit: RateLimitInfo | null;
  /** The raw error body, for debugging. */
  readonly raw?: unknown;

  constructor(init: {
    status: number;
    code: Course37ErrorCode;
    message: string;
    details?: unknown;
    extras?: Record<string, unknown>;
    retryAfter?: number | null;
    rateLimit?: RateLimitInfo | null;
    raw?: unknown;
    cause?: unknown;
  }) {
    super(init.message);
    this.status = init.status;
    this.code = init.code;
    this.details = init.details;
    this.extras = init.extras ?? {};
    this.retryAfter = init.retryAfter ?? null;
    this.rateLimit = init.rateLimit ?? null;
    this.raw = init.raw;
    if (init.cause !== undefined) (this as { cause?: unknown }).cause = init.cause;
  }
}

export function isCourse37Error(error: unknown): error is Course37Error {
  return error instanceof Course37Error;
}

const SNAKE_CODE = /^[a-z][a-z0-9_]*$/;

export function codeForStatus(status: number): Course37ErrorCode {
  if (status === 400) return 'bad_request';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 409) return 'conflict';
  if (status === 429) return 'rate_limited';
  if (status === 503) return 'service_unavailable';
  if (status >= 500) return 'internal_error';
  return 'bad_request';
}

/** Retry-After as seconds (it may be seconds or an HTTP date). */
export function parseRetryAfter(value: string | null | undefined, now = Date.now()): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds);
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, Math.ceil((at - now) / 1000));
}

function readRateLimit(headers: Headers | null): RateLimitInfo | null {
  if (!headers) return null;
  const num = (name: string) => {
    const v = headers.get(name);
    return v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v);
  };
  const info = { limit: num('x-ratelimit-limit'), remaining: num('x-ratelimit-remaining'), reset: num('x-ratelimit-reset') };
  return info.limit === null && info.remaining === null && info.reset === null ? null : info;
}

/** Build a Course37Error from an HTTP error response body (already parsed if JSON). */
export function normalizeError(status: number, body: unknown, headers: Headers | null = null): Course37Error {
  const retryAfter = parseRetryAfter(headers?.get('retry-after'));
  const rateLimit = readRateLimit(headers);

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return new Course37Error({
      status,
      code: codeForStatus(status),
      message: typeof body === 'string' && body && !/^\s*</.test(body) ? body.slice(0, 300) : `Request failed (${status})`,
      retryAfter,
      rateLimit,
      raw: body,
    });
  }

  const b = body as Record<string, unknown>;
  const rawMessage = b.message;
  const message = Array.isArray(rawMessage)
    ? rawMessage.join('; ')
    : typeof rawMessage === 'string' && rawMessage
      ? rawMessage
      : `Request failed (${status})`;
  const { statusCode: _s, error: _e, message: _m, errors: _errs, errorCode: _ec, ...rest } = b;

  // nestjs-zod: { message: "Validation failed", errors: ZodIssue[] }
  if (rawMessage === 'Validation failed' && Array.isArray(b.errors)) {
    return new Course37Error({
      status,
      code: 'validation_failed',
      message: 'The request is not valid.',
      details: b.errors,
      retryAfter,
      rateLimit,
      raw: body,
    });
  }
  // The enrollment check reports 404 + errorCode NOT_ENROLLED.
  if (b.errorCode === 'NOT_ENROLLED') {
    return new Course37Error({ status, code: 'not_enrolled', message, extras: rest, retryAfter, rateLimit, raw: body });
  }
  // Deliberate /v1 errors carry a snake_case code.
  if (typeof b.error === 'string' && SNAKE_CODE.test(b.error)) {
    const extraRetry = typeof rest.retryAfter === 'number' ? rest.retryAfter : null;
    return new Course37Error({
      status,
      code: b.error,
      message,
      extras: rest,
      retryAfter: retryAfter ?? extraRetry,
      rateLimit,
      raw: body,
    });
  }
  // Nest's defaults ("Not Found", "Forbidden", …) or no code at all.
  return new Course37Error({
    status,
    code: codeForStatus(status),
    message,
    details: Array.isArray(rawMessage) ? rawMessage : undefined,
    retryAfter,
    rateLimit,
    raw: body,
  });
}
