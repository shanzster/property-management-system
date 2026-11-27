/**
 * Operations sample data: reservations, turnovers, approvals, incidents,
 * property profiles and tasks. Fictional until Hospitable, Slack and the
 * turnover modules feed this (docs/modules.md M03, M06, M08–M12, M17, M18).
 */
import { addDays, startOfDay } from '../utils/dates';
import { APPROVALS as DASH_APPROVALS } from './pms';
import { PEOPLE } from './schedule';

const today = startOfDay(new Date());
const d = (n) => addDays(today, n);
const iso = (date) => date.toISOString().slice(0, 10);

export const PROPS = {
  a22: { id: 'a22', short: 'A22', name: 'Altitude 22', tone: 'yellow' },
  samaya: { id: 'samaya', short: 'SAM', name: 'Samaya', tone: 'pink' },
};

export const CHANNELS = {
  airbnb: { id: 'airbnb', label: 'Airbnb', tone: 'coral' },
  vrbo: { id: 'vrbo', label: 'VRBO', tone: 'blue' },
  direct: { id: 'direct', label: 'Direct', tone: 'green' },
};

/* ---------- Reservations (M08, M09, M10) ---------- */

export const SCREENING = {
  clear: { label: 'Clear', tone: 'green' },
  pending: { label: 'Questions sent', tone: 'yellow' },
  flagged: { label: 'Flagged', tone: 'coral' },
  escalated: { label: 'Escalated', tone: 'pink' },
};

export const VERIFICATION = {
  complete: { label: 'Verified', tone: 'green' },
  partial: { label: 'Incomplete', tone: 'yellow' },
  blocked: { label: 'Blocked', tone: 'coral' },
  na: { label: 'Channel verified', tone: '' },
};

export const CODE = {
  sent: { label: 'Code sent', tone: 'green' },
  ready: { label: 'Ready to send', tone: 'blue' },
  held: { label: 'Held', tone: 'coral' },
  expired: { label: 'Expired', tone: '' },
};

export const RESERVATIONS = [
  {
    id: 'RES-2301', guest: 'Jordan Smith', email: 'j.smith@example.com', channel: 'airbnb', property: 'a22',
    checkIn: d(-2), checkOut: d(4), guests: 8, status: 'in-stay', gross: 4280, fees: 640, net: 3640,
    screening: 'clear', verification: 'na', code: 'sent', bookedAt: iso(d(-31)), stays: 1,
    flags: [], notes: 'Repeat guest. Asked about early check-in next time.',
    answers: [{ q: 'Purpose of the trip?', a: 'Family ski weekend, 4 adults 4 kids.' }],
  },
  {
    id: 'RES-2302', guest: 'Priya Patel', email: 'priya.p@example.com', channel: 'direct', property: 'samaya',
    checkIn: d(1), checkOut: d(5), guests: 10, status: 'upcoming', gross: 3120, fees: 380, net: 2740,
    screening: 'pending', verification: 'partial', code: 'held', bookedAt: iso(d(-9)), stays: 0,
    flags: ['First-time guest', 'Group of 10, 2 under max'],
    gate: { id: true, age: true, agreement: false, portal: false },
    answers: [{ q: 'Who is in the group?', a: 'Awaiting reply (sent 14h ago).' }],
    notes: 'Direct booking. Agreement sent twice.',
  },
  {
    id: 'RES-2303', guest: 'Chinedu Okafor', email: 'c.okafor@example.com', channel: 'vrbo', property: 'a22',
    checkIn: d(3), checkOut: d(7), guests: 12, status: 'upcoming', gross: 5960, fees: 820, net: 5140,
    screening: 'escalated', verification: 'na', code: 'held', bookedAt: iso(d(-4)), stays: 0,
    flags: ['Asked for 2 day visitors Saturday', 'Mentioned "celebration"'],
    answers: [
      { q: 'Is anyone besides the registered guests visiting?', a: 'Two friends Saturday afternoon only.' },
      { q: 'What are you celebrating?', a: 'A 40th birthday dinner, no party.' },
    ],
    notes: 'Approval request RES-2291 open with Sean.',
  },
  {
    id: 'RES-2306', guest: 'Tomas Nguyen', email: 't.nguyen@example.com', channel: 'airbnb', property: 'samaya',
    checkIn: d(-4), checkOut: d(0), guests: 4, status: 'departing', gross: 2010, fees: 290, net: 1720,
    screening: 'clear', verification: 'na', code: 'expired', bookedAt: iso(d(-40)), stays: 1,
    flags: [], notes: 'Checkout reminder sent 8 PM last night. Confirmed 9:52 AM.',
    answers: [],
  },
  {
    id: 'RES-2307', guest: 'Elena Rossi', email: 'e.rossi@example.com', channel: 'direct', property: 'a22',
    checkIn: d(9), checkOut: d(13), guests: 19, status: 'upcoming', gross: 7800, fees: 940, net: 6860,
    screening: 'flagged', verification: 'blocked', code: 'held', bookedAt: iso(d(-2)), stays: 0,
    flags: ['Guest count at max (19)', 'Inconsistent dates in messages', 'ID age check failed'],
    gate: { id: false, age: false, agreement: true, portal: false },
    answers: [{ q: 'Can you confirm your date of birth matches your ID?', a: 'Awaiting reply (sent 3h ago).' }],
    notes: 'ID shows 23. Under 25 rule applies to direct bookings.',
  },
  {
    id: 'RES-2308', guest: 'Sam Wilder', email: 's.wilder@example.com', channel: 'vrbo', property: 'samaya',
    checkIn: d(6), checkOut: d(9), guests: 6, status: 'upcoming', gross: 2460, fees: 300, net: 2160,
    screening: 'clear', verification: 'na', code: 'ready', bookedAt: iso(d(-7)), stays: 0,
    flags: [], answers: [], notes: '',
  },
];

