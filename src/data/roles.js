/**
 * Role model for the PMS.
 *
 *   marketing  Sean: everything marketing. Social (Instagram, Facebook, TikTok,
 *              Pinterest, Threads), the Webflow website, email marketing in
 *              Klaviyo, ads, CRM and owner leads, the newsletter digests.
 *   ops        Kimberly: operations.
 *   ceo        Yash and Khush: everything, plus finance, approvals, settings,
 *              the team's tasks, and the weekly scorecards with comments.
 *
 * The sidebar, the route gate and the home page all read from here.
 */

export const ROLES = {
  marketing: { id: 'marketing', label: 'Marketing', tone: 'pink', home: 'marketing' },
  ops: { id: 'ops', label: 'Operations', tone: 'yellow', home: 'ops' },
  ceo: { id: 'ceo', label: 'CEO', tone: 'blue', home: 'ceo' },
};

/** People who get a weekly scorecard. CEOs never do. */
export const SCORED_PEOPLE = [
  { id: 'sean', name: 'Sean', role: 'marketing', initials: 'SE', tone: 'pink' },
  { id: 'kim', name: 'Kimberly', role: 'ops', initials: 'KI', tone: 'yellow' },
];

export const CEOS = [
  { id: 'yash', name: 'Yash', initials: 'YA', tone: 'blue' },
  { id: 'khush', name: 'Khush', initials: 'KH', tone: 'green' },
];

const ITEMS = {
  dashboard: { to: '/pms', label: 'Dashboard', icon: 'grid', end: true },
  schedule: { to: '/pms/schedule', label: 'Schedule', icon: 'calendar' },
  reservations: { to: '/pms/reservations', label: 'Reservations', icon: 'bed' },
  turnovers: { to: '/pms/turnovers', label: 'Turnovers', icon: 'broom' },
  guests: { to: '/pms/guests', label: 'Guest inbox', icon: 'inbox', live: 'guests', tone: 'coral' },
  approvals: { to: '/pms/approvals', label: 'Approvals', icon: 'checkCircle', count: 9, tone: 'yellow', live: 'approvals' },
  incidents: { to: '/pms/incidents', label: 'Incidents', icon: 'alert', live: 'incidents', tone: 'coral' },
  properties: { to: '/pms/properties', label: 'Properties', icon: 'home' },
  social: { to: '/pms/social', label: 'Content calendar', icon: 'calendar' },
  campaigns: { to: '/pms/campaigns', label: 'Campaigns', icon: 'flag' },
  feed: { to: '/pms/feed', label: 'Feed grid', icon: 'grid' },
  reports: { to: '/pms/reports', label: 'Reports', icon: 'chart' },
  analytics: { to: '/pms/analytics', label: 'Social analytics', icon: 'trend' },
  inbox: { to: '/pms/social-inbox', label: 'Social inbox', icon: 'message', count: 5, tone: 'pink' },
  ads: { to: '/pms/ads', label: 'Ads', icon: 'megaphone' },
  website: { to: '/pms/website', label: 'Website', icon: 'globe', count: 3, tone: 'blue' },
  email: { to: '/pms/email-marketing', label: 'Email marketing', icon: 'send', count: 1, tone: 'yellow' },
  crm: { to: '/pms/crm', label: 'CRM & leads', icon: 'users' },
  newsletter: { to: '/pms/newsletter', label: 'Newsletter', icon: 'book', count: 4, tone: 'yellow' },
  globe: { to: '/pms/globe', label: 'Globe', icon: 'planet' },
  homes: { to: '/pms/homes', label: 'Homes', icon: 'home' },
  scorecard: { to: '/pms/scorecard', label: 'My scorecard', icon: 'star' },
  scorecards: { to: '/pms/scorecard', label: 'Scorecards', icon: 'star', count: 2, tone: 'pink' },
  tasks: { to: '/pms/tasks', label: 'Tasks', icon: 'check', count: 6 },
  library: { to: '/pms/library', label: 'SOP library', icon: 'book' },
  ask: { to: '/pms/ask', label: 'Ask the SOPs', icon: 'sparkle' },
  finance: { to: '/pms/finance', label: 'Finance', icon: 'dollar' },
  triage: { to: '/pms/email', label: 'Email triage', icon: 'inbox' },
  settings: { to: '/pms/settings', label: 'Settings', icon: 'settings' },
  brain: { to: '/pms/brain', label: 'Business Brain', icon: 'sparkle' },
  chat: { to: '/pms/chat', label: 'Team chat', icon: 'message', live: 'chat' },
  bookings: { to: '/pms/bookings', label: 'Bookings', icon: 'bed' },
  time: { to: '/pms/time', label: 'Timesheet', icon: 'clock' },
  timesheets: { to: '/pms/time', label: 'Timesheets', icon: 'clock', live: 'time', tone: 'green' },
};

