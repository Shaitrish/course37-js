import type { Metadata } from 'next';
import { getCourses, getHomePage, getOrganization } from '@/lib/course37-server';
import { toSectionCategories, toSectionCourses, toSectionOrganization } from '@/lib/adapters';
import { toSections } from '@/lib/sections';
import { PageSections } from '@/components/sections/page-sections';

export async function generateMetadata(): Promise<Metadata> {
  const org = await getOrganization();
  return { title: { absolute: org?.name ?? 'Online courses' }, alternates: { canonical: '/' } };
}

/** The home page your admin built in the Course37 page editor. */
export default async function HomePage() {
  const [org, homePage, courses] = await Promise.all([getOrganization(), getHomePage(), getCourses()]);

  if (!homePage?.sections?.length) return <ComingSoon name={org?.name} logo={org?.logo} email={org?.contact.email} mobile={org?.contact.mobile} />;

  const cards = toSectionCourses(courses);
  return (
    <PageSections
      sections={toSections(homePage.sections)}
      organization={toSectionOrganization(org)}
      courses={cards}
      categories={toSectionCategories(cards)}
    />
  );
}

/** Shown until a home page is published in Course37 (or when the API key is missing). */
function ComingSoon({ name, logo, email, mobile }: { name?: string; logo?: string | null; email?: string | null; mobile?: string | null }) {
  return (
    <div className="flex min-h-[75vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="mx-auto mb-6 h-16 w-16 rounded-2xl object-cover" />
        )}
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Coming soon</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">{name ?? 'Welcome'}</h1>
        <p className="mt-4 text-muted-foreground">
          {name
            ? 'Our website is being set up. Please check back soon.'
            : 'Set NEXT_PUBLIC_C37_PUBLISHABLE_KEY in .env.local to connect this site to your Course37 organization.'}
        </p>
        {(mobile || email) && (
          <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm">
            {mobile && (
              <a href={`tel:${mobile}`} className="rounded-full border border-border px-4 py-2 font-medium text-foreground hover:bg-muted">
                {mobile}
              </a>
            )}
            {email && (
              <a href={`mailto:${email}`} className="rounded-full border border-border px-4 py-2 font-medium text-foreground hover:bg-muted">
                {email}
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
