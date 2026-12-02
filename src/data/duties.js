/**
 * Kim's master responsibilities (from Yash, 2026-12-03), as data the PMS can
 * track. Every duty has a rhythm; the ones with a rhythm are ticked off per
 * period in dutyStore.js. `to` is the PMS page that helps with it, when one
 * exists; `tool` names the outside tool it happens in.
 *
 * Ownership, in Yash's words: Kim owns day to day guest communication,
 * property coordination, issue resolution and operational follow up, including
 * managing sub-employees (SMM). For financial, revenue and marketing work she
 * does the tracking, review, preparation and execution; Yash or Revenue
 * Management keep the final decision.
 */

export const FREQ = {
  daily: { id: 'daily', label: 'Daily', short: 'Today' },
  weekly: { id: 'weekly', label: 'Weekly', short: 'This week' },
  monthly: { id: 'monthly', label: 'Monthly', short: 'This month' },
  seasonal: { id: 'seasonal', label: 'Seasonal', short: 'This season' },
  asneeded: { id: 'asneeded', label: 'As needed', short: 'As needed' },
};

export const AREA = {
  ops: { id: 'ops', label: 'Operations', tone: 'yellow' },
  admin: { id: 'admin', label: 'Operations and administration', tone: 'yellow' },
  frm: { id: 'frm', label: 'Financial, revenue and marketing', tone: 'blue' },
};

