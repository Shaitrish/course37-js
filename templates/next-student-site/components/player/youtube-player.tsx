import { memo, useEffect, useMemo, useRef, useState, useCallback, type CSSProperties } from 'react';
import {
  MediaPlayer,
  MediaProvider,
  Menu,
  Poster,
  isYouTubeProvider,
  type MediaPlayerInstance,
  type MediaProviderAdapter,
} from '@vidstack/react';
import {
  defaultLayoutIcons,
  DefaultMenuButton,
  DefaultMenuRadioGroup,
  DefaultMenuSection,
  DefaultVideoLayout,
} from '@vidstack/react/player/layouts/default';

import '@vidstack/react/player/styles/default/theme.css';
import '@vidstack/react/player/styles/default/layouts/video.css';

import { installVidstackRejectionGuard } from '@/lib/vidstack-rejection-guard';

interface YouTubePlayerProps {
  youtubeId: string;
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
  /** Auto-play the video when loaded */
  autoPlay?: boolean;
  /** Is this a live stream? Enables live stream optimizations */
  isLive?: boolean;
  /** Speed menu choices (website editor → Video page → Player). */
  playbackRates?: number[];
  /** Progress-bar / focus colour; unset = the player's default white. */
  brandColor?: string;
}

// Quality (maximum resolution) menu.
//
// YouTube removed setPlaybackQuality() in 2019 and ignores the vq= embed parameter, so the
// one lever left on an embed is the size the player believes it is drawn at: its auto
// quality never exceeds what that size needs. Each choice lays the iframe out at that
// resolution's native width and scales it back to the box (globals.css, `data-yt-cap`),
// which pins YouTube to it. 360p is YouTube's floor; below that only its own bandwidth
// adaptation goes. Auto = whatever fits the box.
const YT_QUALITY_KEY = 'c37.yt-quality';
const YT_QUALITIES: { value: string; label: string; width: number }[] = [
  { value: 'auto', label: 'Auto', width: 0 },
  { value: 'hd1080', label: '1080p', width: 1920 },
  { value: 'hd720', label: '720p', width: 1280 },
  { value: 'large', label: '480p', width: 854 },
  { value: 'medium', label: '360p', width: 640 },
];
// YouTube's quality ids (iframe API `playbackQuality`) -> what students read.
const YT_QUALITY_LABEL: Record<string, string> = {
  tiny: '144p',
  small: '240p',
  medium: '360p',
  large: '480p',
  hd720: '720p',
  hd1080: '1080p',
  hd1440: '1440p',
  hd2160: '4K',
  highres: '4K+',
};
const ytQualityLabel = (value: string) => YT_QUALITIES.find((q) => q.value === value)?.label ?? 'Auto';

function readStoredQuality(): string {
  try {
    const v = localStorage.getItem(YT_QUALITY_KEY);
    return v && YT_QUALITIES.some((q) => q.value === v) ? v : 'auto';
  } catch {
    return 'auto';
  }
}

// Submenu inside vidstack's settings gear, built from the same parts as its own Speed menu.
function YouTubeQualityMenu({
  value,
  playing,
  onChange,
}: {
  value: string;
  /** What YouTube reports it is actually playing, as a label ("480p"); '' if unknown. */
  playing: string;
  onChange: (value: string) => void;
}) {
  const options = useMemo(() => YT_QUALITIES.map((q) => ({ label: q.label, value: q.value })), []);
  return (
    <Menu.Root className="vds-quality-menu vds-menu">
      <DefaultMenuButton label="Quality" hint={ytQualityLabel(value)} Icon={defaultLayoutIcons.Menu.QualityUp} />
      <Menu.Items className="vds-menu-items">
        <DefaultMenuSection label="Quality" value={playing ? `Playing ${playing}` : undefined}>
          <DefaultMenuRadioGroup value={value} options={options} onChange={onChange} />
        </DefaultMenuSection>
      </Menu.Items>
    </Menu.Root>
  );
}

const MAX_RETRY_ATTEMPTS = 2;
const RETRY_DELAY_MS = 2000;
// On some networks the embed's requests hang: no can-play, no error — nothing the
// waiting-based stall detection can see. These bound the initial load instead.
const LOAD_TIMEOUT_MS = 8000;
const ESCAPE_HATCH_DELAY_MS = 4000;

