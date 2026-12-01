import type { HeaderSectionData } from '@course37/sections/header-section';
import type { FooterSectionData } from '@course37/sections/footer-section';
import type { NotificationBarData } from '@course37/sections/notification-bar';
import type { Section } from '@course37/sections/types/section.types';

/**
 * Your header, footer, announcement bar, chat button and popup are designed
 * once, on the Course37 home page, and shown on every page of this site.
 * These helpers pick them out of the home page's sections.
 */

const shown = (section: Section | undefined): section is Section =>
  !!section && section.enabled !== false && (section.data as { enabled?: boolean }).enabled !== false;

function pick(sections: Section[], componentId: string): Section | undefined {
  return sections.find((s) => s.componentId === componentId);
}

export function getHeaderData(sections: Section[]): HeaderSectionData | undefined {
  const section = pick(sections, 'HeaderSection');
  if (!section || section.enabled === false) return undefined;
  return {
    enabled: true,
    ...section.data,
    loginHref: '/login',
    signupHref: '/login?mode=signup',
    dashboardHref: '/dashboard',
    profileHref: '/profile',
    logoutHref: '/',
  } as HeaderSectionData;
}

export function getFooterData(sections: Section[]): FooterSectionData | undefined {
  const section = pick(sections, 'FooterSection');
  if (!section || section.enabled === false) return undefined;
  return { enabled: true, ...section.data } as FooterSectionData;
}

export function getNotificationBarData(sections: Section[]): NotificationBarData | undefined {
  const section = pick(sections, 'CommonNotificationBar');
  if (!shown(section)) return undefined;
  const data = section.data as Record<string, unknown>;
  const link = data.link as { text?: string; href?: string } | undefined;
  return {
    enabled: true,
    message: data.message as string,
    backgroundColor: data.backgroundColor as string,
    textColor: data.textColor as string,
    link: link?.href ? (link as { text: string; href: string }) : undefined,
    dismissible: (data.dismissible as boolean) ?? true,
    icon: data.icon as string,
    position: (data.position as 'top' | 'bottom') ?? 'top',
    componentType: (data.componentType as NotificationBarData['componentType']) ?? 'banner',
  } as NotificationBarData;
}

/** Floating chat button / announcement popup data, when the admin turned them on. */
export function getOverlayData(sections: Section[], componentId: 'FloatingChat' | 'AlertPopup') {
  const section = pick(sections, componentId);
  return shown(section) ? section.data : undefined;
}
