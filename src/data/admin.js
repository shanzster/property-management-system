/**
 * Admin and tools sample data: SOP library, finance, pricing, email triage,
 * settings. Fictional until the Drive, Gmail, Baselane and PriceLabs
 * integrations land.
 */

const HOUR = 3600000;
const now = Date.now();
const ago = (h) => new Date(now - h * HOUR);
const inDays = (d) => new Date(now + d * 24 * HOUR);

/* ---------- SOP library (M05) ---------- */

export const DOCUMENTS = [
  { id: 'd1', title: 'Escalation SOP', type: 'SOP', tag: 'ALL', version: '3.2', approvedBy: 'Sean', approvedAt: '2026-10-14', status: 'Approved' },
  { id: 'd2', title: 'Vendor Management & Spend Authority', type: 'Policy', tag: 'ALL', version: '2.0', approvedBy: 'Sean', approvedAt: '2026-09-02', status: 'Approved' },
  { id: 'd3', title: 'Pricing Changes', type: 'SOP', tag: 'ALL', version: '1.4', approvedBy: 'Sean', approvedAt: '2026-08-21', status: 'Approved' },
  { id: 'd4', title: 'Email Management (Business Inbox)', type: 'SOP', tag: 'ALL', version: '2.1', approvedBy: 'Sean', approvedAt: '2026-10-30', status: 'Approved' },
  { id: 'd5', title: 'Revenue Meeting Prep', type: 'SOP', tag: 'ALL', version: '1.0', approvedBy: 'Sean', approvedAt: '2026-07-11', status: 'Approved' },
  { id: 'd6', title: 'PriceLabs Reporting', type: 'Reference', tag: 'ALL', version: '1.1', approvedBy: 'Sean', approvedAt: '2026-07-11', status: 'Approved' },
  { id: 'd7', title: 'Listing Management', type: 'SOP', tag: 'ALL', version: '1.3', approvedBy: '', approvedAt: '', status: 'In review' },
  { id: 'd8', title: 'Social Strategy', type: 'Reference', tag: 'ALL', version: '2.0', approvedBy: 'Sean', approvedAt: '2026-11-03', status: 'Approved' },
  { id: 'd9', title: 'Klaviyo Flows', type: 'SOP', tag: 'ALL', version: '1.0', approvedBy: '', approvedAt: '', status: 'In review' },
  { id: 'd10', title: 'Inspection Checklist', type: 'SOP', tag: 'A22', version: '4.0', approvedBy: 'Sean', approvedAt: '2026-10-02', status: 'Approved' },
  { id: 'd11', title: 'Turnover SOP', type: 'SOP', tag: 'A22', version: '3.1', approvedBy: 'Sean', approvedAt: '2026-10-02', status: 'Approved' },
  { id: 'd12', title: 'Brand Story', type: 'Reference', tag: 'ALL', version: '1.0', approvedBy: 'Sean', approvedAt: '2026-05-19', status: 'Approved' },
  { id: 'd13', title: 'Content Calendar SOP', type: 'SOP', tag: 'ALL', version: '0.9', approvedBy: '', approvedAt: '', status: 'Draft' },
  { id: 'd14', title: 'Emergency sheet: Altitude 22', type: 'Reference', tag: 'A22', version: '2.2', approvedBy: 'Sean', approvedAt: '2026-09-15', status: 'Approved' },
  { id: 'd15', title: 'Emergency sheet: Samaya', type: 'Reference', tag: 'SAM', version: '1.0', approvedBy: '', approvedAt: '', status: 'In review' },
  { id: 'd17', title: 'Turnover SOP: Samaya', type: 'SOP', tag: 'SAM', version: '1.0', approvedBy: 'Sean', approvedAt: '2026-11-10', status: 'Approved' },
];

export const LAUNCH_COMPLETENESS = [
  { tag: 'A22', name: 'Altitude 22', done: 12, total: 12, tone: 'yellow' },
  { tag: 'SAM', name: 'Samaya', done: 8, total: 12, tone: 'pink' },
];

/* ---------- Finance (M19) ---------- */

export const BASELANE = { payouts7d: 18640, billsToPay: 3, billsAmount: 2310, receiptsFiled: 41, receiptsUnmatched: 6 };

export const BILLS = [
  { id: 'b1', vendor: 'Bethel Spa Services', property: 'A22', amount: 640, due: inDays(3), status: 'Needs approval', label: '04_Finance/Bills_To_Pay' },
  { id: 'b2', vendor: 'Sedona Pool & Patio', property: 'SAM', amount: 185, due: inDays(6), status: 'Ready to pay', label: '04_Finance/Bills_To_Pay' },
  { id: 'b4', vendor: 'Maine Propane', property: 'A22', amount: 312, due: inDays(-2), status: 'Paid', label: '04_Finance/Bills_To_Pay' },
];

