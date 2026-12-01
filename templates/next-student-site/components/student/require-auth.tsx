'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useSession } from '@/components/course37-provider';
import { Spinner } from './states';

/** Student pages: signed-out visitors go to /login and come back afterwards. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const status = useSession().status;
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'signed_out') router.replace(`/login?next=${encodeURIComponent(pathname || '/dashboard')}`);
  }, [status, router, pathname]);

  if (status !== 'signed_in') return <Spinner label={status === 'signed_out' ? 'Taking you to sign in…' : 'Loading…'} />;
  return <>{children}</>;
}
