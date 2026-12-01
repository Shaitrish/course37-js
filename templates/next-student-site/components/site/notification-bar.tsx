'use client';

import { useCallback, useEffect, useState } from 'react';
import { CommonNotificationBar, type NotificationBarData } from '@course37/sections/notification-bar';

// Also read by the inline <head> script in app/layout.tsx, so a dismissed bar
// (and the space it reserves) is hidden before first paint.
const DISMISSED_KEY = 'notification-bar-dismissed';

/** The announcement bar from your home page, plus the page column under it. */
export function LayoutWithNotificationBar({
  notificationBarData,
  children,
}: {
  notificationBarData?: NotificationBarData;
  children: React.ReactNode;
}) {
  const isTopBar = !!notificationBarData?.enabled && (notificationBarData.position ?? 'top') === 'top';
  const [barVisible, setBarVisible] = useState(true);

  useEffect(() => {
    try {
      if (localStorage.getItem(DISMISSED_KEY) === 'true') setBarVisible(false);
    } catch {
      // storage blocked: keep showing it
    }
  }, []);

  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(DISMISSED_KEY, 'true');
    } catch {
      // still hide it for this page view
    }
    setTimeout(() => setBarVisible(false), 300);
  }, []);

  return (
    <>
      {notificationBarData?.enabled && barVisible && (
        <div
          className="c37-nb"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('button[aria-label="Dismiss notification"]')) dismiss();
          }}
        >
          <CommonNotificationBar data={notificationBarData} />
        </div>
      )}
      <div
        className={`c37-nb-pad flex min-h-screen flex-col transition-[padding] duration-300 ${
          isTopBar && barVisible ? 'pt-12 sm:pt-14' : ''
        }`}
      >
        {children}
      </div>
    </>
  );
}
