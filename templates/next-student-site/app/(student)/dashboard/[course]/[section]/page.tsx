import { Suspense } from 'react';
import { ModuleView } from '@/components/modules/module-view';
import { Spinner } from '@/components/student/states';

type Props = { params: Promise<{ course: string; section: string }> };

/** /dashboard/[course]/videos|pdfs|embeds|exams|live|…?moduleId=… */
export default async function ModulePage({ params }: Props) {
  const { course, section } = await params;
  const courseSlug = decodeURIComponent(course);

  return (
    <Suspense fallback={<Spinner />}>
      <ModuleView courseSlug={courseSlug} section={section} />
    </Suspense>
  );
}
