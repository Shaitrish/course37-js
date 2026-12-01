'use client';

import Image, { type ImageProps } from 'next/image';
import { isOptimizableImageSrc } from '@/lib/image-remote-patterns';

/**
 * next/image that never throws on an unconfigured host: such images (e.g. an
 * avatar URL an admin pasted into a section) are served unoptimized instead
 * of crashing the whole page.
 */
export default function SafeImage(props: ImageProps) {
  const { src, unoptimized } = props;
  const forceUnoptimized =
    typeof src === 'string' && !isOptimizableImageSrc(src);
  return <Image {...props} unoptimized={unoptimized || forceUnoptimized} />;
}
