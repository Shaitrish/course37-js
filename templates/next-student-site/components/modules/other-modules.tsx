'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CalendarClock, ClipboardList, ExternalLink, FileText, Globe, Lock, PlayCircle, Radio } from 'lucide-react';
import type { V1EmbedItem, V1ExamItem, V1LiveSessionItem, V1PdfItem, V1SyllabusSubject } from '@course37/sdk';
import { useCourse37 } from '@/components/course37-provider';
import { buildEmbedSrcDoc } from '@/lib/embed-utils';
import { portalUrl } from '@/lib/portal';
import { cn } from '@/lib/utils';
import { formatDateTime, ModuleFrame, type ModuleProps, useModule } from './module-frame';

const rowClass = 'flex items-center gap-3 rounded-xl border border-border bg-card p-3';
const buttonClass =
  'inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90';

/** PDFs: read inline, or open in a new tab. */
export function PdfModule({ courseSlug, moduleId }: ModuleProps) {
  const { content, frame } = useModule(courseSlug, moduleId);
  const pdfs = useMemo<V1PdfItem[]>(() => (content?.type === 'PDF' ? content.items : []), [content]);
  const [openId, setOpenId] = useState<string | null>(null);
  if (frame) return frame;
  const open = pdfs.find((p) => p.id === openId && p.url);

  return (
    <ModuleFrame title={content!.name} count={pdfs.length} countLabel="files" courseSlug={courseSlug}>
      {open?.url && (
        <div className="mb-6 overflow-hidden rounded-xl border border-border">
          <iframe src={open.url} title={open.name} className="h-[80vh] w-full bg-white" />
        </div>
      )}
      <ul className="space-y-2">
        {pdfs.map((pdf) => (
          <li key={pdf.id} className={cn(rowClass, pdf.id === openId && 'border-primary')}>
            <FileText className="size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{pdf.name}</p>
              <p className="text-xs text-muted-foreground">{pdf.chapter?.name ?? pdf.subject?.name ?? pdf.category?.name ?? ''}</p>
            </div>
            {pdf.locked || !pdf.url ? (
              <Lock className="size-4 text-muted-foreground" aria-label="Locked" />
            ) : (
              <div className="flex gap-2">
                <button type="button" className={buttonClass} onClick={() => setOpenId(pdf.id === openId ? null : pdf.id)}>
                  {pdf.id === openId ? 'Close' : 'Read'}
                </button>
                <a href={pdf.url} target="_blank" rel="noopener noreferrer" className="rounded-full border border-border p-2 hover:bg-muted" aria-label="Open in a new tab">
                  <ExternalLink className="size-4" />
                </a>
              </div>
            )}
          </li>
        ))}
      </ul>
    </ModuleFrame>
  );
}

/**
 * Embeds (forms, simulations, slides…). The admin's embed code runs in a
 * sandboxed frame without this site's origin, so it cannot read the student's session.
 */
export function EmbedModule({ courseSlug, moduleId }: ModuleProps) {
  const { content, frame } = useModule(courseSlug, moduleId);
  const embeds = useMemo<V1EmbedItem[]>(() => (content?.type === 'EMBED' ? content.items : []), [content]);
  // ?embed=<id> opens that item (links from My subjects).
  const [openId, setOpenId] = useState<string | null>(useSearchParams().get('embed'));
  if (frame) return frame;
  const current = embeds.find((e) => e.id === openId) ?? embeds.find((e) => !e.locked && e.embedHtml);

  return (
    <ModuleFrame title={content!.name} count={embeds.length} countLabel="items" courseSlug={courseSlug}>
      {current?.embedHtml && (
        <div className="mb-6">
          <iframe
            key={current.id}
            sandbox="allow-scripts allow-popups allow-forms allow-presentation"
            srcDoc={buildEmbedSrcDoc(current.embedHtml)}
            title={current.name}
            className="min-h-[70vh] w-full rounded-xl border border-border bg-white"
          />
          {current.description && <p className="mt-2 text-sm text-muted-foreground">{current.description}</p>}
        </div>
      )}
      <ul className="space-y-2">
        {embeds.map((embed) => (
          <li key={embed.id}>
            <button
              type="button"
              disabled={embed.locked || !embed.embedHtml}
              onClick={() => setOpenId(embed.id)}
              className={cn(rowClass, 'w-full text-left disabled:opacity-60', embed.id === current?.id && 'border-primary')}
            >
              <Globe className="size-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{embed.name}</span>
              {embed.locked && <Lock className="size-4 text-muted-foreground" />}
            </button>
          </li>
        ))}
      </ul>
    </ModuleFrame>
  );
}

