/** Read once from the environment (see .env.example). */
export const C37_API_URL = (process.env.NEXT_PUBLIC_C37_API_URL ?? 'https://api.course37.com').replace(/\/+$/, '');
export const C37_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_C37_PUBLISHABLE_KEY ?? '';
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
/** Seconds the server keeps catalog/website data before asking Course37 again. */
export const REVALIDATE_SECONDS = Number(process.env.C37_REVALIDATE_SECONDS ?? 60) || 60;
/** Where the session proxy route lives (app/api/course37/[action]/route.ts). */
export const SESSION_ENDPOINT = '/api/course37';
