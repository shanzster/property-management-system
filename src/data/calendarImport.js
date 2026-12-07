/**
 * Import a monthly content calendar workbook (one row per posting slot) into
 * content-calendar posts. Used by the "Import sheet" button on the calendar
 * and by scripts/import-posts.mjs, so both land identical posts.
 *
 * Expected columns (header row, any order, case-insensitive): Date, Format,
 * Slot, Hook / slide 1, Hook ID, Hook type, 4P, Objective, B-roll / photo,
 * Concept & shots, Goal, CTA, Status, Asset link. The first sheet is the
 * posting calendar; other sheets (hook bank, trial reels…) are ignored.
 *
 * Each row becomes one Instagram post with a deterministic id
 * (s-<property>-<yyyymmdd>-<slot>), so importing the same month again updates
 * the posts instead of duplicating them. Times are the home's own clock,
 * by slot: Morning 8:00 · Poll 1 10:00 · Single 12:00 · Carousel 15:00 ·
 * Poll 2 17:00 · Evening 19:00.
 *
 * Imports here carry explicit extensions so Node can load this module too.
 */
import { zonedDate, zoneOf } from '../utils/zones.js';

const COLUMNS = {
  date: 'date', format: 'format', slot: 'slot', 'hook / slide 1': 'hook', hook: 'hook', 'hook id': 'hookId', 'hook type': 'hookType',
  '4p': 'fourP', objective: 'objective', 'b-roll / photo': 'broll', 'b-roll': 'broll', 'concept & shots': 'concept', concept: 'concept',
  goal: 'goal', cta: 'cta', status: 'status', 'asset link': 'assetLink',
};
export const SLOT_TIME = { morning: [8, 0], 'poll 1': [10, 0], single: [12, 0], carousel: [15, 0], 'poll 2': [17, 0], evening: [19, 0] };
const FORMAT = { 'profile reel': 'reel', reel: 'reel', image: 'photo', photo: 'photo', carousel: 'carousel', story: 'story' };
const STATUS = { idea: 'idea', scripted: 'draft', shot: 'draft', designed: 'draft', scheduled: 'scheduled', posted: 'published' };

const pad = (n) => String(n).padStart(2, '0');
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const slides = (concept) => { const m = /(\d+)\s+slides?/i.exec(concept ?? ''); return m ? Number(m[1]) : 1; };

/** A cell to yyyy-mm-dd: Date objects, ISO strings or US m/d/yy(yy). */
export function cellDate(v) {
  if (v instanceof Date && !Number.isNaN(v)) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  const s = String(v ?? '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s);
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${pad(m[1])}-${pad(m[2])}`;
  return null;
}

/** Header row + data rows (arrays) to row objects keyed by COLUMNS; rows without a date and a hook are skipped. */
export function rowsFromSheet(rows) {
  const [header = [], ...body] = rows;
  const keys = header.map((h) => COLUMNS[String(h ?? '').trim().toLowerCase()]);
  const out = [];
  body.forEach((r, i) => {
    const rec = { row: i + 2 };
    keys.forEach((k, c) => {
      const v = r[c];
      if (!k || v === null || v === undefined || v === '') return;
      rec[k] = k === 'date' ? cellDate(v) : String(v).trim();
    });
    if (rec.date && rec.hook) out.push(rec);
  });
  return out;
}

/** Row objects to serialized posts (start as ISO, property as id), ready for the store or Firestore. */
export function rowsToPosts(rows, { propertyId = 'a22', source = 'calendar sheet' } = {}) {
  const tz = zoneOf(propertyId);
  const now = new Date().toISOString();
  return rows.map((r) => {
    const [y, m, d] = r.date.split('-').map(Number);
    const [h, min] = SLOT_TIME[(r.slot ?? 'single').toLowerCase()] ?? [12, 0];
    const format = FORMAT[(r.format ?? '').toLowerCase()] ?? 'reel';
    return {
      id: `s-${propertyId}-${r.date.replace(/-/g, '')}-${slug(r.slot ?? 'single')}`,
      platform: 'instagram',
      format,
      title: r.hook,
      status: STATUS[(r.status ?? 'idea').toLowerCase()] ?? 'idea',
      start: zonedDate(y, m, d, h, min, tz).toISOString(),
      duration: 60,
      caption: '',
      hashtags: '',
      campaign: r.goal || null,
      owner: 'Sean',
      ugc: false,
      assets: format === 'carousel' ? slides(r.concept) : 1,
      checks: {},
      media: [],
      links: r.assetLink && /^https?:\/\//i.test(r.assetLink) ? [{ url: r.assetLink, title: 'Asset', kind: 'Asset', addedAt: now }] : [],
      comments: [],
      approval: null,
      publishedAt: null,
      permalink: null,
      property: propertyId,
      brief: {
        slot: r.slot ?? null, hookId: r.hookId ?? null, hookType: r.hookType ?? null, fourP: r.fourP ?? null, objective: r.objective ?? null,
        broll: r.broll ?? null, concept: r.concept ?? null, goal: r.goal ?? null, cta: r.cta ?? null,
        source: `${source} · row ${r.row}`, importedAt: now,
      },
    };
  });
}

/** Fields the app owns once a post exists; a re-import refreshes everything else (the brief, the sheet's slot). */
export const APP_OWNED = ['status', 'caption', 'plan', 'hashtags', 'media', 'links', 'comments', 'approval', 'publishedAt', 'permalink', 'checks', 'platformPostId', 'log', 'attempts', 'error', 'reviewAt', 'owner', 'start', 'format', 'campaign', 'title', 'assets'];

/** Merge an imported post over an existing one, keeping what the app owns. `was` is a serialized post. */
export function mergeImported(next, was) {
  if (!was) return next;
  const merged = { ...next };
  APP_OWNED.forEach((k) => { if (was[k] !== undefined) merged[k] = was[k]; });
  return merged;
}

/** Read a workbook (ArrayBuffer / Uint8Array) and return its first sheet's posts. */
export async function postsFromWorkbook(data, { propertyId = 'a22', fileName = 'calendar.xlsx', sheetName } = {}) {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(data, { type: 'array', cellDates: true });
  const name = sheetName && wb.Sheets[sheetName] ? sheetName : wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null });
  const recs = rowsFromSheet(rows);
  return { sheet: name, rows: recs, posts: rowsToPosts(recs, { propertyId, source: `${fileName} · ${name}` }) };
}
