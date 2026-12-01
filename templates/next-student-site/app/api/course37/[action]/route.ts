import { createSessionProxy } from '@course37/sdk/proxy';
import { C37_API_URL, C37_PUBLISHABLE_KEY, SESSION_ENDPOINT } from '@/lib/config';

/**
 * Student sign-in, sign-up, session refresh and sign-out (POST /api/course37/<action>).
 * The refresh token is kept in an HttpOnly cookie here; the browser never sees it.
 * C37_SECRET_KEY (optional, server-only) gives these calls their own rate-limit budget.
 */
const handler = createSessionProxy({
  apiKey: process.env.C37_SECRET_KEY || C37_PUBLISHABLE_KEY,
  baseUrl: C37_API_URL,
  cookiePath: SESSION_ENDPOINT,
});

export async function POST(request: Request) {
  return handler(request);
}
