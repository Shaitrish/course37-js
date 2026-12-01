'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  createCourse37Client,
  type Course37Client,
  type SessionSnapshot,
  type V1Organization,
} from '@course37/sdk';
import { C37_API_URL, C37_PUBLISHABLE_KEY, SESSION_ENDPOINT } from '@/lib/config';

interface Course37ContextValue {
  client: Course37Client;
  /** Your organization (read on the server in app/layout.tsx). */
  org: V1Organization | null;
}

const Course37Context = createContext<Course37ContextValue | null>(null);

// ---------------------------------------------------------------------------
// A tiny cache for data loaded in the browser (the student's own data).
// Keyed by string; cleared on sign-in/sign-out so one student never sees
// another's data. Swap in React Query/SWR if you prefer.
// ---------------------------------------------------------------------------
type Entry = { data?: unknown; error?: unknown; promise?: Promise<unknown>; stale?: boolean };
const resources = new Map<string, Entry>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Fetch into the cache. Old data stays visible until the new answer arrives. */
function fetchInto(key: string, load: () => Promise<unknown>) {
  const previous = resources.get(key)?.data;
  const promise: Promise<unknown> = load().then(
    (data) => {
      // Ignore answers to requests that were cleared or superseded meanwhile.
      if (resources.get(key)?.promise !== promise) return;
      resources.set(key, { data });
      notify();
    },
    (error) => {
      if (resources.get(key)?.promise !== promise) return;
      // A failed refresh keeps what the student already sees.
      resources.set(key, previous !== undefined ? { data: previous } : { error });
      notify();
    },
  );
  resources.set(key, { data: previous, promise });
}

export function clearResources() {
  resources.clear();
  notify();
}

/** Load this key again (components using it refetch; they keep showing the old data meanwhile). */
export function invalidateResource(key: string) {
  const entry = resources.get(key);
  if (!entry) return;
  resources.set(key, { data: entry.data, stale: true });
  notify();
}

/**
 * Load data once per key and share it between components. Pass `null` as the
 * key to wait (e.g. until the student is signed in).
 */
export function useResource<T>(key: string | null, load: () => Promise<T>) {
  const [version, rerender] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    const listener = () => rerender((n) => n + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  // Runs on key changes and after every cache change, so cleared or
  // invalidated keys load again while a component still shows them.
  useEffect(() => {
    if (!key) return;
    const entry = resources.get(key);
    if (entry && !entry.stale) return;
    fetchInto(key, loadRef.current);
  }, [key, version]);

  const entry = key ? resources.get(key) : undefined;
  const reload = useCallback(() => {
    if (key) invalidateResource(key);
  }, [key]);
  return {
    data: entry?.data as T | undefined,
    error: entry?.error,
    loading: !!key && entry?.data === undefined && entry?.error === undefined,
    reload,
  };
}

export function Course37Provider({ org, children }: { org: V1Organization | null; children: React.ReactNode }) {
  const [client] = useState(() =>
    createCourse37Client({
      apiKey: C37_PUBLISHABLE_KEY,
      baseUrl: C37_API_URL,
      // Sign-in, refresh and sign-out go through this site's own server
      // (app/api/course37/[action]/route.ts), which keeps the refresh token in an
      // HttpOnly cookie. The browser only ever holds the 15-minute access token.
      session: { mode: 'proxy', endpoint: SESSION_ENDPOINT },
      onSignedOut: () => clearResources(),
    }),
  );

  useEffect(() => {
    // Signed in from an earlier visit? (one call to /api/course37/session)
    client.session.restore().catch(() => undefined);
  }, [client]);

  return <Course37Context.Provider value={{ client, org }}>{children}</Course37Context.Provider>;
}

export function useCourse37(): Course37ContextValue {
  const value = useContext(Course37Context);
  if (!value) throw new Error('useCourse37 must be used inside <Course37Provider>');
  return value;
}

const UNKNOWN: SessionSnapshot = { status: 'unknown' };

/** 'unknown' until the first check finishes, then 'signed_in' or 'signed_out'. */
export function useSession(): SessionSnapshot {
  const { client } = useCourse37();
  return useSyncExternalStore(client.session.subscribe, client.session.getSnapshot, () => UNKNOWN);
}
