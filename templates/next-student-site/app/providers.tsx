'use client';

import type { V1Organization } from '@course37/sdk';
import { Course37Provider } from '@/components/course37-provider';
import { DarkModeProvider } from '@/components/dark-mode';
import { Toaster } from '@/components/ui/toaster';

export function Providers({ org, children }: { org: V1Organization | null; children: React.ReactNode }) {
  return (
    <DarkModeProvider>
      <Course37Provider org={org}>{children}</Course37Provider>
      <Toaster />
    </DarkModeProvider>
  );
}
