import type { Metadata } from 'next';
import type { Section } from '@course37/sections/types/section.types';
import { getCourses, getHomePage, getOrganization, getPage } from '@/lib/course37-server';
import { toSectionCategories, toSectionCourses, toSectionOrganization } from '@/lib/adapters';
import { findSection, toSections } from '@/lib/sections';
import { PageSections } from '@/components/sections/page-sections';

export const metadata: Metadata = { title: 'All courses', alternates: { canonical: '/courses' } };

/**
 * The course catalog. Uses the "Courses Page" from the Course37 page editor
 * when it is published; otherwise every course, in the card style of the home
 * page's course list, with category filters.
 */
export default async function CoursesPage() {
  const [org, coursesPage, homePage, courses] = await Promise.all([
    getOrganization(),
    getPage('courses'),
    getHomePage(),
    getCourses(),
  ]);
  const cards = toSectionCourses(courses);

  let sections = toSections(coursesPage?.type === 'COURSES' ? coursesPage.sections : []);
  if (!sections.length) {
    const homeStyle = findSection(toSections(homePage?.sections), 'CoursesSection')?.data ?? {};
    const catalog: Section = {
      id: 'all-courses',
      componentId: 'CoursesSection',
      name: 'All courses',
      enabled: true,
      order: 0,
      data: {
        ...homeStyle,
        title: 'All courses',
        subtitle: '',
        showCategories: true,
        filterBySpecificTag: false,
        limit: undefined,
        showBottomCta: false,
      },
    };
    sections = [catalog];
  }

  return (
    <PageSections
      sections={sections}
      organization={toSectionOrganization(org)}
      courses={cards}
      categories={toSectionCategories(cards)}
    />
  );
}