const YouTubePlayer = ({
  youtubeId,
  onTimeUpdate,
  onPlay,
  onPause,
  onEnded,
  startPosition = 0,
  autoPlay = false,
  isLive = false,
  playbackRates,
  brandColor,
}: YouTubePlayerProps) => {
  const playerRef = useRef<MediaPlayerInstance>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [isRetrying, setIsRetrying] = useState(false);
  const [playerKey, setPlayerKey] = useState(0); // Force remount on retry
  const [showFallback, setShowFallback] = useState(false);
  const [showEscapeHatch, setShowEscapeHatch] = useState(false);
  const canPlayRef = useRef(false);
  const hasSetInitialPosition = useRef(false);
  const retryResumePositionRef = useRef<number | null>(null);
  // Live position, updated on every time-update. Survives player teardown,
  // unlike playerRef.current.currentTime which throws mid-remount.
  const lastTimeRef = useRef(0);
  const [quality, setQuality] = useState<string>('auto');
  const [playingQuality, setPlayingQuality] = useState('');

  // The stored choice is read after mount so server and client render the same markup.
  useEffect(() => {
    setQuality(readStoredQuality());
  }, []);

  const onQualityChange = useCallback((value: string) => {
    setQuality(value);
    try {
      localStorage.setItem(YT_QUALITY_KEY, value);
    } catch {
      // private mode etc. — the choice just does not persist
    }
  }, []);

  // Apply the cap: iframe laid out at the chosen width, scaled to the provider box; the
  // scale follows the box (fullscreen, sidebar layouts) through a ResizeObserver.
  useEffect(() => {
    const el = playerRef.current?.el;
    if (!el) return;
    const width = YT_QUALITIES.find((q) => q.value === quality)?.width ?? 0;
    const apply = () => {
      const provider = el.querySelector<HTMLElement>('[data-media-provider]');
      const boxWidth = provider?.clientWidth ?? 0;
      if (!width || !boxWidth) {
        el.removeAttribute('data-yt-cap');
        el.style.removeProperty('--yt-w');
        el.style.removeProperty('--yt-s');
        return;
      }
      el.setAttribute('data-yt-cap', '');
      el.style.setProperty('--yt-w', `${width}px`);
      el.style.setProperty('--yt-s', (boxWidth / width).toFixed(4));
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => observer.disconnect();
  }, [quality, playerKey]);

  // What YouTube is actually playing, from the iframe API's infoDelivery messages (vidstack
  // does not surface it) — shown in the menu so a student sees "Playing 360p".
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!/\.youtube(-nocookie)?\.com$/.test(event.origin)) return;
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        const q = data?.info?.playbackQuality;
        if (typeof q === 'string' && q !== 'unknown') setPlayingQuality(YT_QUALITY_LABEL[q] ?? q);
      } catch {
        // not an iframe API message
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const layoutSlots = useMemo(
    () => ({
      settingsMenuItemsEnd: <YouTubeQualityMenu value={quality} playing={playingQuality} onChange={onQualityChange} />,
    }),
    [quality, playingQuality, onQualityChange],
  );

  useEffect(() => {
    installVidstackRejectionGuard();
  }, []);

  useEffect(() => {
    hasSetInitialPosition.current = false;
    retryResumePositionRef.current = null;
  }, [youtubeId]);

  // Retry handler
  const handleRetry = useCallback(() => {
    if (retryCount < MAX_RETRY_ATTEMPTS) {
      const currentPosition = lastTimeRef.current || 0;
      if (currentPosition > 0) {
        retryResumePositionRef.current = currentPosition;
      }

      setIsRetrying(true);
      setError(null);

      setTimeout(() => {
        setRetryCount((prev) => prev + 1);
        setPlayerKey((prev) => prev + 1); // Force player remount
        setIsRetrying(false);
        hasSetInitialPosition.current = false;
      }, RETRY_DELAY_MS);
    } else {
      setShowFallback(true);
    }
  }, [retryCount]);

  // Initial-load watchdog. If the provider never reaches can-play (and never errors,
  // because the network silently drops the embed's requests), retry — the remount flips
  // the embed origin from youtube-nocookie.com to youtube.com via onProviderChange, since
  // filters commonly block one origin but not the other — and after MAX_RETRY_ATTEMPTS
  // fall back to the plain YouTube embed so students are never stuck on a spinner.
  // Armed only once the player is allowed to load (load="visible" defers offscreen players).
  useEffect(() => {
    canPlayRef.current = false;
    setShowEscapeHatch(false);
    const player = playerRef.current;
    if (!player) return;

    let escapeTimer: NodeJS.Timeout | undefined;
    let loadTimer: NodeJS.Timeout | undefined;

    const markReady = () => {
      canPlayRef.current = true;
      setShowEscapeHatch(false);
      if (escapeTimer) clearTimeout(escapeTimer);
      if (loadTimer) clearTimeout(loadTimer);
    };

    const armWatchdog = () => {
      if (canPlayRef.current) return;
      escapeTimer = setTimeout(() => {
        if (!canPlayRef.current) setShowEscapeHatch(true);
      }, ESCAPE_HATCH_DELAY_MS);
      loadTimer = setTimeout(() => {
        if (!canPlayRef.current) {
          console.warn('YouTube provider never became ready, retrying...');
          handleRetry();
        }
      }, LOAD_TIMEOUT_MS);
    };

    player.addEventListener('can-play', markReady);
    if (player.state.canLoad) {
      armWatchdog();
    } else {
      player.addEventListener('can-load', armWatchdog, { once: true });
    }

    return () => {
      if (escapeTimer) clearTimeout(escapeTimer);
      if (loadTimer) clearTimeout(loadTimer);
      player.removeEventListener('can-play', markReady);
      player.removeEventListener('can-load', armWatchdog);
    };
  }, [youtubeId, playerKey, handleRetry]);

  // First attempt keeps vidstack's default youtube-nocookie.com embed; retries switch to
  // the youtube.com origin (same player, different domain) before giving up entirely.
  const onProviderChange = useCallback(
    (provider: MediaProviderAdapter | null) => {
      if (isYouTubeProvider(provider)) provider.cookies = retryCount > 0;
    },
    [retryCount],
  );

  // Seek to the resume position once the player is actually able to play.
  //
  // `startPosition` arrives AFTER mount (it needs a progress fetch). Writing
  // `player.currentTime` while the provider is still loading is silently ignored — it
  // does not throw — so marking the seek "done" on a non-throwing write meant the later
  // can-play never re-applied it and the video started from 0. Only accept the seek when
  // the write sticks, and re-apply on first play: the YouTube provider ignores seeks
  // while it is still UNSTARTED.
  useEffect(() => {
    const player = playerRef.current;
    if (!player || hasSetInitialPosition.current) return;

    const targetPosition = retryResumePositionRef.current ?? startPosition;
    if (targetPosition <= 0) return;

    const applyInitialPosition = () => {
      if (hasSetInitialPosition.current) return;
      if (!player.state.canPlay) return; // too early — a later event will retry

      try {
        player.currentTime = targetPosition;
      } catch {
        return; // provider not ready; a later event will retry
      }

      // Confirm it took. A silently-ignored write leaves currentTime at 0, and we must
      // stay un-flagged so the next event (or first play) tries again.
      if (Math.abs(player.currentTime - targetPosition) > 2) return;

      hasSetInitialPosition.current = true;
      retryResumePositionRef.current = null;
    };

    applyInitialPosition();
    player.addEventListener('loaded-metadata', applyInitialPosition);
    player.addEventListener('can-play', applyInitialPosition);
    player.addEventListener('play', applyInitialPosition);
    player.addEventListener('playing', applyInitialPosition);

    return () => {
      player.removeEventListener('loaded-metadata', applyInitialPosition);
      player.removeEventListener('can-play', applyInitialPosition);
      player.removeEventListener('play', applyInitialPosition);
      player.removeEventListener('playing', applyInitialPosition);
    };
  }, [startPosition, playerKey]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    let stallTimeout: NodeJS.Timeout | undefined;
    let isSeeking = false;

    const handleTimeUpdate = () => {
      lastTimeRef.current = player.currentTime;
      onTimeUpdate?.(player.currentTime, player.duration || 0);
      // Progress advancing = not stalled. Cancels a pending stall retry.
      if (stallTimeout) clearTimeout(stallTimeout);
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

    const handleError = (event: any) => {
      console.error('Player Error:', event);

      // Auto-retry on first few errors (likely rate limiting)
      if (retryCount < MAX_RETRY_ATTEMPTS) {
        handleRetry();
      } else {
        setShowFallback(true);
      }
    };

    // Seeking buffers normally — don't treat it as a stall.
    const handleSeeking = () => {
      isSeeking = true;
      if (stallTimeout) clearTimeout(stallTimeout);
    };
    const handleSeeked = () => {
      isSeeking = false;
    };

    // Handle stall detection (video stuck loading)
    const handleWaiting = () => {
      if (isSeeking) return; // buffering caused by a seek, not a dead stream
      // If video is stuck waiting for more than 5 seconds, consider it stalled
      stallTimeout = setTimeout(() => {
        if (retryCount < MAX_RETRY_ATTEMPTS) {
          console.warn('Video stalled, attempting retry...');
          handleRetry();
        } else {
          setShowFallback(true);
        }
      }, 5000);
    };

    const handlePlaying = () => {
      // Clear stall timeout when video starts playing
      if (stallTimeout) {
        clearTimeout(stallTimeout);
      }
    };

    // Listen for events
    player.addEventListener('time-update', handleTimeUpdate);
    player.addEventListener('play', handlePlay);
    player.addEventListener('pause', handlePause);
    player.addEventListener('ended', handleEnded);
    player.addEventListener('error', handleError);
    player.addEventListener('waiting', handleWaiting);
    player.addEventListener('playing', handlePlaying);
    player.addEventListener('seeking', handleSeeking);
    player.addEventListener('seeked', handleSeeked);

    return () => {
      if (stallTimeout) clearTimeout(stallTimeout);
      player.removeEventListener('time-update', handleTimeUpdate);
      player.removeEventListener('play', handlePlay);
      player.removeEventListener('pause', handlePause);
      player.removeEventListener('ended', handleEnded);
      player.removeEventListener('error', handleError);
      player.removeEventListener('waiting', handleWaiting);
      player.removeEventListener('playing', handlePlaying);
      player.removeEventListener('seeking', handleSeeking);
      player.removeEventListener('seeked', handleSeeked);
    };
  }, [
    youtubeId,
    onTimeUpdate,
    onPlay,
    onPause,
    onEnded,
    retryCount,
    handleRetry,
  ]);

  if (showFallback) {
    return (
      <div
        className="w-full h-full relative bg-black overflow-hidden"
        onContextMenu={(e) => e.preventDefault()}
      >
        <iframe
          width="100%"
          height="100%"
          src={`https://www.youtube.com/embed/${youtubeId}?autoplay=${autoPlay ? 1 : 0}&start=${Math.floor(retryResumePositionRef.current || lastTimeRef.current || startPosition || 0)}&rel=0&modestbranding=1&iv_load_policy=3&controls=1&playsinline=1&showinfo=0&disablekb=0`}
          title="YouTube video player"
          frameBorder="0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className="absolute inset-0"
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-black text-white">
        <div className="text-center p-8">
          <p className="text-lg font-medium mb-2">Video Error</p>
          <p className="text-sm text-white/70 mb-4">{error}</p>
          <button
            onClick={() => {
              setError(null);
              setRetryCount(0);
              setPlayerKey((prev) => prev + 1);
              hasSetInitialPosition.current = false;
              retryResumePositionRef.current = null;
            }}
            className="px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-md text-sm font-medium transition-colors"
          >
            Try Again
          </button>
          <button
            onClick={() => setShowFallback(true)}
            className="ml-2 px-4 py-2 bg-white/10 hover:bg-white/20 rounded-md text-sm font-medium transition-colors"
          >
            Use YouTube Player
          </button>
        </div>
      </div>
    );
  }

  if (isRetrying) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-black text-white">
        <div className="text-center p-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white mx-auto mb-4"></div>
          <p className="text-sm text-white/70">
            Reconnecting... (Attempt {retryCount + 1}/{MAX_RETRY_ATTEMPTS})
          </p>
          <button
            onClick={() => setShowFallback(true)}
            className="mt-4 px-4 py-2 bg-white/10 hover:bg-white/20 rounded-md text-sm font-medium transition-colors"
          >
            Use YouTube Player
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative">
      <MediaPlayer
        key={playerKey}
        ref={playerRef}
        src={{
          src: `youtube/${youtubeId}`,
          type: 'video/youtube',
        }}
        playsInline
        autoPlay={autoPlay}
        className="w-full h-full"
        crossOrigin="anonymous"
        style={{
          width: '100%',
          height: '100%',
          ...(brandColor ? ({ '--media-brand': brandColor, '--video-brand': brandColor } as CSSProperties) : {}),
        }}
        poster={`https://img.youtube.com/vi/${youtubeId}/maxresdefault.jpg`}
        onProviderChange={onProviderChange}
        // Live stream specific settings
        {...(isLive && {
          streamType: 'live' as const,
          liveEdgeTolerance: 10,
          load: 'eager' as const,
        })}
      >
        <MediaProvider>
          {/* Poster image covers YouTube logo until video plays */}
          <Poster
            className="vds-poster"
            src={`https://img.youtube.com/vi/${youtubeId}/maxresdefault.jpg`}
            alt="Video thumbnail"
          />
        </MediaProvider>
        <DefaultVideoLayout icons={defaultLayoutIcons} playbackRates={playbackRates} slots={layoutSlots} />
      </MediaPlayer>
      {showEscapeHatch && (
        <button
          onClick={() => setShowFallback(true)}
          className="absolute bottom-16 left-1/2 -translate-x-1/2 z-10 px-3 py-1.5 bg-black/70 hover:bg-black/90 text-white text-xs rounded-md transition-colors"
        >
          Trouble loading? Use YouTube Player
        </button>
      )}
    </div>
  );
};

export default memo(YouTubePlayer);
