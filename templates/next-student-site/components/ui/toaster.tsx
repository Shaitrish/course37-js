'use client';

import { Toaster as Sonner } from 'sonner';
import { useDarkMode } from '@/components/dark-mode';

/** Toast messages (sign-in, codes sent, errors), styled with your theme colours. */
export function Toaster() {
  const { isDarkMode } = useDarkMode();
  return (
    <Sonner
      theme={isDarkMode ? 'dark' : 'light'}
      position="top-center"
      className="toaster group"
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
        } as React.CSSProperties
      }
    />
  );
}
