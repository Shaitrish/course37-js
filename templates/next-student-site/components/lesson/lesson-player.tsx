'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Lock } from 'lucide-react';
import { isCourse37Error, type V1Lesson } from '@course37/sdk';
import { invalidateResource, useCourse37, useResource } from '@/components/course37-provider';
import { VideoPlayer } from '@/components/player/video-player';
import { ApiError, Spinner } from '@/components/student/states';
import { buildEmbedSrcDoc } from '@/lib/embed-utils';
import { portalUrl } from '@/lib/portal';
import { toSections } from '@/lib/sections';

/* eslint-disable @typescript-eslint/no-explicit-any */
// Lesson blocks, each in its own chunk (same set as the Course37 lesson player).
const BLOCKS: Record<string, React.ComponentType<any>> = {
  LessonVideoBlock: dynamic(() => import('@course37/sections/lesson').then((m) => m.LessonVideoBlock)),
  LessonQuizBlock: dynamic(() => import('@course37/sections/lesson').then((m) => m.LessonQuizBlock)),
  LessonPdfBlock: dynamic(() => import('@course37/sections/lesson').then((m) => m.LessonPdfBlock)),
  LessonAssignmentBlock: dynamic(() => import('@course37/sections/lesson').then((m) => m.LessonAssignmentBlock)),
  LessonEmbedBlock: dynamic(() => import('@course37/sections/lesson').then((m) => m.LessonEmbedBlock)),
  RichTextSection: dynamic(() => import('@course37/sections/richtext-section').then((m) => m.RichTextSection)),
  FAQSection: dynamic(() => import('@course37/sections/faq').then((m) => m.FAQSection)),
};

function OnSiteCard({ title, href, label }: { title: string; href: string | null; label: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
      <p className="text-sm font-medium text-foreground">{title}</p>
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          {label} <ExternalLink className="size-3.5" />
        </a>
      )}
    </div>
  );
}

/**
 * A self-paced lesson: its blocks (video, text, PDF, embed, Q&A) in order,
 * then previous/next and "Mark as complete". Quizzes and assignments inside
 * a lesson are done on your Course37 site.
 */
