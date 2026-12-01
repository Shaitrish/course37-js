'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FileText, Lock, PlayCircle } from 'lucide-react';
import type { V1VideoItem } from '@course37/sdk';
import { VideoPlayer } from '@/components/player/video-player';
import { cn } from '@/lib/utils';
import { formatDuration, ModuleFrame, type ModuleProps, useModule } from './module-frame';

/** A video module: the player, and the module's videos beside it. */
export function VideoModule({ courseSlug, moduleId }: ModuleProps) {
  const params = useSearchParams();
  const { content, frame } = useModule(courseSlug, moduleId);
  const videos = useMemo<V1VideoItem[]>(
    () => (content && (content.type === 'VIDEO' || content.type === 'PRE_RECORDING') ? content.items : []),
    [content],
  );
  if (frame) return frame;

  const requested = params.get('video');
  const current = videos.find((v) => v.id === requested && !v.locked) ?? videos.find((v) => !v.locked);
  const href = (id: string) => `/dashboard/${courseSlug}/videos?moduleId=${moduleId}&video=${id}`;

  return (
    <ModuleFrame title={content!.name} count={videos.length} countLabel="videos">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {current?.playback ? (
            <>
              <div className="aspect-video w-full overflow-hidden bg-black sm:rounded-xl">
                <VideoPlayer
                  key={current.id}
                  videoId={current.id}
                  playback={current.playback}
                  title={current.name}
                  durationSec={current.durationSec}
                  isLive={current.isLive}
                />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-foreground">{current.name}</h2>
              {current.description && <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{current.description}</p>}
              {current.notesUrl && (
                <a
                  href={current.notesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
                >
                  <FileText className="size-4" /> Class notes
                </a>
              )}
            </>
          ) : (
            <div className="flex aspect-video items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground">
              {videos.length ? 'These videos are locked.' : 'No videos yet.'}
            </div>
          )}
        </div>

        <ol className="space-y-2">
          {videos.map((video, i) => {
            const active = video.id === current?.id;
            const body = (
              <>
                <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-muted">
                  {(video.thumbnail || video.playback?.youtubeId) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={video.thumbnail ?? `https://img.youtube.com/vi/${video.playback!.youtubeId}/mqdefault.jpg`}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                    {video.locked ? <Lock className="size-5 text-white" /> : <PlayCircle className="size-6 text-white" />}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className={cn('line-clamp-2 text-sm font-medium', active ? 'text-primary' : 'text-foreground')}>
                    {i + 1}. {video.name}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {[video.chapter?.name ?? video.subject?.name, formatDuration(video.durationSec)].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </>
            );
            const cls = cn(
              'flex gap-3 rounded-xl border p-2 transition-colors',
              active ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/60',
              video.locked && 'cursor-not-allowed opacity-60',
            );
            return (
              <li key={video.id}>
                {video.locked ? (
                  <div className={cls} title="Locked">
                    {body}
                  </div>
                ) : (
                  <Link href={href(video.id)} scroll={false} className={cls}>
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </ModuleFrame>
  );
}
