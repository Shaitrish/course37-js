'use client';

import Link from 'next/link';
import { FooterSection, type FooterSectionData } from '@course37/sections/footer-section';
import type { Organization } from '@course37/sections/types/section.types';
import Image from '@/components/safe-image';
import { DarkModeToggle } from '@/components/dark-mode';

/** The footer your admin designed on the Course37 home page. */
export function SiteFooter({ footerData, organization }: { footerData: FooterSectionData; organization?: Organization }) {
  return (
    // Org custom CSS targets `[data-component-id="FooterSection"] > footer`.
    <div className="contents" data-component-id="FooterSection">
      <FooterSection
        data={footerData}
        organization={organization}
        ImageComponent={Image}
        LinkComponent={Link}
        DarkModeToggle={DarkModeToggle}
      />
    </div>
  );
}