export const NAV_BY_ROLE = {
  // Sean's sidebar is grouped by root area (2026-12-04): the day, the socials pipeline, the other
  // channels, the business behind the posts, his own pages, and the knowledge tools.
  marketing: [
    { group: 'Home', items: [ITEMS.dashboard, ITEMS.chat] },
    { group: 'Socials', items: [ITEMS.social, ITEMS.campaigns, ITEMS.feed, ITEMS.inbox, ITEMS.analytics] },
    { group: 'Channels', items: [ITEMS.website, ITEMS.email, ITEMS.ads, ITEMS.crm, ITEMS.newsletter] },
    { group: 'Business', items: [ITEMS.homes, ITEMS.bookings, ITEMS.reports, ITEMS.globe] },
    { group: 'You', items: [ITEMS.time, ITEMS.scorecard, { ...ITEMS.tasks, count: 3 }] },
    { group: 'Knowledge', items: [ITEMS.ask, ITEMS.library, ITEMS.brain] },
  ],
  ops: [
    // Kim's sidebar follows her master responsibilities: the day's work, the homes, and her own pages.
    { group: 'Operations', items: [ITEMS.dashboard, ITEMS.guests, ITEMS.chat, ITEMS.reservations, ITEMS.turnovers, ITEMS.incidents, ITEMS.schedule, ITEMS.homes] },
    { group: 'You', items: [ITEMS.time, { ...ITEMS.tasks, count: undefined }, ITEMS.library, ITEMS.ask] },
  ],
  // Yash and Khush see only what needs them: decisions, the money, the people. Every other page still
  // opens from a link (see EXTRA_PATHS); it just does not sit in their sidebar.
  ceo: [
    { group: 'Today', items: [ITEMS.dashboard, ITEMS.approvals, { ...ITEMS.social, label: 'Content calendar' }, ITEMS.chat] },
    { group: 'Business', items: [ITEMS.finance, ITEMS.bookings, ITEMS.scorecards, ITEMS.timesheets] },
    // Everything measurable that Sean reports on, read only for the CEOs.
    { group: 'Monitor', items: [ITEMS.reports, ITEMS.analytics, { ...ITEMS.email, count: null, tone: null }, ITEMS.ads] },
    { group: 'Tools', items: [ITEMS.brain, ITEMS.library, ITEMS.settings] },
  ],
};

/** The one-click "create" button at the top of the sidebar, per role. */
export const QUICK_BY_ROLE = {
  marketing: { label: 'New post', to: '/pms/social' },
  ops: { label: 'Log incident', to: '/pms/incidents?new=1' },
  ceo: { label: 'Approvals', to: '/pms/approvals' },
};

/**
 * The four pages in the phone's bottom bar, per role. The fifth slot is "More",
 * which opens the full navigation as a sheet. `short` is the label under the icon.
 */
export const TABS_BY_ROLE = {
  marketing: [{ ...ITEMS.dashboard, short: 'Home' }, { ...ITEMS.social, short: 'Calendar' }, ITEMS.campaigns, { ...ITEMS.chat, short: 'Chat' }],
  ops: [{ ...ITEMS.dashboard, short: 'Home' }, { ...ITEMS.guests, short: 'Guests' }, { ...ITEMS.reservations, short: 'Stays' }, { ...ITEMS.chat, short: 'Chat' }],
  ceo: [{ ...ITEMS.dashboard, short: 'Home' }, ITEMS.approvals, { ...ITEMS.social, short: 'Calendar' }, { ...ITEMS.chat, short: 'Chat' }],
};

export function navFor(role) {
  return NAV_BY_ROLE[role] ?? NAV_BY_ROLE.ceo;
}

/**
 * Pages every signed-in role may open even though they are not in any sidebar:
 * they are reached from links in chat, the calendar and the approvals queue.
 *   /pms/review/:id   post mockups + comment thread (Sean sends, CEOs decide)
 */
export const SHARED_PATHS = ['/pms/review'];

/** Pages a role may open from a link even though they are kept out of its sidebar. The CEOs can open everything. */
export const EXTRA_PATHS = {
  ceo: Object.values(ITEMS).map((it) => it.to),
  // Kim's scorecard (empty until her numbers are tracked) and the property profiles open from links.
  ops: ['/pms/scorecard', '/pms/properties'],
  marketing: ['/pms/guests'],
};

/** Paths a role may open. Anything else redirects to the dashboard. */
export function allowedPaths(role) {
  const set = new Set(['/pms', ...SHARED_PATHS, ...(EXTRA_PATHS[role] ?? [])]);
  navFor(role).forEach((g) => g.items.forEach((it) => set.add(it.to)));
  return set;
}

export function canOpen(role, pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/pms';
  const allowed = allowedPaths(role);
  if (allowed.has(clean)) return true;
  // Sub-pages (e.g. /pms/homes/a22) open when their parent is in the nav.
  return [...allowed].some((p) => p !== '/pms' && clean.startsWith(`${p}/`));
}

export function isCeo(user) {
  return user?.role === 'ceo';
}

/** Search scopes shown in the top bar per role. */
export const SCOPES_BY_ROLE = {
  marketing: ['Posts', 'Inbox', 'Pages', 'Emails', 'Contacts'],
  ops: ['Reservations', 'Guests', 'Incidents', 'Docs'],
  ceo: ['Reservations', 'Guests', 'Incidents', 'Docs'],
};
