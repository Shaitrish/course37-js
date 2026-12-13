# @course37/sdk

The JavaScript/TypeScript client for the **Course37 public API** (`/v1`). Use it to build your own student website on top of your Course37 organization. It covers your catalog and website pages, plus student sign-in and learning.

- Zero dependencies. Works in browsers, Node 18+, Bun, Deno and edge runtimes (anything with `fetch`).
- Typed responses and one error type (`Course37Error`) for every failure.
- Student sessions handled for you: tokens refresh automatically, browser tabs share one session, and other-device sign-outs are detected.

> Starting a new site? `npx create-course37-app` gives you a complete Next.js student website built on this SDK, with the same design as your Course37 site.

## Install

```bash
npm install @course37/sdk
```

## Keys

Create keys in **Course37 admin → Developer API**.

| Key | Where it can be used | Notes |
| --- | --- | --- |
| `pk_live_…` / `pk_test_…` (publishable) | Browser and server | Add every site that uses it to **Allowed websites**. |
| `sk_live_…` / `sk_test_…` (secret) | Server only | Never ship it to a browser. The API refuses it from one. |

Student sign-in on your own website needs the organization's student site set to **"Your own website" (headless mode)** in the same admin page. Catalog and website pages work in every mode.

## Quick start

### Catalog and website pages (server or browser)

```ts
import { createCourse37Client } from '@course37/sdk';

const course37 = createCourse37Client({
  apiKey: process.env.COURSE37_KEY!, // pk_… or sk_…
  session: false,                    // no student session on the server
});

const org = await course37.org.get();             // name, logo, theme, studentPortalUrl
const { data: courses } = await course37.courses.list();
const course = await course37.courses.get('hsc-physics');
const home = await course37.pages.home();          // sections from the page editor
```

### Student sign-in in the browser

**Recommended: proxy mode.** A small route on your own server keeps the long-lived refresh token in an HttpOnly cookie. The browser only ever holds the 15-minute access token.

```ts
// app/api/course37/[action]/route.ts (Next.js; any framework with Request/Response works)
import { createSessionProxy } from '@course37/sdk/proxy';

const handler = createSessionProxy({
  apiKey: process.env.COURSE37_KEY!,
  cookiePath: '/api/course37', // the path this route is mounted on
});
export const POST = (request: Request) => handler(request);
```

```ts
// in the browser
import { createCourse37Client } from '@course37/sdk';

const course37 = createCourse37Client({
  apiKey: 'pk_live_…',
  session: { mode: 'proxy', endpoint: '/api/course37' },
  onSignedOut: (reason) => console.log('signed out:', reason),
});

await course37.session.restore();   // signed in from an earlier visit?
await course37.auth.signIn({ identifier: 'student@example.com', password: '…' });

const me = await course37.me.get();
const { data: enrollments } = await course37.me.enrollments();
```

**Direct mode** keeps tokens in `localStorage` and talks to the API only. It suits apps without a server (static sites, Capacitor/Electron). Pass `session: { mode: 'direct' }`, which is the default in a browser.

### Following the session

```ts
const unsubscribe = course37.session.subscribe(() => {
  const s = course37.session.getSnapshot(); // { status: 'unknown' | 'signed_in' | 'signed_out', … }
});
```

In React, use `useSyncExternalStore(course37.session.subscribe, course37.session.getSnapshot)`.

## API

| Call | `/v1` route |
| --- | --- |
| `org.get()` | `GET /org` |
| `courses.list()`, `courses.get(slug)` | `GET /courses`, `GET /courses/:slug` |
| `pages.get(slug)`, `pages.home()` | `GET /pages/:slug` |
| `auth.sendSignupOtp(identifier)` | `POST /auth/signup/send-otp` |
| `auth.signUp({ identifier, otp, password, name })` | `POST /auth/signup` |
| `auth.signIn({ identifier, password })` | `POST /auth/signin` |
| `auth.signOut()` | `POST /auth/signout` |
| `auth.forgotPassword(identifier)`, `auth.verifyResetOtp(…)`, `auth.resetPassword(…)` | `POST /auth/password/*` |
| `me.get()` | `GET /me` |
| `me.sessions.list()`, `me.sessions.revoke(id)` | `GET /me/sessions`, `DELETE /me/sessions/:id` |
| `me.enrollments()` | `GET /me/enrollments` |
| `me.module(courseSlug, moduleId)` | `GET /me/courses/:slug/modules/:id` |
| `me.curriculum(courseSlug)` | `GET /me/courses/:slug/curriculum` |
| `me.subjects()` | `GET /me/subjects` (subjects → chapters across every enrolled course) |
| `me.subjectChapter(subjectId, chapterId)` | `GET /me/subjects/:subjectId/:chapterId` (`other` = no chapter) |
| `me.lesson(id)`, `me.completeLesson(id)` | `GET /me/lessons/:id`, `POST /me/lessons/:id/complete` |
| `me.videoProgress(id)`, `me.saveVideoProgress(id, …)` | `GET`/`POST /me/videos/:id/progress` |
| `me.paymentSummary()` | `GET /me/payments/summary` |

Every call accepts a last `{ signal }` argument for cancellation.

## Errors

Every failure throws a `Course37Error`:

```ts
import { isCourse37Error } from '@course37/sdk';

try {
  await course37.auth.signIn({ identifier, password });
} catch (error) {
  if (isCourse37Error(error)) {
    error.status;     // 401
    error.code;       // 'invalid_credentials'
    error.message;    // safe to show to the student
    error.retryAfter; // seconds, on 429
  }
}
```

Common codes:
- `invalid_api_key`, `origin_not_allowed`, `headless_mode_required`
- `invalid_credentials`, `device_limit_reached`, `invalid_otp`, `otp_expired`
- `not_enrolled`, `lesson_locked`, `not_found`, `rate_limited`
- `validation_failed`, `network_error`, `timeout`

## Sessions in detail

- The access token is refreshed 30 seconds before it expires. A request that still gets `401` is refreshed and retried once.
- Refresh tokens are single-use. Tabs coordinate through `navigator.locks`, so only one tab refreshes and the others pick up the new token.
- The session ends for good (`onSignedOut` fires) on these codes:
  - `refresh_token_reused`, when an old refresh token comes back (a possible theft), which signs that session out;
  - `refresh_token_expired`, after 30 days;
  - `session_ended`, signed out from another device or by a password reset.

## Development

From the root of [course37-js](https://github.com/Shaitrish/course37-js):

```bash
npm install
npm run build -w @course37/sdk       # dist/ (ESM + CJS + .d.ts)
npm run typecheck -w @course37/sdk
cd packages/sdk && bun test          # unit tests (needs Bun)
```

## License

MIT