export const RES_STATUS = {
  'in-stay': { label: 'In stay', tone: 'green' },
  upcoming: { label: 'Upcoming', tone: 'blue' },
  departing: { label: 'Departing today', tone: 'yellow' },
  departed: { label: 'Departed', tone: '' },
};

export const TODAY_BOARD = {
  arrivals: [
    { id: 'RES-2302', guest: 'Priya Patel', property: 'samaya', time: '4:00 PM', guests: 10, ready: false, gate: 'Verification incomplete', turnover: 'Cleaning in progress' },
  ],
  departures: [
    { id: 'RES-2306', guest: 'Tomas Nguyen', property: 'samaya', time: '10:00 AM', guests: 4, confirmed: true, cleaner: 'Maria notified 10:05' },
  ],
};

/* ---------- Turnovers and inspections (M11, M12) ---------- */

export const CLEANERS = [
  { id: 'maria', name: 'Maria', initials: 'MR', tone: 'blue', properties: ['a22', 'samaya'], phone: 'primary' },
  { id: 'rosa', name: 'Rosa', initials: 'RO', tone: 'green', properties: ['samaya'], phone: 'backup' },
];

export const TURNOVER_STAGES = [
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'cleaning', label: 'Cleaning' },
  { id: 'inspection', label: 'Inspection' },
  { id: 'passed', label: 'Passed, guest ready' },
];

export const TURNOVERS = [
  { id: 'TO-410', property: 'a22', stage: 'passed', reservation: 'RES-2300', nextGuest: 'Smith, 8 guests', date: d(-2), window: '10:30 – 13:30', cleaner: 'maria', inspector: 'macie', photos: 14, started: '10:32', finished: '13:28', passedAt: '13:40', failed: 0 },
  { id: 'TO-411', property: 'samaya', stage: 'cleaning', reservation: 'RES-2306', nextGuest: 'Patel, 10 guests', date: d(0), window: '11:00 – 14:00', cleaner: 'maria', inspector: 'macie', photos: 6, started: '11:05', finished: null, failed: 0, note: 'Creamer OUT reported in Slack' },
  { id: 'TO-414', property: 'a22', stage: 'scheduled', reservation: 'RES-2301', nextGuest: 'Okafor, 12 guests', date: d(4), window: '10:30 – 13:30', cleaner: 'maria', inspector: 'macie', photos: 0, failed: 0, note: 'Backup cleaner on standby, large group' },
  { id: 'TO-415', property: 'samaya', stage: 'scheduled', reservation: 'RES-2302', nextGuest: 'Wilder, 6 guests', date: d(5), window: '11:00 – 14:00', cleaner: 'rosa', inspector: 'macie', photos: 0, failed: 0 },
];

