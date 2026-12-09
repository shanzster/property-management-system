/**
 * Notebook: handwritten pages (Apple Pencil on the iPad, a mouse elsewhere).
 *
 * One record per page, shared through Firestore (`notebook`) with the local
 * fallback from store.js. A page belongs to the person who made it. Strokes
 * are kept as vector data, not pixels, so a page is small, scales to any
 * screen and redraws in whichever skin is on:
 *
 *   { id, owner, title, paper: 'grid'|'lines'|'blank', w, h, createdAt, updatedAt,
 *     strokes: [{ id, tool: 'pen'|'marker', color: 'ink'|'yellow'|…, size: 1|2|3, pts: [x,y,p, x,y,p, …] }] }
 *
 * `pts` is a flat list of page coordinates (0..w, 0..h) and the pressure 0..1,
 * one decimal each. Colours are token names, resolved on the canvas at draw
 * time, so ink stays readable on both skins. A Firestore document holds 1 MiB,
 * so the page warns as it fills and refuses strokes past the cap.
 */
import { createStore, newId } from './store';

export const PAGE_W = 1000;
export const PAGE_H = 1400;
export const PAGE_STEP = 700; // "Add space" extends a page by this much

export const PAPERS = [
  { id: 'grid', label: 'Grid' },
  { id: 'lines', label: 'Lines' },
  { id: 'blank', label: 'Blank' },
];

/** Ink colours, by token, so the same stroke is visible on the console and cream skins. */
export const INKS = [
  { id: 'ink', label: 'Ink', token: '--cc-text' },
  { id: 'yellow', label: 'Yellow', token: '--cc-yellow' },
  { id: 'pink', label: 'Pink', token: '--cc-pink' },
  { id: 'blue', label: 'Blue', token: '--cc-blue' },
  { id: 'green', label: 'Green', token: '--cc-green' },
  { id: 'coral', label: 'Coral', token: '--cc-coral' },
];
export const INK = Object.fromEntries(INKS.map((i) => [i.id, i]));

/** Base width in page units per size step, per tool. The pen also follows pressure. */
export const SIZES = { pen: { 1: 2.2, 2: 3.6, 3: 6 }, marker: { 1: 14, 2: 22, 3: 34 } };

export const DOC_SOFT_LIMIT = 700_000; // bytes of strokes: warn
export const DOC_HARD_LIMIT = 950_000; // bytes of strokes: refuse more

const newestFirst = (a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? ''));
const oldestFirst = (a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? ''));
const hydrate = (n) => ({ ...n, title: n.title ?? '', paper: n.paper ?? 'grid', w: n.w ?? PAGE_W, h: n.h ?? PAGE_H, strokes: n.strokes ?? [], book: n.book ?? null });

/** Pages. A page sits in a notebook (`book`); pages read in the order they were added. */
export const notebook = createStore({ col: 'notebook', key: 'nirvana:notebook', version: 1, hydrate, sort: oldestFirst });

export const useNotes = notebook.use;
export const useNotebookSync = notebook.useSync;
export const noteSnapshot = notebook.get;
export const restoreNotes = notebook.replaceAll;
export const removeNote = notebook.remove;

export function addNote(ownerId, bookId, paper = 'grid') {
  const now = new Date().toISOString();
  return notebook.set({ id: newId('N'), owner: ownerId, book: bookId, title: '', paper, w: PAGE_W, h: PAGE_H, strokes: [], createdAt: now, updatedAt: now });
}

/* ---------- notebooks on the shelf ---------- */

/** Cover colours, by token, so a shelf reads in both skins. */
export const COVERS = ['yellow', 'pink', 'blue', 'green', 'coral', 'lilac', 'ink'];

export const books = createStore({ col: 'notebooks', key: 'nirvana:notebooks', version: 1, hydrate: (b) => ({ ...b, title: b.title ?? '', cover: COVERS.includes(b.cover) ? b.cover : 'yellow' }), sort: newestFirst });

export const useBooks = books.use;
export const bookSnapshot = books.get;
export const restoreBooks = books.replaceAll;

