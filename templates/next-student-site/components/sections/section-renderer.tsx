'use client';

import React, { useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CategoryData, CourseData, Organization, Section } from '@course37/sections/types/section.types';
import { surfaceClassName, type ResolvedSurface } from '@course37/sections/utils/section-surface';
import Image from '@/components/safe-image';
import { DarkModeToggle } from '@/components/dark-mode';
import { useSession } from '@/components/course37-provider';
import { getPublicSectionComponent } from './section-map';
import { SectionReveal } from './section-reveal';

/** Breaks a section out of the page width so its background runs edge to edge. */
export const FULL_BLEED_CLASS = 'relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] w-screen max-w-none';

export interface SectionRendererProps {
  section: Section;
  organization?: Organization;
  courses?: CourseData[];
  categories?: CategoryData[];
  enrolledCourseIds?: Set<string>;
  surface?: ResolvedSurface;
  className?: string;
}

function SignedInOnly({ children }: { children: React.ReactNode }) {
  return useSession().status === 'signed_in' ? <>{children}</> : null;
}

/**
 * Renders one page-builder section exactly like the Course37 site does: same
 * component, same props, same background band and scroll reveal.
 */
function SectionRendererComponent({
  section,
  organization,
  courses = [],
  categories = [],
  enrolledCourseIds,
  surface,
  className = '',
}: SectionRendererProps) {
  const router = useRouter();
  const SectionComponent = getPublicSectionComponent(section.componentId);
  const onCourseClick = useCallback((course: { slug: string }) => router.push(`/course/${course.slug}`), [router]);

  if (!SectionComponent || section.enabled === false) return null;

  const props = {
    // Sections hide themselves when `data.enabled` is missing; the section flag decides.
    data: { enabled: true, ...section.data },
    organization,
    courses,
    categories,
    books: [],
    products: [],
    teachers: [],
    enrolledCourseIds,
    ImageComponent: Image,
    LinkComponent: Link,
    DarkModeToggle,
    onCourseClick,
  };
  const Component = SectionComponent as React.ComponentType<typeof props>;

  const rendered = (
    <SectionReveal
      className={[className, FULL_BLEED_CLASS, surfaceClassName(surface)].filter(Boolean).join(' ')}
      data-section-id={section.id}
      data-component-id={section.componentId}
    >
      <Component {...props} />
    </SectionReveal>
  );

  return section.componentId === 'EnrolledSummaryCardSection' ? <SignedInOnly>{rendered}</SignedInOnly> : rendered;
}

export const SectionRenderer = React.memo(SectionRendererComponent);