export const INSPECTION_SECTIONS = [
  { id: 'entry', label: 'Entry and exterior', items: 6 },
  { id: 'kitchen', label: 'Kitchen', items: 9 },
  { id: 'living', label: 'Living areas', items: 7 },
  { id: 'bedrooms', label: 'Bedrooms and linens', items: 8 },
  { id: 'baths', label: 'Bathrooms', items: 8 },
  { id: 'outdoor', label: 'Outdoor, pool, hot tub', items: 6 },
  { id: 'safety', label: 'Safety and supplies', items: 7 },
];

/** Per turnover: section id -> failed count. */
export const INSPECTION_RESULTS = {
  'TO-410': {},
  'TO-411': null,
};

/** Cleaner schedule for the current week, Monday first. */
export const CLEANER_WEEK = [
  { day: 'Mon', cleans: [{ property: 'a22', cleaner: 'maria', window: '10:30–13:30' }] },
  { day: 'Tue', cleans: [] },
  { day: 'Wed', cleans: [{ property: 'samaya', cleaner: 'maria', window: '11:00–14:00' }] },
  { day: 'Thu', cleans: [] },
  { day: 'Fri', cleans: [] },
  { day: 'Sat', cleans: [] },
  { day: 'Sun', cleans: [{ property: 'a22', cleaner: 'maria', window: '10:30–13:30' }, { property: 'samaya', cleaner: 'rosa', window: '11:00–14:00' }] },
];

/* ---------- Approvals (M03) ---------- */

export const APPROVAL_TYPES = [
  'Spend over $200',
  'Pricing change',
  'Booking exception',
  'Occupancy over capacity',
  'Cancellation exception',
  'Guest recovery offer',
  'Returning guest rate',
  'Pool exception',
  'Undisclosed pet fine',
  'Access authorization',
  'Policy or SOP publication',
  'Customer-facing listing change',
  'Paid social launch',
  'Klaviyo campaign send',
  'Quarterly direction',
];

const TYPE_ICON = {
  'Spend over $200': 'dollar',
  'Pricing change': 'trend',
  'Booking exception': 'users',
  'Occupancy over capacity': 'users',
  'Cancellation exception': 'x',
  'Guest recovery offer': 'heart',
  'Returning guest rate': 'star',
  'Pool exception': 'sun',
  'Undisclosed pet fine': 'alert',
  'Access authorization': 'key',
  'Policy or SOP publication': 'book',
  'Customer-facing listing change': 'image',
  'Paid social launch': 'megaphone',
  'Klaviyo campaign send': 'mail',
  'Quarterly direction': 'flag',
};

export function approvalIcon(kind) {
  return TYPE_ICON[kind] ?? 'checkCircle';
}

const more = [
  {
    id: 'apr-4', kind: 'Paid social launch', property: 'Nirvana Stays', ref: 'SOC-014',
    title: 'Meta campaign "Winter weekends", $900 over 3 weeks', requestedBy: 'Kim', ageHours: 80, urgent: false,
    facts: [
      { label: 'Budget', value: '$900 total, $43/day' },
      { label: 'Targeting', value: 'Boston + Portland, 28–55, ski and family interests' },
      { label: 'Creative', value: '2 Reels, 1 carousel from the asset library' },
      { label: 'Goal', value: 'Direct bookings for Jan–Feb weekends' },
    ],
    recommendation: 'Approve. Creative passed the brand check, budget within the monthly cap.',
  },
  {
    id: 'apr-6', kind: 'Cancellation exception', property: 'Samaya', ref: 'RES-2298',
    title: 'Full refund requested 9 days out, outside the 14-day window', requestedBy: 'Kim', ageHours: 30, urgent: false,
    facts: [
      { label: 'Channel policy', value: 'Strict, 50% refund' },
      { label: 'Reason', value: 'Family medical emergency, note provided' },
      { label: 'Amount', value: '$1,530 gross' },
      { label: 'Rebooking odds', value: 'High, Thanksgiving week' },
    ],
    recommendation: 'Approve a credit for a future stay rather than a cash refund.',
  },
  {
    id: 'apr-7', kind: 'Access authorization', property: 'Altitude 22', ref: 'ACC-022',
    title: 'New staff code for backup cleaner Rosa at A22', requestedBy: 'Kim', ageHours: 2, urgent: false,
    facts: [
      { label: 'Scope', value: 'Front door, cleaning window only' },
      { label: 'Active', value: 'Dec 1 to Mar 31' },
      { label: 'Audit', value: 'Logged in the access register' },
    ],
    recommendation: 'Approve. Rosa already holds codes at Samaya.',
  },
  {
    id: 'apr-9', kind: 'Klaviyo campaign send', property: 'Nirvana Stays', ref: 'KLV-031',
    title: 'December "book direct" email to 1,840 past guests', requestedBy: 'Kim', ageHours: 50, urgent: false,
    facts: [
      { label: 'Audience', value: 'Past guests, engaged 180 days' },
      { label: 'Offer', value: '10% off direct, code WINTER' },
      { label: 'Send', value: 'Dec 2, 9 AM MST' },
    ],
    recommendation: 'Approve. Subject line A/B test attached.',
  },
];

