import { describe, expect, test } from 'bun:test';
import { createCourse37Client, memoryTokenStore, type StoredSession } from '../src';
import { mockFetch, PK, tokens, type Call, type Reply } from './helpers';

const BASE = 'https://api.example.test';
const expired = (n: number): StoredSession => ({
  accessToken: `at-${n}`,
  accessTokenExpiresAt: Date.now() - 1000,
  refreshToken: `rt-${n}`,
  refreshTokenExpiresAt: null,
});
const fresh = (n: number): StoredSession => ({ ...expired(n), accessTokenExpiresAt: Date.now() + 600_000 });

function client(store = memoryTokenStore(), handler: (call: Call) => Reply | Promise<Reply>, onSignedOut?: (r: string) => void) {
  const mock = mockFetch(handler);
  const c37 = createCourse37Client({
    apiKey: PK,
    baseUrl: BASE,
    fetch: mock.fetch,
    session: { mode: 'direct', store, deviceId: 'device-123456' },
    onSignedOut,
  });
  return { c37, calls: mock.calls, store };
}

describe('student session (direct mode)', () => {
  test('signIn stores tokens and sends the device id; /me gets the Bearer token', async () => {
    const { c37, calls, store } = client(undefined, (call) =>
      call.url.endsWith('/auth/signin') ? { body: { data: tokens(1) } } : { body: { data: { id: 'student' } } },
    );
    await c37.auth.signIn({ identifier: 'a@b.co', password: 'pw' });
    expect(calls[0].body).toEqual({ identifier: 'a@b.co', password: 'pw', deviceId: 'device-123456' });
    expect((await store.get())?.refreshToken).toBe('rt-1');
    await c37.me.get();
    expect(calls[1].headers.authorization).toBe('Bearer at-1');
    expect(c37.session.getSnapshot().status).toBe('signed_in');
  });

  test('refreshes an expired access token before the request', async () => {
    const { c37, calls } = client(memoryTokenStore(expired(1)), (call) =>
      call.url.endsWith('/auth/refresh') ? { body: { data: tokens(2) } } : { body: { data: { id: 's' } } },
    );
    await c37.me.get();
    expect(calls.map((c) => c.url.replace(BASE, ''))).toEqual(['/v1/auth/refresh', '/v1/me']);
    expect(calls[0].body).toEqual({ refreshToken: 'rt-1' });
    expect(calls[1].headers.authorization).toBe('Bearer at-2');
  });

  test('five parallel calls with an expired token make exactly one refresh', async () => {
    let refreshes = 0;
    const { c37 } = client(memoryTokenStore(expired(1)), async (call) => {
      if (call.url.endsWith('/auth/refresh')) {
        refreshes++;
        await new Promise((r) => setTimeout(r, 20));
        return { body: { data: tokens(2) } };
      }
      return { body: { data: {} } };
    });
    await Promise.all([1, 2, 3, 4, 5].map(() => c37.me.get()));
    expect(refreshes).toBe(1);
  });

  test('a 401 invalid_student_token refreshes once and retries once', async () => {
    let meCalls = 0;
    const { c37, calls } = client(memoryTokenStore(fresh(1)), (call) => {
      if (call.url.endsWith('/auth/refresh')) return { body: { data: tokens(2) } };
      meCalls++;
      return meCalls === 1
        ? { status: 401, body: { error: 'invalid_student_token', message: 'expired' } }
        : { body: { data: { id: 's' } } };
    });
    await c37.me.get();
    expect(calls.map((c) => c.url.replace(BASE, ''))).toEqual(['/v1/me', '/v1/auth/refresh', '/v1/me']);
    expect(calls[2].headers.authorization).toBe('Bearer at-2');
  });

  test('a reused refresh token signs the student out', async () => {
    const reasons: string[] = [];
    const { c37, store } = client(
      memoryTokenStore(expired(1)),
      () => ({ status: 401, body: { error: 'refresh_token_reused', message: 'stolen?' } }),
      (r) => reasons.push(r),
    );
    // mark as signed in first (status starts unknown)
    await c37.session.restore();
    const error = await c37.me.get().catch((e) => e);
    expect(error.code).toBe('refresh_token_reused');
    expect(await store.get()).toBeNull();
    expect(reasons).toEqual(['refresh_token_reused']);
    expect(c37.session.getSnapshot().status).toBe('signed_out');
  });

  test('refresh_token_used keeps the session and adopts the token another tab stored', async () => {
    const store = memoryTokenStore(expired(1));
    const { c37 } = client(store, (call) => {
      if (call.url.endsWith('/auth/refresh')) {
        // another tab wins the race and writes its new tokens
        setTimeout(() => store.set(fresh(9)), 50);
        return { status: 401, body: { error: 'refresh_token_used', message: 'just used' } };
      }
      return { body: { data: { ok: call.headers.authorization } } };
    });
    const me: any = await c37.me.get();
    expect(me.ok).toBe('Bearer at-9');
  });

  test('session_ended from /me clears the session', async () => {
    const reasons: string[] = [];
    const { c37, store } = client(
      memoryTokenStore(fresh(1)),
      () => ({ status: 401, body: { error: 'session_ended', message: 'signed out' } }),
      (r) => reasons.push(r),
    );
    await c37.session.restore();
    expect((await c37.me.get().catch((e) => e)).code).toBe('session_ended');
    expect(await store.get()).toBeNull();
    expect(reasons).toEqual(['session_ended']);
  });

  test('signOut clears locally even when the server cannot be reached', async () => {
    const { c37, store, calls } = client(memoryTokenStore(fresh(1)), () => new TypeError('offline'));
    await c37.session.restore();
    await c37.auth.signOut();
    expect(calls[0].body).toEqual({ refreshToken: 'rt-1' });
    expect(await store.get()).toBeNull();
  });
});

describe('student session (proxy mode)', () => {
  test('restore() asks the proxy once and stays signed out without a cookie', async () => {
    const { fetch, calls } = mockFetch([{ status: 401, body: { error: 'not_signed_in', message: 'no' } }]);
    const c37 = createCourse37Client({ apiKey: PK, baseUrl: BASE, fetch, session: { mode: 'proxy', endpoint: '/api/course37' } });
    expect(await c37.session.restore()).toBe(false);
    expect(calls[0].url).toBe('/api/course37/session');
    expect(c37.session.getSnapshot().status).toBe('signed_out');
  });

  test('signIn goes through the proxy; /me uses the returned access token', async () => {
    const { fetch, calls } = mockFetch((call) =>
      call.url === '/api/course37/signin'
        ? { body: { data: { accessToken: 'at-p', tokenType: 'Bearer', expiresIn: 900 } } }
        : { body: { data: { id: 's' } } },
    );
    const c37 = createCourse37Client({ apiKey: PK, baseUrl: BASE, fetch, session: { mode: 'proxy', endpoint: '/api/course37' } });
    await c37.auth.signIn({ identifier: 'a@b.co', password: 'pw' });
    expect(calls[0].body).toEqual({ identifier: 'a@b.co', password: 'pw' });
    await c37.me.get();
    expect(calls[1].url).toBe(`${BASE}/v1/me`);
    expect(calls[1].headers.authorization).toBe('Bearer at-p');
  });
});