export const DUTIES = [
  /* ---------- Daily · Operations ---------- */
  { id: 'inbox', freq: 'daily', area: 'ops', title: 'Hospitable inbox', what: 'Review, triage and respond to guest messages. Make sure every request is addressed and resolved.', tool: 'Hospitable', to: '/pms/guests' },
  { id: 'inquiries', freq: 'daily', area: 'ops', title: 'Airbnb and VRBO inquiries', what: 'Respond to new inquiries within one hour.', tool: 'Airbnb, VRBO', to: '/pms/guests' },
  { id: 'minut', freq: 'daily', area: 'ops', title: 'Minut alerts', what: 'Review and resolve alerts using the approved process. Escalate unresolved issues when necessary.', tool: 'Minut', to: '/pms/incidents' },
  { id: 'checkouts', freq: 'daily', area: 'ops', title: 'Same day checkouts', what: 'Confirm with the cleaning team that scheduled turnovers are on track.', to: '/pms/turnovers' },
  { id: 'earlylate', freq: 'daily', area: 'ops', title: 'Early check-in and late checkout', what: 'Review and process requests according to the approved policy.', to: '/pms/reservations' },
  { id: 'reviews', freq: 'daily', area: 'ops', title: 'Guest reviews', what: 'Respond to reviews across Airbnb, VRBO and Hospitable using the approved response process.', tool: 'Airbnb, VRBO, Hospitable' },
  { id: 'complaints', freq: 'daily', area: 'ops', title: 'Guest complaints', what: 'Address complaints, and escalate the same day when required.', to: '/pms/incidents' },
  { id: 'repairs', freq: 'daily', area: 'ops', title: 'Open repairs', what: 'Coordinate and schedule vendors for outstanding maintenance issues.', to: '/pms/incidents' },
  { id: 'maintenance', freq: 'daily', area: 'ops', title: 'Guest reported maintenance', what: 'Log and follow up on maintenance issues reported through Hospitable.', to: '/pms/incidents' },
  { id: 'followup', freq: 'daily', area: 'ops', title: 'Operational follow up', what: 'Monitor and follow up on unresolved cleaning, maintenance, inventory and property issues.', to: '/pms/incidents' },

  /* ---------- Weekly · Operations ---------- */
  { id: 'cleaners', freq: 'weekly', area: 'ops', title: 'Cleaner schedule', what: "Review the weekly cleaning schedule prepared by Viktor and confirm it with the cleaning team.", to: '/pms/schedule' },
  { id: 'clickup', freq: 'weekly', area: 'ops', title: 'ClickUp review', what: 'Review outstanding tasks, overdue items and other operational items from the weekly ClickUp cleanup.', tool: 'ClickUp', to: '/pms/tasks' },
  { id: 'inventory', freq: 'weekly', area: 'ops', title: 'Inventory and reorders', what: 'Review the weekly inventory and reorder list and coordinate approved purchases.' },
  { id: 'calsync', freq: 'weekly', area: 'ops', title: 'Calendar sync', what: 'Spot check Airbnb, VRBO and the direct booking calendar for synchronization issues.', to: '/pms/reservations' },
  { id: 'opsreport', freq: 'weekly', area: 'ops', title: 'Weekly operations report', what: "Review Viktor's weekly operations summary and provide the required operational metrics." },
  { id: 'sops', freq: 'weekly', area: 'ops', title: 'SOP development', what: 'Review, update and develop SOPs based on operational needs and recurring issues.', to: '/pms/library' },
  { id: 'upsells', freq: 'weekly', area: 'ops', title: 'Upsell management (concierge)', what: 'Coordinate the upsell menu and confirm every booked upsell is delivered as booked. Follow up with guests who have not answered an offer. Refresh the menu seasonally.', tool: 'Hospitable' },

  /* ---------- Weekly · Financial, revenue and marketing ---------- */
  { id: 'baselane', freq: 'weekly', area: 'frm', title: 'Baselane', what: "Flag unusual expenses for Yash's review. Review the monthly P&L with the accountant and Yash.", tool: 'Baselane' },
  { id: 'pricelabs', freq: 'weekly', area: 'frm', title: 'PriceLabs', what: 'Review pricing and flag anything unusual or potentially problematic. Final pricing decisions stay with the Revenue Manager or Yash.', tool: 'PriceLabs' },
  { id: 'market', freq: 'weekly', area: 'frm', title: 'Market analysis', what: 'Review the weekly market analysis report and identify items that need attention.' },
  { id: 'kpi', freq: 'weekly', area: 'frm', title: 'KPI tracking', what: 'Maintain the weekly Occupancy, ADR and RevPAR tracker.' },
  { id: 'klaviyo', freq: 'weekly', area: 'frm', title: 'Klaviyo funnels', what: "Add the week's completed stays and checkouts to the right Klaviyo funnel. Moving to the SMM.", tool: 'Klaviyo' },

  /* ---------- Monthly · Operations and administration ---------- */
  { id: 'listings', freq: 'monthly', area: 'admin', title: 'Listing review', what: "Check listing accuracy: amenities, rules, photos, hero photo, title and Airbnb's AI recommendations. Keep the direct site, VRBO and Airbnb in sync. Use the monthly AI audit to improve auto messaging and update the listing for the season.", tool: 'Airbnb, VRBO, website' },
  { id: 'vendors', freq: 'monthly', area: 'admin', title: 'Vendor management', what: 'Confirm vendor responsiveness and keep the Vendor List current.' },
  { id: 'monthend', freq: 'monthly', area: 'admin', title: 'Month end close', what: 'Review subscription renewals and operating costs.' },
  { id: 'drive', freq: 'monthly', area: 'admin', title: 'Google Drive', what: 'Keep the operational documents filed and organised.', tool: 'Google Drive' },
  { id: 'directory', freq: 'monthly', area: 'admin', title: 'Team and roles directory', what: 'Keep team and role information accurate.' },

  /* ---------- Monthly · Financial, revenue and marketing ---------- */
  { id: 'campaigns', freq: 'monthly', area: 'frm', title: 'Klaviyo campaigns', what: 'Review list growth and manage the approved past-guest, anniversary and re-engagement campaigns.', tool: 'Klaviyo' },
  { id: 'outreach', freq: 'monthly', area: 'frm', title: 'Niche outreach', what: 'Contact corporate groups, retreat leaders and bloggers, while this stays with Kim.' },
  { id: 'revreview', freq: 'monthly', area: 'frm', title: 'Revenue and marketing review', what: "Review performance and flag items that need Yash's review or approval." },

  /* ---------- Seasonal ---------- */
  { id: 'seasonal', freq: 'seasonal', area: 'ops', title: 'Seasonal operations checklist', what: 'Complete the October 1 and May 1 checklist, including confirming seasonal offers and upsells are enabled or disabled correctly.' },
  { id: 'automsgs', freq: 'seasonal', area: 'ops', title: 'Hospitable automated messages', what: 'Review seasonal messaging, links and scheduled timing.', tool: 'Hospitable' },

  /* ---------- As needed ---------- */
  { id: 'mgmtreport', freq: 'asneeded', area: 'ops', title: 'Management reporting', what: 'Prepare operational information and supporting data for management reviews.' },
];

export const dutiesFor = (freq) => DUTIES.filter((d) => d.freq === freq);
