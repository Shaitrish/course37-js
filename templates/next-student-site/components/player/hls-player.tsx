'use client';

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  MediaPlayer,
  MediaProvider,
  Poster,
  type MediaPlayerInstance,
} from '@vidstack/react';
import {
  defaultLayoutIcons,
  DefaultVideoLayout,
} from '@vidstack/react/player/layouts/default';
import {
  isHLSProvider,
  useMediaPlayer,
  useMediaRemote,
  useMediaState,
} from '@vidstack/react';

import '@vidstack/react/player/styles/default/theme.css';
import '@vidstack/react/player/styles/default/layouts/video.css';

import { installVidstackRejectionGuard } from '@/lib/vidstack-rejection-guard';

/**
 * hls.js (~540 KB) as a loader rather than a static import: vidstack only calls it once it
 * actually picks the hls.js provider, so Safari/iOS (native HLS, see `preferNativeHLS`)
 * never download it, and nobody pays for it before a video is opened. Still our own
 * bundled copy — vidstack's default is a jsDelivr URL, which the CSP blocks.
 */
const loadHls = () => import('hls.js');

const EnterFullscreenIcon = defaultLayoutIcons.FullscreenButton.Enter;
const ExitFullscreenIcon = defaultLayoutIcons.FullscreenButton.Exit;

type WebkitVideo = HTMLVideoElement & {
  webkitSupportsFullscreen?: boolean;
  webkitEnterFullscreen?: () => void;
  webkitSetPresentationMode?: (mode: string) => void;
};

/**
 * Replaces vidstack's fullscreen button outright, so the control is present on every
 * platform instead of only where the Fullscreen API happens to exist.
 *
 * The stock `FullscreenButton` renders nothing when `canFullscreen` is false
 * (`ToggleButtonController`'s `isSupported`), and `canFullscreen` is
 * `FullscreenController.supported || provider.fullscreen?.supported` — the first being
 * `fscreen.fullscreenEnabled`, which iPhone does not have at all. Apple allows the API on
 * macOS and iPad but not iPhone, so nothing in the player turns it back on.
 *
 * Rather than predict which platforms qualify, this always renders and degrades through
 * three tiers at click time, ending in one that cannot fail:
 *   1. vidstack's own request, wherever the real Fullscreen API is available;
 *   2. WebKit's video-element fullscreen — iPhone answers with the system player chrome;
 *   3. pinning the player over the viewport with CSS.
 */
function FullscreenControl() {
  const player = useMediaPlayer();
  const remote = useMediaRemote();
  const canFullscreen = useMediaState('canFullscreen');
  const isFullscreen = useMediaState('fullscreen');
  const [cssFullscreen, setCssFullscreen] = useState(false);

  const toggleCssFullscreen = (on: boolean) => {
    player?.el?.classList.toggle('vds-css-fullscreen', on);
    document.documentElement.classList.toggle('vds-css-fullscreen-lock', on);
    setCssFullscreen(on);
  };

  // Never strand the page scroll-locked if the player unmounts while expanded.
  useEffect(
    () => () => document.documentElement.classList.remove('vds-css-fullscreen-lock'),
    [],
  );

  const active = isFullscreen || cssFullscreen;

  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    // Pass the originating event through: entering fullscreen is gesture-gated, and the
    // request has to be traceable to this click.
    const trigger = event.nativeEvent;

    if (cssFullscreen) return toggleCssFullscreen(false);
    if (isFullscreen) return remote.exitFullscreen(undefined, trigger);
    if (canFullscreen) return remote.enterFullscreen(undefined, trigger);

    const video = player?.el?.querySelector('video') as WebkitVideo | null;

    // `webkitSupportsFullscreen` only flips true once metadata has loaded, hence the
    // check rather than a bare call.
    if (video?.webkitSupportsFullscreen && typeof video.webkitEnterFullscreen === 'function') {
      try {
        video.webkitEnterFullscreen();
        return;
      } catch {
        /* fall through */
      }
    }
    if (typeof video?.webkitSetPresentationMode === 'function') {
      try {
        video.webkitSetPresentationMode('fullscreen');
        return;
      } catch {
        /* fall through */
      }
    }

    toggleCssFullscreen(true);
  };

  return (
    <button
      type="button"
      className="vds-fullscreen-button vds-button"
      aria-label={active ? 'Exit fullscreen' : 'Enter fullscreen'}
      data-active={active ? '' : undefined}
      onClick={toggle}
    >
      {active ? (
        <ExitFullscreenIcon className="vds-icon" />
      ) : (
        <EnterFullscreenIcon className="vds-icon" />
      )}
    </button>
  );
}

