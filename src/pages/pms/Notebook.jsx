/**
 * Notebook: a shelf of notebooks you write in by hand. Made for Sean's iPad
 * and Apple Pencil (2026-12-10): the pencil draws with pressure, a finger
 * scrolls (or draws, with the switch), a mouse works too. Notebooks and their
 * pages are vectors in Firestore (`src/data/notebookStore.js`), so they redraw
 * crisp at any size and in either skin, and every device signed in as you
 * sees the same shelf. `?book=ID` opens a notebook; Focus fills the screen.
 *
 * Tools: pen (pressure-sensitive), marker (wide, see-through), eraser (lifts a
 * whole stroke), six inks, three sizes, undo / redo, grid / lines / blank paper,
 * add space at the bottom, download as PNG, delete with undo.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import {
  useNotes, useNotebookSync, addNote, updateNote, removeNote, noteSnapshot, restoreNotes,
  useBooks, addBook, updateBook, removeBook, bookSnapshot, restoreBooks, bookTitle, COVERS,
  INKS, PAPERS, PAGE_STEP, DOC_SOFT_LIMIT, DOC_HARD_LIMIT, strokesBytes, drawStroke, drawPaper, strokeNear,
} from '../../data/notebookStore';
import { newId } from '../../data/store';
import './Notebook.css';

const TOOLS = [
  { id: 'pen', label: 'Pen', icon: 'pen' },
  { id: 'marker', label: 'Marker', icon: 'marker' },
  { id: 'eraser', label: 'Eraser', icon: 'eraser' },
];
const SIZE_LABELS = { 1: 'Fine', 2: 'Medium', 3: 'Bold' };
const ERASER_R = 14; // page units
const FINGER_KEY = 'nirvana:notebook-finger';
const q1 = (v) => Math.round(v * 10) / 10;
const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const fmtKb = (b) => `${Math.round(b / 1024)} KB`;

/** The ink, paper and ruling colours as CSS values for whichever skin is on, read from the element. */
function resolveColors(el) {
  const cs = getComputedStyle(el);
  const get = (token, fallback) => cs.getPropertyValue(token).trim() || fallback;
  const colors = { paper: get('--cc-paper', '#161920'), line: get('--cc-line', '#272C35') };
  INKS.forEach((i) => { colors[i.id] = get(i.token, '#ECEBE6'); });
  return colors;
}

/* ---------- the sheet ---------- */

/**
 * The drawing surface. `strokes` is the committed page; this component draws it
 * once into an offscreen layer and only paints the stroke in progress on top,
 * so a page with thousands of strokes still follows the pencil at frame rate.
 */
