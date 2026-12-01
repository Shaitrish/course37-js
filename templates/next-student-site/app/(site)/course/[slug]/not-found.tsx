import Link from 'next/link';

export default function CourseNotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-3xl font-bold text-foreground">Course not found</h1>
      <p className="text-muted-foreground">This course does not exist or is no longer offered.</p>
      <Link href="/courses" className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90">
        See all courses
      </Link>
    </div>
  );
}
