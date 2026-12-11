# Your Course37 student website

A complete student website for your Course37 organization that runs on **your own domain**, and the code is yours to change. Out of the box it looks like your Course37 site:
- **Pages and sections:** the ones you designed in the Course37 page editor;
- **Look:** your theme colours, fonts and corner radius;
- **Data:** your courses, prices and student accounts.

Built with Next.js 16, React 19, Tailwind CSS 4 and [`@course37/sdk`](https://www.npmjs.com/package/@course37/sdk). Works with npm, pnpm and Bun. With Yarn 2+, set `nodeLinker: node-modules`, because the styles read the section library from `node_modules`.

## Start

```bash
npx create-course37-app my-school-site
cd my-school-site
npm run dev            # http://localhost:3000
```

The command asks for your **publishable key** (`pk_live_…`), checks it with Course37 and writes `.env.local`. To set up by hand instead, copy `.env.example` to `.env.local` and fill it in.

### In Course37 admin → Integrations → Developer API

1. **Create a publishable key**: the key this site uses.
2. **Allowed websites**: add every address the site runs on, for example `http://localhost:3000` and `https://learn.your-school.com`.
3. **Student site → "Your own website" (headless mode)**: needed for student sign-in and the student area. Until then the public pages work and sign-in explains what is missing.

## What is included

| Page | Route | Data |
| --- | --- | --- |
| Home | `/` | Your Course37 home page (sections, header, footer, announcement bar, chat button) |
| Custom pages | `/[slug]` | Any page built in the page editor (`/about`, `/privacy-policy`, …) |
| Course catalog | `/courses` | Your "Courses Page", or every course in your home page's card style |
| Course details | `/course/[slug]` | Your "Course Details Page" layout, with price, enroll card and instructors |
| Sign in / sign up / reset password | `/login` | Your "Login Page" style; codes by SMS or email |
| Student dashboard | `/dashboard` | Your "Student Dashboard" sections and sidebar settings |
| Course home | `/dashboard/[course]` | Modules, recent videos, live classes, self-paced progress |
| Videos, PDFs, embeds | `/dashboard/[course]/videos` … | Player with resume and watch progress |
| Exams, live classes | `/dashboard/[course]/exams`, `/live` | Listed here; taken or joined on your Course37 site |
| Lessons (self-paced) | `/learn/[course]/[lesson]` | Lesson blocks, "Mark as complete", previous/next |
| Profile | `/profile` | Details, signed-in devices (sign out others), payments |

These open on your Course37 site, where the student signs in with the same account:
- **checkout and paying dues;**
- **taking exams, assignments and joining live classes;**
- certificates, orders and the community.

## Make it yours

Everything is ordinary Next.js code. Change anything.

| To change | Edit |
| --- | --- |
| Colours, fonts, radius for all pages | Course37 admin → Theme (applied automatically), or the tokens in `app/globals.css` |
| Page content and section order | The Course37 page editor; this site shows what you publish |
| How one kind of section looks | `components/sections/section-map.tsx`: map its `componentId` to your own component |
| Header, footer, announcement bar | `components/site/` |
| Sign-in screens and their text | `components/auth/login-form.tsx` |
| Student sidebar and pages | `components/student/`, `components/modules/`, `components/lesson/` |
| Video player | `components/player/` |
| New pages | Add them under `app/(site)/` (public) or `app/(student)/` (signed-in) |

### How data flows

- **Public data:** organization, courses and pages are read on the server (`lib/course37-server.ts`). They are cached for `C37_REVALIDATE_SECONDS` (default 60), so changes in Course37 show up within a minute.
- **The student's own data** is loaded in the browser with their token (`components/course37-provider.tsx`, `useResource`).
- **Sign-in:** goes through this site's server (`app/api/course37/[action]/route.ts`). The long-lived refresh token stays in an HttpOnly cookie that page scripts cannot read. The browser holds only a 15-minute access token.

## Deploy

Any host that runs Next.js works (Vercel, Netlify, a Node server, Docker).

1. Set the variables from `.env.example` in your host's settings.
2. Add the live address to **Allowed websites**.
3. Use HTTPS. Session cookies are marked `Secure` there.

`C37_SECRET_KEY` (optional, server-only) gives the sign-in route its own rate-limit budget. Never put a secret key in a `NEXT_PUBLIC_` variable.

## Current limits

These come from the current public API and are planned to improve:

- **Theme:** the background tone and custom CSS set in Course37 are not applied yet.
- **Course pages:** have no reviews list and no per-course page additions.
- **Dashboard:** "Today & upcoming" is empty, and course access links (group, Zoom, …) are not shown.
- **Subject browse:** a Course Modules section set to "Students browse by: Subjects" shows module cards here, because the subject → chapter outline is not in the public API yet.
- **Class routine:** the weekly routine page is not included yet; it needs a routine endpoint in the public API.
- **Language:** text written into this template is English. Translate it in the components, or add `next-intl`.

## License

MIT
