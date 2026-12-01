import type { V1Organization } from '@course37/sdk';

/**
 * Features this site does not run itself (checkout, exams, assignments, live
 * classes, certificates) open on your organization's Course37 student site.
 * The student signs in there separately.
 */
export function portalUrl(org: Pick<V1Organization, 'studentPortalUrl'> | null | undefined, path = '/'): string | null {
  if (!org?.studentPortalUrl) return null;
  return `${org.studentPortalUrl.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}
