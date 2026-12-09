/**
 * Marketing reports, shared through Firestore (`reports`) with the local
 * fallback from store.js. Two kinds:
 *
 *   generated  a snapshot of the live sources (Meta, Klaviyo, Hospitable, the
 *              content calendar, the inbox) taken from the Reports page: metrics
 *              as [{ key, section, label, value, fmt, source }]
 *   upload     a file somebody dropped in (PDF, sheet, image) or a link to one,
 *              with a title, a note and optional period
 *   loom       a Loom walkthrough
 *
 * Any report can carry `attachments`: PDFs (custom-made reports, decks) stored
 * on Cloudinary, [{ url, name, bytes, type, addedAt }]. Reports are weekly, so
 * the page groups and filters them by Monday-start week (`weekKeyOf`).
 *
 * Newest first. The dashboards read the latest generated report's headline
 * numbers through `latestGenerated()`.
 */
import { createStore, newId } from './store';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

const serialize = (r) => ({ ...r, createdAt: toISO(r.createdAt) });
const hydrate = (r) => ({ ...r, createdAt: toDate(r.createdAt), metrics: r.metrics ?? [], tags: r.tags ?? [], attachments: r.attachments ?? [] });
const newestFirst = (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);

export const reports = createStore({ col: 'reports', key: 'nirvana:reports', version: 1, hydrate, serialize, sort: newestFirst });

export const useReports = reports.use;
export const useReportSync = reports.useSync;
export const reportSnapshot = reports.get;
export const restoreReports = reports.replaceAll;
export const removeReport = reports.remove;
export const updateReport = reports.update;

/** Attach a stored file (a PDF on Cloudinary) to any report. */
export function addAttachment(id, { url, name, bytes = null, type = null, pages = null, raw = null }) {
  if (!url) return null;
  return reports.update(id, (r) => ({ attachments: [...(r.attachments ?? []), { url, name: name ?? url.split('/').pop(), bytes, type, pages, raw, addedAt: new Date().toISOString() }] }));
}
export function removeAttachment(id, url) {
  return reports.update(id, (r) => ({ attachments: (r.attachments ?? []).filter((a) => a.url !== url) }));
}
export const isPdf = (f) => Boolean(f) && (/pdf/i.test(f.type ?? '') || /\.pdf(\?|$)/i.test(f.url ?? '') || /\.pdf$/i.test(f.name ?? ''));

export function addGeneratedReport({ title, metrics, sources, note = '', createdBy }) {
  return reports.set({
    id: newId('R'),
    kind: 'generated',
    title,
    metrics,
    sources,
    note,
    createdBy: createdBy ?? null,
    createdAt: new Date(),
    tags: [],
  });
}

export function addUploadedReport({ title, file, note = '', period = '', tags = [], createdBy }) {
  return reports.set({
    id: newId('R'),
    kind: 'upload',
    title: title.trim() || file?.name || 'Report',
    file: file ? { url: file.url, name: file.name ?? null, bytes: file.bytes ?? null, type: file.type ?? null, pages: file.pages ?? null, raw: file.raw ?? null, external: Boolean(file.external) } : null,
    note,
    period,
    tags,
    metrics: [],
    createdBy: createdBy ?? null,
    createdAt: new Date(),
  });
}

/* ---------- Loom walkthroughs ---------- */

/**
 * A Loom link in any of its shapes (share, embed, with ?sid=) -> { id, url, embed },
 * or null when it is not a Loom link. The embed URL is what the player iframe loads.
 */
export function parseLoom(input) {
  const raw = (input ?? '').trim();
  const m = raw.match(/^https?:\/\/(?:www\.)?loom\.com\/(?:share|embed)\/([0-9a-f]{32})(?:\?([^#]*))?/i);
  if (!m) return null;
  const id = m[1].toLowerCase();
  const params = new URLSearchParams(m[2] ?? '');
  const sid = params.get('sid');
  const qs = sid ? `?sid=${encodeURIComponent(sid)}` : '';
  return { id, url: `https://www.loom.com/share/${id}${qs}`, embed: `https://www.loom.com/embed/${id}${qs}` };
}

/**
 * Who may watch a Loom: `audience` is a list of team ids (sean, kim, yash, khush).
 * A Loom with no audience (the ones made before 2026-12-10) is open to everyone.
 * The person who added it always sees it.
 */
export const EVERYONE = ['sean', 'kim', 'yash', 'khush'];
export function canSeeReport(r, memberId) {
  if (!r || r.kind !== 'loom') return true;
  if (r.createdById && r.createdById === memberId) return true;
  if (!Array.isArray(r.audience)) return true;
  return r.audience.includes(memberId);
}
export const setReportAudience = (id, audience) => reports.update(id, { audience: [...new Set(audience)] });

export function addLoomReport({ title, url, note = '', createdBy, createdById = null, audience = EVERYONE }) {
  const loom = parseLoom(url);
  if (!loom) return null;
  return reports.set({
    id: newId('R'),
    kind: 'loom',
    title: (title ?? '').trim() || 'Loom walkthrough',
    loom,
    audience: [...new Set(audience)],
    createdById,
    note,
    period: '',
    tags: [],
    metrics: [],
    createdBy: createdBy ?? null,
    createdAt: new Date(),
  });
}

const DAY = 86400000;

/**
 * The snapshot to read a report against for "this week vs last week": the newest
 * generated snapshot taken at least 5 days before it, so two snapshots from the
 * same week never compare against each other. When nothing is that old yet, the
 * oldest snapshot before it (labelled by date in the UI, so it reads honestly).
 * Null when it is the first snapshot.
 */
export function weekBefore(list, report) {
  if (!report?.createdAt) return null;
  const at = report.createdAt.getTime();
  const earlier = list.filter((r) => r.kind === 'generated' && r.id !== report.id && (r.createdAt?.getTime() ?? 0) < at);
  return earlier.find((r) => r.createdAt.getTime() <= at - 5 * DAY) ?? earlier[earlier.length - 1] ?? null;
}

/** The newest generated report ("this week") and the one a week before it ("last week"). */
export function latestGenerated(list) {
  const latest = list.find((r) => r.kind === 'generated') ?? null;
  return { latest, previous: latest ? weekBefore(list, latest) : null };
}

/** 'YYYY-MM-DD' of the Monday that starts the week `d` falls in; the key the page filters on. */
export function weekKeyOf(d) {
  if (!d) return null;
  const m = weekStart(d);
  return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`;
}

/** "Dec 1 – 7" / "Nov 24 – 30" / "Dec 29 – Jan 4" for a week key. */
export function weekLabelOf(key) {
  if (!key) return '';
  const a = new Date(`${key}T12:00:00`);
  const b = new Date(a); b.setDate(a.getDate() + 6);
  const md = (x) => x.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return a.getMonth() === b.getMonth() ? `${md(a)} – ${b.getDate()}` : `${md(a)} – ${md(b)}`;
}

/** Monday 00:00 of the week `d` falls in (the team's local clock). */
export function weekStart(d = new Date()) {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export const metricOf = (report, key) => report?.metrics?.find((m) => m.key === key) ?? null;

/** Value change between two reports for one metric key; null when either side is missing. */
export function deltaOf(report, previous, key) {
  const a = metricOf(report, key)?.value;
  const b = metricOf(previous, key)?.value;
  if (typeof a !== 'number' || typeof b !== 'number') return null;
  return a - b;
}