export const APPROVAL_QUEUE = [
  ...DASH_APPROVALS.map((a) => ({ ...a, ageHours: parseInt(a.age, 10) })),
  ...more,
].map((a) => ({ ...a, age: `${a.ageHours}h` }));

export const DECIDED = [
  { id: 'apr-d1', kind: 'Pricing change', property: 'Samaya', ref: 'PRC-029', title: 'Lower minimum stay to 2 nights midweek in December', decision: 'approved', by: 'Sean', at: iso(d(-1)), note: 'Fine through Dec 20. Revisit for the holidays.' },
  { id: 'apr-d3', kind: 'Returning guest rate', property: 'Altitude 22', ref: 'RES-2287', title: '10% returning rate for the Garcia family, 3rd stay', decision: 'declined', by: 'Sean', at: iso(d(-4)), note: 'Offer late checkout instead, peak week.' },
];

/* ---------- Incidents and escalation (M17, M18) ---------- */

export const URGENCY = {
  call: { id: 'call', label: 'Call immediately', tone: 'coral', channel: 'Phone, then log', examples: 'Accident, injury, fire, gas, CO, serious safety concern' },
  asap: { id: 'asap', label: 'ASAP', tone: 'yellow', channel: 'Slack ping to Sean + red badge', examples: 'Guest threatens to leave, hostile guest, party, Airbnb resolution request, urgent email' },
  day: { id: 'day', label: 'Within 24 hours', tone: 'blue', channel: 'Approvals queue, amber at 24h', examples: '1–4 star review, booking approval, cancellation exception' },
  digest: { id: 'digest', label: 'EOD digest', tone: 'green', channel: 'Digest, no ping', examples: 'Everything Kim resolved on her own' },
};

export const INCIDENT_TYPES = {
  maintenance: {
    label: 'Maintenance', icon: 'wrench',
    actions: ['Open a ticket with before photos', 'Book the vendor under $200 without approval', 'Request approval over $200', 'Tell the guest the ETA, never the cost'],
    script: 'Thanks for flagging this so quickly. I have a technician scheduled for {time}. I will confirm as soon as it is done.',
  },
  complaint: {
    label: 'Guest complaint', icon: 'message',
    actions: ['Acknowledge within 15 minutes', 'Offer from the approved recovery list only', 'Log what was offered', 'Escalate if the guest threatens to leave'],
    script: 'I am sorry this is not what you expected. Here is what I can do right now: {offer}. Would that help?',
  },
  noise: {
    label: 'Noise / party', icon: 'bell',
    actions: ['Send the approved first-warning message', 'Check the noise sensor trend 30 min later', 'Second alert: call the guest', 'Unauthorized party: escalate ASAP, do not confront'],
    script: 'Hi {guest}, our noise monitor shows levels above the quiet-hours limit. Could you bring it down? Thanks for understanding.',
  },
  inventory: {
    label: 'Inventory', icon: 'box',
    actions: ['Confirm the item and par level', 'Order on the property card under $200', '48-hour rule: urgent if a check-in is within 48h'],
    script: 'We have restocked {item} and it will be in place before your arrival.',
  },
  review: {
    label: 'Review', icon: 'star',
    actions: ['Do not reply. Screenshot to Sean.', 'Sean replies within 24 hours', 'Log the review and the response'],
    script: 'Kim does not respond to 1–4 star reviews. Sean replies.',
  },
  platform: {
    label: 'Airbnb policy / resolution', icon: 'shield',
    actions: ['Never reply on Airbnb', 'Forward to Sean', 'Reply button is disabled for the ops role'],
    script: 'Forwarded to the owner. No guest-facing reply from Ops.',
  },
};

