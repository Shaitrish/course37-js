'use client';

import { useMemo } from 'react';
import type { CategoryData, CourseData, Organization, Section } from '@course37/sections/types/section.types';
import { LAYOUT_SECTION_IDS, resolveSectionSurfaces } from '@course37/sections/utils/section-surface';
import { useCourse37, useResource, useSession } from '@/components/course37-provider';
import { SectionRenderer } from './section-renderer';

/** A page's body sections, in order, with the same background rhythm as the Course37 site. */
export function PageSections({
  sections,
  organization,
  courses = [],
  categories = [],
  alternate = true,
}: {
  sections: Section[];
  organization?: Organization;
  courses?: CourseData[];
  categories?: CategoryData[];
  /** Alternate plain/tinted bands (landing pages) or keep one background (entity pages). */
  alternate?: boolean;
}) {
  const visible = useMemo(
    () =>
      sections
        .filter((s) => s.enabled !== false && !LAYOUT_SECTION_IDS.has(s.componentId))
        .sort((a, b) => a.order - b.order),
    [sections],
  );
  const surfaces = useMemo(() => resolveSectionSurfaces(visible, { alternate }), [visible, alternate]);

  // "Enrolled" badges on course cards for a signed-in student.
  const { client } = useCourse37();
  const session = useSession();
  const { data: enrollments } = useResource(session.status === 'signed_in' ? 'enrollments' : null, () =>
    client.me.enrollments(),
  );
  const enrolledCourseIds = useMemo(() => new Set(enrollments?.data.map((e) => e.id) ?? []), [enrollments]);

  return (
    <>
      {visible.map((section) => (
        <SectionRenderer
          key={section.id}
          section={section}
          organization={organization}
          courses={courses}
          categories={categories}
          enrolledCourseIds={enrolledCourseIds}
          surface={surfaces[section.id]}
        />
      ))}
    </>
  );
}
