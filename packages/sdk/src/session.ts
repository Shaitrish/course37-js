import { Course37Error, isCourse37Error } from './errors';
import type { StoredSession, TokenStore } from './token-store';

export type SessionStatus = 'unknown' | 'signed_in' | 'signed_out';

export type SignedOutReason =
  | 'user_signed_out'
  | 'refresh_token_reused'
  | 'refresh_token_expired'
  | 'invalid_refresh_token'
  | 'session_ended'
  | 'not_in_organization'
  | 'not_a_student'
  | 'password_reset'
  | 'other_tab';

export interface SessionSnapshot {
  status: SessionStatus;
}

/** Refresh codes that mean the session is gone for good. */
const TERMINAL_REFRESH = new Set([
  'refresh_token_reused',
  'refresh_token_expired',
  'invalid_refresh_token',
  'session_ended',
  'not_signed_in',
]);

/** Refresh this long before the access token expires. */
const EXPIRY_SKEW_MS = 30_000;
const LOCK_TIMEOUT_MS = 10_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type LockManagerLike = {
  request<T>(name: string, options: { mode: 'exclusive'; signal?: AbortSignal }, callback: () => Promise<T>): Promise<T>;
};

function lockManager(): LockManagerLike | null {
  const nav = (globalThis as { navigator?: { locks?: LockManagerLike } }).navigator;
  return nav?.locks && typeof nav.locks.request === 'function' ? nav.locks : null;
}

/**
 * Keeps the student's access token fresh.
 *
 * Refresh tokens are single-use on the server (reusing one after it rotated signs
 * the whole session out), so:
 * - only one refresh runs at a time in this page (others wait for it);
 * - across tabs, `navigator.locks` serialises refreshes, and each tab re-reads
 *   the store after taking the lock: if another tab already refreshed, it adopts
 *   that token instead of spending the old refresh token again;
 * - `refresh_token_used` (another request rotated it moments ago) keeps the
 *   session: re-read the store, or try the proxy once more;
 * - the refresh request itself is never retried blindly.
 */
export class SessionManager {
  private status: SessionStatus = 'unknown';
  private snapshot: SessionSnapshot = { status: 'unknown' };
  private listeners = new Set<() => void>();
  private inflight: Promise<StoredSession> | null = null;
  private unsubscribeStore: (() => void) | null = null;

  constructor(
    private readonly options: {
      store: TokenStore;
      /** Exchange for a fresh session. `current` is null when only a cookie may exist (proxy). */
      rotate: (current: StoredSession | null) => Promise<StoredSession>;
      /** Proxy mode: the refresh token is not in the store, so try `rotate(null)` when empty. */
      canRestoreWithoutStore: boolean;
      lockName: string;
      onSignedOut?: (reason: SignedOutReason) => void;
    },
  ) {
    this.unsubscribeStore =
      options.store.subscribe?.(() => {
        void this.syncFromStore();
      }) ?? null;
  }

  getSnapshot = (): SessionSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  destroy() {
    this.unsubscribeStore?.();
    this.listeners.clear();
  }

  private setStatus(status: SessionStatus) {
    if (status === this.status) return;
    this.status = status;
    this.snapshot = { status };
    for (const listener of this.listeners) listener();
  }

  /** Another tab changed the store. */
  private async syncFromStore() {
    const stored = await this.options.store.get();
    if (stored) this.setStatus('signed_in');
    else if (this.status === 'signed_in') {
      this.setStatus('signed_out');
      this.options.onSignedOut?.('other_tab');
    }
  }

  async set(session: StoredSession) {
    await this.options.store.set(session);
    this.setStatus('signed_in');
  }

  async clear(reason: SignedOutReason | null) {
    await this.options.store.clear();
    const wasSignedIn = this.status === 'signed_in';
    this.setStatus('signed_out');
    if (reason && wasSignedIn) this.options.onSignedOut?.(reason);
  }

  /** Read the stored session without refreshing (null if none). */
  async peek(): Promise<StoredSession | null> {
    return this.options.store.get();
  }