export function LessonPlayer({ courseSlug, lessonId }: { courseSlug: string; lessonId: string }) {
  const { client, org } = useCourse37();
  const lessonKey = `lesson:${lessonId}`;
  const curriculumKey = `curriculum:${courseSlug}`;
  const { data: lesson, error, loading, reload } = useResource(lessonKey, () => client.me.lesson(lessonId));
  const { data: curriculum } = useResource(curriculumKey, () => client.me.curriculum(courseSlug));

  const refresh = () => {
    invalidateResource(lessonKey);
    invalidateResource(curriculumKey);
  };

  const order = useMemo(() => (curriculum?.modules ?? []).flatMap((m) => m.lessons), [curriculum]);
  const index = order.findIndex((l) => l.id === lessonId);
  const prev = index > 0 ? order[index - 1] : null;
  const next = index >= 0 && index < order.length - 1 ? order[index + 1] : null;

  const extraProps = useMemo(() => {
    if (!lesson) return {};
    const portalLesson = portalUrl(org, `/learn/${courseSlug}/${lessonId}`);
    const videoById = new Map(lesson.videos.map((v) => [v.id, v]));
    const pdfById = new Map(lesson.pdfs.map((p) => [p.id, p]));
    return {
      LessonVideo: (p: { videoId: string; data?: { title?: string; description?: string } }) => {
        const video = videoById.get(p.videoId);
        if (!video) return null;
        return (
          <section>
            {p.data?.title && <h3 className="mb-2 text-lg font-semibold">{p.data.title}</h3>}
            <div className="aspect-video w-full overflow-hidden bg-black sm:rounded-xl">
              <VideoPlayer videoId={video.id} playback={video.playback} title={video.name} durationSec={video.durationSec} onCompleted={refresh} />
            </div>
            {p.data?.description && <p className="mt-2 text-sm text-muted-foreground">{p.data.description}</p>}
          </section>
        );
      },
      LessonPdf: (p: { pdfId: string }) => {
        const pdf = pdfById.get(p.pdfId);
        return pdf ? (
          <div className="overflow-hidden rounded-xl border border-border">
            <iframe src={pdf.url} title={pdf.name} className="h-[80vh] w-full bg-white" />
          </div>
        ) : null;
      },
      // Sandboxed, without this site's origin: embed code cannot reach the student's session.
      LessonEmbed: (p: { embedCode: string; data?: { title?: string } }) => (
        <iframe
          sandbox="allow-scripts allow-popups allow-forms"
          srcDoc={buildEmbedSrcDoc(p.embedCode)}
          title={p.data?.title || 'Embedded content'}
          className="min-h-[70vh] w-full rounded-xl border border-border bg-white"
        />
      ),
      LessonQuiz: (p: { data?: { title?: string } }) => (
        <OnSiteCard title={p.data?.title || 'Quiz'} href={portalLesson} label="Take the quiz" />
      ),
      LessonAssignment: (p: { data?: { title?: string } }) => (
        <OnSiteCard title={p.data?.title || 'Assignment'} href={portalLesson} label="Open assignment" />
      ),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson, org, courseSlug, lessonId]);

  if (error) {
    if (isCourse37Error(error) && error.code === 'lesson_locked') return <Locked courseSlug={courseSlug} message={error.message} />;
    return <ApiError error={error} onRetry={reload} />;
  }
  if (loading || !lesson) return <Spinner label="Loading lesson…" />;

  const blocks = toSections(lesson.sections)
    .filter((s) => s.enabled !== false)
    .sort((a, b) => a.order - b.order);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <Link href={`/dashboard/${courseSlug}`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Course home
      </Link>
      <h1 className="text-2xl font-bold text-foreground">{lesson.title}</h1>
      {lesson.summary && <p className="mt-2 text-muted-foreground">{lesson.summary}</p>}

      <div className="mt-6 space-y-6">
        {blocks.length === 0 && <p className="py-12 text-center text-muted-foreground">This lesson has no content yet.</p>}
        {blocks.map((block) => {
          const Block = BLOCKS[block.componentId];
          return Block ? <Block key={block.id} data={{ enabled: true, ...block.data }} blockId={block.id} {...extraProps} /> : null;
        })}
      </div>

      <CompletionBar
        lesson={lesson}
        courseSlug={courseSlug}
        prevId={prev?.id ?? null}
        nextId={next && !next.locked ? next.id : null}
        onCompleted={refresh}
      />
    </div>
  );
}

function CompletionBar({
  lesson,
  courseSlug,
  prevId,
  nextId,
  onCompleted,
}: {
  lesson: V1Lesson;
  courseSlug: string;
  prevId: string | null;
  nextId: string | null;
  onCompleted: () => void;
}) {
  const { client } = useCourse37();
  const complete = async () => {
    await client.me.completeLesson(lesson.id).catch(() => undefined);
    onCompleted();
  };
  return (
    <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-sm">
      {prevId ? (
        <Link href={`/learn/${courseSlug}/${prevId}`} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Previous
        </Link>
      ) : (
        <span />
      )}
      {lesson.completed ? (
        <span className="flex items-center gap-1.5 text-sm font-medium text-primary">
          <CheckCircle2 className="size-4" /> Completed
        </span>
      ) : lesson.completionMode === 'MANUAL' ? (
        <button type="button" onClick={complete} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
          Mark as complete
        </button>
      ) : (
        <span className="text-xs text-muted-foreground">Completes when you finish its activities</span>
      )}
      {nextId ? (
        <Link href={`/learn/${courseSlug}/${nextId}`} className="flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          Next <ArrowRight className="size-4" />
        </Link>
      ) : (
        <span />
      )}
    </footer>
  );
}

function Locked({ courseSlug, message }: { courseSlug: string; message: string }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-muted">
          <Lock className="size-7 text-muted-foreground" />
        </div>
        <p className="text-base font-medium text-foreground">{message}</p>
        <Link href={`/dashboard/${courseSlug}`} className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
          Back to the course
        </Link>
      </div>
    </div>
  );
}
