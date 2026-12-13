import { SubjectHub } from '@/components/student/subject-hub';

export const metadata = { title: 'My subjects' };

/** /dashboard/subjects: every subject across the student's courses. */
export default function SubjectsPage() {
  return <SubjectHub />;
}