export const RECEIPTS = [
  { id: 'r1', date: '2026-11-22', property: 'A22', vendor: 'Amazon', type: 'Supplies', amount: 86.4, matched: true },
  { id: 'r2', date: '2026-11-21', property: 'SAM', vendor: 'HomeDepot', type: 'Maintenance', amount: 142.19, matched: true },
  { id: 'r3', date: '2026-11-20', property: 'GeneralBusiness', vendor: 'Canva', type: 'Software', amount: 12.99, matched: false },
  { id: 'r5', date: '2026-11-18', property: 'A22', vendor: 'BethelSpaServices', type: 'Repair', amount: 180, matched: true },
].map((r) => ({ ...r, filename: `${r.date}_${r.property}_${r.vendor}_${r.type}_${r.amount.toFixed(2)}.pdf` }));

export const SPEND_LOG = [
  { id: 'sl1', at: ago(5), who: 'Kim', what: 'Coffee creamer restock, 24 ct', property: 'SAM', amount: 38.5, card: '4473', approval: null },
  { id: 'sl3', at: ago(52), who: 'Kim', what: 'Hot tub strap and hinge', property: 'A22', amount: 640, card: '3266', approval: 'TKT-112 · pending' },
  { id: 'sl4', at: ago(76), who: 'Kim', what: 'Bunk room sheets x6', property: 'A22', amount: 174.2, card: '3266', approval: null },
];

export const AMAZON_CARDS = [
  { ending: '3266', use: 'Maine (Altitude 22)', tone: 'yellow' },
  { ending: '4473', use: 'General business, Samaya', tone: 'beige' },
];

/* ---------- Pricing (M20) ---------- */

export const PRICING = [
  { id: 'a22', name: 'Altitude 22', recommended: 1180, actual: 1095, min: 650, max: 2400, minStay: 2, occupancy30: 0.84, anomaly: null },
  { id: 'samaya', name: 'Samaya', recommended: 720, actual: 720, min: 420, max: 1500, minStay: 2, occupancy30: 0.71, anomaly: 'Recommended dropped 18% in 3 days' },
];

export const PRICING_REQUESTS = [
  { id: 'pr1', ref: 'PRC-031', property: 'A22', change: 'Minimum stay 2 → 3 nights, Presidents Day week', requestedBy: 'Kim', age: '6h', status: 'Waiting' },
];

/* ---------- Email triage (M21) ---------- */

export const LABELS = [
  { id: 'unlabelled', label: 'Unlabelled', count: 7, tone: 'coral' },
  { id: '_1_Urgent_Today', label: '_1_Urgent_Today', count: 1, tone: 'coral' },
  { id: '_2_This_Week', label: '_2_This_Week', count: 5, tone: 'yellow' },
  { id: '_3_Reference', label: '_3_Reference', count: 23, tone: '' },
  { id: '_4_Kim', label: '_4_Kim', count: 4, tone: 'pink' },
  { id: '_5_Waiting', label: '_5_Waiting', count: 6, tone: 'blue' },
  { id: '04_Finance/Bills_To_Pay', label: '04_Finance/Bills_To_Pay', count: 3, tone: 'green' },
  { id: '11_Learning_Newsletters', label: '11_Learning_Newsletters', count: 18, tone: '' },
  { id: 'A22', label: 'A22', count: 12, tone: 'yellow' },
  { id: 'SAM', label: 'SAM', count: 9, tone: 'pink' },
];

export const TRIPWIRES = ['refund', 'resolution center', 'review', 'chargeback', 'injury', 'police'];

export const EMAILS = [
  { id: 'm1', from: 'Airbnb Resolution Center', subject: 'Guest requested a refund of $420 for reservation HMX…', property: 'A22', label: '_1_Urgent_Today', receivedAt: ago(3) },
  { id: 'm2', from: 'Bethel Spa Services', subject: 'Invoice #4471: hot tub cover strap replacement', property: 'A22', label: '04_Finance/Bills_To_Pay', receivedAt: ago(7) },
  { id: 'm3', from: 'Priya P.', subject: 'Early check-in Thursday? 10 of us arriving around 1', property: 'SAM', label: '', receivedAt: ago(1) },
  { id: 'm5', from: 'StayFi', subject: 'Weekly capture report: 46 new emails', property: '', label: '_3_Reference', receivedAt: ago(20) },
  { id: 'm7', from: 'Sedona Pool & Patio', subject: 'Winter service schedule confirmation', property: 'SAM', label: '_4_Kim', receivedAt: ago(26) },
  { id: 'm8', from: 'Hospitable', subject: 'Payout of $6,420 sent to your bank', property: '', label: '_3_Reference', receivedAt: ago(30) },
  { id: 'm9', from: 'Baselane', subject: 'Your November statement is ready', property: '', label: 'Sean only', receivedAt: ago(40) },
  { id: 'm10', from: 'VRMB Newsletter', subject: 'Direct bookings: the 2027 playbook', property: '', label: '11_Learning_Newsletters', receivedAt: ago(48) },
  { id: 'm11', from: 'Town of Bethel', subject: 'Short-term rental registration renewal due Dec 15', property: 'A22', label: '', receivedAt: ago(12) },
  { id: 'm12', from: 'Jordan G.', subject: 'Left sunglasses in the bunk room, can you check?', property: 'A22', label: '_4_Kim', receivedAt: ago(55) },
];

