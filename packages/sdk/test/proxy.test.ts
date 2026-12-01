import { describe, expect, test } from 'bun:test';
import { createSessionProxy, parseCookies } from '../src/proxy';
import { mockFetch, PK, tokens, type Call, type Reply } from './helpers';

const SITE = 'https://school.example';

function proxy(handler: (call: Call) => Reply | Promise<Reply>) {
  const mock = mockFetch(handler);
  const handle = createSessionProxy({ apiKey: PK, baseUrl: 'https://api.example.test', fetch: mock.fetch });
  return { handle, calls: mock.calls };
}

function req(action: string, body: unknown = {}, init: { cookie?: string; origin?: string | null; method?: string; type?: string } = {}) {
  const headers: Record<string, string> = { 'content-type': init.type ?? 'application/json', host: 'school.example' };
  if (init.origin !== null) headers.origin = init.origin ?? SITE;
  if (init.cookie) headers.cookie = init.cookie;
  return new Request(`${SITE}/api/course37/${action}`, {
    method: init.method ?? 'POST',
    headers,
    body: (init.method ?? 'POST') === 'GET' ? undefined : JSON.stringify(body),
  });
}

const setCookies = (res: Response) => res.headers.getSetCookie();

describe('createSessionProxy', () => {
  test('signin: refresh token only in an HttpOnly cookie, device id sent and remembered', async () => {
    const { handle, calls } = proxy(() => ({ body: { data: tokens(1) } }));
    const res = await handle(req('signin', { identifier: 'a@b.co', password: 'pw' }));
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.data).toEqual({ accessToken: 'at-1', tokenType: 'Bearer', expiresIn: 900 });
    expect(JSON.stringify(body)).not.toContain('rt-1');

    expect(calls[0].url).toBe('https://api.example.test/v1/auth/signin');
    expect(calls[0].headers['x-api-key']).toBe(PK);
    const deviceId = calls[0].body.deviceId;
    expect(typeof deviceId).toBe('string');

    const cookies = setCookies(res);
    const rt = cookies.find((c) => c.startsWith('c37_rt='))!;
    expect(rt).toContain('HttpOnly');
    expect(rt).toContain('Path=/api/course37');
    expect(rt).toContain('Secure');
    expect(cookies.find((c) => c.startsWith('c37_did='))).toContain(encodeURIComponent(deviceId));
  });

  test('session: rotates the cookie; no cookie means not_signed_in', async () => {
    const { handle, calls } = proxy(() => ({ body: { data: tokens(2) } }));
    const res = await handle(req('session', {}, { cookie: 'c37_rt=rt-1; c37_did=device-123456' }));
    expect(res.status).toBe(200);
    expect(calls[0].body).toEqual({ refreshToken: 'rt-1' });
    expect(setCookies(res).find((c) => c.startsWith('c37_rt='))).toContain('c37_rt=rt-2');

    const none = await handle(req('session', {}, { cookie: 'c37_did=device-123456' }));
    expect(none.status).toBe(401);
    expect(((await none.json()) as any).error).toBe('not_signed_in');
  });

  test('a terminal refresh error clears the cookie; refresh_token_used keeps it', async () => {
    const reused = proxy(() => ({ status: 401, body: { statusCode: 401, error: 'refresh_token_reused', message: 'x' } }));
    const r1 = await reused.handle(req('session', {}, { cookie: 'c37_rt=rt-1' }));
    expect(r1.status).toBe(401);
    expect(setCookies(r1).find((c) => c.startsWith('c37_rt='))).toContain('Max-Age=0');

    const used = proxy(() => ({ status: 401, body: { statusCode: 401, error: 'refresh_token_used', message: 'x' } }));
    const r2 = await used.handle(req('session', {}, { cookie: 'c37_rt=rt-1; c37_did=device-123456' }));
    expect(setCookies(r2).some((c) => c.startsWith('c37_rt='))).toBe(false);
  });

  test('signout ends the session upstream and clears cookies even if that fails', async () => {
    const { handle, calls } = proxy(() => new TypeError('offline'));
    const res = await handle(req('signout', {}, { cookie: 'c37_rt=rt-1' }));
    expect(res.status).toBe(200);
    expect(calls[0].body).toEqual({ refreshToken: 'rt-1' });
    expect(setCookies(res).find((c) => c.startsWith('c37_rt='))).toContain('Max-Age=0');
  });

  test('refuses other sites, other methods and non-JSON bodies', async () => {
    const { handle } = proxy(() => ({ body: {} }));
    expect((await handle(req('signin', {}, { origin: 'https://evil.example' }))).status).toBe(403);
    expect((await handle(req('signin', {}, { method: 'GET' }))).status).toBe(405);
    expect((await handle(req('signin', {}, { type: 'text/plain' }))).status).toBe(415);
    expect((await handle(req('nope'))).status).toBe(404);
  });

  test('plain http on localhost gets cookies without Secure', async () => {
    const { handle } = proxy(() => ({ body: { data: tokens(1) } }));
    const res = await handle(
      new Request('http://localhost:3000/api/course37/signin', {
        method: 'POST',
        headers: { 'content-type': 'application/json', host: 'localhost:3000', origin: 'http://localhost:3000' },
        body: JSON.stringify({ identifier: 'a', password: 'b' }),
      }),
    );
    expect(setCookies(res).find((c) => c.startsWith('c37_rt='))).not.toContain('Secure');
  });

  test('parseCookies', () => {
    expect(parseCookies('a=1; b=hello%20world;bad')).toEqual({ a: '1', b: 'hello world' });
  });
});
