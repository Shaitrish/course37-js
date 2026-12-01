/** A fetch stand-in that answers from a queue and records calls. */
export interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: any;
}

export type Reply = { status?: number; body?: unknown; headers?: Record<string, string> } | Error;

export function mockFetch(replies: Reply[] | ((call: Call) => Reply | Promise<Reply>)) {
  const calls: Call[] = [];
  const queue = Array.isArray(replies) ? [...replies] : null;
  const fn = async (url: string, init: RequestInit = {}) => {
    const headers: Record<string, string> = {};
    new Headers(init.headers as HeadersInit).forEach((v, k) => (headers[k] = v));
    const call: Call = {
      url: String(url),
      method: init.method ?? 'GET',
      headers,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body,
    };
    calls.push(call);
    const reply = queue ? queue.shift() : await (replies as (c: Call) => Reply | Promise<Reply>)(call);
    if (!reply) throw new Error(`No mock reply for ${call.method} ${call.url}`);
    if (reply instanceof Error) throw reply;
    return new Response(reply.body === undefined ? '' : JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'content-type': 'application/json', ...(reply.headers ?? {}) },
    });
  };
  return { fetch: fn as unknown as typeof fetch, calls };
}

export const PK = 'pk_test_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
export const SK = 'sk_test_BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';

export const tokens = (n: number, expiresIn = 900) => ({
  accessToken: `at-${n}`,
  tokenType: 'Bearer',
  expiresIn,
  refreshToken: `rt-${n}`,
  refreshTokenExpiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
});
