/**
 * Server side of the session proxy: put it behind one route on your own site,
 * e.g. Next.js `app/api/course37/[action]/route.ts`:
 *
 *   import { createSessionProxy } from '@course37/sdk/proxy';
 *   export const POST = createSessionProxy({ apiKey: process.env.COURSE37_KEY! });
 *
 * Handles POST {route}/signin, /signup, /session (refresh) and /signout. The
 * refresh token lives only in an HttpOnly cookie scoped to this route, so
 * scripts on the page can never read it; the browser gets the 15-minute access
 * token. Each browser also gets its own device id cookie, sent as `deviceId`,
 * so students behind one server still get one session per browser.
 *
 * Sign-up codes and password resets are NOT proxied: the browser calls /v1 for
 * those directly, so the API's per-visitor limits keep protecting your SMS budget.
 */
import { DEFAULT_BASE_URL } from '../client';
import { normalizeError } from '../errors';
import { randomId } from '../token-store';
import type { V1Tokens } from '../types';
import { SDK_VERSION } from '../version';

export interface SessionProxyOptions {
  /** Your publishable (pk_) or secret (sk_) key. Server-side only here. */
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  /** Cookie name prefix. Default "c37". */
  cookiePrefix?: string;
  /**
   * Path the refresh cookie is sent to: the route this proxy is mounted on.
   * Default "/api/course37".
   */
  cookiePath?: string;
  /** Extra browser origins allowed to call the proxy (your own site always is). */
  allowedOrigins?: string[];
}

type Action = 'signin' | 'signup' | 'session' | 'signout';
const ACTIONS = new Set<Action>(['signin', 'signup', 'session', 'signout']);

/** Codes after which the refresh cookie is useless. */
const TERMINAL = new Set(['refresh_token_reused', 'refresh_token_expired', 'invalid_refresh_token', 'session_ended']);

const TWO_YEARS = 60 * 60 * 24 * 365 * 2;

function json(status: number, body: unknown, cookies: string[] = []): Response {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

function errorBody(status: number, error: string, message: string) {
  return { statusCode: status, error, message };
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    try {
      out[name] = decodeURIComponent(value);
    } catch {
      out[name] = value;
    }
  }
  return out;
}

