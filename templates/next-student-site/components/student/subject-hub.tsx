'use client';

import Link from 'next/link';
import { ArrowLeft, ClipboardList, FileText, Globe, Lock, PlayCircle } from 'lucide-react';
import type { V1HubNode, V1HubPlace } from '@course37/sdk';
import { useCourse37, useResource } from '@/components/course37-provider';
import { formatDuration } from '@/components/modules/module-frame';
import { portalUrl } from '@/lib/portal';
import { cn } from '@/lib/utils';
import { ApiError, Spinner } from './states';
import { useSubjectHub } from './use-student-data';

type Named = Pick<V1HubNode, 'name' | 'nameEn' | 'nameBn'>;

/** The name in the org's teaching medium (Bangla medium shows nameBn first). */
const localName = (n: Named, medium: string | null) =>
  (medium === 'BANGLA' ? n.nameBn : medium === 'ENGLISH' ? n.nameEn : null)?.trim() || n.name;

const OTHER = 'other';
const tileClass = 'group flex flex-col overflow-hidden rounded-xl border border-border bg-card text-left transition-colors hover:border-primary';
const rowClass = 'flex items-center gap-3 rounded-xl border border-border bg-card p-3';

/**
 * "My subjects": the subject → chapter grid merged over every course the student
 * is enrolled in. No subjectId = all subjects; subjectId = its chapters; with
 * chapterId = that chapter's videos, exams, PDFs and embeds from every course.
 */
export function SubjectHub({ subjectId, chapterId }: { subjectId?: string; chapterId?: string }) {
  const { data: hub, error, loading, reload } = useSubjectHub();
  if (error) return <ApiError error={error} onRetry={reload} />;
  if (loading || !hub) return <Spinner />;

  const medium = hub.medium;
  const subject = subjectId ? hub.subjects.find((s) => s.id === subjectId) : undefined;
  if (subjectId && !subject) return <Frame title="Subject not found" back="/dashboard/subjects" />;

  if (!subject) {
    return (
      <Frame title="My subjects" subtitle={hub.courses.length > 1 ? `From ${hub.courses.length} courses` : undefined}>
        {hub.subjects.length ? (
          <Grid>
            {hub.subjects.map((s) => (
              <Tile key={s.id} node={s} medium={medium} href={`/dashboard/subjects/${s.id}`} meta={s.chapters.length ? `${s.chapters.length} chapters` : `${s.itemCount} items`} />
            ))}
          </Grid>
        ) : (
          <Empty>Your courses have no subjects yet.</Empty>
        )}
      </Frame>
    );
  }

  const base = `/dashboard/subjects/${subject.id}`;
  if (chapterId) {
    return (
      <Frame back={base} backLabel={localName(subject, medium)}>
        <HubChapterView subjectId={subject.id} chapterId={chapterId} />
      </Frame>
    );
  }

  return (
    <Frame title={localName(subject, medium)} subtitle={`${subject.chapters.length} chapters`} back="/dashboard/subjects" backLabel="My subjects">
      <Grid>
        {subject.chapters.map((c) => (
          <Tile key={c.id} node={c} medium={medium} href={`${base}/${c.id}`} meta={`${c.itemCount} items`} />
        ))}
        {subject.hasUnchaptered && (
          <Tile node={{ ...subject, name: 'Other', nameEn: null, nameBn: null, thumbnail: null, thumbnailBn: null }} medium={medium} href={`${base}/${OTHER}`} />
        )}
      </Grid>
    </Frame>
  );
}

