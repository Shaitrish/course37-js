import { Course37Error, isCourse37Error, normalizeError } from './errors';
import { SessionManager, type SessionSnapshot, type SignedOutReason } from './session';
import {
  getOrCreateDeviceId,
  localStorageTokenStore,
  memoryTokenStore,
  type StoredSession,
  type TokenStore,
} from './token-store';
import type {
  SignInInput,
  SignUpInput,
  V1Course,
  V1CourseSummary,
  V1Curriculum,
  V1Enrollment,
  V1HubChapter,
  V1Lesson,
  V1List,
  V1ModuleContent,
  V1Organization,
  V1OtpSent,
  V1Page,
  V1PaymentSummary,
  V1SessionList,
  V1Student,
  V1SubjectHub,
  V1Tokens,
  V1VideoProgress,
  VideoProgressInput,
} from './types';
import { SDK_VERSION } from './version';

export const DEFAULT_BASE_URL = 'https://api.course37.com';

/**
 * How the student session is kept.
 * - `direct`: the SDK talks to /v1/auth itself and keeps both tokens in `store`
 *   (localStorage in a browser by default).
 * - `proxy`: sign-in, sign-up, refresh and sign-out go through your own server
 *   (`createSessionProxy` from `@course37/sdk/proxy`), which keeps the refresh
 *   token in an HttpOnly cookie; the browser only holds the short access token.
 * - `false`: catalog only.
 */
export type SessionOption =
  | false
  | { mode: 'direct'; store?: TokenStore; deviceId?: string | false }
  | { mode: 'proxy'; endpoint: string };

export interface Course37ClientOptions {
  /** pk_… in browsers; pk_… or sk_… on a server. */
  apiKey: string;
  /** Default https://api.course37.com (the SDK adds /v1). */
  baseUrl?: string;
  fetch?: typeof fetch;
  session?: SessionOption;
  /** Per-request timeout. Default 15 s. */
  timeoutMs?: number;
  /** The student was signed out (another device, password reset, token reuse, …). */
  onSignedOut?: (reason: SignedOutReason) => void;
}

export interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

type Auth = 'key' | 'student';

const KEY_PATTERN = /^(pk|sk)_(live|test)_[A-Za-z0-9_-]{20,}$/;

const isBrowser = () => typeof window !== 'undefined' && typeof document !== 'undefined';
const isReactNative = () =>
  typeof navigator !== 'undefined' && (navigator as { product?: string }).product === 'ReactNative';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tokens from the API (or the proxy) -> what the store keeps. */
function toStored(tokens: { accessToken: string; expiresIn: number; refreshToken?: string | null; refreshTokenExpiresAt?: string | null }): StoredSession {
  return {
    accessToken: tokens.accessToken,
    accessTokenExpiresAt: Date.now() + Math.max(0, tokens.expiresIn) * 1000,
    refreshToken: tokens.refreshToken ?? null,
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt ?? null,
  };
}

export class Course37Client {
  readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly sessionOption: Exclude<SessionOption, false> | null;
  private readonly deviceId: string | undefined;
  private readonly sessionManager: SessionManager | null;

  constructor(options: Course37ClientOptions) {
    if (!KEY_PATTERN.test(options.apiKey ?? '')) {
      throw new Course37Error({ status: 0, code: 'invalid_api_key', message: 'The API key is missing or malformed.' });
    }
    if (options.apiKey.startsWith('sk_') && (isBrowser() || isReactNative())) {
      throw new Course37Error({
        status: 0,
        code: 'secret_key_in_browser',
        message: 'Secret keys (sk_) are for servers only. Use a publishable key (pk_) in the browser.',
      });
    }
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    const f = options.fetch ?? (globalThis.fetch as typeof fetch | undefined);
    if (!f) throw new Error('No fetch available: pass `fetch` in the options.');
    this.fetchImpl = f.bind(globalThis);
    this.timeoutMs = options.timeoutMs ?? 15_000;

    const session: SessionOption =
      options.session === undefined ? (isBrowser() ? { mode: 'direct' } : false) : options.session;
    this.sessionOption = session === false ? null : session;

    if (this.sessionOption?.mode === 'direct') {
      const store = this.sessionOption.store ?? (isBrowser() ? localStorageTokenStore() : memoryTokenStore());
      this.deviceId =
        this.sessionOption.deviceId === false
          ? undefined
          : (this.sessionOption.deviceId ?? (isBrowser() ? getOrCreateDeviceId() : undefined));
      this.sessionManager = new SessionManager({
        store,
        rotate: (current) => this.rotateDirect(current),
        canRestoreWithoutStore: false,
        lockName: `course37:refresh:${this.baseUrl}`,
        onSignedOut: options.onSignedOut,
      });
    } else if (this.sessionOption?.mode === 'proxy') {
      this.deviceId = undefined; // the proxy keeps the device id in a cookie
      this.sessionManager = new SessionManager({
        store: memoryTokenStore(),
        rotate: () => this.proxyPost('session', {}),
        canRestoreWithoutStore: true,
        lockName: `course37:refresh:${this.sessionOption.endpoint}`,
        onSignedOut: options.onSignedOut,
      });
    } else {
      this.deviceId = undefined;
      this.sessionManager = null;
    }
  }