function Sheet({ note, strokes, tool, ink, size, fingerDraws, locked, onStroke, onErase, onLocked }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const layerRef = useRef(null); // offscreen canvas with the committed strokes
  const drawnRef = useRef([]); // which strokes the layer holds
  const geomRef = useRef({ scale: 1, dpr: 1, w: 0, h: 0 });
  const liveRef = useRef(null); // { id, pointerId, stroke } while drawing, { erasing, pointerId, gone:Set, last } while erasing
  const frameRef = useRef(0);
  const [cursor, setCursor] = useState(null);

  const paint = useCallback((ctx) => {
    const { scale, dpr } = geomRef.current;
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  }, []);

  /** Repaint the committed layer: everything, or only the strokes added since last time. */
  const buildLayer = useCallback((all = false) => {
    const layer = layerRef.current;
    if (!layer) return;
    const ctx = layer.getContext('2d');
    const colors = resolveColors(wrapRef.current);
    const prev = drawnRef.current;
    const gone = liveRef.current?.gone;
    const list = gone ? strokes.filter((s) => !gone.has(s.id)) : strokes;
    const appended = !all && list.length >= prev.length && prev.every((s, i) => list[i] === s);
    paint(ctx);
    if (!appended) {
      drawPaper(ctx, note.w, note.h, note.paper, colors);
      list.forEach((s) => drawStroke(ctx, s, colors));
    } else {
      list.slice(prev.length).forEach((s) => drawStroke(ctx, s, colors));
    }
    drawnRef.current = list;
  }, [strokes, note.w, note.h, note.paper, paint]);

  /** Blit the layer, then the stroke in progress. */
  const present = useCallback(() => {
    frameRef.current = 0;
    const canvas = canvasRef.current;
    const layer = layerRef.current;
    if (!canvas || !layer) return;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(layer, 0, 0);
    const live = liveRef.current;
    if (live?.stroke) {
      paint(ctx);
      drawStroke(ctx, live.stroke, resolveColors(wrapRef.current));
    }
  }, [paint]);
  const requestPresent = useCallback(() => {
    if (!frameRef.current) frameRef.current = requestAnimationFrame(present);
  }, [present]);
  // The fit and skin effects reach the newest painters through refs, so they never re-run per stroke.
  const repaintRef = useRef(null);
  repaintRef.current = () => { drawnRef.current = []; buildLayer(true); present(); };

  // Size the canvas to the panel, at device resolution, and repaint everything when it changes.
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return undefined;
    const fit = () => {
      const cssW = Math.max(1, wrap.clientWidth);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const scale = cssW / note.w;
      const cssH = Math.round(note.h * scale);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      if (!layerRef.current) layerRef.current = document.createElement('canvas');
      layerRef.current.width = canvas.width;
      layerRef.current.height = canvas.height;
      geomRef.current = { scale, dpr, w: cssW, h: cssH };
      repaintRef.current();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [note.id, note.w, note.h, note.paper]);

  // Strokes changed (a new one, undo, erase, a remote edit): bring the layer up to date.
  useEffect(() => {
    buildLayer();
    present();
  }, [strokes, buildLayer, present]);

  // Skin switch: the tokens changed, so repaint from scratch.
  useEffect(() => {
    const shell = wrapRef.current?.closest('[data-skin]');
    if (!shell) return undefined;
    const mo = new MutationObserver(() => repaintRef.current());
    mo.observe(shell, { attributes: true, attributeFilter: ['data-skin'] });
    return () => mo.disconnect();
  }, []);

  // The pencil must never scroll the page: Safari reports it as a stylus touch, so stop its default
  // there and let fingers through (they scroll, unless the switch says they draw). Needs a non-passive listener.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const block = (e) => {
      const stylus = Array.from(e.changedTouches ?? []).some((t) => t.touchType === 'stylus');
      if (stylus || fingerDraws) e.preventDefault();
    };
    canvas.addEventListener('touchstart', block, { passive: false });
    canvas.addEventListener('touchmove', block, { passive: false });
    return () => { canvas.removeEventListener('touchstart', block); canvas.removeEventListener('touchmove', block); };
  }, [fingerDraws]);

  const pagePoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const { scale } = geomRef.current;
    return [q1((e.clientX - rect.left) / scale), q1((e.clientY - rect.top) / scale)];
  };
  const pressureOf = (e) => (e.pointerType === 'pen' && e.pressure > 0 ? q1(e.pressure) : 0.5);
  const draws = (e) => e.pointerType !== 'touch' || fingerDraws;

  const eraseAt = (x, y) => {
    const live = liveRef.current;
    let hit = false;
    strokes.forEach((s) => { if (!live.gone.has(s.id) && strokeNear(s, x, y, ERASER_R)) { live.gone.add(s.id); hit = true; } });
    if (hit) { drawnRef.current = []; buildLayer(true); }
    setCursor({ x, y });
    requestPresent();
  };

  const onPointerDown = (e) => {
    if (!draws(e) || (e.pointerType === 'mouse' && e.button !== 0) || liveRef.current) return;
    if (locked && tool !== 'eraser') { onLocked(); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = pagePoint(e);
    if (tool === 'eraser') {
      liveRef.current = { erasing: true, pointerId: e.pointerId, gone: new Set() };
      eraseAt(x, y);
      return;
    }
    liveRef.current = { pointerId: e.pointerId, stroke: { id: newId('k'), tool, color: ink, size, pts: [x, y, pressureOf(e)] } };
    requestPresent();
  };
  const onPointerMove = (e) => {
    const live = liveRef.current;
    if (!live || live.pointerId !== e.pointerId) return;
    // Every pointer sample since the last frame, not only the last one, so fast handwriting keeps its curves. Empty for synthetic events.
    const coalesced = typeof e.nativeEvent.getCoalescedEvents === 'function' ? e.nativeEvent.getCoalescedEvents() : [];
    const events = coalesced.length ? coalesced : [e];
    if (live.erasing) {
      events.forEach((ev) => { const [x, y] = pagePoint(ev); eraseAt(x, y); });
      return;
    }
    const pts = live.stroke.pts;
    events.forEach((ev) => {
      const [x, y] = pagePoint(ev);
      const n = pts.length;
      if (n && Math.abs(pts[n - 3] - x) < 0.6 && Math.abs(pts[n - 2] - y) < 0.6) return; // same spot, skip
      pts.push(x, y, pressureOf(ev));
    });
    requestPresent();
  };
  const finish = (e) => {
    const live = liveRef.current;
    if (!live || live.pointerId !== e.pointerId) return;
    liveRef.current = null;
    setCursor(null);
    if (live.erasing) {
      if (live.gone.size) onErase(live.gone);
      else requestPresent();
      return;
    }
    if (live.stroke.pts.length >= 3) onStroke(live.stroke);
    else requestPresent();
  };

  return (
    <div
      ref={wrapRef}
      className={`nb-sheet nb-sheet--${tool} ${fingerDraws ? 'is-finger' : ''}`}
      style={{ '--nb-cursor-x': cursor ? `${cursor.x * geomRef.current.scale}px` : undefined, '--nb-cursor-y': cursor ? `${cursor.y * geomRef.current.scale}px` : undefined, '--nb-cursor-r': `${ERASER_R * geomRef.current.scale}px` }}
    >
      <canvas
        ref={canvasRef}
        className="nb-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Handwriting page"
      />
      {cursor && <span className="nb-eraser-ring" aria-hidden="true" />}
    </div>
  );
}

