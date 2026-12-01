/**
 * Where a signed-in student's tokens live between requests.
 *
 * - memoryTokenStore: this page only (default with the session proxy, where the
 *   refresh token stays in an HttpOnly cookie on the site's own server).
 * - localStorageTokenStore: survives reloads and is shared by tabs (default in a
 *   browser without a proxy). Readable by any script on the page.
 * - createTokenStore: anything else (Expo SecureStore, cookies on a server, …).
 */

export interface StoredSession {
  accessToken: string;
  /** Epoch ms, computed from `expiresIn` when the token was received. */
  accessTokenExpiresAt: number;
  /** null when a server-side proxy keeps it (HttpOnly cookie). */
  refreshToken: string | null;
  refreshTokenExpiresAt: string | null;
}

export interface TokenStore {
  get(): StoredSession | null | Promise<StoredSession | null>;
  set(session: StoredSession): void | Promise<void>;
  clear(): void | Promise<void>;
  /** Called when the session changes elsewhere (another tab). Returns an unsubscribe function. */
  subscribe?(listener: () => void): () => void;
}

export function memoryTokenStore(initial: StoredSession | null = null): TokenStore {
  let current = initial;
  return {
    get: () => current,
    set: (session) => {
      current = session;
    },
    clear: () => {
      current = null;
    },
  };
}

const isStoredSession = (value: unknown): value is StoredSession =>
  !!value &&
  typeof value === 'object' &&
  typeof (value as StoredSession).accessToken === 'string' &&
  typeof (value as StoredSession).accessTokenExpiresAt === 'number';

export function localStorageTokenStore(options: { key?: string; storage?: Storage } = {}): TokenStore {
  const key = options.key ?? 'course37.session';
  const storage = options.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!storage) return memoryTokenStore();

  return {
    get() {
      const raw = storage.getItem(key);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw);
        if (isStoredSession(parsed)) return parsed;
      } catch {
        // fall through: corrupt value
      }
      storage.removeItem(key);
      return null;
    },
    set(session) {
      storage.setItem(key, JSON.stringify(session));
    },
    clear() {
      storage.removeItem(key);
    },
    subscribe(listener) {
      if (typeof window === 'undefined') return () => {};
      const onStorage = (event: StorageEvent) => {
        if (event.key === key || event.key === null) listener();
      };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    },
  };
}

/** Wrap any async storage, e.g. Expo SecureStore: `createTokenStore({ get: async () => …, set, clear })`. */
export function createTokenStore(store: TokenStore): TokenStore {
  return store;
}

/** Persisted random id for this browser, sent as `deviceId` so it keeps one session. */
export function getOrCreateDeviceId(storage?: Storage, key = 'course37.deviceId'): string | undefined {
  const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!s) return undefined;
  let id = s.getItem(key);
  if (!id || id.length < 8) {
    id = randomId();
    s.setItem(key, id);
  }
  return id;
}

export function randomId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
