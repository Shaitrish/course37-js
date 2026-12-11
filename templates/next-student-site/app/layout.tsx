import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono, Noto_Sans_Bengali } from 'next/font/google';
import { buildThemeCss, type ThemeCssInput } from '@course37/sections/utils/theme-css';
import { getThemeFontsHref } from '@course37/sections/utils/fonts';
import { getOrganization, keyProblem } from '@/lib/course37-server';
import { SITE_URL } from '@/lib/config';
import { Providers } from './providers';
import './globals.css';

// Same fonts as the Course37 student portal. Your Course37 theme's fonts load on top.
const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'], display: 'swap', preload: false });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'], display: 'swap', preload: false });
const notoBengali = Noto_Sans_Bengali({ variable: '--font-bengali', subsets: ['bengali'], display: 'swap', preload: false });

// A dismissed announcement bar stays hidden from the first paint.
const NOTIFICATION_BAR_SCRIPT = `try{if(localStorage.getItem('notification-bar-dismissed')==='true')document.documentElement.dataset.nbDismissed='1'}catch(e){}`;
const NOTIFICATION_BAR_CSS = `html[data-nb-dismissed] .c37-nb{display:none!important}html[data-nb-dismissed] .c37-nb-pad{padding-top:0!important}`;

export async function generateMetadata(): Promise<Metadata> {
  const org = await getOrganization();
  const name = org?.name ?? 'Online courses';
  const description = org?.slogan ?? undefined;
  return {
    title: { default: name, template: `%s | ${name}` },
    description,
    metadataBase: new URL(SITE_URL),
    icons: org?.logo ? { icon: org.logo, apple: org.logo } : undefined,
    openGraph: { type: 'website', siteName: name, title: name, description, url: '/' },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const org = await getOrganization();
  return { themeColor: org?.theme?.primaryColor || '#009E61', width: 'device-width', initialScale: 1 };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const org = await getOrganization();
  // Your Course37 theme (colours, fonts, corner radius) as CSS variables: the
  // same function the Course37 site uses, so both look identical.
  const themeCss = buildThemeCss((org?.theme ?? null) as ThemeCssInput | null);
  const fontHref = getThemeFontsHref(org?.theme);
  const setupProblem = keyProblem();
  const lang = org?.theme?.defaultLanguage || org?.locale?.primaryLanguage || 'en';

  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <style id="organization-theme" dangerouslySetInnerHTML={{ __html: `${themeCss}\n${NOTIFICATION_BAR_CSS}` }} />
        <script dangerouslySetInnerHTML={{ __html: NOTIFICATION_BAR_SCRIPT }} />
        {fontHref && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
            {/* eslint-disable-next-line @next/next/no-page-custom-font */}
            <link rel="stylesheet" href={fontHref} />
          </>
        )}
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} ${notoBengali.variable} antialiased`}>
        {/* Without a usable key the student area can't start; say so instead of crashing. */}
        {setupProblem ? <SetupNeeded reason={setupProblem} /> : <Providers org={org}>{children}</Providers>}
      </body>
    </html>
  );
}

function SetupNeeded({ reason }: { reason: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md space-y-2 text-center">
        <h1 className="text-xl font-semibold text-foreground">Connect this site to Course37</h1>
        <p className="text-sm text-muted-foreground">
          {reason} Set <code>NEXT_PUBLIC_C37_PUBLISHABLE_KEY</code> (see <code>.env.example</code>) and rebuild.
        </p>
      </div>
    </main>
  );
}