export const TRIAGE_STEPS = [
  { step: 'Tripwire?', detail: 'Refund, resolution center, review, injury, police: label _1_Urgent_Today, Slack ping Sean. Kim never replies on Airbnb policy threads.' },
  { step: 'Money?', detail: 'Invoices and bills to 04_Finance/Bills_To_Pay. Baselane mail is Sean only: never file, never archive.' },
  { step: 'Guest or vendor action for Kim?', detail: 'Label _4_Kim with the property tag. Reply within the coverage window.' },
  { step: 'Waiting on someone?', detail: 'Label _5_Waiting. Follow up after 3 business days.' },
  { step: 'Keep for reference?', detail: 'Label _3_Reference. Newsletters go to 11_Learning_Newsletters for the Friday top 3.' },
  { step: 'Never delete.', detail: 'Filed-without-action is audited weekly.' },
];

export const FRIDAY_TOP3 = [
  { id: 't1', source: 'VRMB Newsletter', title: 'Direct bookings: the 2027 playbook', why: 'Three tactics map to the Black Friday direct push.' },
  { id: 't2', source: 'PriceLabs blog', title: 'Gap-night pricing for large homes', why: 'Relevant to the A22 min-stay request.' },
];

export const OPEN_ITEMS_5PM = [
  { id: 'o1', item: '_1_Urgent_Today: Airbnb refund request $420, A22', owner: 'Sean' },
  { id: 'o2', item: 'Approval TKT-112: hot tub strap $640 (26h)', owner: 'Sean' },
  { id: 'o3', item: 'Approval PRC-031: A22 minimum stay', owner: 'Sean' },
];

/* ---------- Settings (M07) ---------- */

export const INTEGRATIONS = [
  { id: 'hospitable', name: 'Hospitable', account: 'Nirvana Stays', status: 'Connected', lastSync: ago(0.2), lastError: null, scope: 'Reservations, guests, messaging' },
  { id: 'pricelabs', name: 'PriceLabs', account: 'nirvana@…', status: 'Connected', lastSync: ago(6), lastError: null, scope: 'Read view, weekly data pack' },
  { id: 'slack', name: 'Slack', account: 'nirvanastays.slack.com', status: 'Connected', lastSync: ago(0.1), lastError: null, scope: 'Pings, digest, turnover reports' },
  { id: 'drive', name: 'Google Drive', account: 'ops@…', status: 'Connected', lastSync: ago(1), lastError: null, scope: 'SOP metadata, receipts' },
  { id: 'gmail', name: 'Gmail', account: 'ops@…', status: 'Needs reconnect', lastSync: ago(30), lastError: 'Token expired 2026-11-24', scope: 'Labels, triage' },
  { id: 'klaviyo', name: 'Klaviyo', account: 'Nirvana Stays', status: 'Connected', lastSync: ago(2), lastError: null, scope: 'Profiles, flows, campaigns' },
  { id: 'stayfi', name: 'StayFi', account: '3 networks', status: 'Connected', lastSync: ago(24), lastError: null, scope: 'Guest email capture' },
  { id: 'meta', name: 'Meta (Instagram + Facebook)', account: 'Nirvana Stays Business Manager', status: 'Connected', lastSync: ago(0.5), lastError: null, scope: 'Publishing, inbox, insights, ads' },
  { id: 'tiktok', name: 'TikTok', account: '@nirvanastays', status: 'Connected', lastSync: ago(3), lastError: null, scope: 'Draft upload, comments' },
  { id: 'pinterest', name: 'Pinterest', account: 'nirvanastays', status: 'Connected', lastSync: ago(12), lastError: null, scope: 'Read only' },
  { id: 'threads', name: 'Threads', account: '@nirvanastays', status: 'Not connected', lastSync: null, lastError: null, scope: 'Publishing path to confirm' },
  { id: 'googleads', name: 'Google Ads', account: 'MCC 412-…', status: 'Connected', lastSync: ago(8), lastError: null, scope: 'Read, daily sync' },
  { id: 'baselane', name: 'Baselane', account: 'Sean only', status: 'Not connected', lastSync: null, lastError: null, scope: 'CSV import for now' },
  { id: 'yolink', name: 'YoLink', account: '2 hubs', status: 'Connected', lastSync: ago(0.3), lastError: null, scope: 'Leak and temp sensors' },
  { id: 'schlage', name: 'Schlage', account: 'via Hospitable', status: 'Needs reconnect', lastSync: ago(72), lastError: 'Bridge offline at Samaya', scope: 'Guest codes' },
];

