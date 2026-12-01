import { cache } from 'react';
import { createCourse37Client, isCourse37Error } from '@course37/sdk';
import { C37_API_URL, C37_PUBLISHABLE_KEY, REVALIDATE_SECONDS } from './config';

/**
 * Server-side reads of your public Course37 data (organization, catalog,
 * website pages). Cached by Next for REVALIDATE_SECONDS, and memoized per
 * request so a page and its layout share one call.
 *
 * Student data is never read here: it is loaded in the browser with the
 * student's own token (see components/course37-provider.tsx).
 */
const client = createCourse37Client({
  apiKey: C37_PUBLISHABLE_KEY,
  baseUrl: C37_API_URL,
  session: false,
  fetch: (input, init) =>
    fetch(input, { ...init, next: { revalidate: REVALIDATE_SECONDS } } as RequestInit),
});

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

export const getOrganization = cache(() => orNull(() => client.org.get(), 'GET /v1/org'));

export const getCourses = cache(async () => (await orNull(() => client.courses.list(), 'GET /v1/courses'))?.data ?? []);

export const getCourse = cache((slug: string) => orNull(() => client.courses.get(slug), `GET /v1/courses/${slug}`));

/** A published page (null when the org has not published one with this slug). */
export const getPage = cache((slug: string) => orNull(() => client.pages.get(slug), `GET /v1/pages/${slug}`));

export const getHomePage = cache(() => getPage('home'));
