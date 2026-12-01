'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { V1ModuleContent } from '@course37/sdk';
import { useCourse37, useResource } from '@/components/course37-provider';
import { ApiError, Spinner } from '@/components/student/states';

export type ModuleProps = { courseSlug: string; moduleId: string };

export function formatDuration(sec: number | null | undefined): string | null {
  if (!sec) return null;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export function formatDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** Loads one module of an enrolled course; `frame` is the loading/error view while there is no content. */
export function useModule(courseSlug: string, moduleId: string): { content?: V1ModuleContent; frame: React.ReactNode | null } {
  const { client } = useCourse37();
  const { data, error, loading, reload } = useResource(`module:${courseSlug}:${moduleId}`, () =>
    client.me.module(courseSlug, moduleId),
  );
  if (error) return { frame: <ApiError error={error} onRetry={reload} /> };
  if (loading || !data) return { frame: <Spinner /> };
  return { content: data, frame: null };
}

/** Page frame shared by the module pages: back link, title, item count. */
export function ModuleFrame({
  title,
  count,
  countLabel,
  courseSlug,
  children,
}: {
  title: string;
  count?: number;
  countLabel?: string;
  courseSlug?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-6xl px-0 py-4 sm:px-6 sm:py-6">
      <div className="mb-4 px-4 sm:px-0">
        {courseSlug && (
          <Link href={`/dashboard/${courseSlug}`} className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> Course home
          </Link>
        )}
        <h1 className="text-xl font-bold text-foreground sm:text-2xl">{title}</h1>
        {typeof count === 'number' && (
          <p className="mt-1 text-sm text-muted-foreground">
            {count} {countLabel}
          </p>
        )}
      </div>
      <div className="px-4 sm:px-0">{children}</div>
    </div>
  );
}