function HubChapterView({ subjectId, chapterId }: { subjectId: string; chapterId: string }) {
  const { client, org } = useCourse37();
  const { data, error, loading, reload } = useResource(`subjects:${subjectId}:${chapterId}`, () => client.me.subjectChapter(subjectId, chapterId));
  if (error) return <ApiError error={error} onRetry={reload} />;
  if (loading || !data) return <Spinner />;

  const { medium } = data;
  const here = chapterId === OTHER ? null : chapterId;
  const names = new Map(data.chapters.map((c) => [c.id, localName(c, medium)]));
  // Name the course on each row only when this chapter mixes courses.
  const manyCourses = new Set([...data.videos, ...data.quizzes, ...data.pdfs, ...data.embeds].map((it) => it.courseSlug)).size > 1;
  const sub = (it: V1HubPlace & { chapter: { id: string } | null; extraChapterIds: string[] }, extra?: string | null) => {
    const also = [it.chapter?.id, ...it.extraChapterIds].filter((c): c is string => !!c && c !== here).map((c) => names.get(c)).filter(Boolean);
    return [manyCourses ? it.courseName : null, extra, also.length ? `Also in ${also.join(', ')}` : null].filter(Boolean).join(' · ');
  };
  const course = (it: V1HubPlace) => `/dashboard/${encodeURIComponent(it.courseSlug)}`;
  const empty = !data.videos.length && !data.quizzes.length && !data.pdfs.length && !data.embeds.length;

  return (
    <>
      <h1 className="-mt-6 mb-6 text-xl font-bold text-foreground sm:text-2xl">{data.chapter ? localName(data.chapter, medium) : 'Other'}</h1>
      {empty && <Empty>Nothing in this chapter yet.</Empty>}
      <Block title="Videos" items={data.videos}>
        {(v) => (
          <Row
            key={v.id}
            Icon={PlayCircle}
            name={v.name}
            sub={sub(v, formatDuration(v.durationSec))}
            locked={v.locked}
            href={`${course(v)}/videos?moduleId=${v.moduleId}&video=${v.id}`}
          />
        )}
      </Block>
      <Block title="Exams" items={data.quizzes}>
        {(q) => <Row key={q.id} Icon={ClipboardList} name={q.name} sub={sub(q)} locked={q.locked} href={portalUrl(org, `${course(q)}/exam/${q.id}`)} external />}
      </Block>
      <Block title="PDFs" items={data.pdfs}>
        {(p) => <Row key={p.id} Icon={FileText} name={p.name} sub={sub(p)} locked={p.locked} href={p.url} external />}
      </Block>
      <Block title="Embeds" items={data.embeds}>
        {(e) => <Row key={e.id} Icon={Globe} name={e.name} sub={sub(e)} locked={e.locked} href={`${course(e)}/embeds?moduleId=${e.moduleId}&embed=${e.id}`} />}
      </Block>
    </>
  );
}

function Frame({ title, subtitle, back, backLabel = 'Back', children }: { title?: string; subtitle?: string; back?: string; backLabel?: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      {back && (
        <Link href={back} className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> {backLabel}
        </Link>
      )}
      {/* A chapter's title comes with its content (HubChapterView). */}
      {title && <h1 className="text-xl font-bold text-foreground sm:text-2xl">{title}</h1>}
      {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

const Grid = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{children}</div>;
const Empty = ({ children }: { children: React.ReactNode }) => <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{children}</p>;

function Tile({ node, medium, href, meta }: { node: V1HubNode; medium: string | null; href: string; meta?: string }) {
  const thumb = (medium === 'BANGLA' && node.thumbnailBn) || node.thumbnail;
  const name = localName(node, medium);
  return (
    <Link href={href} className={tileClass}>
      <div className="flex aspect-[16/10] items-center justify-center overflow-hidden" style={{ background: node.color ?? 'var(--muted)' }}>
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <span className="px-3 text-center text-lg font-bold text-white drop-shadow">{name}</span>
        )}
      </div>
      <div className="p-3">
        <p className="line-clamp-2 text-sm font-semibold text-foreground group-hover:text-primary">{name}</p>
        {meta && <p className="mt-0.5 text-xs text-muted-foreground">{meta}</p>}
      </div>
    </Link>
  );
}

function Block<T>({ title, items, children }: { title: string; items: T[]; children: (item: T) => React.ReactNode }) {
  if (!items.length) return null;
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-base font-semibold text-foreground">
        {title} <span className="font-normal text-muted-foreground">· {items.length}</span>
      </h2>
      <ul className="space-y-2">{items.map(children)}</ul>
    </section>
  );
}

function Row({
  Icon,
  name,
  sub,
  locked,
  href,
  external,
}: {
  Icon: React.ComponentType<{ className?: string }>;
  name: string;
  sub: string;
  locked: boolean;
  href: string | null;
  external?: boolean;
}) {
  const body = (
    <>
      <Icon className="size-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{name}</p>
        {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
      </div>
      {locked && <Lock className="size-4 shrink-0 text-muted-foreground" aria-label="Locked" />}
    </>
  );
  if (locked || !href) return <li className={cn(rowClass, 'opacity-60')}>{body}</li>;
  return (
    <li>
      {external ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cn(rowClass, 'hover:bg-muted/60')}>
          {body}
        </a>
      ) : (
        <Link href={href} className={cn(rowClass, 'hover:bg-muted/60')}>
          {body}
        </Link>
      )}
    </li>
  );
}