function serializeCookie(
  name: string,
  value: string,
  opts: { maxAge: number; path: string; httpOnly: boolean; secure: boolean },
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path}`, `Max-Age=${Math.max(0, Math.floor(opts.maxAge))}`, 'SameSite=Lax'];
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

function isSecureRequest(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto');
  if (forwarded) return forwarded.split(',')[0].trim() === 'https';
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

/** CSRF: the call must come from your own site (or an allowed origin). */
function isSameSite(request: Request, allowedOrigins: string[]): boolean {
  const origin = request.headers.get('origin');
  if (origin) {
    if (allowedOrigins.includes(origin)) return true;
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
    try {
      return !!host && new URL(origin).host === host.split(',')[0].trim();
    } catch {
      return false;
    }
  }
  // No Origin: a non-browser caller, or an old browser; refuse only explicit cross-site.
  const fetchSite = request.headers.get('sec-fetch-site');
  return fetchSite !== 'cross-site';
}

export function createSessionProxy(options: SessionProxyOptions): (request: Request) => Promise<Response> {
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  const fetchImpl = (options.fetch ?? globalThis.fetch).bind(globalThis);
  const prefix = options.cookiePrefix ?? 'c37';
  const cookiePath = options.cookiePath ?? '/api/course37';
  const allowedOrigins = options.allowedOrigins ?? [];
  const RT = `${prefix}_rt`;
  const DID = `${prefix}_did`;
  const HINT = `${prefix}_session`;

  return async function handle(request: Request): Promise<Response> {
    if (request.method !== 'POST') return json(405, errorBody(405, 'method_not_allowed', 'Use POST.'));

    const action = new URL(request.url).pathname.replace(/\/+$/, '').split('/').pop() as Action;
    if (!ACTIONS.has(action)) return json(404, errorBody(404, 'not_found', 'Unknown session action.'));

    if (!(request.headers.get('content-type') ?? '').toLowerCase().includes('application/json')) {
      return json(415, errorBody(415, 'unsupported_media_type', 'Send JSON.'));
    }
    if (!isSameSite(request, allowedOrigins)) {
      return json(403, errorBody(403, 'origin_not_allowed', 'This endpoint only accepts calls from this site.'));
    }

    let input: Record<string, unknown> = {};
    try {
      const parsed = await request.json();
      if (parsed && typeof parsed === 'object') input = parsed as Record<string, unknown>;
    } catch {
      return json(400, errorBody(400, 'bad_request', 'The body is not valid JSON.'));
    }

    const cookies = parseCookies(request.headers.get('cookie'));
    const secure = isSecureRequest(request);
    const setCookies: string[] = [];

    let deviceId = cookies[DID];
    if (!deviceId || deviceId.length < 8 || deviceId.length > 128) {
      deviceId = randomId();
      setCookies.push(serializeCookie(DID, deviceId, { maxAge: TWO_YEARS, path: '/', httpOnly: true, secure }));
    }

    const clearSession = () => {
      setCookies.push(serializeCookie(RT, '', { maxAge: 0, path: cookiePath, httpOnly: true, secure }));
      setCookies.push(serializeCookie(HINT, '', { maxAge: 0, path: '/', httpOnly: false, secure }));
    };

    const callApi = async (path: string, body: unknown) => {
      const headers: Record<string, string> = {
        'X-Api-Key': options.apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        // The student's own browser shows in their "signed-in devices" list.
        'User-Agent': request.headers.get('user-agent') ?? `course37-sdk-js/${SDK_VERSION}`,
      };
      const response = await fetchImpl(`${baseUrl}/v1${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
      const text = await response.text();
      let parsed: unknown = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        parsed = text;
      }
      return { response, parsed };
    };

    /** Store the new refresh token in the cookie; give the browser only the access token. */
    const issue = (tokens: V1Tokens, status = 200) => {
      const maxAge = (Date.parse(tokens.refreshTokenExpiresAt) - Date.now()) / 1000;
      setCookies.push(serializeCookie(RT, tokens.refreshToken, { maxAge, path: cookiePath, httpOnly: true, secure }));
      setCookies.push(serializeCookie(HINT, '1', { maxAge, path: '/', httpOnly: false, secure }));
      return json(status, { data: { accessToken: tokens.accessToken, tokenType: 'Bearer', expiresIn: tokens.expiresIn } }, setCookies);
    };

    /** Forward an API error unchanged, clearing the cookie when the session is gone. */
    const forward = (status: number, body: unknown, headers: Headers) => {
      const error = normalizeError(status, body, headers);
      if (TERMINAL.has(error.code)) clearSession();
      return json(status, body ?? errorBody(status, error.code, error.message), setCookies);
    };

    try {
      if (action === 'signin') {
        const { response, parsed } = await callApi('/auth/signin', {
          identifier: input.identifier,
          password: input.password,
          deviceId,
        });
        if (!response.ok) return forward(response.status, parsed, response.headers);
        return issue((parsed as { data: V1Tokens }).data);
      }

      if (action === 'signup') {
        const { response, parsed } = await callApi('/auth/signup', {
          identifier: input.identifier,
          otp: input.otp,
          password: input.password,
          name: input.name,
          deviceId,
        });
        if (!response.ok) return forward(response.status, parsed, response.headers);
        return issue((parsed as { data: V1Tokens }).data, 201);
      }

      if (action === 'session') {
        const refreshToken = cookies[RT];
        if (!refreshToken) {
          clearSession();
          return json(401, errorBody(401, 'not_signed_in', 'No student is signed in.'), setCookies);
        }
        const { response, parsed } = await callApi('/auth/refresh', { refreshToken });
        if (!response.ok) return forward(response.status, parsed, response.headers);
        return issue((parsed as { data: V1Tokens }).data);
      }

      // signout: end the session on the server if we can, always clear locally.
      const refreshToken = cookies[RT];
      if (refreshToken) {
        await callApi('/auth/signout', { refreshToken }).catch(() => undefined);
      }
      clearSession();
      return json(200, { data: { signedOut: true } }, setCookies);
    } catch {
      return json(502, errorBody(502, 'network_error', 'Could not reach Course37.'), setCookies);
    }
  };
}
