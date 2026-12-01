import type { Metadata } from 'next';
import { Suspense } from 'react';
import type { LoginSectionData } from '@course37/sections/login-section';
import { getOrganization, getPage } from '@/lib/course37-server';
import { findSection, toSections } from '@/lib/sections';
import { LoginForm } from '@/components/auth/login-form';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

/** Student sign-in / sign-up, in the "Login Page" style chosen in the Course37 page editor. */
export default async function LoginPage() {
  const [org, loginPage] = await Promise.all([getOrganization(), getPage('login')]);
  const saved = loginPage?.type === 'LOGIN' ? findSection(toSections(loginPage.sections), 'LoginSection') : undefined;
  const design = (saved?.data ?? {}) as Partial<LoginSectionData>;

  return (
    <Suspense>
      <LoginForm design={design} organization={org ? { name: org.name, logo: org.logo } : null} />
    </Suspense>
  );
}