  /**
   * Resolve whether someone is signed in: a stored session, or (proxy mode)
   * a refresh cookie that /session can exchange. Never throws for "nobody".
   */
  async restore(): Promise<boolean> {
    const stored = await this.options.store.get();
    if (stored) {
      this.setStatus('signed_in');
      return true;
    }
    if (!this.options.canRestoreWithoutStore) {
      this.setStatus('signed_out');
      return false;
    }
    try {
      await this.refresh(null);
      return true;
    } catch (error) {
      if (isCourse37Error(error) && (TERMINAL_REFRESH.has(error.code) || error.status === 401)) {
        this.setStatus('signed_out');
        return false;
      }
      throw error;
    }
  }

  /** A valid access token, refreshing first when it is about to expire. */
  async getAccessToken(): Promise<string> {
    const stored = await this.options.store.get();
    if (stored && stored.accessTokenExpiresAt - EXPIRY_SKEW_MS > Date.now()) {
      this.setStatus('signed_in');
      return stored.accessToken;
    }
    if (!stored && !this.options.canRestoreWithoutStore) {
      this.setStatus('signed_out');
      throw new Course37Error({ status: 401, code: 'not_signed_in', message: 'No student is signed in.' });
    }
    return (await this.refresh(stored)).accessToken;
  }

  /** The API rejected `rejectedToken`: refresh (unless another call already did). */
  async refreshAfterRejection(rejectedToken: string): Promise<string> {
    const stored = await this.options.store.get();
    if (stored && stored.accessToken !== rejectedToken && stored.accessTokenExpiresAt - EXPIRY_SKEW_MS > Date.now()) {
      return stored.accessToken;
    }
    return (await this.refresh(stored, true)).accessToken;
  }

  /** Single-flight refresh, serialised across tabs. */
  private refresh(observed: StoredSession | null, force = false): Promise<StoredSession> {
    if (!this.inflight) {
      this.inflight = this.withLock(() => this.refreshLocked(observed, force)).finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  private async withLock<T>(run: () => Promise<T>): Promise<T> {
    const locks = lockManager();
    if (!locks) return run();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), LOCK_TIMEOUT_MS) : null;
    try {
      return await locks.request(this.options.lockName, { mode: 'exclusive', signal: controller?.signal }, async () => {
        if (timer) clearTimeout(timer);
        return run();
      });
    } catch (error) {
      // Lock not granted in time: carry on without it rather than hang.
      if ((error as { name?: string })?.name === 'AbortError') return run();
      throw error;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async refreshLocked(observed: StoredSession | null, force: boolean): Promise<StoredSession> {
    // Another tab may have refreshed while we waited for the lock.
    const latest = await this.options.store.get();
    if (latest && observed && latest.accessToken !== observed.accessToken) {
      if (latest.accessTokenExpiresAt - EXPIRY_SKEW_MS > Date.now()) {
        this.setStatus('signed_in');
        return latest;
      }
    } else if (!force && latest && latest.accessTokenExpiresAt - EXPIRY_SKEW_MS > Date.now()) {
      this.setStatus('signed_in');
      return latest;
    }

    try {
      const fresh = await this.options.rotate(latest);
      await this.set(fresh);
      return fresh;
    } catch (error) {
      if (!isCourse37Error(error)) throw error;

      if (error.code === 'refresh_token_used') {
        // Rotated moments ago by another request or tab: look for the new token.
        for (let i = 0; i < 4; i++) {
          await sleep(250);
          const again = await this.options.store.get();
          if (again && again.accessToken !== latest?.accessToken) {
            this.setStatus('signed_in');
            return again;
          }
        }
        // Proxy mode: the cookie already holds the new refresh token.
        if (this.options.canRestoreWithoutStore) {
          const fresh = await this.options.rotate(null);
          await this.set(fresh);
          return fresh;
        }
        throw error; // session kept; the server said it survives
      }

      if (TERMINAL_REFRESH.has(error.code)) {
        await this.clear(error.code === 'not_signed_in' ? null : (error.code as SignedOutReason));
      }
      throw error;
    }
  }
}