/* ---------- a small preview for the list ---------- */

function Thumb({ note }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    const colors = resolveColors(c);
    const scale = c.width / note.w;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawPaper(ctx, note.w, note.h, 'blank', colors);
    note.strokes.forEach((s) => drawStroke(ctx, { ...s, size: 3 }, colors));
  }, [note]);
  return <canvas ref={ref} width={96} height={Math.round((96 * note.h) / note.w)} className="nb-thumb" aria-hidden="true" />;
}

/* ---------- the shelf ---------- */

/** A notebook standing on the shelf: cover colour, spine, a label with the title, the page count. */
function BookTile({ book, pages, onOpen }) {
  const last = pages.reduce((m, p) => (p.updatedAt > m ? p.updatedAt : m), '');
  return (
    <button type="button" className={`nb-tile nb-cover--${book.cover}`} onClick={onOpen} title={`Open ${bookTitle(book)}`}>
      <span className="nb-cover">
        <span className="nb-cover__spine" />
        <span className="nb-cover__label"><span>{bookTitle(book)}</span></span>
        <span className="nb-cover__band" />
      </span>
      <span className="nb-tile__meta">{pages.length} page{pages.length === 1 ? '' : 's'}{last ? ` · ${fmtWhen(last)}` : ''}</span>
    </button>
  );
}

