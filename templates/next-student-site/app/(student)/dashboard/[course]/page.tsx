import { upgradeSystemPageSections } from '@course37/sections/composable-pages';
import { getOrganization, getPage } from '@/lib/course37-server';
import { toSectionOrganization } from '@/lib/adapters';
import { toSections } from '@/lib/sections';
import { CourseHome } from '@/components/student/course-home';

type Props = { params: Promise<{ course: string }> };

/** /dashboard/[course]: the "Course Home Page" designed in the Course37 page editor. */
export default async function CourseHomePage({ params }: Props) {
  const { course } = await params;
  const [org, page] = await Promise.all([getOrganization(), getPage('course-home')]);
  const saved = page?.type === 'COURSE_HOME' ? toSections(page.sections) : [];
  const { sections } = upgradeSystemPageSections('COURSE_HOME', saved);
  return <CourseHome courseSlug={decodeURIComponent(course)} sections={sections} organization={toSectionOrganization(org)} />;
}
