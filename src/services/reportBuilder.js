/**
 * Turns the live snapshots the browser already holds (Meta, Klaviyo, Hospitable,
 * the content calendar, the inbox) into one flat list of metrics for a report.
 * Every metric says where it came from, so a report taken while a source was
 * down still reads honestly ("sample", "off").
 *
 *   { key, section, label, value, fmt: 'num'|'pct'|'money'|'ratio', source: 'meta'|'klaviyo'|'hospitable'|'calendar'|'inbox'|'off', note? }
 */
import { PROPERTIES } from '../data/pms';

const DAY = 86400000;

export const SECTIONS = [
  { id: 'social', label: 'Social', tone: 'pink' },
  { id: 'email', label: 'Email', tone: 'yellow' },
  { id: 'bookings', label: 'Bookings', tone: 'green' },
  { id: 'content', label: 'Content', tone: 'blue' },
  { id: 'inbox', label: 'Inbox', tone: 'coral' },
];

/** The five numbers the dashboards show from the latest report, in order. */
export const HEADLINE_KEYS = ['email.bounceRate', 'social.igViews', 'social.igReach28', 'email.openRate', 'social.igNewFollowers28', 'inbox.open'];

const m = (section, key, label, value, fmt, source, note) => ({ key: `${section}.${key}`, section, label, value: typeof value === 'number' && Number.isFinite(value) ? value : null, fmt, source, note });

export function buildMetrics({ meta, klaviyo, homes, posts, now = new Date() }) {
  const out = [];

  /* ---------- Social (Meta) ---------- */
  const ig = meta?.status === 'live' ? meta.data?.instagram : null;
  const fb = meta?.status === 'live' ? meta.data?.facebook : null;
  const src = ig || fb ? 'meta' : 'off';
  const measured = (ig?.posts ?? []).filter((p) => p.views != null || p.reach != null);
  out.push(
    m('social', 'igFollowers', 'Instagram followers', ig?.followers, 'num', src),
    m('social', 'igNewFollowers28', 'New Instagram followers · 28d', ig?.newFollowers28, 'num', src),
    m('social', 'igReach28', 'Instagram reach · 28d', ig?.reach28, 'num', src),
    m('social', 'igViews', 'Instagram views · 28d', ig?.views28 ?? (measured.length ? measured.reduce((s, p) => s + (p.views ?? 0), 0) : null), 'num', src, 'Account-level views across posts, reels, stories and ads'),
    m('social', 'igLikes28', 'Instagram likes · 28d', ig?.totals?.d28?.likes, 'num', src),
    m('social', 'igComments28', 'Instagram comments · 28d', ig?.totals?.d28?.comments, 'num', src),
    m('social', 'igShares28', 'Instagram shares · 28d', ig?.totals?.d28?.shares, 'num', src),
    m('social', 'igSaves28', 'Instagram saves · 28d', ig?.totals?.d28?.saves, 'num', src),
    m('social', 'igProfileViews28', 'Instagram profile views · 28d', ig?.profileViews28, 'num', src),
    m('social', 'igInteractions28', 'Instagram interactions · 28d', ig?.interactions28, 'num', src),
    m('social', 'igEngagement', 'Instagram engagement rate', ig?.engagement, 'pct', src, 'Interactions ÷ reach over the last 12 posts'),
    m('social', 'fbFollowers', 'Facebook Page followers', fb?.followers, 'num', src),
    m('social', 'fbNewFollowers28', 'New Page followers · 28d', fb?.newFollowers28, 'num', src),
    m('social', 'fbEngagements28', 'Page post engagements · 28d', fb?.engagements28, 'num', src),
    m('social', 'fbPageViews28', 'Page views · 28d', fb?.pageViews28, 'num', src),
  );

  /* ---------- Email (Klaviyo) ---------- */
  const k = klaviyo?.status === 'live' ? klaviyo.data : null;
  const t = k?.totals30 ?? {};
  const ks = k ? 'klaviyo' : 'off';
  out.push(
    m('email', 'listSize', 'Email list size', k?.listSize, 'num', ks),
    m('email', 'openRate', 'Open rate · 30d', t.openRate, 'pct', ks),
    m('email', 'clickRate', 'Click rate · 30d', t.clickRate, 'pct', ks),
    m('email', 'bounceRate', 'Bounce rate · 30d', t.bounceRate, 'pct', ks),
    m('email', 'unsubRate', 'Unsubscribe rate · 30d', t.unsubRate, 'pct', ks),
    m('email', 'spamRate', 'Spam complaint rate · 30d', t.spamRate, 'pct', ks),
    m('email', 'delivered', 'Emails delivered · 30d', t.delivered, 'num', ks),
    m('email', 'campaignsSent', 'Campaigns sent · 30d', t.campaignsSent, 'num', ks),
    m('email', 'newSubscribers', 'New subscribers · 30d', t.newSubscribers, 'num', ks),
    m('email', 'unsubscribes', 'Unsubscribes · 30d', t.unsubscribes, 'num', ks),
  );

  /* ---------- Bookings (Hospitable) ---------- */
  PROPERTIES.forEach((p) => {
    const h = homes?.homes?.[p.id];
    const hs = h?.source === 'hospitable' ? 'hospitable' : h?.source === 'sample' ? 'sample' : 'off';
    out.push(
      m('bookings', `${p.id}.occupancy30`, `${p.name} occupancy · 30d`, h?.occupancy30, 'pct', hs),
      m('bookings', `${p.id}.revenueMtd`, `${p.name} revenue · month to date`, h?.revenueMtd, 'money', hs),
      m('bookings', `${p.id}.bookedNights30`, `${p.name} booked nights · 30d`, h?.bookedNights30, 'num', hs),
    );
  });

  /* ---------- Content (calendar) ---------- */
  const since28 = new Date(now.getTime() - 28 * DAY);
  const until28 = new Date(now.getTime() + 28 * DAY);
  const published = (posts ?? []).filter((p) => p.status === 'published' && (p.publishedAt ?? p.start) >= since28 && (p.publishedAt ?? p.start) <= now);
  const planned = (posts ?? []).filter((p) => ['scheduled', 'publishing', 'review', 'draft'].includes(p.status) && p.start > now && p.start <= until28);
  const byPlatform = (list) => list.reduce((acc, p) => ({ ...acc, [p.platform]: (acc[p.platform] ?? 0) + 1 }), {});
  const pub = byPlatform(published);
  out.push(
    m('content', 'published28', 'Posts published · 28d', published.length, 'num', 'calendar', Object.entries(pub).map(([k, v]) => `${k} ${v}`).join(', ') || undefined),
    m('content', 'planned28', 'Posts planned · next 28d', planned.length, 'num', 'calendar'),
    m('content', 'awaitingApproval', 'Posts waiting for approval', (posts ?? []).filter((p) => p.status === 'review').length, 'num', 'calendar'),
  );

  /* ---------- Inbox ---------- */
  const inbox = meta?.status === 'live' ? (meta.data?.inbox ?? []) : null;
  const open = inbox ? inbox.filter((i) => i.open) : null;
  out.push(
    m('inbox', 'open', 'Open conversations', open?.length, 'num', inbox ? 'meta' : 'off'),
    m('inbox', 'overSla', 'Past the 24h SLA', open ? open.filter((i) => now - new Date(i.receivedAt) > DAY).length : null, 'num', inbox ? 'meta' : 'off'),
    m('inbox', 'mentions7', 'Tagged posts · 7d', inbox ? inbox.filter((i) => i.kind === 'Mention' && now - new Date(i.receivedAt) < 7 * DAY).length : null, 'num', inbox ? 'meta' : 'off'),
  );

  return out;
}