function NewBookForm({ onCreate, onClose }) {
  const [title, setTitle] = useState('');
  const [cover, setCover] = useState('yellow');
  return (
    <form className={`nb-newbook nb-cover--${cover}`} onSubmit={(e) => { e.preventDefault(); onCreate(title, cover); }}>
      <div className="nb-newbook__cover">
        <span className="nb-cover nb-cover--lg">
          <span className="nb-cover__spine" />
          <span className="nb-cover__label"><span>{title.trim() || 'Untitled notebook'}</span></span>
          <span className="nb-cover__band" />
        </span>
      </div>
      <div className="nb-newbook__form">
        <div className="eyebrow">New notebook</div>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What goes in it? Ideas, Reels, Samaya…" autoFocus maxLength={60} aria-label="Notebook title" />
        <div className="nb-swatches" role="group" aria-label="Cover">
          {COVERS.map((c) => <button type="button" key={c} className={`nb-swatch nb-cover--${c} ${cover === c ? 'is-active' : ''}`} onClick={() => setCover(c)} aria-label={c} title={c} />)}
        </div>
        <div className="hstack" style={{ gap: '0.5rem', marginTop: '0.4rem' }}>
          <button type="submit" className="btn"><Icon name="plus" size={14} strokeWidth={2.4} /> Put it on the shelf</button>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </form>
  );
}

function Shelf({ books, pagesOf, onOpen, onCreate, sync, toast }) {
  const [adding, setAdding] = useState(false);
  const syncDot = sync.status === 'live' ? 'green' : sync.status === 'error' ? 'coral' : sync.mode === 'local' ? '' : 'yellow';
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Notebook</h1>
          <p className="page-head__lede">Your shelf. Open a notebook and write in it with the Apple Pencil; a finger turns and scrolls the pages. Everything saves on its own and follows you to every device.</p>
        </div>
        <div className="page-head__tools">
          <span className={`dot ${syncDot ? `dot--${syncDot}` : ''}`} title={sync.note || (sync.status === 'live' ? 'Synced' : sync.mode)} style={{ marginRight: 4 }} />
          <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" size={14} strokeWidth={2.4} /> New notebook</button>
        </div>
      </div>

      {adding && <NewBookForm onCreate={(t, c) => { setAdding(false); onCreate(t, c); }} onClose={() => setAdding(false)} />}

      <div className="nb-shelf" role="list">
        {books.map((b) => <div role="listitem" key={b.id} className="nb-slot"><BookTile book={b} pages={pagesOf(b.id)} onOpen={() => onOpen(b.id)} /></div>)}
        <div role="listitem" className="nb-slot">
          <button type="button" className="nb-tile nb-tile--new" onClick={() => setAdding(true)}>
            <span className="nb-cover nb-cover--empty"><Icon name="plus" size={22} strokeWidth={2.2} /><span>New notebook</span></span>
            <span className="nb-tile__meta">{books.length ? 'Add another' : 'Start your first one'}</span>
          </button>
        </div>
      </div>
      {toast}
    </div>
  );
}

/* ---------- an open notebook ---------- */

