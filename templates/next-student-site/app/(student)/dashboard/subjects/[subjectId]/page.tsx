import { SubjectHub } from '@/components/student/subject-hub';

export const metadata = { title: 'My subjects' };

/** /dashboard/subjects/[subjectId]: the subject's chapters. */
export default async function SubjectPage({ params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = await params;
  return <SubjectHub subjectId={decodeURIComponent(subjectId)} />;
}