/** Exams are taken on your Course37 site; this lists them with a link to each. */
export function ExamModule({ courseSlug, moduleId }: ModuleProps) {
  const { org } = useCourse37();
  const { content, frame } = useModule(courseSlug, moduleId);
  const exams = useMemo<V1ExamItem[]>(() => (content?.type === 'QUIZ' ? content.items : []), [content]);
  if (frame) return frame;

  return (
    <ModuleFrame title={content!.name} count={exams.length} countLabel="exams" courseSlug={courseSlug}>
      <ul className="space-y-2">
        {exams.map((exam) => {
          const href = portalUrl(org, `/dashboard/${courseSlug}/exam/${exam.id}`);
          return (
            <li key={exam.id} className={rowClass}>
              <ClipboardList className="size-5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{exam.name}</p>
                <p className="text-xs text-muted-foreground">
                  {[
                    exam.isPractice ? 'Practice' : null,
                    exam.totalMarks ? `${exam.totalMarks} marks` : null,
                    exam.startDate ? `Starts ${formatDateTime(exam.startDate)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              {exam.locked || !href ? (
                <Lock className="size-4 text-muted-foreground" aria-label="Locked" />
              ) : (
                <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass}>
                  Open <ExternalLink className="size-3.5" />
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </ModuleFrame>
  );
}

/** Live classes: join on your Course37 site; recordings play from their link. */
export function LiveModule({ courseSlug, moduleId }: ModuleProps) {
  const { org } = useCourse37();
  const { content, frame } = useModule(courseSlug, moduleId);
  const sessions = useMemo<V1LiveSessionItem[]>(
    () =>
      (content?.type === 'LIVE_SESSION' ? content.items : [])
        .slice()
        .sort((a, b) => Date.parse(b.startsAt ?? '') - Date.parse(a.startsAt ?? '')),
    [content],
  );
  if (frame) return frame;

  return (
    <ModuleFrame title={content!.name} count={sessions.length} countLabel="classes" courseSlug={courseSlug}>
      <ul className="space-y-2">
        {sessions.map((s) => {
          const live = s.status === 'LIVE' || s.status === 'STARTING';
          const joinable = live || s.status === 'SCHEDULED';
          const href = portalUrl(org, `/dashboard/${courseSlug}/live/${s.id}`);
          return (
            <li key={s.id} className={rowClass}>
              {live ? <Radio className="size-5 shrink-0 text-red-500" /> : <CalendarClock className="size-5 shrink-0 text-primary" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{s.title}</p>
                <p className="text-xs text-muted-foreground">{[live ? 'Live now' : s.status.toLowerCase(), formatDateTime(s.startsAt)].filter(Boolean).join(' · ')}</p>
              </div>
              {s.locked ? (
                <Lock className="size-4 text-muted-foreground" aria-label="Locked" />
              ) : s.recordingUrl && !joinable ? (
                <a href={s.recordingUrl} target="_blank" rel="noopener noreferrer" className={buttonClass}>
                  <PlayCircle className="size-4" /> Recording
                </a>
              ) : joinable && href ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass}>
                  {live ? 'Join' : 'Open'} <ExternalLink className="size-3.5" />
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>
    </ModuleFrame>
  );
}

/** The course syllabus (subjects → chapters → topics), read with the public course details. */
export function CoursePlan({ courseSlug, syllabus }: { courseSlug: string; syllabus: V1SyllabusSubject[] }) {
  return (
    <ModuleFrame title="Course syllabus" courseSlug={courseSlug}>
      {syllabus.length === 0 ? (
        <p className="text-sm text-muted-foreground">No syllabus has been published for this course.</p>
      ) : (
        <div className="space-y-4">
          {syllabus.map((subject) => (
            <section key={subject.subject.id} className="rounded-xl border border-border bg-card p-4">
              <h2 className="text-base font-semibold text-foreground">{subject.subject.name}</h2>
              <ol className="mt-3 space-y-3">
                {subject.chapters.map((chapter, i) => (
                  <li key={chapter.id}>
                    <p className="text-sm font-medium text-foreground">
                      {i + 1}. {chapter.name}
                      {chapter.classCount ? <span className="ml-2 text-xs font-normal text-muted-foreground">{chapter.classCount} classes</span> : null}
                    </p>
                    {chapter.topics.length > 0 && (
                      <ul className="mt-1 list-disc space-y-0.5 pl-9 text-sm text-muted-foreground">
                        {chapter.topics.map((topic) => (
                          <li key={topic.id}>{topic.name}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </ModuleFrame>
  );
}
