import { upgradeSystemPageSections } from '@course37/sections/composable-pages';
import type { DashboardShellSectionData } from '@course37/sections/dashboard-page/shell/config';
import { getCourses, getHomePage, getOrganization, getPage } from '@/lib/course37-server';
import { toSectionOrganization } from '@/lib/adapters';
import { toSections } from '@/lib/sections';
import { getHeaderData, getOverlayData } from '@/lib/site-chrome';
import { StudentArea } from '@/components/student/student-area';

export const metadata = { robots: { index: false } };

/** Every signed-in page (/dashboard, /learn, /profile). */
export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const [org, homePage, dashboardPage, courses] = await Promise.all([
    getOrganization(),
    getHomePage(),
    getPage('dashboard'),
    getCourses(),
  ]);
  const homeSections = toSections(homePage?.sections);
  const saved = dashboardPage?.type === 'DASHBOARD' ? toSections(dashboardPage.sections) : [];
  const shell = upgradeSystemPageSections('DASHBOARD', saved).sections.find((s) => s.componentId === 'DashboardShellSection');

  return (
    <StudentArea
      headerData={getHeaderData(homeSections)}
      organization={toSectionOrganization(org)}
      searchCourses={courses.map((c) => ({ id: c.id, name: c.name, slug: c.slug, oneLineDescription: c.summary ?? '' }))}
      shell={(shell?.data ?? null) as Partial<DashboardShellSectionData> | null}
      floatingChat={getOverlayData(homeSections, 'FloatingChat')}
    >
      {children}
    </StudentArea>
  );
}
