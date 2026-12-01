import { describe, expect, test } from 'bun:test';
import { normalizeError, parseRetryAfter } from '../src/errors';

describe('normalizeError', () => {
  test('keeps snake_case codes and extras', () => {
    const e = normalizeError(403, { statusCode: 403, error: 'device_limit_reached', message: 'Too many', maxDevices: 4 });
    expect(e.code).toBe('device_limit_reached');
    expect(e.extras).toEqual({ maxDevices: 4 });
    expect(e.status).toBe(403);
  });

  test('turns zod validation bodies into validation_failed', () => {
    const e = normalizeError(400, { statusCode: 400, message: 'Validation failed', errors: [{ path: ['identifier'] }] });
    expect(e.code).toBe('validation_failed');
    expect(e.details).toEqual([{ path: ['identifier'] }]);
  });

  test('maps the enrollment check to not_enrolled', () => {
    const e = normalizeError(404, { message: 'Not enrolled', errorCode: 'NOT_ENROLLED', courseName: 'Physics' });
    expect(e.code).toBe('not_enrolled');
    expect(e.extras.courseName).toBe('Physics');
  });

  test("maps Nest's default errors by status", () => {
    expect(normalizeError(404, { statusCode: 404, message: 'Lesson not found', error: 'Not Found' }).code).toBe('not_found');
    expect(normalizeError(403, { message: 'x', error: 'Forbidden' }).code).toBe('forbidden');
    expect(normalizeError(503, { message: 'maintenance' }).code).toBe('service_unavailable');
    expect(normalizeError(500, { statusCode: 500, message: 'Internal server error' }).code).toBe('internal_error');
  });

  test('handles HTML and empty bodies', () => {
    const e = normalizeError(502, '<html>Bad gateway</html>');
    expect(e.code).toBe('internal_error');
    expect(e.message).not.toContain('<html>');
    expect(normalizeError(404, null).code).toBe('not_found');
  });

  test('reads Retry-After and rate-limit headers', () => {
    const headers = new Headers({ 'retry-after': '7', 'x-ratelimit-limit': '1200', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '99' });
    const e = normalizeError(429, { statusCode: 429, error: 'rate_limited', message: 'Slow down' }, headers);
    expect(e.retryAfter).toBe(7);
    expect(e.rateLimit).toEqual({ limit: 1200, remaining: 0, reset: 99 });
    expect(parseRetryAfter(new Date(Date.now() + 5000).toUTCString())).toBeGreaterThanOrEqual(4);
  });
});
