import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCourses, getOrganization, getPage } from '@/lib/course37-server';
import { toSectionCategories, toSectionCourses, toSectionOrganization } from '@/lib/adapters';
import { toSections } from '@/lib/sections';
import { PageSections } from '@/components/sections/page-sections';

type Props = { params: Promise<{ slug: string }> };

const titleFromSlug = (slug: string) =>
  slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPage(slug);
  if (!page || page.type !== 'CUSTOM') return { title: 'Page not found' };
  const hero = page.sections.find((s) => ['HeroSection', 'HeroCarouselSection', 'RichTextSection'].includes(s.componentId));
  const heroData = (hero?.data ?? {}) as { title?: string; heading?: string; description?: string };
  return {
    title: heroData.title || heroData.heading || titleFromSlug(slug),
    description: heroData.description,
    alternates: { canonical: `/${slug}` },
  };
}

/** Any custom page built in the Course37 page editor: /about, /privacy-policy, … */
export default async function CustomPage({ params }: Props) {
  const { slug } = await params;
  const [org, page, courses] = await Promise.all([getOrganization(), getPage(slug), getCourses()]);
  // System pages (courses, course-detail, dashboard, …) have their own routes.
  if (!page || page.type !== 'CUSTOM') notFound();

  const cards = toSectionCourses(courses);
  return (
    <PageSections
      sections={toSections(page.sections)}
      organization={toSectionOrganization(org)}
      courses={cards}
      categories={toSectionCategories(cards)}
    />
  );
}
