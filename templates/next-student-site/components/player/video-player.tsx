'use client';

import { useCallback, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import type { V1Playback } from '@course37/sdk';
import { useCourse37, useResource } from '@/components/course37-provider';

const PlayerLoading = () => <div className="h-full w-full bg-black" />;

// vidstack (+ its CSS) and hls.js load with the first video, not with every page.
const HlsPlayer = dynamic(() => import('./hls-player'), { ssr: false, loading: PlayerLoading });
const YouTubePlayer = dynamic(() => import('./youtube-player'), { ssr: false, loading: PlayerLoading });

/** How often watch progress is saved while playing (seconds of playback). */
const SAVE_EVERY_SEC = 15;

function vimeoEmbed(url: string): string | null {
  const id = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1];
  return id ? `https://player.vimeo.com/video/${id}` : null;
}

/**
 * Plays a course video (YouTube, HLS/MP4, Cloudflare Stream, Vimeo), resumes
 * where the student stopped and saves watch progress to Course37.
 */
export function VideoPlayer({
  videoId,
  playback,
  title,
  durationSec,
  isLive = false,
  onCompleted,
}: {
  videoId: string;
  playback: V1Playback;
  title?: string;
  durationSec?: number | null;
  isLive?: boolean;
  onCompleted?: () => void;
}) {
  const { client, org } = useCourse37();
  const brandColor = org?.theme?.primaryColor ?? undefined;
  const { data: progress, loading } = useResource(`video-progress:${videoId}`, () =>
    client.me.videoProgress(videoId).catch(() => null),
  );

  const state = useRef({ position: 0, duration: durationSec ?? 0, lastSaved: 0, completed: false });
  useEffect(() => {
    state.current = { position: 0, duration: durationSec ?? 0, lastSaved: 0, completed: false };
  }, [videoId, durationSec]);

  const save = useCallback(
    (completed = false) => {
      const s = state.current;
      if (!s.duration || (!completed && s.position < 1)) return;
      s.lastSaved = s.position;
      client.me
        .saveVideoProgress(videoId, {
          positionSec: Math.floor(s.position),
          durationSec: Math.ceil(s.duration),
          ...(completed ? { completed: true } : {}),
        })
        .catch(() => undefined);
    },
    [client, videoId],
  );

  // Save when the student leaves the page or switches video.
  useEffect(() => {
    const onHide = () => save();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      save();
    };
  }, [save]);

  const handlers = {
    onTimeUpdate: (current: number, duration: number) => {
      const s = state.current;
      s.position = current;
      if (duration && Number.isFinite(duration)) s.duration = duration;
      if (Math.abs(current - s.lastSaved) >= SAVE_EVERY_SEC) save();
    },
    onPause: () => save(),
    onEnded: () => {
      if (!state.current.completed) {
        state.current.completed = true;
        save(true);
        onCompleted?.();
      }
    },
  };

  if (loading) return <PlayerLoading />;
  const startPosition = progress && !progress.completed ? progress.positionSec : 0;

  const isYouTube = playback.provider === 'YOUTUBE' || playback.provider === 'YOUTUBE_LIVE' || !!playback.youtubeId;
  if (isYouTube && playback.youtubeId) {
    return (
      <YouTubePlayer
        youtubeId={playback.youtubeId}
        isLive={isLive || playback.provider === 'YOUTUBE_LIVE'}
        brandColor={brandColor}
        startPosition={startPosition}
        {...handlers}
      />
    );
  }

  const src = playback.playbackUrl || playback.streamUrl || '';
  if (src) {
    return (
      <HlsPlayer
        playbackUrl={src}
        videoId={videoId}
        title={title}
        duration={durationSec ?? undefined}
        primaryColor={brandColor}
        startPosition={startPosition}
        {...handlers}
      />
    );
  }

  // No direct stream: the provider's own player (progress is not tracked here).
  const iframe =
    (playback.cloudflareId && `https://iframe.videodelivery.net/${playback.cloudflareId}`) ||
    (playback.url && playback.provider === 'VIMEO' && vimeoEmbed(playback.url)) ||
    (playback.url && /^https:\/\//.test(playback.url) ? playback.url : null);
  if (iframe) {
    return (
      <iframe
        src={iframe}
        title={title ?? 'Video'}
        className="h-full w-full"
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
      />
    );
  }
  return <div className="flex h-full items-center justify-center text-sm text-white/70">This video cannot be played here.</div>;
}