interface HlsPlayerProps {
  playbackUrl: string;
  thumbnailUrl?: string;
  title?: string;
  videoId?: string;
  libraryId?: string;
  /** Primary color for the player UI (e.g., "#009E61") */
  primaryColor?: string;
  /** Speed menu choices (website editor → Video page → Player). */
  playbackRates?: number[];
  /** Callback when video time updates */
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  /** Callback when video starts playing */
  onPlay?: () => void;
  /** Callback when video is paused */
  onPause?: () => void;
  /** Callback when video ends */
  onEnded?: () => void;
  /** Start position in seconds (for resume) */
  startPosition?: number;
  /**
   * Known runtime in seconds. Worth supplying whenever it is on hand: vidstack derives
   * duration from `video.seekable`, and an empty `seekable` at `canplay` — a real window
   * on WebKit's native HLS — yields `Infinity`, which marks the stream live and makes
   * `canSeek` false, at which point every seek request is dropped on the floor.
   */
  duration?: number;
  /** Auto-play the video when loaded */
  autoPlay?: boolean;
  /**
   * WebVTT storyboard used for seek-bar preview images. Defaults to the `storyboard.vtt`
   * the R2 encoder writes alongside `master.m3u8`; videos encoded before that existed
   * simply have no preview (vidstack drops it silently).
   */
  storyboardUrl?: string;
}

/**
 * HlsPlayer - Uses vidstack with HLS.js for full-featured video playback
 * Features: Quality selector, playback speed, captions, keyboard shortcuts, fullscreen, PiP, and more
 * Supports custom theming via primaryColor prop for consistent organization branding
 */
