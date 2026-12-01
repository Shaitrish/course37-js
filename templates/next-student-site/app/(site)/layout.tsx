import { FloatingChat, type FloatingChatData } from '@course37/sections/floating-chat';
import { AlertPopup, type AlertPopupData } from '@course37/sections/alert-popup';
import { getCourses, getHomePage, getOrganization } from '@/lib/course37-server';
import { toSectionOrganization } from '@/lib/adapters';
import { toSections } from '@/lib/sections';
import { getFooterData, getHeaderData, getNotificationBarData, getOverlayData } from '@/lib/site-chrome';
import { LayoutWithNotificationBar } from '@/components/site/notification-bar';
import { SiteHeader } from '@/components/site/site-header';
import { SiteFooter } from '@/components/site/site-footer';

/** Header, footer and the page column shared by every page of the site. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [org, homePage, courses] = await Promise.all([getOrganization(), getHomePage(), getCourses()]);
  const sections = toSections(homePage?.sections);
  const organization = toSectionOrganization(org);

  const headerData = getHeaderData(sections);
  const footerData = getFooterData(sections);
  const floatingChat = getOverlayData(sections, 'FloatingChat');
  const alertPopup = getOverlayData(sections, 'AlertPopup');
  // The header's search box only needs these four fields.
  const searchCourses = courses.map((c) => ({ id: c.id, name: c.name, slug: c.slug, oneLineDescription: c.summary ?? '' }));

  return (
    <LayoutWithNotificationBar notificationBarData={getNotificationBarData(sections)}>
      {headerData && <SiteHeader headerData={headerData} organization={organization} courses={searchCourses} />}

      {/* min-h keeps the footer below the fold while the page streams in. */}
      <main className="grow min-h-[85vh] mx-auto w-full px-0 pb-4 md:max-w-[720px] lg:max-w-[1200px]">{children}</main>

      {footerData && <SiteFooter footerData={footerData} organization={organization} />}
      {floatingChat && <FloatingChat data={floatingChat as unknown as FloatingChatData} organization={organization} />}
      {alertPopup && <AlertPopup data={alertPopup as unknown as AlertPopupData} />}
    </LayoutWithNotificationBar>
  );
}
