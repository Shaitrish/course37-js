'use client';

import type React from 'react';
import dynamic from 'next/dynamic';

/**
 * Which component renders each page-builder section (by its componentId).
 *
 * Each entry is a next/dynamic import of ONE section, so every section is its
 * own chunk and a page downloads only the sections it shows. Sections still
 * render on the server (good for SEO); `loading: null` only shows briefly on
 * client-side navigation.
 *
 * To restyle a section, map its componentId to your own component (same props),
 * or to null to hide it everywhere.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */


export const SECTION_COMPONENTS: Record<string, React.ComponentType<any>> = {
  CommonNotificationBar: dynamic(
    () =>
      import('@course37/sections/notification-bar').then(
        (m) => m.CommonNotificationBar,
      ),
    { loading: () => null },
  ),
  HeaderSection: dynamic(
    () =>
      import('@course37/sections/header-section').then(
        (m) => m.HeaderSection,
      ),
    { loading: () => null },
  ),
  FooterSection: dynamic(
    () =>
      import('@course37/sections/footer-section').then(
        (m) => m.FooterSection,
      ),
    { loading: () => null },
  ),
  // The two heroes come from their own files, not the `sections/hero` index:
  // a dynamic import keeps the whole module, so the index would ship both.
  HeroSection: dynamic(
    () =>
      import('@course37/sections/hero/hero').then(
        (m) => m.HeroSection,
      ),
    { loading: () => null },
  ),
  HeroCarouselSection: dynamic(
    () =>
      import('@course37/sections/hero/hero-carousel').then(
        (m) => m.HeroCarouselSection,
      ),
    { loading: () => null },
  ),
  FeaturesSection: dynamic(
    () =>
      import('@course37/sections/features-section').then(
        (m) => m.FeaturesSection,
      ),
    { loading: () => null },
  ),
  TestimonialsSection: dynamic(
    () =>
      import('@course37/sections/testimonials').then(
        (m) => m.TestimonialsSection,
      ),
    { loading: () => null },
  ),
  ContactInfoSection: dynamic(
    () =>
      import('@course37/sections/contact-info-section').then(
        (m) => m.ContactInfoSection,
      ),
    { loading: () => null },
  ),
  MissionSection: dynamic(
    () =>
      import('@course37/sections/mission-section').then(
        (m) => m.MissionSection,
      ),
    { loading: () => null },
  ),
  BenefitsSection: dynamic(
    () =>
      import('@course37/sections/benefits-section').then(
        (m) => m.BenefitsSection,
      ),
    { loading: () => null },
  ),
  AboutSection: dynamic(
    () =>
      import('@course37/sections/about-section').then(
        (m) => m.AboutSection,
      ),
    { loading: () => null },
  ),
  ProductsSection: dynamic(
    () =>
      import('@course37/sections/products-section').then(
        (m) => m.ProductsSection,
      ),
    { loading: () => null },
  ),
  RichTextSection: dynamic(
    () =>
      import('@course37/sections/richtext-section').then(
        (m) => m.RichTextSection,
      ),
    { loading: () => null },
  ),
  TrendingSectionsSection: dynamic(
    () =>
      import('@course37/sections/trending-sections').then(
        (m) => m.TrendingSectionsSection,
      ),
    { loading: () => null },
  ),
  FAQSection: dynamic(
    () =>
      import('@course37/sections/faq').then(
        (m) => m.FAQSection,
      ),
    { loading: () => null },
  ),
  WhyChooseUsSection: dynamic(
    () =>
      import('@course37/sections/why-choose-us').then(
        (m) => m.WhyChooseUsSection,
      ),
    { loading: () => null },
  ),
  CategoriesSection: dynamic(
    () =>
      import('@course37/sections/categories').then(
        (m) => m.CategoriesSection,
      ),
    { loading: () => null },
  ),
  CoursesSection: dynamic(
    () =>
      import('@course37/sections/courses').then(
        (m) => m.CoursesSection,
      ),
    { loading: () => null },
  ),
  TeachersSection: dynamic(
    () =>
      import('@course37/sections/teachers').then(
        (m) => m.TeachersSection,
      ),
    { loading: () => null },
  ),
  VideosSection: dynamic(
    () =>
      import('@course37/sections/videos-section').then(
        (m) => m.VideosSection,
      ),
    { loading: () => null },
  ),
  EnrolledSummaryCardSection: dynamic(
    () =>
      import('@course37/sections/enrolled-summary-card').then(
        (m) => m.EnrolledSummaryCardSection,
      ),
    { loading: () => null },
  ),
  FloatingChat: dynamic(
    () =>
      import('@course37/sections/floating-chat').then(
        (m) => m.FloatingChat,
      ),
    { loading: () => null },
  ),
  StatsSection: dynamic(
    () =>
      import('@course37/sections/stats').then(
        (m) => m.StatsSection,
      ),
    { loading: () => null },
  ),
  CtaBannerSection: dynamic(
    () =>
      import('@course37/sections/cta-banner').then(
        (m) => m.CtaBannerSection,
      ),
    { loading: () => null },
  ),
  GallerySection: dynamic(
    () =>
      import('@course37/sections/gallery').then(
        (m) => m.GallerySection,
      ),
    { loading: () => null },
  ),
  LogoCloudSection: dynamic(
    () =>
      import('@course37/sections/logo-cloud').then(
        (m) => m.LogoCloudSection,
      ),
    { loading: () => null },
  ),
  AchieversSection: dynamic(
    () =>
      import('@course37/sections/achievers').then(
        (m) => m.AchieversSection,
      ),
    { loading: () => null },
  ),
  CustomCodeSection: dynamic(
    () =>
      import('@course37/sections/custom-code').then(
        (m) => m.CustomCodeSection,
      ),
    { loading: () => null },
  ),
  EmbedSection: dynamic(
    () =>
      import('@course37/sections/embed').then(
        (m) => m.EmbedSection,
      ),
    { loading: () => null },
  ),

  // Course page (COURSE_DETAIL) sections: read the course from
  // ProductDetailContext, provided by the /product/[slug] route.
  ProductHeroSection: dynamic(
    () => import('@course37/sections/product-page/hero/hero-section').then((m) => m.ProductHeroSection),
    { loading: () => null },
  ),
  ProductDescriptionSection: dynamic(
    () =>
      import('@course37/sections/product-page/description/description-section').then(
        (m) => m.ProductDescriptionSection,
      ),
    { loading: () => null },
  ),
  ProductSpecsSection: dynamic(
    () => import('@course37/sections/product-page/specs/specs-section').then((m) => m.ProductSpecsSection),
    { loading: () => null },
  ),
  // CourseDetailContext, provided by the /course/[slug] route.
  CourseHeroSection: dynamic(
    () =>
      import('@course37/sections/course-page/hero/hero-section').then(
        (m) => m.CourseHeroSection,
      ),
    { loading: () => null },
  ),
  CoursePackageSection: dynamic(
    () =>
      import('@course37/sections/course-page/package/package-section').then(
        (m) => m.CoursePackageSection,
      ),
    { loading: () => null },
  ),
  CourseDescriptionSection: dynamic(
    () =>
      import('@course37/sections/course-page/description/description-section').then(
        (m) => m.CourseDescriptionSection,
      ),
    { loading: () => null },
  ),
  CourseScheduleSection: dynamic(
    () =>
      import('@course37/sections/course-page/schedule/schedule-section').then(
        (m) => m.CourseScheduleSection,
      ),
    { loading: () => null },
  ),
  CourseCurriculumSection: dynamic(
    () =>
      import('@course37/sections/course-page/curriculum/curriculum-section').then(
        (m) => m.CourseCurriculumSection,
      ),
    { loading: () => null },
  ),
  CourseBranchSection: dynamic(
    () =>
      import('@course37/sections/course-page/branch/branch-section').then(
        (m) => m.CourseBranchSection,
      ),
    { loading: () => null },
  ),

  // Student dashboard (DASHBOARD) sections: read the student from
  // DashboardContext, provided by the /dashboard route. The layout section is
  // the dashboard shell itself (sidebar, floating buttons), never a block.
  DashboardShellSection: () => null,
  DashboardWelcomeSection: dynamic(
    () =>
      import('@course37/sections/dashboard-page/welcome/welcome-section').then(
        (m) => m.DashboardWelcomeSection,
      ),
    { loading: () => null },
  ),
  DashboardUpcomingSection: dynamic(
    () =>
      import('@course37/sections/dashboard-page/upcoming/upcoming-section').then(
        (m) => m.DashboardUpcomingSection,
      ),
    { loading: () => null },
  ),
  DashboardCoursesSection: dynamic(
    () =>
      import('@course37/sections/dashboard-page/courses/courses-section').then(
        (m) => m.DashboardCoursesSection,
      ),
    { loading: () => null },
  ),

  // Student course home (COURSE_HOME) sections: read the enrolled course from
  // CourseHomeContext, provided by the /dashboard/[course] route.
  CourseHomeHeaderSection: dynamic(
    () =>
      import('@course37/sections/course-home/header/header-section').then(
        (m) => m.CourseHomeHeaderSection,
      ),
    { loading: () => null },
  ),
  CourseHomeModulesSection: dynamic(
    () =>
      import('@course37/sections/course-home/modules/modules-section').then(
        (m) => m.CourseHomeModulesSection,
      ),
    { loading: () => null },
  ),
  CourseHomeLiveSection: dynamic(
    () =>
      import('@course37/sections/course-home/live/live-section').then(
        (m) => m.CourseHomeLiveSection,
      ),
    { loading: () => null },
  ),
  CourseHomeVideosSection: dynamic(
    () =>
      import('@course37/sections/course-home/videos/videos-section').then(
        (m) => m.CourseHomeVideosSection,
      ),
    { loading: () => null },
  ),
  CourseHomeProgressSection: dynamic(
    () =>
      import('@course37/sections/course-home/progress/progress-section').then(
        (m) => m.CourseHomeProgressSection,
      ),
    { loading: () => null },
  ),
  CourseHomeCurriculumSection: dynamic(
    () =>
      import('@course37/sections/course-home/curriculum/curriculum-section').then(
        (m) => m.CourseHomeCurriculumSection,
      ),
    { loading: () => null },
  ),
  CourseHomeReviewsSection: dynamic(
    () =>
      import('@course37/sections/course-home/reviews/reviews-section').then(
        (m) => m.CourseHomeReviewsSection,
      ),
    { loading: () => null },
  ),

  // System-page mega-sections (CourseDetailsSection, DashboardSection, ...)
  // are rendered by their routes' own components, never through the generic
  // section path — map them to null so a row's mega-section is skipped
  // instead of showing the "Missing Component" placeholder.
  CourseDetailsSection: () => null,
  ProductDetailsSection: () => null,
  TeacherDetailsSection: () => null,
  DashboardSection: () => null,
  LoginSection: () => null,
  CheckoutSection: () => null,
};

export const getPublicSectionComponent = (
  componentId: string,
): React.ComponentType<any> | undefined => SECTION_COMPONENTS[componentId];