const HlsPlayer = ({
  playbackUrl,
  thumbnailUrl,
  title,
  primaryColor,
  playbackRates,
  onTimeUpdate,
  onPlay,
  onPause,
  onEnded,
  startPosition = 0,
  autoPlay = false,
  storyboardUrl,
  duration,
}: HlsPlayerProps) => {
  const playerRef = useRef<MediaPlayerInstance>(null);
  const [error, setError] = useState<string | null>(null);

  // The media element's own reported runtime, captured the first time it is finite.
  // Two jobs: it covers videos whose stored duration is null (older rows never got one),
  // and it supersedes the stored value, which is floored at encode time and — for videos
  // imported from previous providers — is not guaranteed to be right at all.
  const [reportedDuration, setReportedDuration] = useState<number | null>(null);

  useEffect(() => setReportedDuration(null), [playbackUrl]);

  const effectiveDuration =
    reportedDuration ??
    (Number.isFinite(duration) && (duration as number) > 0 ? (duration as number) : null);

  // Resume-seek bookkeeping, all per-source (reset when `playbackUrl` changes).
  //   resumeTarget  — the first meaningful startPosition seen for this source.
  //   resumeClosed  — once true we never move the playhead again, for any reason.
  //   pendingSeek   — a resume write we issued and are still waiting to confirm.
  const resumeTargetRef = useRef<number | null>(null);
  const resumeClosedRef = useRef(false);
  const pendingSeekRef = useRef(false);
  const attemptsRef = useRef(0);
  const expiryRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    installVidstackRejectionGuard();
  }, []);

  // Replaces the stock fullscreen button on every platform. Leaving vidstack's in place
  // meant the control simply vanished wherever it decided fullscreen was unsupported.
  const layoutSlots = useMemo(
    () => ({ fullscreenButton: <FullscreenControl /> }),
    [],
  );

  const clearExpiry = () => {
    if (expiryRef.current) {
      clearTimeout(expiryRef.current);
      expiryRef.current = undefined;
    }
  };

  useEffect(() => {
    resumeTargetRef.current = null;
    resumeClosedRef.current = false;
    pendingSeekRef.current = false;
    attemptsRef.current = 0;
    clearExpiry();
  }, [playbackUrl]);

  useEffect(() => clearExpiry, []);

  // Seek to the resume position once the player can actually play.
  //
  // Why this used to strand iOS students at their resume point, unable to skip ahead:
  //
  //  1. `player.currentTime` is asynchronous in both directions. The setter enqueues onto
  //     vidstack's `canPlayQueue`, and the getter reads `$state.currentTime`, which only
  //     advances on `time-change`/`seeked`. So a read-back in the same tick as the write
  //     ALWAYS reports the pre-seek value, and the old "did the write stick?" check could
  //     never pass on the pass that actually issued the seek.
  //  2. That left a `play` listener armed for the whole session, re-applying the resume
  //     position on *every* subsequent play. On desktop the check happened to pass on the
  //     first play — by then the earlier seek had landed and state had caught up — so it
  //     disarmed before anyone touched the scrubber. iOS reaches `can-play` through a
  //     different door: vidstack fires it early, straight from `loadedmetadata`, whenever
  //     `IS_IOS` (which its UA test extends to Chrome on iPhone, `crios`). The ordering
  //     that let desktop disarm never happened, so on iOS every pause-scrub-play cycle
  //     snapped the student back.
  //
  // The fix: confirm asynchronously via `seeked`/`time-update`, and stand down for good
  // the moment anyone else asks to seek. A student's own seek always outranks a resume.
  //
  // `media-seek-request` is the exact signal for "someone else asked to seek": vidstack's
  // remote dispatches it for the scrub bar, keyboard shortcuts and gestures, while a
  // direct `player.currentTime` write (what we do) bypasses it entirely. That makes the
  // distinction precise rather than a guess based on how far the playhead moved.
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const MAX_ATTEMPTS = 3;
    const RESUME_WINDOW_MS = 60_000;

    // Latch the resume target once per source. `startPosition` arrives after mount (the
    // progress fetch resolves late), so this effect also re-runs when it lands — but a
    // *later* change must not re-arm a resume the student has already moved past.
    if (
      !resumeClosedRef.current &&
      resumeTargetRef.current === null &&
      startPosition > 0
    ) {
      resumeTargetRef.current = startPosition;
    }

    const closeResume = () => {
      resumeClosedRef.current = true;
      pendingSeekRef.current = false;
      clearExpiry();
    };

    const applyInitialPosition = () => {
      if (resumeClosedRef.current) return;
      const target = resumeTargetRef.current;
      if (target === null) return;
      if (!player.state.canPlay) return; // too early — a later event will retry
      if (attemptsRef.current >= MAX_ATTEMPTS) return closeResume();

      // Backstop armed on the first real attempt, not at mount: `startPosition` waits on
      // a progress fetch, and a student may sit on the poster a while before pressing
      // play. Timing out from mount would silently drop those resumes.
      if (!expiryRef.current) {
        expiryRef.current = setTimeout(closeResume, RESUME_WINDOW_MS);
      }

      attemptsRef.current++;
      pendingSeekRef.current = true;
      try {
        player.currentTime = target;
      } catch {
        pendingSeekRef.current = false; // not seekable yet; a later event will retry
      }
    };

    // Landed within tolerance? Resume is done.
    const confirm = () => {
      if (resumeClosedRef.current) return;
      const target = resumeTargetRef.current;
      if (target === null) return;
      if (Math.abs(player.currentTime - target) <= 2) return closeResume();
      pendingSeekRef.current = false; // clamped or ignored; a later event may retry
    };

    // Runs when the scrub bar / keyboard / gestures request a seek — never for our own
    // resume write. Whatever the student picked wins from here on.
    const onSeekRequest = () => closeResume();

    applyInitialPosition();
    player.addEventListener('loaded-metadata', applyInitialPosition);
    player.addEventListener('can-play', applyInitialPosition);
    player.addEventListener('seeked', confirm);
    player.addEventListener('time-update', confirm);
    player.addEventListener('media-seek-request', onSeekRequest);

    return () => {
      player.removeEventListener('loaded-metadata', applyInitialPosition);
      player.removeEventListener('can-play', applyInitialPosition);
      player.removeEventListener('seeked', confirm);
      player.removeEventListener('time-update', confirm);
      player.removeEventListener('media-seek-request', onSeekRequest);
    };
  }, [playbackUrl, startPosition]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const handleTimeUpdate = () => {
      onTimeUpdate?.(player.currentTime, player.duration || 0);
    };

    const handlePlay = () => {
      onPlay?.();
    };

    const handlePause = () => {
      onPause?.();
    };

    const handleEnded = () => {
      onEnded?.();
    };

    // `duration-change` carries the media element's own runtime. Capturing the first
    // finite value and feeding it back as the `duration` prop pins `providedDuration`,
    // which short-circuits vidstack's seekable-derived duration before it can land on
    // Infinity — the state that marks the stream live and disables seeking outright.
    const handleDurationChange = (event: any) => {
      const value = Number(event?.detail);
      if (Number.isFinite(value) && value > 0) setReportedDuration(value);
    };

    const handleError = (event: any) => {
      // Only show error for fatal errors, not transient issues
      const detail = event?.detail || event;
      console.error('Video player error:', detail);

      // Check if it's a fatal media error
      if (
        detail?.error?.code === MediaError?.MEDIA_ERR_SRC_NOT_SUPPORTED ||
        detail?.error?.code === MediaError?.MEDIA_ERR_NETWORK ||
        detail?.fatal === true
      ) {
        setError('Failed to load video. Please try again later.');
      }
    };

    // Listen for events
    player.addEventListener('time-update', handleTimeUpdate);
    player.addEventListener('play', handlePlay);
    player.addEventListener('pause', handlePause);
    player.addEventListener('ended', handleEnded);
    player.addEventListener('duration-change', handleDurationChange);
    player.addEventListener('error', handleError);

    return () => {
      player.removeEventListener('time-update', handleTimeUpdate);
      player.removeEventListener('play', handlePlay);
      player.removeEventListener('pause', handlePause);
      player.removeEventListener('ended', handleEnded);
      player.removeEventListener('duration-change', handleDurationChange);
      player.removeEventListener('error', handleError);
    };
  }, [
    playbackUrl,
    onTimeUpdate,
    onPlay,
    onPause,
    onEnded,
  ]);

  // Provide local HLS.js library to avoid CSP issues with CDN loading
  const onProviderChange = (provider: any) => {
    if (isHLSProvider(provider)) {
      // Use the locally installed hls.js instead of loading from CDN
      provider.library = loadHls;

      // Configure HLS.js for signed URLs
      provider.config = {
        ...provider.config,
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 90,
        // Auto quality never picks a rendition larger than the player is drawn: a ~360px
        // phone player stays on 480p instead of climbing to the 1080p/5 Mbps rung on a good
        // 4G link (≈3.5x the mobile data for pixels nobody sees). Fullscreen lifts the cap,
        // and a quality the student picks by hand is never capped.
        capLevelToPlayerSize: true,
        maxDevicePixelRatio: 2,
        // Never route hls.js through ManagedMediaSource. hls.js defaults
        // `preferManagedMediaSource` to true, and on the MMS path it takes over the
        // <video> element's children — `removeSourceChildren()` then `appendChild(<source>)`
        // — which collides with React's reconciler owning those same children. With
        // `preferNativeHLS` below, WebKit should not reach hls.js at all; this is the
        // backstop for any WebKit build that declines native HLS.
        preferManagedMediaSource: false,
        xhrSetup: (xhr: XMLHttpRequest, url: string) => {
          xhr.withCredentials = false;
        },
      };
    }
  };

  // The encoder publishes storyboard.vtt next to master.m3u8, so the sprite sheet that
  // backs the seek-bar preview is addressable without another API round-trip.
  const thumbnails = useMemo(() => {
    if (storyboardUrl) return storyboardUrl;
    if (!playbackUrl.includes('/master.m3u8')) return undefined;
    return playbackUrl.replace('/master.m3u8', '/storyboard.vtt');
  }, [playbackUrl, storyboardUrl]);

  // Handle HLS-specific errors
  const handleHlsError = (detail: any) => {
    console.error('HLS Error:', detail);
    if (detail?.fatal) {
      setError('Failed to load video. Please try again later.');
    }
  };

  if (error) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-black text-white">
        <div className="text-center p-8">
          <p className="text-lg font-medium mb-2">Video Error</p>
          <p className="text-sm text-white/70">{error}</p>
        </div>
      </div>
    );
  }

  // Create custom CSS variables for theming based on primaryColor.
  // vidstack's MediaPlayer `style` prop augments React.CSSProperties with a
  // `--${string}` custom-property index signature, so type playerStyles to
  // include it instead of casting to a plain React.CSSProperties.
  const playerStyles: React.CSSProperties & {
    [name: `--${string}`]: string | number | null | undefined;
  } = {
    width: '100%',
    height: '100%',
    // Vidstack CSS custom properties for theming
    '--media-brand': primaryColor || 'var(--primary)',
    '--media-focus-ring-color': primaryColor || 'var(--primary)',
  };

  return (
    <MediaPlayer
      ref={playerRef}
      src={{
        src: playbackUrl,
        type: 'application/x-mpegurl', // HLS stream
      }}
      playsInline
      autoPlay={autoPlay}
      className="w-full h-full"
      crossOrigin=""
      // Let WebKit play HLS with its own engine. vidstack orders the hls.js loader ahead
      // of the native one by default, and its `isHLSSupported()` counts ManagedMediaSource
      // — so Safari 17+ (macOS *and* iOS) was being pushed onto hls.js-over-MMS, the one
      // path where hls.js mutates the <video> element's children behind React's back.
      // This flag only reorders the loaders: Chrome/Firefox report no native HLS support,
      // fall straight through to hls.js, and are unaffected.
      preferNativeHLS
      style={playerStyles}
      poster={thumbnailUrl}
      title={title}
      {...(effectiveDuration ? { duration: effectiveDuration } : {})}
      onProviderChange={onProviderChange}
      onHlsError={handleHlsError}
    >
      <MediaProvider>
        {thumbnailUrl && (
          <Poster
            className="vds-poster"
            src={thumbnailUrl}
            alt={title || 'Video thumbnail'}
          />
        )}
      </MediaProvider>
      <DefaultVideoLayout
        icons={defaultLayoutIcons}
        colorScheme="dark"
        thumbnails={thumbnails}
        slots={layoutSlots}
        playbackRates={playbackRates}
      />
    </MediaPlayer>
  );
};

export default memo(HlsPlayer);
