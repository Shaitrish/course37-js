import { cache } from 'react';
import { createCourse37Client, isCourse37Error, type Course37Client } from '@course37/sdk';
import { C37_API_URL, C37_PUBLISHABLE_KEY, REVALIDATE_SECONDS } from './config';

/**
 * Server-side reads of your public Course37 data (organization, catalog,
 * website pages). Cached by Next for REVALIDATE_SECONDS, and memoized per
 * request so a page and its layout share one call.
 *
 * Student data is never read here: it is loaded in the browser with the
 * student's own token (see components/course37-provider.tsx).
 */
let client: Course37Client | undefined;
// Created on first read, inside orNull: a missing or malformed key is logged and the
// pages fall back to empty data instead of failing the build.
const api = () =>
  (client ??= createCourse37Client({
    apiKey: C37_PUBLISHABLE_KEY,
    baseUrl: C37_API_URL,
    session: false,
    fetch: (input, init) =>
      fetch(input, { ...init, next: { revalidate: REVALIDATE_SECONDS } } as RequestInit),
  }));

/** Why the publishable key can't be used (missing or malformed), or null when it can. */
export function keyProblem(): string | null {
  try {
    api();
    return null;
  } catch (error) {
    return isCourse37Error(error) ? error.message : String(error);
  }
}

/** null for "not found"; other failures are logged and treated as empty. */
async function orNull<T>(load: () => Promise<T>, what: string): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    if (isCourse37Error(error) && error.code === 'not_found') return null;
    console.error(`[course37] ${what} failed:`, isCourse37Error(error) ? `${error.code}: ${error.message}` : error);
    return null;
  }
}

export const getOrganization = cache(() => orNull(() => api().org.get(), 'GET /v1/org'));

export const getCourses = cache(async () => (await orNull(() => api().courses.list(), 'GET /v1/courses'))?.data ?? []);

export const getCourse = cache((slug: string) => orNull(() => api().courses.get(slug), `GET /v1/courses/${slug}`));

/** A published page (null when the org has not published one with this slug). */
export const getPage = cache((slug: string) => orNull(() => api().pages.get(slug), `GET /v1/pages/${slug}`));

export const getHomePage = cache(() => getPage('home'));
