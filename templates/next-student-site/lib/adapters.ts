import type { V1Course, V1CourseSummary, V1Organization } from '@course37/sdk';
import { mapCategoriesForSections, mapCoursesForSections } from '@course37/sections/utils/section-data-mappers';
import type { CategoryData, CourseData, Organization } from '@course37/sections/types/section.types';
import type { CourseDetailCourse, TopInfoLike } from '@course37/sections/course-page/types';

/**
 * The Course37 sections were written for the student portal's internal data
 * shapes; the public API (/v1) has its own, stable ones. These functions are
 * the only place the two meet.
 */

/** /v1/org -> the `organization` prop every section takes. */
export function toSectionOrganization(org: V1Organization | null): Organization | undefined {
  if (!org) return undefined;
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    logo: org.logo ?? undefined,
    isLettingLogo: org.logoIsText,
    slogan: org.slogan ?? undefined,
    email: org.contact.email ?? undefined,
    mobile: org.contact.mobile ?? undefined,
    address: org.contact.address ?? undefined,
    isCustomDomainVerified: false,
    organizationType: 'ONLINE_PLATFORM',
    isActive: true,
    theme: (org.theme ?? undefined) as Organization['theme'],
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

/** /v1/courses -> course cards (same pricing rules as the portal, incl. prebook). */
export function toSectionCourses(courses: V1CourseSummary[]): CourseData[] {
  const raw = courses.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    oneLineDescription: c.summary ?? '',
    thumbnail: c.thumbnail ?? '',
    price: c.price.amount ?? 0,
    fakePrice: c.price.compareAt ?? 0,
    currency: c.price.currency,
    prebookEnabled: !!c.prebook,
    prebookAmount: c.prebook?.amount ?? null,
    prebookDiscount: c.prebook?.discount ?? null,
    prebookStartDate: c.prebook?.startsAt ?? null,
    prebookEndDate: c.prebook?.endsAt ?? null,
    startDate: c.startDate ?? undefined,
    updatedAt: c.updatedAt,
    tags: c.tags,
    // `topInfos` > 0 tells the card the org hides the enrolled count.
    _count: { students: c.studentCount ?? 0, topInfos: c.studentCount === null ? 1 : 0 },
  }));
  // The shared mapper drops `currency`; put it back so non-BDT prices show right.
  return mapCoursesForSections(raw).map((card, i) => ({ ...card, currency: courses[i].price.currency }));
}

/** Categories for the Categories section and course filters, derived from course tags. */
export function toSectionCategories(cards: CourseData[]): CategoryData[] {
  return mapCategoriesForSections([], cards);
}

/**
 * /v1/courses/:slug -> the course the course-page sections render.
 *
 * The API sends the key-info block already resolved (keyInfo); the sections
 * read the admin's raw "top info" rows, so they are rebuilt here in a form that
 * yields exactly the same tiles, enrolled label and start-date visibility.
 */
export function toCourseDetailCourse(course: V1Course): CourseDetailCourse {
  const topInfos: TopInfoLike[] = course.keyInfo.tiles.map((tile, i) => ({
    id: `tile-${i}`,
    icon: tile.icon,
    question: tile.label,
    answer: tile.value,
  }));
  topInfos.push({ id: 'enrolled', question: 'enrolled', answer: course.keyInfo.enrolledLabel || '!' });
  if (!course.startDate) topInfos.push({ id: 'startdate', question: 'startdate', answer: '!' });
  if (!course.keyInfo.visible) topInfos.push({ id: 'keyinfo', question: 'keyinfo', answer: '!' });

  return {
    id: course.id,
    slug: course.slug,
    name: course.name,
    oneLineDescription: course.summary,
    description: course.descriptionHtml,
    thumbnail: course.thumbnail,
    videoUrl: course.promoVideoUrl,
    price: course.price.amount,
    fakePrice: course.price.compareAt,
    currency: course.price.currency,
    startDate: course.startDate,
    endDate: course.endDate,
    deliveryType: course.deliveryType,
    certificateEnabled: course.certificate,
    reviewsPublic: !!course.reviews,
    reviewCount: course.reviews?.count ?? 0,
    reviewAverage: course.reviews?.average ?? 0,
    installmentPaymentSupported: !!course.price.installments,
    monthlySubscriptionEnabled: !!course.price.monthly,
    subscriptionMonths: course.price.monthly?.months ?? null,
    fullPaymentPrice: course.price.monthly?.payInFullPrice ?? null,
    prebookEnabled: !!course.prebook,
    prebookAmount: course.prebook?.amount ?? null,
    prebookDiscount: course.prebook?.discount ?? null,
    prebookStartDate: course.prebook?.startsAt ?? null,
    prebookEndDate: course.prebook?.endsAt ?? null,
    classTime: course.classTime,
    topInfos,
    teachers: course.teachers,
    products: course.bundleCourses.map((member) => ({
      id: member.id,
      linkedCourseId: member.id,
      linkedCourse: { id: member.id, slug: member.slug, name: member.name, thumbnail: member.thumbnail },
    })),
    coursePlan: {
      coursePlanModule: course.syllabus.map((subject) => ({
        id: subject.subject.id,
        subject: { name: subject.subject.name },
        coursePlanItems: subject.chapters.map((chapter) => ({
          id: chapter.id,
          chapter: { name: chapter.name },
          topics: chapter.topics,
        })),
      })),
    },
    _count: { students: 0 },
  };
}
