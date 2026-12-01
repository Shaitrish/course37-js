/**
 * Hosts the Next image optimizer may fetch from. Shared by next.config.ts
 * (images.remotePatterns) and SafeImage, which renders any other host
 * unoptimized — next/image throws on an unconfigured host, and admins can
 * paste arbitrary image URLs into page sections.
 */
export interface ImageRemotePattern {
  protocol: 'http' | 'https';
  hostname: string;
  pathname?: string;
}

export const IMAGE_REMOTE_PATTERNS: ImageRemotePattern[] = [
  { protocol: 'https', hostname: 'cdn.course37.com' },
  { protocol: 'https', hostname: 'cdn.mp-bian.com' },
  { protocol: 'https', hostname: 'img.youtube.com', pathname: '/**' },
  { protocol: 'https', hostname: 'i.ytimg.com' },
  { protocol: 'https', hostname: 'images.unsplash.com' },
  { protocol: 'https', hostname: 'i.ibb.co' },
  { protocol: 'https', hostname: 'i.ibb.co.com' },
  { protocol: 'https', hostname: 'i.postimg.cc' },
  { protocol: 'https', hostname: 'pub-730ffeebc72b4cc98200d7b305c53f28.r2.dev' },
  { protocol: 'https', hostname: '*.googleusercontent.com' },
  { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
  { protocol: 'https', hostname: 'raw.githubusercontent.com' },
  { protocol: 'https', hostname: 'res.cloudinary.com' },
  { protocol: 'http', hostname: 'res.cloudinary.com' },
  { protocol: 'https', hostname: 'mp-bian.com' },
];

/** True when next/image can optimize this src (relative, or an allowed host). */
export function isOptimizableImageSrc(src: string): boolean {
  if (src.startsWith('/') && !src.startsWith('//')) return true;
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return false;
  }
  const protocol = url.protocol.replace(':', '');
  return IMAGE_REMOTE_PATTERNS.some((p) => {
    if (p.protocol !== protocol) return false;
    if (p.hostname.startsWith('*.')) {
      // `*.` matches exactly one subdomain level, as in Next.
      const suffix = p.hostname.slice(1);
      return (
        url.hostname.endsWith(suffix) &&
        !url.hostname.slice(0, -suffix.length).includes('.')
      );
    }
    return p.hostname === url.hostname;
  });
}