export function addBook(ownerId, title, cover = 'yellow') {
  const now = new Date().toISOString();
  return books.set({ id: newId('B'), owner: ownerId, title: (title ?? '').trim().slice(0, 60), cover, createdAt: now, updatedAt: now });
}
export const updateBook = (id, patch) => books.update(id, { ...patch, updatedAt: new Date().toISOString() });

/** Drop a notebook and every page in it. Returns what was removed, for undo. */
export function removeBook(id) {
  const pages = notebook.get().filter((n) => n.book === id);
  pages.forEach((n) => notebook.remove(n.id));
  books.remove(id);
  return pages;
}

export const bookTitle = (b) => (b?.title?.trim() ? b.title.trim() : 'Untitled notebook');

export function updateNote(id, patch) {
  return notebook.update(id, { ...patch, updatedAt: new Date().toISOString() });
}

/** Rough byte size of a page's strokes as Firestore will store them. */
export const strokesBytes = (strokes) => JSON.stringify(strokes ?? []).length;

/** Fallback title for the list: the first line a person would read. */
export function noteTitle(n) {
  if (n.title?.trim()) return n.title.trim();
  const d = n.createdAt ? new Date(n.createdAt) : null;
  return d ? `Page from ${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}` : 'Untitled page';
}

/* ---------- drawing ---------- */

/** Width of a pen stroke at a pressure: light touch is thin, a press is up to twice the base. */
export const penWidth = (base, pressure) => base * (0.45 + Math.min(1, Math.max(0, pressure)) * 1.3);

/**
 * Draw one stroke on a 2D context whose transform already maps page units to
 * pixels. `colors` maps an ink id to a CSS colour (resolved from the tokens).
 */
export function drawStroke(ctx, s, colors) {
  const p = s.pts;
  if (!p || p.length < 3) return;
  const color = colors[s.color] ?? colors.ink;
  const base = (SIZES[s.tool] ?? SIZES.pen)[s.size] ?? SIZES.pen[2];
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (s.tool === 'marker') {
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = base;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 3; i < p.length; i += 3) ctx.lineTo(p[i], p[i + 1]);
    if (p.length === 3) ctx.lineTo(p[0] + 0.1, p[1]);
    ctx.stroke();
  } else if (p.length === 3) {
    ctx.beginPath();
    ctx.arc(p[0], p[1], penWidth(base, p[2]) / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // one short segment per pair of points, its width from the pressure there; joins stay smooth with round caps
    for (let i = 3; i < p.length; i += 3) {
      ctx.lineWidth = penWidth(base, (p[i - 1] + p[i + 2]) / 2);
      ctx.beginPath();
      ctx.moveTo(p[i - 3], p[i - 2]);
      ctx.lineTo(p[i], p[i + 1]);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Paint the paper (fill and ruling) in page units. */
export function drawPaper(ctx, w, h, paper, colors) {
  ctx.save();
  ctx.fillStyle = colors.paper;
  ctx.fillRect(0, 0, w, h);
  if (paper !== 'blank') {
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    const step = 40;
    ctx.beginPath();
    for (let y = step; y < h; y += step) { ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); }
    if (paper === 'grid') for (let x = step; x < w; x += step) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); }
    ctx.stroke();
  }
  ctx.restore();
}

/** Does the stroke pass within `r` page units of (x, y)? */
export function strokeNear(s, x, y, r) {
  const p = s.pts;
  const r2 = r * r;
  for (let i = 0; i < p.length; i += 3) {
    const dx = p[i] - x;
    const dy = p[i + 1] - y;
    if (dx * dx + dy * dy <= r2) return true;
    if (i >= 3) {
      // distance to the segment, so fast eraser swipes do not slip between points
      const ax = p[i - 3]; const ay = p[i - 2]; const bx = p[i]; const by = p[i + 1];
      const vx = bx - ax; const vy = by - ay;
      const len2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / len2));
      const ex = ax + t * vx - x; const ey = ay + t * vy - y;
      if (ex * ex + ey * ey <= r2) return true;
    }
  }
  return false;
}