function Notebook() {
  const { user } = useAuth();
  const me = memberFor(user);
  const allPages = useNotes();
  const allBooks = useBooks();
  const sync = useNotebookSync();
  const [params, setParams] = useSearchParams();
  const bookId = params.get('book');

  const books = useMemo(() => allBooks.filter((b) => b.owner === me?.id), [allBooks, me?.id]);
  const mine = useMemo(() => allPages.filter((n) => n.owner === me?.id), [allPages, me?.id]);
  const pagesOf = useCallback((id) => mine.filter((n) => n.book === id), [mine]);
  const book = books.find((b) => b.id === bookId) ?? null;
  const pages = book ? pagesOf(book.id) : [];

  // Pages from before the shelf existed have no notebook: put them in one called Ideas, once.
  useEffect(() => {
    if (!me || sync.status === 'connecting') return;
    const loose = mine.filter((n) => !n.book);
    if (!loose.length) return;
    const home = books.find((b) => b.title === 'Ideas') ?? addBook(me.id, 'Ideas', 'yellow');
    loose.forEach((n) => updateNote(n.id, { book: home.id }));
  }, [mine, books, me, sync.status]);

  const [selected, setSelected] = useState(null);
  const note = pages.find((n) => n.id === selected) ?? pages.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0] ?? null;
  const pageIndex = note ? pages.findIndex((n) => n.id === note.id) : -1;

  const [tool, setTool] = useState('pen');
  const [ink, setInk] = useState('ink');
  const [size, setSize] = useState(2);
  const [fingerDraws, setFingerDraws] = useState(() => { try { return window.localStorage.getItem(FINGER_KEY) === '1'; } catch { return false; } });
  const [title, setTitle] = useState('');
  const [focus, setFocus] = useState(false);
  const [covers, setCovers] = useState(false);
  const [toast, setToast] = useState(null);

  // The page's strokes live here while it is open; the record is written a moment after the pencil lifts.
  const [strokes, setStrokes] = useState([]);
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const [, bump] = useState(0);
  const dirtyRef = useRef(false);
  const timerRef = useRef(0);
  // What we last wrote, per page: a Firestore snapshot can briefly lag a local write, and must never hand back older ink.
  const writtenRef = useRef(new Map());
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;
  const noteIdRef = useRef(null);

  useEffect(() => { try { window.localStorage.setItem(FINGER_KEY, fingerDraws ? '1' : '0'); } catch { /* ignore */ } }, [fingerDraws]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const notify = (text, undo) => setToast({ text, undo, key: Date.now() });
  useEffect(() => {
    if (!focus) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setFocus(false); };
    window.addEventListener('keydown', onKey);
    document.body.classList.add('nb-focus-open');
    return () => { window.removeEventListener('keydown', onKey); document.body.classList.remove('nb-focus-open'); };
  }, [focus]);

  const flush = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = 0;
    if (!dirtyRef.current || !noteIdRef.current) return;
    dirtyRef.current = false;
    const written = updateNote(noteIdRef.current, { strokes: strokesRef.current });
    if (written) writtenRef.current.set(written.id, written);
  }, []);
  /** The record, unless we have written something newer than it: then our own copy. */
  const freshest = (n) => { const w = writtenRef.current.get(n.id); return w && String(n.updatedAt ?? '') < String(w.updatedAt) ? w : n; };
  const scheduleSave = useCallback(() => {
    dirtyRef.current = true;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flush, 900);
  }, [flush]);

  // Turning the page: write the old one, load the new one.
  useEffect(() => {
    if (note?.id === noteIdRef.current) return;
    flush();
    noteIdRef.current = note?.id ?? null;
    const n = note ? freshest(note) : null;
    setStrokes(n?.strokes ?? []);
    setTitle(n?.title ?? '');
    undoRef.current = [];
    redoRef.current = [];
  }, [note, flush]);
  // The record changed under us (another device, or our own write echoing back): adopt it unless we have unsaved strokes.
  useEffect(() => {
    if (!note || note.id !== noteIdRef.current || dirtyRef.current) return;
    const w = writtenRef.current.get(note.id);
    if (w && String(note.updatedAt ?? '') <= String(w.updatedAt)) return; // our own write echoing back, or a stale snapshot
    writtenRef.current.set(note.id, note);
    setStrokes(note.strokes);
    setTitle(note.title ?? '');
  }, [note]);
  useEffect(() => {
    const onHide = () => flush();
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => { flush(); window.removeEventListener('pagehide', onHide); document.removeEventListener('visibilitychange', onHide); };
  }, [flush]);

  // Until the switch effect has adopted a newly selected page, show the record's own strokes (no flash of the old page).
  const shown = note && note.id === noteIdRef.current ? strokes : (note?.strokes ?? []);
  const bytes = strokesBytes(shown);
  const locked = bytes > DOC_HARD_LIMIT;

  const commit = (next) => {
    undoRef.current = [...undoRef.current.slice(-60), strokesRef.current];
    redoRef.current = [];
    setStrokes(next);
    scheduleSave();
    bump((n) => n + 1);
  };
  const undo = () => {
    const prev = undoRef.current.pop();
    if (!prev) return;
    redoRef.current.push(strokesRef.current);
    setStrokes(prev);
    scheduleSave();
    bump((n) => n + 1);
  };
  const redo = () => {
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(strokesRef.current);
    setStrokes(next);
    scheduleSave();
    bump((n) => n + 1);
  };
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || e.target.tagName === 'INPUT') return;
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /** Write a change to the open page. Carries the strokes on screen too, so a stale echo can never bring old ink back. */
  const patchNote = (patch) => {
    if (!note) return;
    dirtyRef.current = false;
    clearTimeout(timerRef.current);
    const written = updateNote(note.id, { ...patch, strokes: strokesRef.current });
    if (written) writtenRef.current.set(written.id, written);
  };
  const openBook = (id) => { flush(); setSelected(null); setParams(id ? { book: id } : {}); };
  const createBook = (t, c) => {
    const b = addBook(me.id, t, c);
    const p = addNote(me.id, b.id, 'grid');
    setSelected(p.id);
    setParams({ book: b.id });
  };
  const goTo = (i) => { if (i >= 0 && i < pages.length) { flush(); setSelected(pages[i].id); } };
  const newPage = () => {
    flush();
    const n = addNote(me.id, book.id, note?.paper ?? 'grid');
    setSelected(n.id);
  };
  const saveTitle = () => { if (note && title !== (note.title ?? '')) patchNote({ title: title.trim().slice(0, 80) }); };
  const setPaper = (paper) => patchNote({ paper });
  const addSpace = () => note && patchNote({ h: note.h + PAGE_STEP });
  const clearPage = () => {
    if (!shown.length) return;
    commit([]);
    notify('Page cleared.', undo);
  };
  const deletePage = () => {
    if (!note) return;
    const before = noteSnapshot();
    dirtyRef.current = false;
    clearTimeout(timerRef.current);
    removeNote(note.id);
    setSelected(pages[pageIndex + 1]?.id ?? pages[pageIndex - 1]?.id ?? null);
    notify(`Tore out page ${pageIndex + 1}.`, () => restoreNotes(before));
  };
  const deleteBook = () => {
    if (!book) return;
    const beforePages = noteSnapshot();
    const beforeBooks = bookSnapshot();
    dirtyRef.current = false;
    clearTimeout(timerRef.current);
    removeBook(book.id);
    openBook(null);
    notify(`Deleted “${bookTitle(book)}” and its ${pages.length} page${pages.length === 1 ? '' : 's'}.`, () => { restoreBooks(beforeBooks); restoreNotes(beforePages); });
  };
  const download = () => {
    if (!note) return;
    const c = document.createElement('canvas');
    const k = 2;
    c.width = note.w * k;
    c.height = note.h * k;
    const ctx = c.getContext('2d');
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const colors = resolveColors(document.querySelector('.nb-sheet') ?? document.body);
    drawPaper(ctx, note.w, note.h, note.paper, colors);
    shown.forEach((s) => drawStroke(ctx, s, colors));
    c.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${bookTitle(book).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-page-${pageIndex + 1}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    }, 'image/png');
  };

  const toastEl = toast && (
    <div className="nb-toast" role="status" key={toast.key}>
      <span>{toast.text}</span>
      {toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}
    </div>
  );

  if (!book) return <Shelf books={books} pagesOf={pagesOf} onOpen={openBook} onCreate={createBook} sync={sync} toast={toastEl} />;

  return (
    <div className={`page nb-open nb-cover--${book.cover} ${focus ? 'is-focus' : ''}`}>
      <div className="nb-book">
        <div className="nb-book__bar">
          <button type="button" className="btn btn--light btn--sm" onClick={() => (focus ? setFocus(false) : openBook(null))}><Icon name="chevronLeft" size={13} strokeWidth={2.4} /> {focus ? 'Leave focus' : 'Shelf'}</button>
          <div className="nb-book__title">
            <input className="nb-booktitle" value={book.title} placeholder="Untitled notebook" onChange={(e) => updateBook(book.id, { title: e.target.value.slice(0, 60) })} aria-label="Notebook title" />
            <button type="button" className={`nb-swatch nb-swatch--sm nb-cover--${book.cover}`} onClick={() => setCovers((v) => !v)} aria-label="Change cover colour" title="Cover colour" />
            {covers && <div className="nb-swatches nb-swatches--pop">{COVERS.map((c) => <button type="button" key={c} className={`nb-swatch nb-cover--${c} ${book.cover === c ? 'is-active' : ''}`} onClick={() => { updateBook(book.id, { cover: c }); setCovers(false); }} aria-label={c} title={c} />)}</div>}
          </div>
          <div className="nb-pager">
            <button type="button" className="btn btn--light btn--sm btn--icon" onClick={() => goTo(pageIndex - 1)} disabled={pageIndex <= 0} aria-label="Previous page"><Icon name="chevronLeft" size={14} strokeWidth={2.4} /></button>
            <span className="nb-pager__num tabular">{note ? `Page ${pageIndex + 1} of ${pages.length}` : 'No pages'}</span>
            <button type="button" className="btn btn--light btn--sm btn--icon" onClick={() => goTo(pageIndex + 1)} disabled={pageIndex >= pages.length - 1} aria-label="Next page"><Icon name="chevronRight" size={14} strokeWidth={2.4} /></button>
            <button type="button" className="btn btn--sm" onClick={newPage}><Icon name="plus" size={13} strokeWidth={2.4} /> Page</button>
          </div>
          <div className="nb-book__actions">
            <button type="button" className="btn btn--light btn--sm" onClick={() => setFocus((v) => !v)} title={focus ? 'Back to the normal view (Esc)' : 'Fill the screen with this notebook'}><Icon name="maximize" size={13} strokeWidth={2.2} /> {focus ? 'Exit' : 'Focus'}</button>
            {!focus && <button type="button" className="btn btn--ghost btn--sm" onClick={deleteBook}>Delete notebook</button>}
          </div>
        </div>

        {!note ? (
          <div className="nb-book__empty">
            <p>This notebook has no pages.</p>
            <button type="button" className="btn" onClick={newPage}><Icon name="plus" size={14} strokeWidth={2.4} /> First page</button>
          </div>
        ) : (
          <>
            <div className="nb-tools">
              <div className="seg nb-toolset" role="group" aria-label="Tool">
                {TOOLS.map((t) => <button type="button" key={t.id} className={`seg__btn ${tool === t.id ? 'is-active' : ''}`} onClick={() => setTool(t.id)} title={t.label}><Icon name={t.icon} size={15} strokeWidth={2} /><span>{t.label}</span></button>)}
              </div>
              <div className="nb-inks" role="group" aria-label="Ink">
                {INKS.map((i) => <button type="button" key={i.id} className={`nb-ink nb-ink--${i.id} ${ink === i.id && tool !== 'eraser' ? 'is-active' : ''}`} onClick={() => { setInk(i.id); if (tool === 'eraser') setTool('pen'); }} aria-label={i.label} title={i.label} />)}
              </div>
              <div className="nb-sizes" role="group" aria-label="Size">
                {[1, 2, 3].map((s) => <button type="button" key={s} className={`nb-size ${size === s ? 'is-active' : ''}`} onClick={() => setSize(s)} aria-label={SIZE_LABELS[s]} title={SIZE_LABELS[s]}><span style={{ width: 4 + s * 3, height: 4 + s * 3 }} /></button>)}
              </div>
              <div className="nb-history">
                <button type="button" className="btn btn--light btn--sm btn--icon" onClick={undo} disabled={!undoRef.current.length} aria-label="Undo" title="Undo (Ctrl+Z)"><Icon name="undo" size={14} strokeWidth={2.2} /></button>
                <button type="button" className="btn btn--light btn--sm btn--icon" onClick={redo} disabled={!redoRef.current.length} aria-label="Redo" title="Redo (Ctrl+Shift+Z)"><Icon name="redo" size={14} strokeWidth={2.2} /></button>
              </div>
              <div className="seg seg--white nb-paper">
                {PAPERS.map((p) => <button type="button" key={p.id} className={`seg__btn ${note.paper === p.id ? 'is-active' : ''}`} onClick={() => setPaper(p.id)}>{p.label}</button>)}
              </div>
              <label className="nb-switch">
                <input type="checkbox" checked={fingerDraws} onChange={(e) => setFingerDraws(e.target.checked)} />
                <span>Finger draws</span>
              </label>
              <div className="nb-tools__end">
                {bytes > DOC_SOFT_LIMIT && (
                  <span className={`chip ${locked ? 'chip--coral' : 'chip--yellow'}`} title="A page is one Firestore document; it holds about 1 MB of strokes.">
                    {locked ? `Page is full (${fmtKb(bytes)}) · add a page` : `Page is getting heavy · ${fmtKb(bytes)} of 1 MB`}
                  </span>
                )}
                <button type="button" className="btn btn--light btn--sm" onClick={download} title="Download this page as a PNG"><Icon name="download" size={13} strokeWidth={2.2} /> PNG</button>
                <button type="button" className="btn btn--light btn--sm" onClick={clearPage} disabled={!shown.length}>Clear</button>
                <button type="button" className="btn btn--light btn--sm" onClick={deletePage} title="Tear this page out">Tear out</button>
              </div>
            </div>

            <div className="nb-book__page">
              <div className="nb-rings" aria-hidden="true" />
              <div className="nb-book__paper">
                <input className="nb-title" value={title} placeholder={`Page ${pageIndex + 1}`} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} aria-label="Page title" />
                <Sheet
                  key={note.id}
                  note={note}
                  strokes={shown}
                  tool={tool}
                  ink={ink}
                  size={size}
                  fingerDraws={fingerDraws}
                  locked={locked}
                  onLocked={() => notify('This page is full. Add a page to keep writing.')}
                  onStroke={(s) => commit([...strokesRef.current, s])}
                  onErase={(gone) => commit(strokesRef.current.filter((s) => !gone.has(s.id)))}
                />
                <div className="nb-page__foot">
                  <span className="nb-foot__meta">{shown.length} stroke{shown.length === 1 ? '' : 's'} · {fmtKb(bytes)} · {dirtyRef.current ? 'Saving…' : sync.status === 'error' ? 'Not synced' : 'Saved'}</span>
                  <button type="button" className="btn btn--light btn--sm" onClick={addSpace}><Icon name="plus" size={13} strokeWidth={2.4} /> Add space below</button>
                </div>
              </div>
            </div>

            <div className="nb-strip" aria-label="Pages">
              {pages.map((p, i) => (
                <button type="button" key={p.id} className={`nb-strip__page ${p.id === note.id ? 'is-active' : ''}`} onClick={() => goTo(i)} title={p.title || `Page ${i + 1}`}>
                  <Thumb note={p} />
                  <span className="tabular">{i + 1}</span>
                </button>
              ))}
              <button type="button" className="nb-strip__page nb-strip__page--new" onClick={newPage} title="Add a page"><span className="nb-strip__plus"><Icon name="plus" size={16} strokeWidth={2.4} /></span><span>Add</span></button>
            </div>
          </>
        )}
      </div>

      {toastEl}
    </div>
  );
}

export default Notebook;
