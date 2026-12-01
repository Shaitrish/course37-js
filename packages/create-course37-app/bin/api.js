/** pk_live_... or pk_test_... and at least 20 URL-safe characters: the same shape Course37 checks. */
export const PUBLISHABLE_KEY = /^pk_(live|test)_[A-Za-z0-9_-]{20,}$/;

/** 'publishable', 'secret' (an sk_ key, which must never reach the browser) or 'invalid'. */
export function keyKind(key) {
  if (PUBLISHABLE_KEY.test(key)) return 'publishable';
  if (/^sk_/i.test(key)) return 'secret';
  return 'invalid';
}

/** An http(s) base URL without a trailing slash, or null when `input` is not one. */
export function normalizeBaseUrl(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password || url.search || url.hash) return null;
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

/** Course37 error codes are snake_case ("invalid_api_key"); other servers say "Not Found" and the like. */
const API_ERROR_CODE = /^[a-z][a-z0-9_]*$/;

/**
 * Ask Course37 which organization `key` belongs to (GET {apiUrl}/v1/org). Resolves to one of:
 * - { status: 'ok', org }
 * - { status: 'rejected', code, message }  Course37 refused the key (invalid_api_key, api_disabled, ...)
 * - { status: 'not-api', httpStatus }      something answered, but it is not the Course37 API
 * - { status: 'unreachable', reason }      network error, timeout, or the API is down or busy
 */
export async function checkKey(apiUrl, key, { timeoutMs = 10_000, userAgent = 'create-course37-app' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${apiUrl}/v1/org`, {
      headers: { 'X-Api-Key': key, Accept: 'application/json', 'User-Agent': userAgent },
      signal: controller.signal,
    });
    const body = parseJson(await response.text());

    if (response.ok && isObject(body?.data)) return { status: 'ok', org: body.data };
    if (response.status === 429 || response.status >= 500) {
      const detail = messageOf(body);
      return { status: 'unreachable', reason: `Course37 answered HTTP ${response.status}${detail ? ` (${detail})` : ''}` };
    }
    const code = typeof body?.error === 'string' && API_ERROR_CODE.test(body.error) ? body.error : null;
    if (!code || response.ok || response.status === 404) return { status: 'not-api', httpStatus: response.status };
    return { status: 'rejected', code, message: messageOf(body) ?? `HTTP ${response.status}` };
  } catch (error) {
    const reason = controller.signal.aborted ? `no answer within ${timeoutMs / 1000} seconds` : networkReason(error);
    return { status: 'unreachable', reason };
  } finally {
    clearTimeout(timer);
  }
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function messageOf(body) {
  if (Array.isArray(body?.message)) return body.message.join('; ');
  return typeof body?.message === 'string' ? body.message : null;
}

/** fetch() hides the useful part ("ECONNREFUSED") in error.cause. */
function networkReason(error) {
  const cause = error?.cause;
  const code = cause?.code ?? cause?.errors?.find((inner) => inner?.code)?.code;
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return `the address was not found (${code})`;
  if (code === 'ECONNREFUSED') return 'the connection was refused (ECONNREFUSED)';
  if (code === 'ECONNRESET') return 'the connection was dropped (ECONNRESET)';
  return code ?? cause?.message ?? error?.message ?? String(error);
}
