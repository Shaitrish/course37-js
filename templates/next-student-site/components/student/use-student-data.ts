'use client';

import { useMemo } from 'react';
import type { V1Enrollment } from '@course37/sdk';
import { useCourse37, useResource, useSession } from '@/components/course37-provider';

/** The signed-in student's courses (shared by every student page; one request). */
export function useEnrollments() {
  const { client } = useCourse37();
  const signedIn = useSession().status === 'signed_in';
  return useResource(signedIn ? 'enrollments' : null, () => client.me.enrollments());
}

/** One enrolled course by slug: `undefined` while loading, `null` when not enrolled. */
export function useEnrollment(slug: string | undefined): { course: V1Enrollment | null | undefined; error: unknown } {
  const { data, error } = useEnrollments();
  const course = useMemo(() => {
    if (!data) return undefined;
    return data.data.find((c) => c.slug === slug) ?? null;
  }, [data, slug]);
  return { course, error };
}

/** The signed-in student's profile. */
export function useMe() {
  const { client } = useCourse37();
  const signedIn = useSession().status === 'signed_in';
  return useResource(signedIn ? 'me' : null, () => client.me.get());
}

/** Subjects → chapters merged over every enrolled course ("My subjects"). */
export function useSubjectHub() {
  const { client } = useCourse37();
  const signedIn = useSession().status === 'signed_in';
  return useResource(signedIn ? 'subjects' : null, () => client.me.subjects());
}
