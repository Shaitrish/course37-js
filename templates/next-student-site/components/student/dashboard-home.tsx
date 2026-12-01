'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { DashboardContextProvider, type DashboardContextValue } from '@course37/sections/dashboard-page/context';
import { availableCourses } from '@course37/sections/dashboard-page/derive';
import { DEFAULT_DASHBOARD_LABELS } from '@course37/sections/dashboard-page/labels';
import type { CategoryData, CourseData, Organization, Section } from '@course37/sections/types/section.types';
import { LAYOUT_SECTION_IDS, resolveSectionSurfaces } from '@course37/sections/utils/section-surface';
import { formatPrice } from '@course37/sections/utils/currency';
import { useCourse37, useResource } from '@/components/course37-provider';
import { SectionRenderer } from '@/components/sections/section-renderer';
import { portalUrl } from '@/lib/portal';
import { ApiError } from './states';
import { useEnrollments, useMe } from './use-student-data';

const SHELL_ID = 'DashboardShellSection';

/** Card settings for "Available courses", from the home page's course list. */
function cardDataOf(componentType: string, raw: Record<string, unknown> | null): Record<string, unknown> {
  const data = raw ?? {};
  const compact = componentType === 'compact-list';
  const bool = (key: string, fallback: boolean) => (typeof data[key] === 'boolean' ? (data[key] as boolean) : fallback);
  const num = (key: string, fallback: number) => (typeof data[key] === 'number' ? (data[key] as number) : fallback);
  return {
    showThumbnail: bool('showThumbnail', true),
    showDescription: bool('showDescription', true),
    showPrice: bool('showPrice', !compact),
    showDuration: bool('showDuration', false),
    showStudentCount: bool('showStudentCount', !compact),
    showSeatsAvailable: bool('showSeatsAvailable', false),
    showTags: bool('showTags', !compact),
    maxTagsDisplay: num('maxTagsDisplay', 2),
    descriptionMaxLines: num('descriptionMaxLines', 2),
    imageAspect: data.imageAspect === 'square' || data.imageAspect === 'wide' ? data.imageAspect : 'video',
  };
}

/**
 * /dashboard: the dashboard sections (welcome, my courses, available courses,
 * …) read the student's data from this context.
 * Not in the public API yet: today & upcoming classes/exams (shown empty).
 */
export function DashboardHome({
  sections,
  organization,
  courseCard,
  courses,
  categories,
  currency,
}: {
  sections: Section[];
  organization?: Organization;
  courseCard: { componentType: string; sectionData: Record<string, unknown> | null };
  courses: CourseData[];
  categories: CategoryData[];
  currency: string | null;
}) {
  const router = useRouter();
  const { client, org } = useCourse37();
  const { data: me } = useMe();
  const { data: enrollments, error, loading, reload } = useEnrollments();
  const { data: payments } = useResource('payments-summary', () => client.me.paymentSummary());

  const body = useMemo(
    () =>
      sections
        .filter((s) => s.enabled !== false && s.componentId !== SHELL_ID && !LAYOUT_SECTION_IDS.has(s.componentId))
        .sort((a, b) => a.order - b.order),
    [sections],
  );
  const surfaces = useMemo(() => resolveSectionSurfaces(body, { alternate: false }), [body]);

  const value = useMemo<DashboardContextValue>(() => {
    const enrolled = enrollments?.data ?? [];
    const enrolledIds = new Set(enrolled.map((c) => c.id));

    // Outstanding balance per course, dated at its earliest due date.
    const dueByCourse: DashboardContextValue['enrolled']['dueByCourse'] = {};
    for (const next of payments?.nextPayments ?? []) {
      if (!next.course) continue;
      const current = dueByCourse[next.course.id];
      dueByCourse[next.course.id] = {
        amount: (current?.amount ?? 0) + next.amount,
        dueDate: current && current.dueDate < next.dueDate ? current.dueDate : next.dueDate,
      };
    }

    const open = (path: string) => {
      const url = portalUrl(org, path);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    };

    return {
      mode: 'live',
      labels: DEFAULT_DASHBOARD_LABELS,
      formatPrice: (amount) => formatPrice(amount, currency ?? 'BDT'),
      student: { name: me?.name, image: me?.avatar ?? null, rollNumber: me?.studentCode ?? null },
      enrolled: {
        courses: enrolled.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          thumbnail: c.thumbnail,
          oneLineDescription: c.summary,
          deliveryType: c.deliveryType,
          classTime: null,
          batchName: c.batch?.name ?? null,
        })),
        loading,
        dueByCourse,
        canAccessContent: true,
      },
      available: {
        courses: availableCourses(courses, enrolledIds, new Set()),
        loading: false,
        cardVariant: courseCard.componentType,
        cardData: cardDataOf(courseCard.componentType, courseCard.sectionData),
      },
      upcoming: { liveClasses: [], exams: [], assignments: [], loading: false },
      actions: {
        openCourse: (slug) => router.push(`/dashboard/${slug}`),
        joinLiveClass: (c) => open(`/dashboard/${c.courseSlug}/live/${c.id}`),
        openExam: (e) => open(`/dashboard/${e.courseSlug}/exam/${e.id}`),
        openAssignment: (a) => open(`/dashboard/${a.courseSlug}/assignments/${a.id}`),
        viewAllUpcoming: () => open('/dashboard/live'),
        payDue: () => open('/dashboard/payments'),
        viewCourse: (slug) => router.push(`/course/${slug}`),
        enroll: (slug) => {
          const url = portalUrl(org, `/checkout?courseSlug=${slug}`);
          if (url) window.location.href = url;
        },
      },
    };
  }, [enrollments, loading, payments, me, courses, courseCard, currency, org, router]);

  if (error) return <ApiError error={error} onRetry={reload} />;

  return (
    <DashboardContextProvider value={value}>
      {/* Beside the sidebar: sections stay in the app column, on one width. */}
      <div className="c37-contained c37-align-edges pb-8">
        {body.map((section) => (
          <SectionRenderer
            key={section.id}
            section={section}
            organization={organization}
            courses={courses}
            categories={categories}
            surface={surfaces[section.id]}
          />
        ))}
      </div>
    </DashboardContextProvider>
  );
}
