'use client';

import { useSearchParams } from 'next/navigation';
import { MODULE_TYPE_META } from '@course37/sections/course-home/module-nav';
import { OnCourse37Site, Spinner } from '@/components/student/states';
import { useEnrollment } from '@/components/student/use-student-data';
import { EmbedModule, ExamModule, LiveModule, PdfModule } from './other-modules';
import { VideoModule } from './video-module';

const TITLES: Record<string, string> = {
  assignments: 'Assignments',
  articles: 'Articles',
  exam: 'Exam',
  exams: 'Exams',
  live: 'Live classes',
};

/** Picks the page for a module route. Module types this site does not run open on Course37. */
export function ModuleView({ courseSlug, section }: { courseSlug: string; section: string }) {
  const params = useSearchParams();
  const { course } = useEnrollment(courseSlug);
  // No ?moduleId: the course's first module of this kind.
  let moduleId = params.get('moduleId');
  if (!moduleId) {
    if (course === undefined) return <Spinner />;
    moduleId = course?.modules.find((m) => MODULE_TYPE_META[m.type]?.route === section)?.id ?? null;
  }

  if (moduleId) {
    const props = { courseSlug, moduleId };
    if (section === 'videos') return <VideoModule {...props} />;
    if (section === 'pdfs') return <PdfModule {...props} />;
    if (section === 'embeds') return <EmbedModule {...props} />;
    if (section === 'exams') return <ExamModule {...props} />;
    if (section === 'live') return <LiveModule {...props} />;
  }

  const query = params.toString();
  return (
    <OnCourse37Site
      title={TITLES[section] ?? 'Course content'}
      path={`/dashboard/${encodeURIComponent(courseSlug)}/${section}${query ? `?${query}` : ''}`}
    />
  );
}
