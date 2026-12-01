import { upgradeSystemPageSections } from '@course37/sections/composable-pages';
import { getCourses, getHomePage, getOrganization, getPage } from '@/lib/course37-server';
import { toSectionCategories, toSectionCourses, toSectionOrganization } from '@/lib/adapters';
import { findSection, toSections } from '@/lib/sections';
import { DashboardHome } from '@/components/student/dashboard-home';

export const metadata = { title: 'My courses' };

/** /dashboard: the "Student Dashboard" page designed in the Course37 page editor. */
export default async function DashboardPage() {
  const [org, dashboardPage, homePage, courses] = await Promise.all([
    getOrganization(),
    getPage('dashboard'),
    getHomePage(),
    getCourses(),
  ]);
  const saved = dashboardPage?.type === 'DASHBOARD' ? toSections(dashboardPage.sections) : [];
  const { sections } = upgradeSystemPageSections('DASHBOARD', saved);
  // "Available courses" cards use the home page's course-card style.
  const homeCourses = findSection(toSections(homePage?.sections), 'CoursesSection');
  const cards = toSectionCourses(courses);

  return (
    <DashboardHome
      sections={sections}
      organization={toSectionOrganization(org)}
      courseCard={{
        componentType: String((homeCourses?.data as { componentType?: string } | undefined)?.componentType ?? 'standard'),
        sectionData: (homeCourses?.data as Record<string, unknown> | undefined) ?? null,
      }}
      courses={cards}
      categories={toSectionCategories(cards)}
      currency={org?.locale?.currency ?? null}
    />
  );
}
