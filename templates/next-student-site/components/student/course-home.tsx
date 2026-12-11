'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, GraduationCap } from 'lucide-react';
import type { V1Enrollment, V1ModuleContent } from '@course37/sdk';
import { CourseHomeContextProvider, type CourseHomeContextValue } from '@course37/sections/course-home/context';
import { buildAccessLinks, buildModuleCards, buildSchedule, isSelfPaced } from '@course37/sections/course-home/derive';
import { DEFAULT_COURSE_HOME_LABELS } from '@course37/sections/course-home/labels';
import type { CourseHomeCourse } from '@course37/sections/course-home/types';
import type { Organization, Section } from '@course37/sections/types/section.types';
import { LAYOUT_SECTION_IDS, resolveSectionSurfaces } from '@course37/sections/utils/section-surface';
import { useCourse37, useResource } from '@/components/course37-provider';
import { SectionRenderer } from '@/components/sections/section-renderer';
import { portalUrl } from '@/lib/portal';
import { ApiError, Spinner } from './states';
import { useEnrollment } from './use-student-data';

const enabled = (sections: Section[], ...ids: string[]) =>
  sections.some((s) => s.enabled !== false && ids.includes(s.componentId));

const VIDEO_TYPES = new Set(['VIDEO', 'PRE_RECORDING']);

/** The enrolled course as the course-home sections read it. */
function toCourseHomeCourse(course: V1Enrollment): CourseHomeCourse {
  return {
    id: course.id,
    name: course.name,
    slug: course.slug,
    thumbnail: course.thumbnail,
    oneLineDescription: course.summary,
    deliveryType: course.deliveryType,
    startDate: course.startDate,
    endDate: course.endDate,
    classTime: null,
    courseModules: course.modules.map((m) => ({ id: m.id, name: m.name, type: m.type, icon: m.icon, linkUrl: m.linkUrl, order: m.order })),
    reviewsEnabled: false,
    accessInformation: null,
  };
}

/**
 * /dashboard/[course]: header, modules, recent videos, live classes and the
 * self-paced progress/curriculum, from the student's own data.
 * Not in the public API yet: access links (group, Zoom, …), reviews and the
 * certificate. Those sections show their empty state.
 */