export const RECOVERY_OFFERS = [
  { id: 'late', label: 'Late checkout', limit: 'Up to 2 PM when no same-day arrival' },
  { id: 'cleaning', label: 'Cleaning fee refund', limit: 'Cleanliness issues confirmed by photo' },
  { id: 'amenity', label: 'Percentage off for a missing amenity', limit: 'Up to 10% of the nightly rate' },
  { id: 'midstay', label: 'Free mid-stay clean', limit: 'Stays of 5+ nights' },
  { id: 'gift', label: 'Local gift card', limit: 'Up to $50' },
];

export const INCIDENT_LIST = [
  { id: 'INC-120', urgency: 'asap', type: 'complaint', property: 'a22', reservation: 'RES-2301', guest: 'Jordan Smith', title: 'Hot tub unusable, guest "considering leaving"', did: 'Acknowledged in 6 min, vendor booked for tomorrow 11 AM, late checkout offered', needs: 'Decision on a partial refund. No refund offered yet per policy.', status: 'Flagged to property manager', tone: 'coral', opened: '2h ago' },
  { id: 'INC-119', urgency: 'asap', type: 'inventory', property: 'samaya', reservation: 'RES-2302', guest: 'Priya Patel', title: 'Creamer OUT, check-in in 22 hours', did: 'Ordered on the Samaya card, $38, arrives tomorrow 10 AM', needs: 'Nothing. Tracking in the digest.', status: 'Ordering', tone: 'yellow', opened: '5h ago' },
  { id: 'INC-115', urgency: 'digest', type: 'maintenance', property: 'samaya', reservation: 'RES-2306', guest: 'Tomas Nguyen', title: 'Wi-Fi dropping in bunk room', did: 'Photo received, mesh node moved, guest confirmed stable', needs: 'Nothing', status: 'Resolved', tone: 'green', opened: '2d ago' },
  { id: 'INC-121', urgency: 'asap', type: 'platform', property: 'a22', reservation: 'RES-2287', guest: 'Garcia', title: 'Airbnb resolution request: $180 for a "broken" lamp', did: 'Forwarded to Sean. No reply sent.', needs: 'Sean to respond on Airbnb', status: 'With Sean', tone: 'coral', opened: '40m ago' },
];

export const EOD_DIGEST = {
  date: iso(d(-1)),
  rows: [
    { property: 'a22', issue: 'Hot tub strap broken', action: 'Vendor booked, guest told the ETA', resolution: 'Open, vendor tomorrow', followUp: 'Confirm repair before Okafor arrival' },
    { property: 'samaya', issue: 'Bunk room Wi-Fi', action: 'Mesh node moved', resolution: 'Resolved, guest confirmed', followUp: 'None' },
  ],
  email: '3 urgent labels cleared, 2 waiting on Sean, newsletter top 3 queued for Friday.',
};

export const LOST_FOUND = [
  { id: 'LF-31', property: 'a22', item: 'Ray-Ban sunglasses', found: iso(d(-2)), guest: 'Garcia', status: 'Guest contacted', tone: 'green' },
];

export const DAMAGE_CLAIMS = [
  { id: 'DC-07', property: 'a22', reservation: 'RES-2287', item: 'Bedroom lamp', amount: 180, deadline: iso(d(9)), status: 'Evidence gathered', tone: 'yellow' },
  { id: 'DC-06', property: 'samaya', reservation: 'RES-2281', item: 'Patio chair', amount: 240, deadline: iso(d(-6)), status: 'Paid by Happy Guest', tone: 'green' },
];

/* ---------- Property profiles (M06) ---------- */

