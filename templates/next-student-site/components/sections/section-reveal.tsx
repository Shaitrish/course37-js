'use client';

import React, { useEffect, useRef, useState } from 'react';

/**
 * Scroll-in reveal for page sections.
 *
 * Progressive: the server HTML carries no hidden state. On mount the wrapper
 * gets `.c37-reveal`; anything already inside the viewport is marked in-view in
 * the same commit (no animation, no flash), anything below the fold fades and
 * lifts in when it scrolls into view. `prefers-reduced-motion` disables it in
 * CSS. Skipped entirely in the editor canvas / when `disabled`.
 */
export function useSectionReveal<T extends HTMLElement>(disabled = false) {
  const ref = useRef<T | null>(null);
  const [state, setState] = useState<'idle' | 'hidden' | 'visible'>('idle');

  useEffect(() => {
    if (disabled) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const rect = el.getBoundingClientRect();
    const viewport = window.innerHeight || document.documentElement.clientHeight;
    // Already on screen (or above it) → show immediately, never animate.
    if (rect.top < viewport * 0.95) {
      setState('visible');
      return;
    }

    setState('hidden');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setState('visible');
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [disabled]);

  return {
    ref,
    className: state === 'idle' ? '' : 'c37-reveal',
    inView: state === 'visible' ? 'true' : state === 'hidden' ? 'false' : undefined,
  };
}

interface SectionRevealProps extends React.HTMLAttributes<HTMLDivElement> {
  disabled?: boolean;
}

export const SectionReveal = React.forwardRef<HTMLDivElement, SectionRevealProps>(
  function SectionReveal({ disabled, className, children, ...rest }, forwardedRef) {
    const reveal = useSectionReveal<HTMLDivElement>(disabled);
    return (
      <div
        {...rest}
        ref={(node) => {
          reveal.ref.current = node;
          if (typeof forwardedRef === 'function') forwardedRef(node);
          else if (forwardedRef) forwardedRef.current = node;
        }}
        className={[className, reveal.className].filter(Boolean).join(' ') || undefined}
        data-inview={reveal.inView}
      >
        {children}
      </div>
    );
  },
);