export const USERS = [
  { id: 'sean', name: 'Sean', role: 'CEO', roleTone: 'yellow', active: true, lastSeen: ago(0.1) },
  { id: 'kim', name: 'Kim', role: 'Operations Manager', roleTone: 'pink', active: true, lastSeen: ago(1) },
  { id: 'macie', name: 'Macie', role: 'Inspector', roleTone: 'green', active: true, lastSeen: ago(20) },
  { id: 'maria', name: 'Maria', role: 'Cleaner', roleTone: 'blue', active: true, lastSeen: ago(3) },
  { id: 'viktor', name: 'Viktor', role: 'Automations', roleTone: '', active: true, lastSeen: ago(0.5) },
  { id: 'yash', name: 'Yash', role: 'Revenue', roleTone: '', active: true, lastSeen: ago(48) },
];

export const TARGETS = {
  properties: [
    { id: 'a22', name: 'Altitude 22', revenue: 52000, occupancy: 0.82 },
    { id: 'samaya', name: 'Samaya', revenue: 30000, occupancy: 0.75 },
  ],
  costPerBooking: { google: 90, meta: 110 },
  minOpenRate: 0.2,
  cadence: { instagram: 4, facebook: 3, tiktok: 3, pinterest: 2, threads: 3 },
  inventory: [
    { item: 'Coffee creamer', property: 'All', reorderAt: 4, target: 12 },
    { item: 'Toilet paper', property: 'All', reorderAt: 24, target: 72 },
    { item: 'Hot tub chlorine', property: 'A22', reorderAt: 1, target: 3 },
  ],
};

export const SPEND_RULES = {
  limit: 200,
  kimMayChange: ['Gap-night discounts up to 10%', 'Last-minute discounts within PriceLabs defaults'],
  needsApproval: ['Min and max price', 'Min and max stay', 'Seasonal restrictions', 'Overrides on specific dates'],
};

export const ATTRIBUTION = [
  { id: 'at1', rule: 'Direct booking within 7 days of an ad click (gclid / fbclid stored on the site)', weight: 'Last click' },
  { id: 'at2', rule: 'Direct booking from a Klaviyo campaign link within 3 days', weight: 'Campaign' },
  { id: 'at3', rule: 'Returning guest (email in Klaviyo with a past stay)', weight: 'Retention, not ads' },
  { id: 'at4', rule: 'Everything else', weight: 'Organic / unknown' },
];

export const JOBS = [
  { id: 'j1', name: 'Urgent Slack pings', schedule: 'On event', on: true, lastRun: ago(3), status: 'OK' },
  { id: 'j2', name: '5 PM MST open-items reminder', schedule: 'Daily 17:00 MST', on: true, lastRun: ago(14), status: 'OK' },
  { id: 'j3', name: 'EOD digest post', schedule: 'Daily 19:00 MST', on: true, lastRun: ago(12), status: 'OK' },
  { id: 'j4', name: 'Monday cleaning calendar', schedule: 'Mon 07:00 MST', on: true, lastRun: ago(60), status: 'OK' },
  { id: 'j5', name: 'Missing turnover report alert', schedule: 'Daily 20:00 MST', on: true, lastRun: ago(11), status: 'OK' },
  { id: 'j6', name: '48-hour OUT alert', schedule: 'Hourly', on: true, lastRun: ago(0.5), status: 'Fired: SAM creamer' },
  { id: 'j7', name: 'Friday top 3 reads', schedule: 'Fri 15:00 MST', on: true, lastRun: ago(120), status: 'OK' },
  { id: 'j8', name: 'Filed-without-action audit', schedule: 'Weekly', on: false, lastRun: ago(200), status: 'Paused' },
  { id: 'j9', name: 'Claude email pre-sort', schedule: 'Every 15 min', on: false, lastRun: null, status: 'Phase 5' },
  { id: 'j10', name: 'Brand-tone rewrite', schedule: 'On request', on: true, lastRun: ago(9), status: 'OK' },
  { id: 'j11', name: 'Inventory parse (Slack LOW/OUT)', schedule: 'On event', on: true, lastRun: ago(0.5), status: 'OK' },
  { id: 'j12', name: 'Monthly report', schedule: '1st 06:00 MST', on: true, lastRun: ago(590), status: 'OK' },
];
