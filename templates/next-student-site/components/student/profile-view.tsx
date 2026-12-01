'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, LogOut, Monitor, Smartphone } from 'lucide-react';
import { clearResources, useCourse37, useResource } from '@/components/course37-provider';
import { formatPrice } from '@course37/sections/utils/currency';
import { portalUrl } from '@/lib/portal';
import { ApiError, Spinner } from './states';
import { useMe } from './use-student-data';

const card = 'rounded-2xl border border-border bg-card p-5';

function deviceName(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device';
  const browser = /Edg\//.test(userAgent) ? 'Edge' : /Chrome\//.test(userAgent) ? 'Chrome' : /Firefox\//.test(userAgent) ? 'Firefox' : /Safari\//.test(userAgent) ? 'Safari' : 'Browser';
  const os = /Android/.test(userAgent) ? 'Android' : /iPhone|iPad/.test(userAgent) ? 'iOS' : /Windows/.test(userAgent) ? 'Windows' : /Mac OS X/.test(userAgent) ? 'macOS' : /Linux/.test(userAgent) ? 'Linux' : '';
  return [browser, os].filter(Boolean).join(' on ');
}

/** The student's details, signed-in devices and payments. */
export function ProfileView() {
  const router = useRouter();
  const { client, org } = useCourse37();
  const { data: me, error, loading, reload } = useMe();
  const sessions = useResource('sessions', () => client.me.sessions.list());
  const payments = useResource('payments-summary', () => client.me.paymentSummary());
  const [busy, setBusy] = useState<string | null>(null);
  const currency = org?.locale?.currency ?? 'BDT';

  if (error) return <ApiError error={error} onRetry={reload} />;
  if (loading || !me) return <Spinner />;

  const revoke = async (id: string) => {
    setBusy(id);
    await client.me.sessions.revoke(id).catch(() => undefined);
    setBusy(null);
    sessions.reload();
  };
  const signOut = async () => {
    await client.auth.signOut();
    clearResources();
    router.push('/');
  };
  const editHref = portalUrl(org, '/profile');
  const paymentsHref = portalUrl(org, '/dashboard/payments');

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <section className={card}>
        <div className="flex items-center gap-4">
          {me.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={me.avatar} alt="" className="size-16 rounded-full object-cover" />
          ) : (
            <div className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-2xl font-bold text-primary">
              {(me.name ?? '?').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold text-foreground">{me.name ?? 'Student'}</h1>
            <p className="truncate text-sm text-muted-foreground">{[me.email, me.mobile].filter(Boolean).join(' · ')}</p>
            {me.studentCode && <p className="text-xs text-muted-foreground">Student ID: {me.studentCode}</p>}
          </div>
        </div>
        {(me.institution || me.location) && (
          <p className="mt-4 text-sm text-muted-foreground">{[me.institution, me.location].filter(Boolean).join(' · ')}</p>
        )}
        {editHref && (
          <a href={editHref} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
            Edit profile <ExternalLink className="size-3.5" />
          </a>
        )}
      </section>

      <section className={card}>
        <h2 className="text-base font-semibold text-foreground">Signed-in devices</h2>
        {sessions.loading ? (
          <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
        ) : sessions.data ? (
          <ul className="mt-3 space-y-2">
            {sessions.data.sessions.map((s) => {
              const mobile = /Android|iPhone|iPad|Mobile/.test(s.userAgent ?? '');
              const Icon = mobile ? Smartphone : Monitor;
              return (
                <li key={s.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
                  <Icon className="size-5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {deviceName(s.userAgent)} {s.current && <span className="ml-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">This device</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">Signed in {new Date(s.signedInAt).toLocaleString()}</p>
                  </div>
                  {!s.current && (
                    <button
                      type="button"
                      disabled={busy === s.id}
                      onClick={() => revoke(s.id)}
                      className="rounded-full border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
                    >
                      Sign out
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
        {!!sessions.data?.otherDevices && (
          <p className="mt-3 text-xs text-muted-foreground">
            Also signed in on {sessions.data.otherDevices} other device{sessions.data.otherDevices === 1 ? '' : 's'} (other Course37 sites or apps).
          </p>
        )}
        <button type="button" onClick={signOut} className="mt-4 inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-muted">
          <LogOut className="size-4" /> Sign out
        </button>
      </section>

      <section className={card}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-foreground">Payments</h2>
          {paymentsHref && (
            <a href={paymentsHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
              Pay or see history <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>
        {payments.data ? (
          <>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Paid', payments.data.totalPaid],
                ['Pending', payments.data.totalPending],
                ['Overdue', payments.data.totalOverdue],
                ['Discount', payments.data.totalDiscount],
              ].map(([label, amount]) => (
                <div key={label as string} className="rounded-xl bg-muted/50 p-3">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-base font-semibold text-foreground">{formatPrice(amount as number, currency)}</dd>
                </div>
              ))}
            </dl>
            {payments.data.nextPayments.length > 0 && (
              <ul className="mt-4 space-y-2">
                {payments.data.nextPayments.map((p) => (
                  <li key={p.installmentId} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
                    <span className="min-w-0 truncate text-foreground">{p.course?.name ?? 'Course'}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {formatPrice(p.amount, currency)} · due {new Date(p.dueDate).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">{payments.loading ? 'Loading…' : 'No payments yet.'}</p>
        )}
      </section>
    </div>
  );
}
