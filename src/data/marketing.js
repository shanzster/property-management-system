/**
 * Marketing sample data: social inbox, ads, CRM. Fictional until the Meta,
 * TikTok, Pinterest, Threads, Google Ads and Klaviyo integrations land.
 */

const HOUR = 3600000;
const now = Date.now();
const ago = (h) => new Date(now - h * HOUR);

/* ---------- Social inbox (M23, socials.md 2.4) ---------- */

export const INBOX = [
  { id: 'in1', platform: 'instagram', kind: 'DM', author: '@trailmomtravels', property: 'A22', receivedAt: ago(31), snippet: 'Hi! Is the hot tub open in December? We are 10 adults and 2 kids.', thread: ['Hi! Is the hot tub open in December? We are 10 adults and 2 kids.'], sentiment: 'neutral', ugc: false, open: true },
  { id: 'in2', platform: 'facebook', kind: 'Comment', author: 'Dana R.', property: 'SAM', receivedAt: ago(26), snippet: 'Stayed last spring, the casita was spotless. Booking again for March.', thread: ['Stayed last spring, the casita was spotless. Booking again for March.'], sentiment: 'positive', ugc: false, open: true },
  { id: 'in4', platform: 'instagram', kind: 'Mention', author: '@okafor.family', property: 'A22', receivedAt: ago(9), snippet: 'Thanksgiving at the lodge with all 19 of us. Tagged @nirvanastays.', thread: ['Thanksgiving at the lodge with all 19 of us. Tagged @nirvanastays.'], sentiment: 'positive', ugc: true, open: true },
  { id: 'in5', platform: 'threads', kind: 'Reply', author: '@hostlife.jess', property: 'Brand', receivedAt: ago(5), snippet: 'Love the turnover-day honesty. How many cleaners for a 19-guest house?', thread: ['Love the turnover-day honesty. How many cleaners for a 19-guest house?'], sentiment: 'positive', ugc: false, open: true },
  { id: 'in6', platform: 'pinterest', kind: 'Comment', author: 'Marisol V.', property: 'SAM', receivedAt: ago(3), snippet: 'Where is the rug in the living room from?', thread: ['Where is the rug in the living room from?'], sentiment: 'neutral', ugc: false, open: true },
  { id: 'in7', platform: 'facebook', kind: 'DM', author: 'Greg T.', property: 'A22', receivedAt: ago(2), snippet: 'Our check-in code did not work for 20 minutes Saturday. Not great after a 6 hour drive.', thread: ['Our check-in code did not work for 20 minutes Saturday. Not great after a 6 hour drive.'], sentiment: 'negative', ugc: false, open: true },
  { id: 'in8', platform: 'instagram', kind: 'Comment', author: '@sedona.sunsets', property: 'SAM', receivedAt: ago(50), snippet: 'That light!', thread: ['That light!', 'Reply from Kim: Late November does something special to the red rock.'], sentiment: 'positive', ugc: false, open: false },
];

export const UGC_PENDING = [
  { id: 'ugc1', author: '@okafor.family', platform: 'instagram', property: 'A22', requestedAt: ago(8), status: 'Requested' },
  { id: 'ugc2', author: '@desertdaze', platform: 'instagram', property: 'SAM', requestedAt: ago(70), status: 'Granted' },
];

export const MONTHLY_SOCIAL = {
  period: 'November 2026',
  perPlatform: [
    { platform: 'instagram', followers: 4820, reach: 61200, engagement: 0.047, dms: 38 },
    { platform: 'facebook', followers: 2110, reach: 19800, engagement: 0.021, dms: 12 },
    { platform: 'tiktok', followers: 1930, reach: 88400, engagement: 0.083, dms: 9 },
    { platform: 'pinterest', followers: 640, reach: 30100, engagement: 0.014, dms: 2 },
    { platform: 'threads', followers: 870, reach: 9400, engagement: 0.039, dms: 6 },
  ],
  cadence: { planned: 54, target: 60 },
  slaHitRate: 0.91,
  topPost: { title: 'POV: you booked the whole lodge', platform: 'tiktok', reach: 41200 },
};

/* ---------- Ads (M22) ---------- */

export const AD_TARGETS = { costPerBooking: 95, roas: 6 };

export const CAMPAIGNS = [
  { id: 'c1', name: 'A22 Winter weekends · Search', platform: 'google', status: 'Active', spend: 1840, impressions: 48200, clicks: 1910, conversions: 23, revenue: 14260, property: 'A22' },
  { id: 'c2', name: 'Brand · Search', platform: 'google', status: 'Active', spend: 410, impressions: 9100, clicks: 860, conversions: 14, revenue: 9900, property: 'Brand' },
  { id: 'c3', name: 'Sedona group stays · PMax', platform: 'google', status: 'Active', spend: 1260, impressions: 122000, clicks: 1480, conversions: 9, revenue: 5600, property: 'SAM' },
  { id: 'c5', name: 'Lodge Reels · Prospecting', platform: 'meta', status: 'Active', spend: 1520, impressions: 310000, clicks: 4100, conversions: 12, revenue: 8900, property: 'A22' },
  { id: 'c6', name: 'Past guests · Retargeting', platform: 'meta', status: 'Active', spend: 380, impressions: 42000, clicks: 1200, conversions: 11, revenue: 7400, property: 'Brand' },
  { id: 'c7', name: 'Samaya carousel · Interest', platform: 'meta', status: 'Active', spend: 690, impressions: 150000, clicks: 1300, conversions: 3, revenue: 1900, property: 'SAM' },
  { id: 'c8', name: 'Black Friday direct · Awaiting approval', platform: 'meta', status: 'Needs approval', spend: 0, impressions: 0, clicks: 0, conversions: 0, revenue: 0, property: 'Brand', budget: 1200 },
];

