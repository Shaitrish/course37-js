import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { upgradeSystemPageSections } from '@course37/sections/composable-pages';
import { getCourse, getCourses, getOrganization, getPage } from '@/lib/course37-server';
import { toCourseDetailCourse, toSectionCategories, toSectionCourses, toSectionOrganization } from '@/lib/adapters';
import { toSections } from '@/lib/sections';
import { CourseDetail } from '@/components/course-page/course-detail';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const course = await getCourse(slug);
  if (!course) return { title: 'Course not found' };
  const description = course.summary ?? course.descriptionHtml?.replace(/<[^>]*>/g, '').slice(0, 160) ?? undefined;
  return {
    title: course.name,
    description,
    alternates: { canonical: `/course/${slug}` },
    openGraph: { title: course.name, description, images: course.thumbnail ? [course.thumbnail] : [] },
  };
}

/**
 * /course/[slug]: the "Course Details Page" designed in the Course37 page
 * editor (hero + enroll card, then any sections), filled with this course.
 */
export default async function CoursePage({ params }: Props) {
  const { slug } = await params;
  const [org, course, detailPage, courses] = await Promise.all([
    getOrganization(),
    getCourse(slug),
    getPage('course-detail'),
    getCourses(),
  ]);
  if (!course) notFound();

  // Not designed yet → the default course page (hero, key info, description, …).
  const saved = detailPage?.type === 'COURSE_DETAIL' ? toSections(detailPage.sections) : [];
  const { sections } = upgradeSystemPageSections('COURSE_DETAIL', saved);
  const cards = toSectionCourses(courses);

  return (
    <CourseDetail
      course={toCourseDetailCourse(course)}
      sections={sections}
      organization={toSectionOrganization(org)}
      courses={cards}
      categories={toSectionCategories(cards)}
    />
  );
}
