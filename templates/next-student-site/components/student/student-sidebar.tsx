'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BookOpen, ClipboardList, ExternalLink, FileText, Home, Library, MessagesSquare, Package, UserRound, Book } from 'lucide-react';
import type { NormalizedDashboardData } from '@course37/sections/dashboard-section/config';
import { resolveDashboardCourseVisibility } from '@course37/sections/dashboard-section/config';
import { getSidebarStyleClasses } from '@course37/sections/dashboard-page/shell/sidebar-styles';
import { resolveModuleNav, sortModules } from '@course37/sections/course-home/module-nav';
import { useCourse37 } from '@/components/course37-provider';
import { portalUrl } from '@/lib/portal';
import { cn } from '@/lib/utils';
import { useEnrollments, useSubjectHub } from './use-student-data';

type NavItem = {
  key: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  href: string;
  external?: boolean;
  active?: boolean;
};

/** The course a student page belongs to: /dashboard/<course>/… or /learn/<course>/… */
export function courseSlugFromPath(pathname: string | null): string | undefined {
  const match = pathname?.match(/^\/(?:dashboard|learn)\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

/**
 * The student sidebar, laid out by the "Dashboard Layout" settings of the
 * Course37 dashboard page (style, which pages show, per-course exceptions).
 */
export function StudentSidebar({ shell, onNavigate }: { shell: NormalizedDashboardData; onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { org } = useCourse37();
  const { data: enrollments } = useEnrollments();
  const { data: hub } = useSubjectHub();
  const courses = enrollments?.data ?? [];
  const sb = getSidebarStyleClasses(shell.sidebarStyle);

  const slug = courseSlugFromPath(pathname);
  const course = courses.find((c) => c.slug === slug);
  const vis = resolveDashboardCourseVisibility(shell, course?.id);
  const selfPaced = course?.deliveryType === 'SELF_PACED';

  const external = (key: string, label: string, Icon: NavItem['Icon'], path: string): NavItem[] => {
    const href = portalUrl(org, path);
    return href ? [{ key, label, Icon, href, external: true }] : [];
  };

  const items: NavItem[] = [{ key: 'courses', label: 'My Courses', Icon: BookOpen, href: '/dashboard', active: pathname === '/dashboard' }];
  // Subjects merged over every enrolled course; shown once the org tags content with subjects.
  if (hub?.subjects.length) {
    items.push({ key: 'subjects', label: 'My Subjects', Icon: Library, href: '/dashboard/subjects', active: !!pathname?.startsWith('/dashboard/subjects') });
  }
  if (course) {
    if (vis.showCourseHome) {
      items.push({ key: 'home', label: 'Course Home', Icon: Home, href: `/dashboard/${course.slug}`, active: pathname === `/dashboard/${course.slug}` });
    }
    if (!selfPaced) {
      for (const module of sortModules(course.modules, null, null)) {
        if (vis.hiddenModuleTypes.has(module.type)) continue;
        const nav = resolveModuleNav(module, course.slug);
        if (!nav) continue;
        const path = nav.href.split('?')[0];
        items.push({
          key: module.id,
          label: nav.name,
          Icon: nav.Icon,
          href: nav.externalUrl ?? nav.href,
          external: !!nav.externalUrl,
          active: pathname === path,
        });
      }
    }
    if (vis.showCourseSyllabus) {
      const href = `/dashboard/${course.slug}/course-plan`;
      items.push({ key: 'syllabus', label: 'Course Syllabus', Icon: FileText, href, active: pathname === href });
    }
  }
  if (shell.showNavDigitalGoods) items.push(...external('goods', 'Digital Goods', Book, '/dashboard/my-products'));
  if (shell.showNavMyOrders) items.push(...external('orders', 'My Orders', Package, '/dashboard/my-orders'));
  if (shell.showNavAllExams) items.push(...external('exams', 'All Exams', ClipboardList, '/dashboard/all-exams'));
  if (shell.showNavCommunity) items.push(...external('community', 'Community', MessagesSquare, '/dashboard/community'));
  items.push({ key: 'profile', label: 'Profile', Icon: UserRound, href: '/profile', active: pathname === '/profile' });

  return (
    <div className={cn('flex min-h-full w-full flex-col gap-1 p-3', sb.inner)}>
      {courses.length > 0 && (
        <label className={cn('mb-2 block rounded-lg border px-3 py-2', sb.selector)}>
          <span className={cn('block text-[10px] font-semibold uppercase tracking-wide', sb.heading)}>Your enrolled courses</span>
          <select
            value={course?.slug ?? ''}
            onChange={(e) => {
              if (e.target.value) {
                router.push(`/dashboard/${e.target.value}`);
                onNavigate?.();
              }
            }}
            className={cn('mt-0.5 w-full cursor-pointer truncate bg-transparent text-sm font-semibold outline-none', sb.text)}
          >
            <option value="">Choose a course…</option>
            {courses.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {items.map(({ key, label, Icon, href, external: isExternal, active }) =>
        isExternal ? (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={cn('flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors', sb.item)}
          >
            <Icon className="size-4 shrink-0" />
            <span className="truncate">{label}</span>
            <ExternalLink className="ml-auto size-3.5 shrink-0 opacity-60" />
          </a>
        ) : (
          <Link
            key={key}
            href={href}
            onClick={onNavigate}
            className={cn('flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors', active ? sb.active : sb.item)}
          >
            <Icon className="size-4 shrink-0" />
            <span className="truncate">{label}</span>
          </Link>
        ),
      )}
    </div>
  );
}