  // ---------------------------------------------------------------------------
  // HTTP
  // ---------------------------------------------------------------------------

  private async fetchWithTimeout(url: string, init: RequestInit, opts?: RequestOptions): Promise<Response> {
    const controller = new AbortController();
    const timeout = opts?.timeoutMs ?? this.timeoutMs;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeout);
    const onAbort = () => controller.abort();
    opts?.signal?.addEventListener('abort', onAbort, { once: true });
    try {
      return await this.fetchImpl(url, { ...init, signal: controller.signal });
    } catch (error) {
      if (timedOut) throw new Course37Error({ status: 0, code: 'timeout', message: `No answer within ${timeout} ms.`, cause: error });
      if (opts?.signal?.aborted) throw new Course37Error({ status: 0, code: 'aborted', message: 'The request was cancelled.', cause: error });
      throw new Course37Error({ status: 0, code: 'network_error', message: 'Could not reach Course37.', cause: error });
    } finally {
      clearTimeout(timer);
      opts?.signal?.removeEventListener('abort', onAbort);
    }
  }

  private static async readBody(response: Response): Promise<unknown> {
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  /** One /v1 call. Returns the parsed body (`{ data, … }`). */
  async request<T = unknown>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    init: { body?: unknown; auth?: Auth } & RequestOptions = {},
  ): Promise<T> {
    const auth = init.auth ?? 'key';
    let accessToken: string | null = null;
    if (auth === 'student') {
      if (!this.sessionManager) {
        throw new Course37Error({ status: 401, code: 'not_signed_in', message: 'This client has no student session.' });
      }
      accessToken = await this.sessionManager.getAccessToken();
    }

    let refreshed = false;
    let retried = false;
    for (;;) {
      const headers: Record<string, string> = { 'X-Api-Key': this.apiKey, Accept: 'application/json' };
      if (init.body !== undefined) headers['Content-Type'] = 'application/json';
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      // Browsers forbid setting User-Agent; servers identify the SDK.
      if (!isBrowser()) headers['User-Agent'] = `course37-sdk-js/${SDK_VERSION}`;

      let response: Response;
      try {
        response = await this.fetchWithTimeout(
          `${this.baseUrl}/v1${path}`,
          { method, headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) },
          init,
        );
      } catch (error) {
        // A GET that never reached the server is safe to try once more.
        if (method === 'GET' && !retried && isCourse37Error(error) && error.code === 'network_error') {
          retried = true;
          await sleep(300);
          continue;
        }
        throw error;
      }

      const body = await Course37Client.readBody(response);
      if (response.ok) return body as T;

      const error = normalizeError(response.status, body, response.headers);

      if (auth === 'student' && this.sessionManager && accessToken) {
        if (error.code === 'invalid_student_token' && !refreshed) {
          refreshed = true;
          accessToken = await this.sessionManager.refreshAfterRejection(accessToken);
          continue;
        }
        if (['session_ended', 'not_in_organization', 'not_a_student'].includes(error.code)) {
          await this.sessionManager.clear(error.code as SignedOutReason);
        }
      }

      // Rate limited by the key guard (the handler never ran): wait briefly and retry once.
      if (error.code === 'rate_limited' && !retried && error.retryAfter !== null && error.retryAfter <= 5) {
        retried = true;
        await sleep(error.retryAfter * 1000);
        continue;
      }
      throw error;
    }
  }

  private async get<T>(path: string, auth: Auth, opts?: RequestOptions): Promise<T> {
    return (await this.request<{ data: T }>('GET', path, { auth, ...opts })).data;
  }

  private async list<T>(path: string, auth: Auth, opts?: RequestOptions): Promise<V1List<T>> {
    const body = await this.request<{ data: T[]; count?: number }>('GET', path, { auth, ...opts });
    return { data: body.data, count: body.count ?? body.data.length };
  }

  private async post<T>(path: string, body: unknown, auth: Auth, opts?: RequestOptions): Promise<T> {
    return (await this.request<{ data: T }>('POST', path, { auth, body, ...opts })).data;
  }

  // ---------------------------------------------------------------------------
  // Session plumbing
  // ---------------------------------------------------------------------------

  private async rotateDirect(current: StoredSession | null): Promise<StoredSession> {
    if (!current?.refreshToken) {
      throw new Course37Error({ status: 401, code: 'not_signed_in', message: 'No student is signed in.' });
    }
    // The refresh POST is never retried: it may already have rotated the token.
    const tokens = await this.post<V1Tokens>('/auth/refresh', { refreshToken: current.refreshToken }, 'key');
    return toStored(tokens);
  }

  /** POST to the site's own session proxy (same origin, cookies included). */
  private async proxyPost(action: 'signin' | 'signup' | 'session' | 'signout', body: unknown): Promise<StoredSession> {
    if (this.sessionOption?.mode !== 'proxy') throw new Error('Not in proxy mode');
    const url = `${this.sessionOption.endpoint.replace(/\/+$/, '')}/${action}`;
    const response = await this.fetchWithTimeout(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
    const parsed = (await Course37Client.readBody(response)) as { data?: { accessToken?: string; expiresIn?: number } } | null;
    if (!response.ok) throw normalizeError(response.status, parsed, response.headers);
    if (action === 'signout') return toStored({ accessToken: '', expiresIn: 0 });
    if (!parsed?.data?.accessToken) {
      throw new Course37Error({ status: response.status, code: 'invalid_response', message: 'The session proxy sent no token.', raw: parsed });
    }
    return toStored({ accessToken: parsed.data.accessToken, expiresIn: parsed.data.expiresIn ?? 0 });
  }

  /** Session state for UIs (works with React's useSyncExternalStore). */
  readonly session = {
    getSnapshot: (): SessionSnapshot => this.sessionManager?.getSnapshot() ?? { status: 'signed_out' },
    subscribe: (listener: () => void): (() => void) => this.sessionManager?.subscribe(listener) ?? (() => {}),
    /** Find out whether someone is signed in (proxy: asks the server once). */
    restore: async (): Promise<boolean> => (this.sessionManager ? this.sessionManager.restore() : false),
    /** The current access token (refreshed if needed), e.g. for your own calls. */
    getAccessToken: async (): Promise<string> => {
      if (!this.sessionManager) throw new Course37Error({ status: 401, code: 'not_signed_in', message: 'No student session.' });
      return this.sessionManager.getAccessToken();
    },
  };

  // ---------------------------------------------------------------------------
  // Catalog
  // ---------------------------------------------------------------------------

  readonly org = {
    get: (opts?: RequestOptions) => this.get<V1Organization>('/org', 'key', opts),
  };

  readonly courses = {
    list: (opts?: RequestOptions) => this.list<V1CourseSummary>('/courses', 'key', opts),
    get: (idOrSlug: string, opts?: RequestOptions) =>
      this.get<V1Course>(`/courses/${encodeURIComponent(idOrSlug)}`, 'key', opts),
  };

  readonly pages = {
    get: (slug: string, opts?: RequestOptions) => this.get<V1Page>(`/pages/${encodeURIComponent(slug)}`, 'key', opts),
    /** The org's home page (published with slug "home"). */
    home: (opts?: RequestOptions) => this.get<V1Page>('/pages/home', 'key', opts),
  };

  // ---------------------------------------------------------------------------
  // Student accounts
  // ---------------------------------------------------------------------------

  readonly auth = {
    /** Step 1 of sign-up: a code by email or SMS. */
    sendSignupOtp: (identifier: string, opts?: RequestOptions) =>
      this.post<V1OtpSent>('/auth/signup/send-otp', { identifier }, 'key', opts),

    /** Step 2 of sign-up: creates the account and signs the student in. */
    signUp: async (input: SignUpInput, opts?: RequestOptions): Promise<void> => {
      const session = this.requireSession();
      if (this.sessionOption?.mode === 'proxy') {
        await session.set(await this.proxyPost('signup', input));
        return;
      }
      const tokens = await this.post<V1Tokens>('/auth/signup', { ...input, deviceId: this.deviceId }, 'key', opts);
      await session.set(toStored(tokens));
    },

    signIn: async (input: SignInInput, opts?: RequestOptions): Promise<void> => {
      const session = this.requireSession();
      if (this.sessionOption?.mode === 'proxy') {
        await session.set(await this.proxyPost('signin', input));
        return;
      }
      const tokens = await this.post<V1Tokens>('/auth/signin', { ...input, deviceId: this.deviceId }, 'key', opts);
      await session.set(toStored(tokens));
    },

    /** Always clears the local session, even if the server cannot be reached. */
    signOut: async (): Promise<void> => {
      const session = this.sessionManager;
      if (!session) return;
      try {
        if (this.sessionOption?.mode === 'proxy') {
          await this.proxyPost('signout', {});
        } else {
          const stored = await session.peek();
          if (stored?.refreshToken) await this.post('/auth/signout', { refreshToken: stored.refreshToken }, 'key');
        }
      } catch {
        // signing out locally still matters
      } finally {
        await session.clear('user_signed_out');
      }
    },

    forgotPassword: (identifier: string, opts?: RequestOptions) =>
      this.post<{ sentVia: 'email' | 'sms' }>('/auth/password/forgot', { identifier }, 'key', opts),

    verifyResetOtp: (input: { identifier: string; otp: string }, opts?: RequestOptions) =>
      this.post<{ resetToken: string }>('/auth/password/verify-otp', input, 'key', opts),

    /** Sets a new password. The server signs the account out everywhere. */
    resetPassword: async (input: { resetToken: string; password: string }, opts?: RequestOptions) => {
      const result = await this.post<{ passwordReset: true }>('/auth/password/reset', input, 'key', opts);
      await this.sessionManager?.clear('password_reset');
      return result;
    },
  };

  private requireSession(): SessionManager {
    if (!this.sessionManager) {
      throw new Course37Error({
        status: 0,
        code: 'not_signed_in',
        message: 'This client was created without a session (session: false).',
      });
    }
    return this.sessionManager;
  }

  // ---------------------------------------------------------------------------
  // The signed-in student
  // ---------------------------------------------------------------------------

  readonly me = {
    get: (opts?: RequestOptions) => this.get<V1Student>('/me', 'student', opts),
    sessions: {
      list: (opts?: RequestOptions) => this.get<V1SessionList>('/me/sessions', 'student', opts),
      revoke: (sessionId: string, opts?: RequestOptions) =>
        this.request<{ data: { signedOut: true } }>('DELETE', `/me/sessions/${encodeURIComponent(sessionId)}`, {
          auth: 'student',
          ...opts,
        }).then((r) => r.data),
    },
    enrollments: (opts?: RequestOptions) => this.list<V1Enrollment>('/me/enrollments', 'student', opts),
    module: (courseSlug: string, moduleId: string, opts?: RequestOptions) =>
      this.get<V1ModuleContent>(
        `/me/courses/${encodeURIComponent(courseSlug)}/modules/${encodeURIComponent(moduleId)}`,
        'student',
        opts,
      ),
    /** Subjects → chapters merged over every course the student is enrolled in. */
    subjects: (opts?: RequestOptions) => this.get<V1SubjectHub>('/me/subjects', 'student', opts),
    /** One chapter's videos, exams, PDFs and embeds from every enrolled course; chapterId `other` = the subject's chapterless items. */
    subjectChapter: (subjectId: string, chapterId: string, opts?: RequestOptions) =>
      this.get<V1HubChapter>(
        `/me/subjects/${encodeURIComponent(subjectId)}/${encodeURIComponent(chapterId)}`,
        'student',
        opts,
      ),
    curriculum: (courseSlug: string, opts?: RequestOptions) =>
      this.get<V1Curriculum>(`/me/courses/${encodeURIComponent(courseSlug)}/curriculum`, 'student', opts),
    lesson: (lessonId: string, opts?: RequestOptions) =>
      this.get<V1Lesson>(`/me/lessons/${encodeURIComponent(lessonId)}`, 'student', opts),
    completeLesson: (lessonId: string, opts?: RequestOptions) =>
      this.post<{ completed: true; alreadyComplete: boolean }>(
        `/me/lessons/${encodeURIComponent(lessonId)}/complete`,
        {},
        'student',
        opts,
      ),
    videoProgress: (videoId: string, opts?: RequestOptions) =>
      this.get<V1VideoProgress | null>(`/me/videos/${encodeURIComponent(videoId)}/progress`, 'student', opts),
    /** Call every 10–60 s while playing, on pause and on end; not on every timeupdate. */
    saveVideoProgress: (videoId: string, input: VideoProgressInput, opts?: RequestOptions) =>
      this.post<V1VideoProgress>(`/me/videos/${encodeURIComponent(videoId)}/progress`, input, 'student', opts),
    paymentSummary: (opts?: RequestOptions) => this.get<V1PaymentSummary>('/me/payments/summary', 'student', opts),
  };
}

export function createCourse37Client(options: Course37ClientOptions): Course37Client {
  return new Course37Client(options);
}
