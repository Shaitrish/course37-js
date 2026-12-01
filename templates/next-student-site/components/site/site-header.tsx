'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  HeaderSection,
  type HeaderSectionData,
  type ProfileMenuItem,
} from '@course37/sections/header-section';
import type { Organization } from '@course37/sections/types/section.types';
import Image from '@/components/safe-image';
import { clearResources, useCourse37, useResource, useSession } from '@/components/course37-provider';
import { useDarkMode } from '@/components/dark-mode';

export interface HeaderSearchCourse {
  id: string;
  name: string;
  slug: string;
  oneLineDescription: string;
}

/**
 * The header your admin designed on the Course37 home page, wired to this
 * site's sign-in. Edit the labels and menu below freely.
 */
export function SiteHeader({
  headerData,
  organization,
  courses,
}: {
  headerData: HeaderSectionData;
  organization?: Organization;
  courses: HeaderSearchCourse[];
}) {
  const router = useRouter();
  const { client } = useCourse37();
  const session = useSession();
  const isLoggedIn = session.status === 'signed_in';
  const { data: me } = useResource(isLoggedIn ? 'me' : null, () => client.me.get());
  const { isDarkMode, toggleDarkMode } = useDarkMode();

  const profileMenuItems: ProfileMenuItem[] = isLoggedIn
    ? [
        { id: 'dashboard', label: 'My courses', href: '/dashboard', icon: 'LayoutDashboard' },
        { id: 'profile', label: 'Profile & devices', href: '/profile', icon: 'User' },
      ]
    : [];

  const data: HeaderSectionData = {
    ...headerData,
    isLoggedIn,
    userName: me?.name || 'Student',
    userProfileImage: me?.avatar || undefined,
    studentId: me?.studentCode || undefined,
    loginText: 'Login',
    signupText: 'Sign Up',
    logoutText: 'Logout',
    dashboardText: 'Dashboard',
    profileText: 'Profile',
    isDarkMode,
  };

  return (
    // Org custom CSS targets `[data-component-id="HeaderSection"] > header`; `contents`
    // keeps the wrapper out of layout so the sticky header still sticks.
    <div className="contents" data-component-id="HeaderSection">
      <HeaderSection
        data={data}
        organization={organization}
        ImageComponent={Image}
        LinkComponent={Link}
        onLoginClick={() => router.push('/login')}
        onSignupClick={() => router.push('/login?mode=signup')}
        onLogoutClick={async () => {
          await client.auth.signOut();
          clearResources();
          router.push('/');
        }}
        onProfileClick={() => router.push('/profile')}
        onThemeToggle={toggleDarkMode}
        courses={courses}
        blogs={[]}
        profileMenuItems={profileMenuItems}
      />
    </div>
  );
}
