/**
 * Sample data for the PMS command center.
 * Everything here is fictional placeholder content until the Hospitable,
 * PriceLabs, Slack and Klaviyo integrations land (see docs/tools.md).
 */

export const PROPERTIES = [
  {
    id: 'a22',
    tag: 'A22',
    name: 'Altitude 22',
    location: 'Bethel, Maine',
    capacity: 19,
    color: '#f2d34f',
    tone: 'yellow',
    image: '/brand/a22/photos/exterior-twilight.jpg',
    status: 'Guest ready',
    statusTone: 'good',
    occupancy30: 0.84,
    revenueMtd: 41200,
    note: 'Turnover passed 1:40 PM · 8 guests arriving 4 PM',
  },
  {
    id: 'samaya',
    tag: 'SAM',
    name: 'Samaya',
    location: 'Sedona, Arizona',
    capacity: 12,
    color: '#f7c5db',
    tone: 'pink',
    image: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=900&q=80',
    status: 'Cleaning in progress',
    statusTone: 'warn',
    occupancy30: 0.71,
    revenueMtd: 23800,
    note: 'Maria on site since 11:05 · inspection ~3:30 PM',
  },
];

export const BRIEFING = {
  generatedAt: '2:15 PM',
  summary:
    'Portfolio is at 86% occupancy for the next 30 days, 4 points ahead of target. Altitude 22 is guest-ready for tonight. Samaya has one restock item that must land before tomorrow\'s check-in. Two approvals have waited more than a day.',
  sources: ['Hospitable', 'PriceLabs', 'Slack'],
};

export const ATTENTION = [
  {
    id: 'att-1',
    tone: 'critical',
    title: 'Samaya: creamer OUT, check-in in 22 hours',
    meta: 'Inventory · restock before 4 PM tomorrow',
  },
  {
    id: 'att-2',
    tone: 'warn',
    title: '2 approvals waiting, 1 older than 24h',
    meta: 'Vendor estimate $640 · pricing change A22',
  },
  {
    id: 'att-3',
    tone: 'warn',
    title: 'Klaviyo past-guest flow at 18% opens',
    meta: 'Below the 20% floor for 2 weeks',
  },
];

export const HEALTH = [
  { label: 'Occupancy, next 30 days', value: 0.86, target: 0.82, display: '86%' },
  { label: 'Guest response time', value: 0.92, target: 0.9, display: '92% within target' },
  { label: 'Turnovers passed first inspection', value: 0.78, target: 0.9, display: '78%' },
];

export const LIVE = {
  occupied: 2,
  total: 2,
  guestsOnSite: 14,
  arrivalsToday: 1,
  departuresToday: 1,
  turnoversToday: 2,
  openIncidents: 4,
};

export const KPIS = {
  revenue: {
    value: 65000,
    delta: 0.06,
    deltaLabel: 'vs same point last month',
    byProperty: [
      { id: 'a22', label: 'Altitude 22', value: 41200 },
      { id: 'samaya', label: 'Samaya', value: 23800 },
    ],
    footnote: 'Hospitable payouts, month to date',
  },
  occupancy: {
    value: 0.86,
    target: 0.82,
    segments: [
      { id: 'a22', label: 'Altitude 22', value: 0.84 },
      { id: 'samaya', label: 'Samaya', value: 0.71 },
    ],
    footnote: 'Nights booked / nights available, next 30 days',
  },
  response: {
    value: 11,
    unit: 'min',
    target: 15,
    series: [14, 12, 18, 9, 11, 13, 8, 16, 10, 12, 9, 11],
    targetSeries: 15,
    footnote: 'Median first reply, last 12 days',
  },
  incidents: {
    open: 4,
    stages: [
      { label: 'Investigating', count: 1 },
      { label: 'Vendor booked', count: 2 },
      { label: 'Awaiting guest', count: 1 },
      { label: 'Resolved today', count: 3 },
    ],
    footnote: '1 escalated to Sean',
  },
};

export const APPROVALS = [
  {
    id: 'apr-1',
    kind: 'Spend over $200',
    property: 'Altitude 22',
    ref: 'TKT-112',
    title: 'Replace hot tub cover strap and hinge, vendor estimate $640',
    requestedBy: 'Kim',
    age: '26h',
    urgent: true,
    facts: [
      { label: 'Amount', value: '$640' },
      { label: 'Vendor', value: 'Bethel Spa Services' },
      { label: 'Impact', value: 'Hot tub unusable until fixed' },
      { label: 'Next guest', value: 'Tonight, 8 guests' },
    ],
    recommendation: 'Approve. Guest-facing amenity, next stay is tonight.',
  },
  {
    id: 'apr-2',
    kind: 'Pricing change',
    property: 'Altitude 22',
    ref: 'PRC-031',
    title: 'Raise minimum stay to 3 nights for Presidents Day week',
    requestedBy: 'Kim',
    age: '6h',
    urgent: false,
  },
  {
    id: 'apr-3',
    kind: 'Booking exception',
    property: 'Samaya',
    ref: 'RES-2291',
    title: 'Guest asks for 2 day visitors on Saturday, 12 registered',
    requestedBy: 'Kim',
    age: '2h',
    urgent: false,
  },
];

export const INCIDENTS = [
  { id: 'inc-1', property: 'Altitude 22', title: 'Hot tub cover strap broken', status: 'Vendor booked', tone: 'warn', meta: 'TKT-112 · reported by Maria' },
  { id: 'inc-2', property: 'Samaya', title: 'Wi-Fi dropping in bunk room', status: 'Investigating', tone: 'neutral', meta: 'TKT-115 · guest report, photo received' },
  { id: 'inc-3', property: 'Samaya', title: 'Creamer out of stock', status: 'Ordering', tone: 'critical', meta: 'INV · check-in tomorrow 4 PM' },
  { id: 'inc-5', property: 'Altitude 22', title: 'Lost and found: sunglasses', status: 'Guest contacted', tone: 'good', meta: 'Shipping quote sent' },
];

export const TODAY = [
  { id: 't1', time: '10:00', property: 'Altitude 22', label: 'Garcia checkout, confirmed 9:48', done: true },
  { id: 't2', time: '10:30', property: 'Altitude 22', label: 'Turnover clean, Maria', done: true },
  { id: 't3', time: '13:40', property: 'Altitude 22', label: 'Inspection passed, Macie', done: true },
  { id: 't4', time: '15:30', property: 'Samaya', label: 'Inspection, Macie', done: false },
  { id: 't5', time: '16:00', property: 'Altitude 22', label: 'Smith arrival, 8 guests, code sent', done: false },
];
