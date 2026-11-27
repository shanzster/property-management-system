/**
 * Website sample data: nirvanastays.com on Webflow.
 * Traffic, pages and their publish state, form inquiries, search queries,
 * and the pre-publish checks. Everything here is fictional placeholder data
 * until the Webflow and Search Console integrations are wired.
 */

const daysAgo = (n) => new Date(Date.now() - n * 864e5);
const hoursAgo = (n) => new Date(Date.now() - n * 36e5);

export const SITE = {
  domain: 'nirvanastays.com',
  host: 'Webflow',
  plan: 'CMS',
  lastPublished: daysAgo(2),
  unpublished: 3,
  uptime30: 0.9998,
};

export const SITE_STATS = {
  visitors30: 8412,
  visitorsPrev: 7260,
  inquiries30: 31,
  inquiriesPrev: 24,
  directBookings30: 9,
  directRevenue30: 14250,
  conversion: 0.0037,
  lighthouse: { perf: 86, seo: 97, a11y: 92 },
};

/** Visitors per day, last seven days (oldest first). */
export const TRAFFIC_7D = [
  { day: 'Wed', v: 1040 },
  { day: 'Thu', v: 1180 },
  { day: 'Fri', v: 1360 },
  { day: 'Sat', v: 1520 },
  { day: 'Sun', v: 1410 },
  { day: 'Mon', v: 980 },
  { day: 'Tue', v: 1120 },
];

export const SOURCES = [
  { name: 'Google organic', share: 0.46, tone: 'yellow' },
  { name: 'Instagram', share: 0.19, tone: 'pink' },
  { name: 'Direct', share: 0.14, tone: 'ink' },
  { name: 'Meta ads', share: 0.11, tone: 'blue' },
  { name: 'Pinterest', share: 0.06, tone: 'coral' },
  { name: 'Other', share: 0.04, tone: 'green' },
];

export const PAGE_STATUS = {
  published: { label: 'Published', tone: 'green' },
  changed: { label: 'Unpublished', tone: 'yellow' },
  draft: { label: 'Draft', tone: 'white' },
};

export const PAGES = [
  { id: 'p1', path: '/', title: 'Home', kind: 'Static', status: 'published', views: 3120, edited: daysAgo(2), seo: 'ok' },
  { id: 'p2', path: '/stays/altitude-22', title: 'Altitude 22 · Bethel, Maine', kind: 'CMS', status: 'changed', views: 1480, edited: hoursAgo(5), seo: 'ok', property: 'A22' },
  { id: 'p3', path: '/stays/samaya', title: 'Samaya · Sedona', kind: 'CMS', status: 'published', views: 1210, edited: daysAgo(9), seo: 'warn', seoNote: 'Meta description over 160 characters', property: 'SAM' },
  { id: 'p5', path: '/book-direct', title: 'Book direct perks', kind: 'Static', status: 'published', views: 890, edited: daysAgo(14), seo: 'ok' },
  { id: 'p6', path: '/owners', title: 'For owners', kind: 'Static', status: 'published', views: 410, edited: daysAgo(30), seo: 'warn', seoNote: 'Missing H1' },
  { id: 'p7', path: '/journal', title: 'Journal', kind: 'CMS', status: 'published', views: 530, edited: daysAgo(5), seo: 'ok' },
  { id: 'p8', path: '/winter-at-a22', title: 'Winter weekends at A22', kind: 'Landing', status: 'draft', views: 0, edited: daysAgo(1), seo: 'warn', seoNote: 'No meta title yet', property: 'A22' },
  { id: 'p9', path: '/black-friday', title: 'Black Friday direct offer', kind: 'Landing', status: 'changed', views: 0, edited: hoursAgo(2), seo: 'ok' },
];

export const INQUIRY_STATUS = {
  new: { label: 'New', tone: 'pink' },
  replied: { label: 'Replied', tone: 'blue' },
  booked: { label: 'Booked', tone: 'green' },
  lost: { label: 'Lost', tone: 'white' },
};

/** Submissions from the Webflow "Plan your stay" form. */
export const INQUIRIES = [
  { id: 'q1', name: 'Rachel M.', property: 'A22', dates: 'Feb 13–16', guests: 14, received: hoursAgo(3), status: 'new', note: 'Asks about snowmobile trailer parking' },
  { id: 'q2', name: 'The Okonkwo family', property: 'SAM', dates: 'Mar 20–25', guests: 11, received: hoursAgo(9), status: 'new', note: 'Two families, wants the casita details' },
  { id: 'q4', name: 'Laura & Sam', property: 'A22', dates: 'Dec 27–Jan 2', guests: 18, received: daysAgo(3), status: 'booked', note: 'Booked direct after the 10% perk' },
  { id: 'q5', name: 'Corporate retreat (Kinder Co.)', property: 'SAM', dates: 'Apr 3–6', guests: 12, received: daysAgo(4), status: 'replied', note: 'Waiting on their budget sign-off' },
];

export const BLOG_STATUS = {
  published: { label: 'Published', tone: 'green' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  draft: { label: 'Draft', tone: 'white' },
};

export const BLOG = [
  { id: 'b1', title: 'A long weekend in Bethel: what to do in February', status: 'scheduled', date: daysAgo(-3), property: 'A22' },
  { id: 'b2', title: 'Sedona for 12: planning a multi-family trip', status: 'draft', date: null, property: 'SAM' },
  { id: 'b3', title: 'Why booking direct beats the big platforms', status: 'published', date: daysAgo(12), views: 310 },
];

/** Search Console, last 28 days. */
export const QUERIES = [
  { q: 'nirvana stays', pos: 1, change: 0, clicks: 140 },
  { q: 'bethel maine large group rental', pos: 4, change: 2, clicks: 96 },
  { q: 'sedona house sleeps 12', pos: 7, change: 1, clicks: 61 },
  { q: 'sunday river ski house rental', pos: 11, change: 4, clicks: 38 },
  { q: 'phoenix vacation rental with pool', pos: 18, change: -3, clicks: 22 },
];

export const SITE_CHECKS = [
  { id: 'c1', label: 'Every page has a meta title and description', ok: false, detail: '2 pages missing' },
  { id: 'c2', label: 'Images under 400 KB, all with alt text', ok: false, detail: '6 images without alt' },
  { id: 'c3', label: 'Booking widget loads on every stay page', ok: true },
  { id: 'c4', label: 'No broken links', ok: true },
  { id: 'c5', label: 'Sitemap submitted to Search Console', ok: true },
  { id: 'c6', label: 'Klaviyo form connected on /book-direct', ok: true },
];
