'use client';

import { useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import type { V1Curriculum } from '@course37/sdk';
import { CourseDetailProviderBase } from '@course37/sections/course-page/context';
import { CourseStickyEnrollBar, CourseVideoDialog } from '@course37/sections/course-page/page-chrome';
import { localSelectionStorage } from '@course37/sections/course-page/use-course-selection';
import { NO_OWNERSHIP, telHref, type OwnedSets } from '@course37/sections/course-page/derive';
import type {
  CourseDetailCourse,
  CurriculumChapter,
  PublicReviewPage,
} from '@course37/sections/course-page/types';
import type { CategoryData, CourseData, Organization, Section } from '@course37/sections/types/section.types';
import { LAYOUT_SECTION_IDS, resolveSectionSurfaces } from '@course37/sections/utils/section-surface';
import { useCourse37, useResource, useSession } from '@/components/course37-provider';
import { SectionRenderer } from '@/components/sections/section-renderer';
import { portalUrl } from '@/lib/portal';

/** The public API has no reviews list yet: review sections show their empty state. */
const NO_REVIEWS = async (): Promise<PublicReviewPage> => ({ items: [], total: 0, summary: { average: 0, count: 0 } });

const toChapters = (curriculum: V1Curriculum): CurriculumChapter[] =>
  curriculum.modules.map((module) => ({
    id: module.id,
    name: module.name,
    description: module.description,
    lessons: module.lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      durationSec: lesson.durationSec,
      isPreview: lesson.isPreview,
    })),
  }));

/**
 * The course page: the shared course sections inside the course context
 * (selection, prices, enroll buttons). Enrolling opens checkout on your
 * Course37 site; "Go to course" opens this site's dashboard.
 */
export function CourseDetail({
  course,
  sections,
  organization,
  courses,
  categories,
}: {
  course: CourseDetailCourse;
  sections: Section[];
  organization?: Organization;
  courses: CourseData[];
  categories: CategoryData[];
}) {
  const router = useRouter();
  const { client, org } = useCourse37();
  const signedIn = useSession().status === 'signed_in';

  // What the signed-in student already owns (hides "Enroll", shows "Go to course").
  const { data: enrollments } = useResource(signedIn ? 'enrollments' : null, () => client.me.enrollments());
  const enrolledKey = (enrollments?.data ?? []).map((e) => e.id).join(',');
  const owned = useMemo<OwnedSets>(
    () => (enrolledKey ? { courseIds: new Set(enrolledKey.split(',')), bookIds: new Set() } : NO_OWNERSHIP),
    [enrolledKey],
  );
  const enrolled = !!course.id && owned.courseIds.has(course.id);

  // Self-paced lesson list: the public API has no outline for visitors, so it
  // shows for enrolled students only.
  const wantsCurriculum =
    course.deliveryType === 'SELF_PACED' &&
    sections.some((s) => s.componentId === 'CourseCurriculumSection' && s.enabled !== false);
  const { data: curriculumData, loading: curriculumLoading } = useResource(
    wantsCurriculum && enrolled && course.slug ? `curriculum:${course.slug}` : null,
    () => client.me.curriculum(course.slug!),
  );
  const curriculum = useMemo(
    () => ({ chapters: curriculumData ? toChapters(curriculumData) : [], loading: curriculumLoading }),
    [curriculumData, curriculumLoading],
  );

  const onEnroll = useCallback(
    (checkoutPath: string) => {
      const url = portalUrl(org, checkoutPath);
      if (url) window.location.href = url;
    },
    [org],
  );
  const onCall = useCallback((phone: string) => {
    window.location.href = telHref(phone);
  }, []);
  const onGoToCourse = useCallback((href: string) => router.push(href), [router]);

  const visible = useMemo(
    () =>
      sections
        .filter((s) => s.enabled !== false && !LAYOUT_SECTION_IDS.has(s.componentId))
        .sort((a, b) => a.order - b.order),
    [sections],
  );
  // One background for the course blocks; only sections pinned to a tint stand out.
  const surfaces = useMemo(() => resolveSectionSurfaces(visible, { alternate: false }), [visible]);

  return (
    <CourseDetailProviderBase
      mode="live"
      course={course}
      sections={sections}
      owned={owned}
      directEnrolled={enrolled}
      storage={localSelectionStorage}
      curriculum={curriculum}
      loadReviews={NO_REVIEWS}
      onEnroll={onEnroll}
      onCall={onCall}
      onGoToCourse={onGoToCourse}
    >
      {/* Every block on one page width (.c37-align-edges in the shared styles). */}
      <div className="c37-align-edges">
        {visible.map((section) => (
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
      <CourseStickyEnrollBar />
      <CourseVideoDialog />
    </CourseDetailProviderBase>
  );
}