export const PROFILES = {
  a22: {
    checkIn: '4:00 PM', checkOut: '10:00 AM', bedrooms: 7, baths: 4, entity: 'Altitude 22 LLC (Maine)',
    address: 'Bethel, Maine', channels: [{ label: 'Airbnb', id: '48213977' }, { label: 'VRBO', id: '3312004' }, { label: 'Direct', id: 'altitude22.com' }],
    wifi: 'A22-Guest / provided at check-in', lock: 'Schlage Encode, codes via Hospitable', parking: '6 cars, plowed driveway', cards: 'Amazon card ending 3266',
    amenities: ['Hot tub', 'Game room', 'Bunk room sleeps 8', 'Wood stove', 'Ski storage'],
    seasons: ['Ski season Dec–Mar', 'Mud season closes hot tub for service in April'],
    rules: 'Max 19 guests. No parties or events. Quiet hours 10 PM to 8 AM. No unregistered overnight guests. Pets by approval only.',
    contacts: ['Kim (Ops Manager)', 'Sean (Owner)', 'Bethel Spa Services (hot tub)', 'Western Maine Plumbing', 'Bethel PD non-emergency'],
    shutoffs: [{ label: 'Water main', where: 'Basement, left of furnace' }, { label: 'Electrical panel', where: 'Mudroom closet' }, { label: 'Propane', where: 'Tank valve, north side' }, { label: 'Hot tub breaker', where: 'Deck post box' }],
    launch: null,
  },
  samaya: {
    checkIn: '4:00 PM', checkOut: '10:00 AM', bedrooms: 5, baths: 3, entity: 'Nirvana Stays AZ LLC',
    address: 'Sedona, Arizona', channels: [{ label: 'Airbnb', id: '51009283' }, { label: 'VRBO', id: '3419870' }, { label: 'Direct', id: 'nirvanastays.com/samaya' }],
    wifi: 'Samaya-Guest / on the fridge card', lock: 'Schlage Encode + lockbox backup', parking: '4 cars, no street parking', cards: 'Amazon card ending 4473',
    amenities: ['Casita', 'Red rock view deck', 'Fire pit', 'EV charger', 'Outdoor shower'],
    seasons: ['Peak Mar–May and Sep–Nov', 'Fire restrictions May–Jul close the fire pit'],
    rules: 'Max 12 guests. No events. Quiet hours 9 PM to 8 AM (county ordinance). No smoking anywhere on the property.',
    contacts: ['Kim (Ops Manager)', 'Sean (Owner)', 'Red Rock HVAC', 'Sedona Fire non-emergency', 'Yavapai County Sheriff'],
    shutoffs: [{ label: 'Water main', where: 'Street-side valve box' }, { label: 'Electrical panel', where: 'Garage, west wall' }, { label: 'Gas', where: 'Meter, east side' }],
    launch: { progress: 0.72, items: [
      { label: 'Listing photos approved', status: 'Done', tone: 'green' },
      { label: 'House rules published', status: 'Done', tone: 'green' },
      { label: 'Emergency sheet', status: 'Done', tone: 'green' },
      { label: 'Cleaner onboarding (Rosa)', status: 'In progress', tone: 'yellow' },
      { label: 'Noise sensor install', status: 'Scheduled', tone: 'blue' },
      { label: 'PriceLabs seasonal profile', status: 'Not started', tone: '' },
      { label: 'Welcome book', status: 'In progress', tone: 'yellow' },
    ] },
  },
};

/* ---------- Tasks (M04) ---------- */

export const PRIORITY = {
  high: { label: 'High', tone: 'coral' },
  medium: { label: 'Medium', tone: 'yellow' },
  low: { label: 'Low', tone: '' },
};

export const TASKS = [
  { id: 'T-201', title: 'Confirm hot tub strap repair before Okafor arrival', assignee: 'kim', due: d(3), priority: 'high', status: 'open', linked: 'TKT-112', property: 'a22' },
  { id: 'T-203', title: 'Chase Patel agreement signature', assignee: 'kim', due: d(0), priority: 'high', status: 'open', linked: 'RES-2302', property: 'samaya' },
  { id: 'T-206', title: 'Decide on the Winter weekends Meta budget', assignee: 'sean', due: d(-2), priority: 'medium', status: 'open', linked: 'SOC-014', property: null },
  { id: 'T-207', title: 'Monthly inventory count, Samaya', assignee: 'kim', due: d(5), priority: 'low', status: 'open', linked: 'INV', property: 'samaya' },
  { id: 'T-208', title: 'Prepare weekly revenue data pack', assignee: 'kim', due: d(1), priority: 'medium', status: 'open', linked: 'REV', property: null },
  { id: 'T-209', title: 'File Bethel Spa receipt to Drive', assignee: 'kim', due: d(-1), priority: 'low', status: 'done', linked: 'TKT-112', property: 'a22', doneAt: d(-1) },
  { id: 'T-210', title: 'Post Monday cleaning calendar to Slack', assignee: 'viktor', due: d(-2), priority: 'low', status: 'done', linked: 'CLEAN', property: null, doneAt: d(-2) },
  { id: 'T-211', title: 'Pin Pinterest board: Sedona interiors', assignee: 'kim', due: d(-3), priority: 'low', status: 'done', linked: 'p-3', property: 'samaya', doneAt: d(-3) },
  { id: 'T-212', title: 'Review Rosa access window request', assignee: 'sean', due: d(2), priority: 'medium', status: 'open', linked: 'ACC-022', property: 'a22' },
];

export { PEOPLE };
