import { Suspense } from 'react';
import { getCourse } from '@/lib/course37-server';
import { ModuleView } from '@/components/modules/module-view';
import { CoursePlan } from '@/components/modules/other-modules';
import { Spinner } from '@/components/student/states';

type Props = { params: Promise<{ course: string; section: string }> };

/** /dashboard/[course]/videos|pdfs|embeds|exams|live|course-plan|…?moduleId=… */
export default async function ModulePage({ params }: Props) {
  const { course, section } = await params;
  const courseSlug = decodeURIComponent(course);

  // The syllabus is public course data: read on the server, cached like the catalog.
  if (section === 'course-plan') {
    const details = await getCourse(courseSlug);
    return <CoursePlan courseSlug={courseSlug} syllabus={details?.syllabus ?? []} />;
  }

  return (
    <Suspense fallback={<Spinner />}>
      <ModuleView courseSlug={courseSlug} section={section} />
    </Suspense>
  );
}