export function CourseHome({ courseSlug, sections, organization }: { courseSlug: string; sections: Section[]; organization?: Organization }) {
  const router = useRouter();
  const { client, org } = useCourse37();
  const { course, error } = useEnrollment(courseSlug);

  const selfPaced = course ? isSelfPaced({ deliveryType: course.deliveryType }) : false;
  const modules = course?.modules ?? [];
  const videoModules = modules.filter((m) => VIDEO_TYPES.has(m.type)).slice(0, 3);
  const liveModules = modules.filter((m) => m.type === 'LIVE_SESSION').slice(0, 3);
  const needVideos = !!course && !selfPaced && videoModules.length > 0 && enabled(sections, 'CourseHomeVideosSection');
  const needLive = !!course && !selfPaced && liveModules.length > 0 && enabled(sections, 'CourseHomeLiveSection');
  const needCurriculum = !!course && selfPaced && enabled(sections, 'CourseHomeProgressSection', 'CourseHomeCurriculumSection');

  const loadModules = (ids: string[]) => () => Promise.all(ids.map((id) => client.me.module(courseSlug, id)));
  const videos = useResource<V1ModuleContent[]>(
    needVideos ? `modules:${courseSlug}:${videoModules.map((m) => m.id).join(',')}` : null,
    loadModules(videoModules.map((m) => m.id)),
  );
  const live = useResource<V1ModuleContent[]>(
    needLive ? `modules:${courseSlug}:${liveModules.map((m) => m.id).join(',')}` : null,
    loadModules(liveModules.map((m) => m.id)),
  );
  const curriculum = useResource(needCurriculum ? `curriculum:${courseSlug}` : null, () => client.me.curriculum(courseSlug));

  const value = useMemo<CourseHomeContextValue | null>(() => {
    if (!course) return null;
    const home = toCourseHomeCourse(course);
    const labels = DEFAULT_COURSE_HOME_LABELS;

    // Newest eight videos across the course's video modules (remember which module each is in).
    const moduleOfVideo = new Map<string, string>();
    const recentVideos = (videos.data ?? [])
      .flatMap((content) =>
        content.type === 'VIDEO' || content.type === 'PRE_RECORDING'
          ? content.items.map((v) => {
              moduleOfVideo.set(v.id, content.id);
              return v;
            })
          : [],
      )
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      // The videos section shows up to 8 (this week's classes always show).
      .slice(0, 8)
      .map((v) => ({
        id: v.id,
        name: v.name,
        thumbnail: v.thumbnail ?? (v.playback?.youtubeId ? `https://img.youtube.com/vi/${v.playback.youtubeId}/mqdefault.jpg` : null),
        duration: v.durationSec ? `${Math.round(v.durationSec / 60)} min` : null,
        subjectName: v.subject?.name ?? null,
        createdAt: v.createdAt,
      }));

    const liveItems = (live.data ?? [])
      .flatMap((content) => (content.type === 'LIVE_SESSION' ? content.items : []))
      .filter((s) => ['SCHEDULED', 'LIVE', 'STARTING'].includes(s.status) && s.startsAt)
      .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!))
      .map((s) => ({ id: s.id, title: s.title, status: s.status, scheduledStartTime: s.startsAt! }));

    const firstVideoModule = videoModules[0];
    return {
      mode: 'live',
      labels,
      course: home,
      canAccessContent: true,
      modules: buildModuleCards(home),
      links: buildAccessLinks(home, [], labels.linkLabel),
      schedule: buildSchedule(null),
      videos: { items: recentVideos, loading: needVideos && videos.loading },
      live: { items: liveItems, loading: needLive && live.loading },
      selfPaced: {
        loading: needCurriculum && curriculum.loading,
        progress: curriculum.data?.progress ?? null,
        chapters: curriculum.data?.modules.map((m) => ({
          id: m.id,
          name: m.name,
          lessons: m.lessons.map((l) => ({ id: l.id, title: l.title, completed: l.completed, locked: l.locked, isPreview: l.isPreview })),
        })),
      },
      slots: {},
      actions: {
        back: () => router.push('/dashboard'),
        openModule: (card) => {
          if (card.externalUrl) window.open(card.externalUrl, '_blank', 'noopener,noreferrer');
          else router.push(card.href);
        },
        openVideo: (v) => {
          const moduleId = moduleOfVideo.get(v.id) ?? firstVideoModule?.id;
          router.push(`/dashboard/${course.slug}/videos?moduleId=${moduleId}&video=${v.id}`);
        },
        viewAllVideos: () => {
          if (firstVideoModule) router.push(`/dashboard/${course.slug}/videos?moduleId=${firstVideoModule.id}`);
        },
        joinLive: (c) => {
          const url = portalUrl(org, `/dashboard/${course.slug}/live/${c.id}`);
          if (url) window.open(url, '_blank', 'noopener,noreferrer');
        },
        openLesson: (id) => router.push(`/learn/${course.slug}/${id}`),
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course, videos.data, videos.loading, live.data, live.loading, curriculum.data, curriculum.loading, needVideos, needLive, needCurriculum, org, router]);

  const visible = useMemo(
    () =>
      sections
        .filter((s) => s.enabled !== false && !LAYOUT_SECTION_IDS.has(s.componentId))
        .sort((a, b) => a.order - b.order),
    [sections],
  );
  const surfaces = useMemo(() => resolveSectionSurfaces(visible, { alternate: false }), [visible]);

  if (error) return <ApiError error={error} />;
  if (course === undefined) return <Spinner label="Loading your course…" />;
  if (!course || !value) return <NotEnrolled />;

  return (
    <CourseHomeContextProvider value={value}>
      <div className="c37-contained c37-align-edges pb-8" style={{ overflowAnchor: 'none' }}>
        {visible.map((section) => (
          <SectionRenderer key={section.id} section={section} organization={organization} surface={surfaces[section.id]} />
        ))}
      </div>
    </CourseHomeContextProvider>
  );
}

function NotEnrolled() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <div className="mx-auto mb-5 flex size-20 items-center justify-center rounded-2xl bg-muted">
          <GraduationCap className="size-10 text-muted-foreground/60" />
        </div>
        <h2 className="mb-2 text-xl font-bold text-foreground">Course not found</h2>
        <p className="mb-5 text-sm text-muted-foreground">You are not enrolled in this course, or it is no longer available.</p>
        <Link href="/dashboard" className="inline-flex h-11 items-center rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground">
          <ArrowLeft className="mr-2 size-4" />
          Back to my courses
        </Link>
      </div>
    </div>
  );
}
