import { afterEach, describe, expect, test } from 'bun:test';
import { createCourse37Client, Course37Error } from '../src';
import { mockFetch, PK, SK } from './helpers';

const BASE = 'https://api.example.test';

describe('Course37Client (catalog)', () => {
  afterEach(() => {
    delete (globalThis as any).window;
    delete (globalThis as any).document;
  });

  test('sends the key, builds /v1 URLs and unwraps { data }', async () => {
    const { fetch, calls } = mockFetch([{ body: { data: { id: 'org', name: 'Acme' } } }]);
    const c37 = createCourse37Client({ apiKey: PK, baseUrl: `${BASE}/`, fetch, session: false });
    expect(await c37.org.get()).toEqual({ id: 'org', name: 'Acme' } as any);
    expect(calls[0].url).toBe(`${BASE}/v1/org`);
    expect(calls[0].headers['x-api-key']).toBe(PK);
    expect(calls[0].headers.authorization).toBeUndefined();
  });

  test('lists return data and count; slugs are encoded', async () => {
    const { fetch, calls } = mockFetch([{ body: { data: [{ id: 'a' }], count: 1 } }, { body: { data: { id: 'c' } } }]);
    const c37 = createCourse37Client({ apiKey: PK, baseUrl: BASE, fetch, session: false });
    expect(await c37.courses.list()).toEqual({ data: [{ id: 'a' }], count: 1 } as any);
    await c37.courses.get('বাংলা কোর্স');
    expect(calls[1].url).toBe(`${BASE}/v1/courses/${encodeURIComponent('বাংলা কোর্স')}`);
  });

  test('throws Course37Error with the API code', async () => {
    const { fetch } = mockFetch([{ status: 401, body: { statusCode: 401, error: 'invalid_api_key', message: 'bad key' } }]);
    const c37 = createCourse37Client({ apiKey: PK, baseUrl: BASE, fetch, session: false });
    const error = await c37.org.get().catch((e) => e);
    expect(error).toBeInstanceOf(Course37Error);
    expect(error.code).toBe('invalid_api_key');
  });

  test('retries a GET once after a short Retry-After, and once after a network error', async () => {
    const { fetch, calls } = mockFetch([
      { status: 429, body: { error: 'rate_limited', message: 'x' }, headers: { 'retry-after': '0' } },
      { body: { data: { ok: 1 } } },
    ]);
    const c37 = createCourse37Client({ apiKey: PK, baseUrl: BASE, fetch, session: false });
    expect(await c37.org.get()).toEqual({ ok: 1 } as any);
    expect(calls.length).toBe(2);

    const net = mockFetch([new TypeError('fetch failed'), { body: { data: { ok: 2 } } }]);
    const c2 = createCourse37Client({ apiKey: PK, baseUrl: BASE, fetch: net.fetch, session: false });
    expect(await c2.org.get()).toEqual({ ok: 2 } as any);
  });

  test('does not retry a long Retry-After', async () => {
    const { fetch, calls } = mockFetch([{ status: 429, body: { error: 'rate_limited', message: 'x' }, headers: { 'retry-after': '60' } }]);
    const c37 = createCourse37Client({ apiKey: PK, baseUrl: BASE, fetch, session: false });
    expect((await c37.org.get().catch((e) => e)).retryAfter).toBe(60);
    expect(calls.length).toBe(1);
  });

  test('refuses malformed keys and secret keys in a browser', () => {
    expect(() => createCourse37Client({ apiKey: 'nope', fetch: mockFetch([]).fetch })).toThrow(Course37Error);
    (globalThis as any).window = {};
    (globalThis as any).document = {};
    expect(() => createCourse37Client({ apiKey: SK, fetch: mockFetch([]).fetch, session: false })).toThrow(/Secret keys/);
  });

  test('student routes need a session', async () => {
    const c37 = createCourse37Client({ apiKey: PK, baseUrl: BASE, fetch: mockFetch([]).fetch, session: false });
    expect((await c37.me.get().catch((e) => e)).code).toBe('not_signed_in');
  });
});