export const CREATIVES = [
  { id: 'cr1', format: 'Reel', headline: 'First light at 22 degrees', platform: 'meta', ctr: 0.021, property: 'A22' },
  { id: 'cr2', format: 'Carousel', headline: 'Three trails from the casita', platform: 'meta', ctr: 0.009, property: 'SAM' },
  { id: 'cr3', format: 'RSA', headline: 'Sleeps 19 · Bethel, Maine', platform: 'google', ctr: 0.041, property: 'A22' },
  { id: 'cr4', format: 'Image', headline: 'Hot tub, snow, silence', platform: 'meta', ctr: 0.017, property: 'A22' },
  { id: 'cr6', format: 'RSA', headline: 'Group house near Sedona', platform: 'google', ctr: 0.028, property: 'SAM' },
];

export const SEARCH_TERMS = [
  { id: 's1', term: 'large cabin rental bethel maine', clicks: 212, conversions: 9, cpc: 1.4 },
  { id: 's2', term: 'sunday river group lodging', clicks: 164, conversions: 6, cpc: 1.9 },
  { id: 's3', term: 'sedona house sleeps 12', clicks: 98, conversions: 3, cpc: 2.3 },
  { id: 's4', term: 'free cabins maine', clicks: 71, conversions: 0, cpc: 0.9, negative: true },
  { id: 's5', term: 'phoenix party house rental', clicks: 55, conversions: 0, cpc: 1.7, negative: true },
  { id: 's6', term: 'nirvana stays', clicks: 310, conversions: 14, cpc: 0.4 },
];

/* ---------- CRM (M24) ---------- */

export const CRM_STATS = { contacts: 3184, openRate30: 0.237, openFloor: 0.2, clickRate30: 0.031, stayfiNew: 46 };

export const CONTACTS = [
  { id: 'k1', name: 'Jordan Garcia', email: 'j***@gmail.com', source: 'Hospitable', property: 'A22', lastOpen: ago(20), lastClick: ago(44), tags: ['Past guest', 'Group 10+'] },
  { id: 'k2', name: 'Priya Patel', email: 'p***@outlook.com', source: 'Hospitable', property: 'SAM', lastOpen: ago(6), lastClick: null, tags: ['Upcoming stay'] },
  { id: 'k5', name: 'Ade Okafor', email: 'a***@yahoo.com', source: 'Hospitable', property: 'A22', lastOpen: ago(30), lastClick: ago(30), tags: ['Past guest', 'UGC'] },
  { id: 'k6', name: 'Elena Nguyen', email: 'e***@gmail.com', source: 'StayFi', property: 'SAM', lastOpen: ago(90), lastClick: null, tags: ['Wi-Fi capture'] },
  { id: 'k7', name: 'Tom Whitaker', email: 't***@proton.me', source: 'Direct', property: 'A22', lastOpen: ago(400), lastClick: null, tags: ['Inactive 90d'] },
];

export const LEAD_STAGES = ['New', 'Contacted', 'Call booked', 'Proposal', 'Won', 'Lost'];

export const LEADS = [
  { id: 'l1', name: 'Bethel lakefront, 6 bed', owner: 'R. Collins', stage: 'New', value: 'Est. $4.2k/mo', meta: 'Inbound via website', age: '2d' },
  { id: 'l2', name: 'Sedona casita pair', owner: 'M. Alvarez', stage: 'Contacted', value: 'Est. $3.1k/mo', meta: 'Referral from Samaya owner', age: '6d' },
  { id: 'l3', name: 'Scottsdale pool home', owner: 'K. Osei', stage: 'Call booked', value: 'Est. $2.8k/mo', meta: 'Call Fri 2 PM', age: '9d' },
  { id: 'l4', name: 'Sunday River condo', owner: 'J. Brandt', stage: 'Proposal', value: 'Est. $1.9k/mo', meta: 'Proposal sent Nov 20', age: '14d' },
  { id: 'l5', name: 'Flagstaff A-frame', owner: 'S. Rhee', stage: 'Won', value: '$2.4k/mo', meta: 'Onboarding Jan', age: '31d' },
  { id: 'l6', name: 'Tucson duplex', owner: 'D. Ferro', stage: 'Lost', value: '', meta: 'Chose self-manage', age: '40d' },
];

export const FLOWS = [
  { id: 'f1', name: 'Welcome series', type: 'Flow', sends: 412, open: 0.48, click: 0.09 },
  { id: 'f2', name: 'Post-stay review ask', type: 'Flow', sends: 388, open: 0.36, click: 0.07 },
  { id: 'f3', name: 'Past-guest rebooking', type: 'Flow', sends: 1240, open: 0.18, click: 0.02 },
  { id: 'f4', name: 'Abandoned inquiry', type: 'Flow', sends: 96, open: 0.29, click: 0.05 },
  { id: 'f5', name: 'November: Winter weekends', type: 'Campaign', sends: 2810, open: 0.24, click: 0.03 },
  { id: 'f6', name: 'Black Friday direct perks', type: 'Campaign', sends: 0, open: 0, click: 0, status: 'Awaiting approval' },
];

export const HYGIENE = [
  { id: 'h1', label: 'Suppress 90-day inactive profiles', done: true },
  { id: 'h2', label: 'Merge duplicate StayFi captures', done: true },
  { id: 'h3', label: 'Tag new Hospitable guests by property', done: false },
  { id: 'h4', label: 'Remove bounced addresses', done: false },
  { id: 'h5', label: 'Monthly summary to Sean', done: false },
];
