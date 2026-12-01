'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import type { HeaderSectionData } from '@course37/sections/header-section';
import type { Organization } from '@course37/sections/types/section.types';
import { normalizeDashboardShellData, type DashboardShellSectionData } from '@course37/sections/dashboard-page/shell/config';
import { getSidebarStyleClasses } from '@course37/sections/dashboard-page/shell/sidebar-styles';
import { FloatingChat, type FloatingChatData } from '@course37/sections/floating-chat';
import { SiteHeader } from '@/components/site/site-header';
import { cn } from '@/lib/utils';
import { RequireAuth } from './require-auth';
import { StudentSidebar, courseSlugFromPath } from './student-sidebar';
import { useEnrollments } from './use-student-data';

/**
 * Frame of every student page: your site header, the dashboard sidebar
 * (a drawer on phones) and the page. Signed-out visitors are sent to /login.
 */
export function StudentArea({
  headerData,
  organization,
  searchCourses,
  shell,
  floatingChat,
  children,
}: {
  headerData?: HeaderSectionData;
  organization?: Organization;
  searchCourses: Array<{ id: string; name: string; slug: string; oneLineDescription: string }>;
  shell: Partial<DashboardShellSectionData> | null;
  floatingChat?: Record<string, unknown>;
  children: React.ReactNode;
}) {
  const cfg = normalizeDashboardShellData(shell);
  const sb = getSidebarStyleClasses(cfg.sidebarStyle);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col">
      {headerData && <SiteHeader headerData={headerData} organization={organization} courses={searchCourses} />}
      <RequireAuth>
        <MobileBar onOpen={() => setDrawerOpen(true)} />
        <div className="flex flex-1">
          <aside className={cn('sticky top-16 hidden h-[calc(100vh-4rem)] w-64 shrink-0 overflow-y-auto lg:flex', sb.panel)}>
            <StudentSidebar shell={cfg} />
          </aside>
          <main className="min-w-0 flex-1">{children}</main>
        </div>

        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
            <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
            <aside className={cn('absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto shadow-2xl', sb.panel)}>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="ml-auto mr-2 mt-2 rounded-full p-2 text-muted-foreground hover:bg-muted"
                aria-label="Close menu"
              >
                <X className="size-5" />
              </button>
              <StudentSidebar shell={cfg} onNavigate={() => setDrawerOpen(false)} />
            </aside>
          </div>
        )}
        {cfg.showContactBubble && floatingChat && (
          <FloatingChat data={floatingChat as unknown as FloatingChatData} organization={organization} />
        )}
      </RequireAuth>
    </div>
  );
}

function MobileBar({ onOpen }: { onOpen: () => void }) {
  const pathname = usePathname();
  const { data } = useEnrollments();
  const slug = courseSlugFromPath(pathname);
  const course = data?.data.find((c) => c.slug === slug);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 border-b border-border bg-card px-4 py-3 text-left lg:hidden"
    >
      <Menu className="size-5 text-primary" />
      <span className="truncate text-sm font-semibold text-foreground">{course?.name ?? 'My Courses'}</span>
    </button>
  );
}
