/**
 * Email marketing sample data: Klaviyo.
 * The list, flows, campaigns, segments and deliverability. Fictional
 * placeholder numbers until the Klaviyo integration is wired
 * (docs/marketing-dashboard-plan.md). Campaign sends need a CEO approval:
 * requests live in src/data/emailApprovalStore.js, not on the campaign.
 */

const daysAgo = (n) => new Date(Date.now() - n * 864e5);
const daysAhead = (n) => new Date(Date.now() + n * 864e5);

export const EMAIL_STATS = {
  listSize: 3184,
  listGrowth30: 212,
  openRate30: 0.237,
  openFloor: 0.2,
  clickRate30: 0.031,
  revenue30: 6840,
  bookings30: 4,
  unsub30: 0.004,
  bounce30: 0.006,
  spam30: 0.0004,
};

/** Deliverability thresholds: above these, pause and fix the list first. */
export const DELIVERABILITY_LIMITS = { unsub: 0.01, bounce: 0.02, spam: 0.001 };

export const FLOWS = [
  { id: 'f1', name: 'Welcome series', trigger: 'Joins list', emails: 3, live: true, sends30: 412, open: 0.48, click: 0.09, revenue30: 1240, edited: daysAgo(21) },
  { id: 'f2', name: 'Post-stay review ask', trigger: 'Checkout + 1 day', emails: 2, live: true, sends30: 388, open: 0.36, click: 0.07, revenue30: 0, edited: daysAgo(40) },
  { id: 'f3', name: 'Past-guest rebooking', trigger: 'Checkout + 90 days', emails: 2, live: true, sends30: 1240, open: 0.18, click: 0.02, revenue30: 2180, edited: daysAgo(70) },
  { id: 'f4', name: 'Abandoned inquiry', trigger: 'Form started, not sent', emails: 2, live: true, sends30: 96, open: 0.29, click: 0.05, revenue30: 1650, edited: daysAgo(12) },
  { id: 'f5', name: 'Pre-arrival guide', trigger: 'Check-in − 5 days', emails: 1, live: false, sends30: 0, open: 0, click: 0, revenue30: 0, edited: daysAgo(2) },
];

/** Klaviyo campaign states as the API snapshot normalises them (server/klaviyo.mjs). */
export const CAMPAIGN_STATUS = {
  sent: { label: 'Sent', tone: 'green' },
  sending: { label: 'Sending', tone: 'blue' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  draft: { label: 'Draft', tone: 'white' },
  cancelled: { label: 'Cancelled', tone: 'coral' },
};

export const EMAIL_CAMPAIGNS = [
  { id: 'c1', subject: 'Black Friday: 15% off direct, this weekend only', segment: 'All engaged · 90d', status: 'draft', date: daysAhead(2), open: null, click: null, revenue: null },
  { id: 'c2', subject: 'Winter weekends at A22: last call for January', segment: 'Past guests · A22', status: 'draft', date: daysAhead(5), open: null, click: null, revenue: null },
  { id: 'c3', subject: 'Sedona in spring: Samaya dates just opened', segment: 'Past guests · Samaya', status: 'scheduled', date: daysAhead(9), open: null, click: null, revenue: null },
  { id: 'c4', subject: 'November: Winter weekends are back', segment: 'All engaged · 90d', status: 'sent', date: daysAgo(18), open: 0.24, click: 0.03, revenue: 2860 },
  { id: 'c5', subject: 'Thanksgiving at the lodge: 3 nights left', segment: 'Past guests · A22', status: 'sent', date: daysAgo(31), open: 0.31, click: 0.05, revenue: 1980 },
  { id: 'c6', subject: 'Your October journal: pool season in Phoenix', segment: 'All engaged · 90d', status: 'sent', date: daysAgo(44), open: 0.22, click: 0.02, revenue: 0 },
];

export const SEGMENTS = [
  { id: 's1', name: 'All engaged · 90d', size: 2104, growth: 118, tone: 'ink' },
  { id: 's2', name: 'Past guests · A22', size: 1240, growth: 31, tone: 'yellow' },
  { id: 's3', name: 'Past guests · Samaya', size: 760, growth: 22, tone: 'pink' },
  { id: 's5', name: 'Direct bookers', size: 212, growth: 9, tone: 'green' },
  { id: 's6', name: 'Owner leads', size: 48, growth: 4, tone: 'coral' },
];

/** The sends planned this week, Monday to Sunday. */
export const SEND_PLAN = [
  { id: 'w1', day: 'Tue', label: 'Welcome series · batch', kind: 'Flow', status: 'sent' },
  { id: 'w2', day: 'Thu', label: 'Black Friday: 15% off direct', kind: 'Campaign', status: 'draft' },
  { id: 'w3', day: 'Sat', label: 'Winter weekends at A22', kind: 'Campaign', status: 'draft' },
  { id: 'w4', day: 'Sun', label: 'Post-stay review ask · weekend checkouts', kind: 'Flow', status: 'scheduled' },
];