/** Which sources were live when the report was taken. */
export function sourcesOf({ meta, klaviyo, homes }) {
  return {
    meta: meta?.status === 'live' ? 'live' : meta?.status ?? 'off',
    klaviyo: klaviyo?.status === 'live' ? 'live' : klaviyo?.status ?? 'off',
    hospitable: homes?.status === 'live' ? 'live' : homes?.status ?? 'off',
  };
}

export function fmtMetric(mt) {
  if (mt == null || mt.value == null) return '—';
  const v = mt.value;
  switch (mt.fmt) {
    case 'pct': return `${(v * 100).toFixed(v < 0.1 ? 2 : 1)}%`;
    case 'money': return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);
    case 'ratio': return `${v.toFixed(1)}x`;
    default: return new Intl.NumberFormat('en-US').format(Math.round(v));
  }
}

export function fmtDelta(mt, delta) {
  if (delta == null || !mt) return null;
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '';
  const a = Math.abs(delta);
  switch (mt.fmt) {
    case 'pct': return `${sign}${(a * 100).toFixed(a < 0.01 ? 2 : 1)} pts`;
    case 'money': return `${sign}${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(a)}`;
    default: return `${sign}${new Intl.NumberFormat('en-US').format(Math.round(a))}`;
  }
}

/**
 * Relative change for counts and money ("+12%"), null for rates (their delta is
 * already in points) and when the base is missing or zero.
 */
export function fmtRelative(mt, delta, base) {
  if (!mt || delta == null || typeof base !== 'number' || base === 0 || mt.fmt === 'pct' || mt.fmt === 'ratio') return null;
  const r = delta / Math.abs(base);
  if (!Number.isFinite(r)) return null;
  const sign = r > 0 ? '+' : r < 0 ? '−' : '';
  return `${sign}${(Math.abs(r) * 100).toFixed(Math.abs(r) < 0.1 ? 1 : 0)}%`;
}

/**
 * One metric read against last week: { delta, good, text, rel }.
 * Always gives a text, so a comparison column is never blank:
 * "no change", "new this week" (no value last week), "—" (no value this week).
 */
export function compareMetric(mt, last) {
  const a = mt?.value; const b = last?.value;
  if (typeof a !== 'number') return { delta: null, good: null, text: '—', rel: null };
  if (typeof b !== 'number') return { delta: null, good: null, text: 'new this week', rel: null };
  const delta = a - b;
  if (delta === 0) return { delta: 0, good: null, text: 'no change', rel: null };
  const good = LOWER_IS_BETTER.has(mt.key) ? delta < 0 : delta > 0;
  return { delta, good, text: fmtDelta(mt, delta), rel: fmtRelative(mt, delta, b) };
}

/** Lower is better for these; the delta chip flips its colour. */
export const LOWER_IS_BETTER = new Set(['email.bounceRate', 'email.unsubRate', 'email.spamRate', 'email.unsubscribes', 'inbox.open', 'inbox.overSla']);
