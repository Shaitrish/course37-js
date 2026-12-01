'use client';

import { AlertTriangle, ExternalLink, Loader2 } from 'lucide-react';
import { isCourse37Error } from '@course37/sdk';
import { useCourse37 } from '@/components/course37-provider';
import { portalUrl } from '@/lib/portal';

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10">
          <Loader2 className="size-7 animate-spin text-primary" />
        </div>
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

/** A friendly message for a failed student API call. */
export function ApiError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const code = isCourse37Error(error) ? error.code : null;
  const message =
    code === 'headless_mode_required'
      ? 'Student accounts on this website are not switched on yet. In Course37 admin → Developer API, set the student site to "Your own website".'
      : code === 'network_error'
        ? 'Could not reach the server. Check your connection and try again.'
        : isCourse37Error(error)
          ? error.message
          : 'Something went wrong.';
  return (
    <div className="flex min-h-[50vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-destructive/10">
          <AlertTriangle className="size-7 text-destructive" />
        </div>
        <p className="text-base font-medium text-foreground">{message}</p>
        {onRetry && code !== 'headless_mode_required' && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * For features this site does not run itself (exams, assignments, live
 * classes, …): a card that opens the same page on your Course37 site.
 */
export function OnCourse37Site({ title, path, description }: { title: string; path: string; description?: string }) {
  const { org } = useCourse37();
  const href = portalUrl(org, path);
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10">
        <ExternalLink className="size-7 text-primary" />
      </div>
      <h1 className="text-xl font-bold text-foreground">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {description ?? `This opens on ${org?.name ?? 'our'} learning site. Sign in there with the same account.`}
      </p>
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          Open
          <ExternalLink className="size-4" />
        </a>
      )}
    </div>
  );
}
