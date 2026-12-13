import { SubjectHub } from '@/components/student/subject-hub';

export const metadata = { title: 'My subjects' };

/** /dashboard/subjects/[subjectId]/[chapterId]: the chapter's content from every course (`other` = no chapter). */
export default async function ChapterPage({ params }: { params: Promise<{ subjectId: string; chapterId: string }> }) {
  const { subjectId, chapterId } = await params;
  return <SubjectHub subjectId={decodeURIComponent(subjectId)} chapterId={decodeURIComponent(chapterId)} />;
}
