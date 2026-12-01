import { LessonPlayer } from '@/components/lesson/lesson-player';

type Props = { params: Promise<{ course: string; lessonId: string }> };

export const metadata = { title: 'Lesson' };

/** /learn/[course]/[lessonId]: one lesson of a self-paced course. */
export default async function LessonPage({ params }: Props) {
  const { course, lessonId } = await params;
  return <LessonPlayer courseSlug={decodeURIComponent(course)} lessonId={lessonId} />;
}
