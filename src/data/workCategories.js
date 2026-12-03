/**
 * What a shift line is picked from: a fixed menu of work categories per role,
 * Harvest-style, instead of individual tasks. A line is a category plus an
 * optional note ("Content Creation · December reels batch").
 */
export const WORK_CATEGORIES = {
  marketing: [
    { id: 'content-creation', label: 'Content Creation', tone: 'pink' },
    { id: 'content-planning', label: 'Content Planning', tone: 'pink' },
    { id: 'social-engagement', label: 'Social Engagement', tone: 'pink' },
    { id: 'meta-ads', label: 'Meta Ads Campaigns', tone: 'blue' },
    { id: 'google-ads', label: 'Google Ads', tone: 'blue' },
    { id: 'email-marketing', label: 'Email Marketing', tone: 'yellow' },
    { id: 'website', label: 'Website (Webflow)', tone: 'yellow' },
    { id: 'branding', label: 'Branding & Assets', tone: 'lilac' },
    { id: 'reporting', label: 'Reporting & Analytics', tone: 'green' },
    { id: 'pms', label: 'PMS Development', tone: 'green' },
    { id: 'meetings', label: 'Meetings & Admin', tone: '' },
  ],
  ops: [
    { id: 'guest-comms', label: 'Guest Communication', tone: 'coral' },
    { id: 'reservations', label: 'Reservations & Screening', tone: 'yellow' },
    { id: 'turnovers', label: 'Turnovers & Cleaning', tone: 'yellow' },
    { id: 'incidents', label: 'Incidents & Maintenance', tone: 'coral' },
    { id: 'vendors', label: 'Vendors & Supplies', tone: 'blue' },
    { id: 'email-triage', label: 'Email Triage', tone: 'blue' },
    { id: 'finance', label: 'Finance & Receipts', tone: 'green' },
    { id: 'smm', label: 'SMM Coordination', tone: 'pink' },
    { id: 'meetings', label: 'Meetings & Admin', tone: '' },
  ],
};
WORK_CATEGORIES.ceo = [...WORK_CATEGORIES.marketing, ...WORK_CATEGORIES.ops.filter((c) => c.id !== 'meetings')];

export const categoriesFor = (role) => WORK_CATEGORIES[role] ?? WORK_CATEGORIES.marketing;
export const CATEGORY = Object.fromEntries(Object.values(WORK_CATEGORIES).flat().map((c) => [c.id, c]));
