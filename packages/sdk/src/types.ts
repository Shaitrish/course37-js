/**
 * Shapes of the Course37 headless API (/v1), as the backend returns them.
 * Every reply is `{ data }`; lists also carry `count`. Dates are ISO strings.
 */

export type ISODateString = string;

export interface V1List<T> {
  data: T[];
  count: number;
}

export type StudentFrontendMode = 'PLATFORM' | 'HYBRID' | 'HEADLESS';
export type V1DeliveryType = 'BATCH' | 'SELF_PACED';

// ---------------------------------------------------------------------------
// Organization
// ---------------------------------------------------------------------------

/** The org's website theme (same fields the Course37 site is built from). */
export interface V1Theme {
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  backgroundColor: string | null;
  textColor: string | null;
  fontFamily: string | null;
  headingFontFamily: string | null;
  banglaFontFamily: string | null;
  /** none | small | medium | large | xlarge | full */
  borderRadius: string | null;
  /** e.g. "en", "bn" */
  defaultLanguage: string | null;
}

export interface V1Locale {
  country: string | null;
  currency: string | null;
  currencySymbol: string | null;
  timezone: string | null;
  primaryLanguage: string | null;
  supportedLanguages: string[];
  dateFormat: string | null;
  timeFormat: string | null;
}

export interface V1Organization {
  id: string;
  slug: string;
  name: string;
  slogan: string | null;
  logo: string | null;
  /** The logo is lettering (render `name` styled) rather than an image. */
  logoIsText: boolean;
  contact: { email: string | null; mobile: string | null; address: string | null };
  mode: StudentFrontendMode;
  /** The org's Course37 student site: checkout, exams, live classes and anything /v1 lacks. */
  studentPortalUrl: string;
  theme: V1Theme | null;
  locale: V1Locale | null;
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

export interface V1Price {
  amount: number | null;
  /** The crossed-out "was" price. */
  compareAt: number | null;
  currency: string;
}

export interface V1Prebook {
  amount: number | null;
  discount: number | null;
  startsAt: ISODateString | null;
  endsAt: ISODateString | null;
}

export interface V1Tag {
  id: string;
  name: string;
  color: string | null;
}

/** Absolute URLs on the org's Course37 site. */
export interface V1CourseLinks {
  course: string;
  checkout: string;
}

export interface V1CourseSummary {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  thumbnail: string | null;
  deliveryType: V1DeliveryType;
  startDate: ISODateString | null;
  price: V1Price;
  prebook: V1Prebook | null;
  isBundle: boolean;
  bundleCourseIds: string[];
  tags: V1Tag[];
  /** null when the org hides the enrolled count. */
  studentCount: number | null;
  links: V1CourseLinks;
  updatedAt: ISODateString;
}

export interface V1Teacher {
  id: string;
  name: string;
  avatar: string | null;
  bio: string | null;
  institution: string | null;
  numberOfStudents: string | null;
  yearsOfExperience: string | null;
}

export interface V1SyllabusSubject {
  subject: { id: string; name: string };
  chapters: Array<{
    id: string;
    name: string;
    duration: string | null;
    classCount: number | null;
    topics: Array<{ id: string; name: string }>;
  }>;
}

export interface V1KeyInfo {
  visible: boolean;
  tiles: Array<{ icon: string | null; label: string; value: string }>;
  /** What the course page shows for "students enrolled" ('' = hidden). */
  enrolledLabel: string;
}

export interface V1Course {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  /** Sanitized rich text from the course editor. */
  descriptionHtml: string | null;
  thumbnail: string | null;
  promoVideoUrl: string | null;
  deliveryType: V1DeliveryType;
  startDate: ISODateString | null;
  endDate: ISODateString | null;
  routine: string | null;
  /** e.g. { Monday: ["11:00 AM"] } */
  classTime: Record<string, string[]> | null;
  price: V1Price & {
    installments: { minimumAmount: number } | null;
    monthly: { months: number | null; payInFullPrice: number | null } | null;
  };
  prebook: V1Prebook | null;
  keyInfo: V1KeyInfo;
  teachers: V1Teacher[];
  tags: V1Tag[];
  syllabus: V1SyllabusSubject[];
  isBundle: boolean;
  bundleCourses: Array<{ id: string; slug: string; name: string; thumbnail: string | null }>;
  certificate: boolean;
  reviews: { count: number; average: number } | null;
  links: V1CourseLinks;
  updatedAt: ISODateString;
}

/** One page-builder section (same JSON the Course37 site renders). */
export interface V1PageSection {
  id: string;
  componentId: string;
  name?: string;
  enabled?: boolean;
  order?: number;
  data?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface V1Page {
  id: string;
  slug: string;
  /** HOME | COURSES | COURSE_DETAIL | DASHBOARD | CUSTOM | … */
  type: string;
  version: number;
  sections: V1PageSection[];
  updatedAt: ISODateString;
}

// ---------------------------------------------------------------------------
// Student auth
// ---------------------------------------------------------------------------

export interface V1Tokens {
  accessToken: string;
  tokenType: 'Bearer';
  /** Seconds until accessToken expires. */
  expiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: ISODateString;
}

export interface V1OtpSent {
  sentVia: 'email' | 'sms';
  expiresInSeconds: number;
}

export interface SignUpInput {
  identifier: string;
  otp: string;
  password: string;
  name: string;
}

export interface SignInInput {
  identifier: string;
  password: string;
}

// ---------------------------------------------------------------------------
// The signed-in student
// ---------------------------------------------------------------------------

export interface V1Student {
  id: string;
  name: string | null;
  email: string | null;
  mobile: string | null;
  avatar: string | null;
  institution: string | null;
  location: string | null;
  bio: string | null;
  studentCode: string | null;
  createdAt: ISODateString;
}

export interface V1SessionList {
  sessions: Array<{ id: string; userAgent: string | null; signedInAt: ISODateString; current: boolean }>;
  /** Signed-in devices elsewhere (Course37 site, other organizations); count only. */
  otherDevices: number;
  maxDevices: number;
}

export type V1ModuleType =
  | 'VIDEO'
  | 'PRE_RECORDING'
  | 'QUIZ'
  | 'PDF'
  | 'LINK'
  | 'ASSIGNMENT'
  | 'ARTICLE'
  | 'LIVE_SESSION'
  | 'EMBED'
  | 'LESSON';

export interface V1ModuleRef {
  id: string;
  name: string;
  type: V1ModuleType;
  order: number;
  icon: string | null;
  linkUrl: string | null;
}

export interface V1Enrollment {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  thumbnail: string | null;
  deliveryType: V1DeliveryType;
  status: string;
  startDate: ISODateString | null;
  endDate: ISODateString | null;
  routine: string | null;
  certificate: boolean;
  batch: { id: string; name: string; time: string | null; endTime: string | null } | null;
  /** Empty for self-paced courses (use the curriculum). */
  modules: V1ModuleRef[];
}

type Named = { id: string; name: string } | null;

/** How a video is played. Null on locked items. */
export interface V1Playback {
  /** YOUTUBE | YOUTUBE_LIVE | R2_HLS | CLOUDFLARE_STREAM | VIMEO | OTHER | … */
  provider: string | null;
  url: string | null;
  youtubeId: string | null;
  cloudflareId: string | null;
  playbackUrl: string | null;
  streamUrl: string | null;
}

export interface V1VideoItem {
  id: string;
  name: string;
  description: string | null;
  thumbnail: string | null;
  durationSec: number | null;
  order: number;
  isLive: boolean;
  createdAt: ISODateString;
  subject: Named;
  chapter: Named;
  /** Further chapters the item is also listed in (besides `chapter`). */
  extraChapterIds: string[];
  topic: Named;
  locked: boolean;
  playback: V1Playback | null;
  notesUrl: string | null;
}

export interface V1PdfItem {
  id: string;
  name: string;
  description: string | null;
  order: number;
  category: Named;
  createdAt: ISODateString;
  subject: Named;
  chapter: Named;
  /** Further chapters the item is also listed in (besides `chapter`). */
  extraChapterIds: string[];
  topic: Named;
  locked: boolean;
  url: string | null;
}

export interface V1ExamItem {
  id: string;
  name: string;
  slug: string | null;
  order: number;
  totalMarks: number | null;
  startDate: ISODateString | null;
  endDate: ISODateString | null;
  isPractice: boolean;
  createdAt: ISODateString;
  subject: Named;
  chapter: Named;
  /** Further chapters the item is also listed in (besides `chapter`). */
  extraChapterIds: string[];
  locked: boolean;
}

export interface V1LiveSessionItem {
  id: string;
  title: string;
  description: string | null;
  /** SCHEDULED | STARTING | LIVE | ENDED | CANCELLED */
  status: string;
  startsAt: ISODateString | null;
  endsAt: ISODateString | null;
  locked: boolean;
  recordingUrl: string | null;
}

export interface V1EmbedItem {
  id: string;
  name: string;
  description: string | null;
  order: number;
  createdAt: ISODateString;
  subject: Named;
  chapter: Named;
  /** Further chapters the item is also listed in (besides `chapter`). */
  extraChapterIds: string[];
  topic: Named;
  locked: boolean;
  /** Admin-authored embed (iframe) HTML; render sandboxed. */
  embedHtml: string | null;
}

// ---------------------------------------------------------------------------
// Subject hub: subjects → chapters across every enrolled course
// ---------------------------------------------------------------------------

/** A subject or chapter on the subject hub. */
export interface V1HubNode {
  id: string;
  name: string;
  nameEn: string | null;
  nameBn: string | null;
  thumbnail: string | null;
  /** Bangla-medium image; fall back to `thumbnail`. */
  thumbnailBn: string | null;
  color: string | null;
  /** Items in it across courses; an item listed in two of the student's courses counts twice. */
  itemCount: number;
}

export interface V1HubSubject extends V1HubNode {
  chapters: V1HubNode[];
  /** Items tagged with the subject but no chapter: read them with chapterId `other`. */
  hasUnchaptered: boolean;
}

export interface V1SubjectHub {
  /** BANGLA | ENGLISH | null: which of nameEn / nameBn to show first. */
  medium: string | null;
  courses: Array<{ slug: string; name: string }>;
  subjects: V1HubSubject[];
}

/** Where a hub item lives; open it with `me.module(courseSlug, moduleId)`. */
export interface V1HubPlace {
  courseSlug: string;
  courseName: string;
  moduleId: string;
}

export interface V1HubChapter {
  medium: string | null;
  subject: V1HubNode;
  /** Null for chapterId `other` (the subject's chapterless items). */
  chapter: V1HubNode | null;
  /** Every chapter on the hub, to name an item's `extraChapterIds`. */
  chapters: Array<{ id: string; name: string; nameEn: string | null; nameBn: string | null; subjectId: string }>;
  videos: Array<V1VideoItem & V1HubPlace>;
  quizzes: Array<V1ExamItem & V1HubPlace>;
  pdfs: Array<V1PdfItem & V1HubPlace>;
  embeds: Array<V1EmbedItem & V1HubPlace>;
}

interface ModuleContentBase {
  id: string;
  name: string;
  /** FULL_PAID | ALL | PAID_TILL_DATE */
  accessStrategy: string | null;
  linkUrl: string | null;
}

export type V1ModuleContent =
  | (ModuleContentBase & { type: 'VIDEO' | 'PRE_RECORDING'; items: V1VideoItem[] })
  | (ModuleContentBase & { type: 'PDF'; items: V1PdfItem[] })
  | (ModuleContentBase & { type: 'QUIZ'; items: V1ExamItem[] })
  | (ModuleContentBase & { type: 'LIVE_SESSION'; items: V1LiveSessionItem[] })
  | (ModuleContentBase & { type: 'EMBED'; items: V1EmbedItem[] })
  | (ModuleContentBase & { type: 'LINK' | 'ARTICLE' | 'ASSIGNMENT'; items: [] });

export interface V1CourseProgress {
  courseId?: string;
  totalLessons: number;
  completedLessons: number;
  percent: number;
  nextLessonId: string | null;
}

export interface V1Curriculum {
  course: { id: string; slug: string; name: string; accessStrategy: string };
  progress: V1CourseProgress | null;
  modules: Array<{
    id: string;
    name: string;
    description: string | null;
    order: number;
    lessons: Array<{
      id: string;
      title: string;
      slug: string;
      order: number;
      durationSec: number;
      isPreview: boolean;
      completed: boolean;
      locked: boolean;
    }>;
  }>;
}

export interface V1Lesson {
  id: string;
  courseId: string;
  moduleId: string;
  title: string;
  slug: string;
  order: number;
  summary: string | null;
  durationSec: number;
  isPreview: boolean;
  /** MANUAL lessons are completed with completeLesson(); AUTO ones by their activities. */
  completionMode: 'MANUAL' | 'AUTO';
  /** Page-builder blocks (same shape as page sections). */
  sections: V1PageSection[];
  completed: boolean;
  completedVia: string | null;
  quizAttempts: Array<{ blockId: string; percentage: number; passed: boolean; attemptNo: number; graded: boolean }>;
  videos: Array<{ id: string; name: string; durationSec: number | null; playback: V1Playback }>;
  pdfs: Array<{ id: string; name: string; url: string }>;
}

export interface V1VideoProgress {
  videoId: string;
  positionSec: number;
  durationSec: number;
  watchedSec: number;
  percent: number;
  completed: boolean;
  completedAt: ISODateString | null;
  lastWatchedAt: ISODateString;
}

export interface VideoProgressInput {
  positionSec: number;
  durationSec: number;
  completed?: boolean;
}

export interface V1PaymentSummary {
  totalAmount: number;
  totalPaid: number;
  totalPending: number;
  totalOverdue: number;
  totalDiscount: number;
  totalRefunded: number;
  paymentCount: number;
  nextPayments: Array<{
    paymentId: string;
    installmentId: string;
    dueDate: ISODateString;
    amount: number;
    status: string;
    course: { id: string; slug: string; name: string } | null;
  }>;
}
