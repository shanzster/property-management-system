/**
 * New post / edit post: a full-screen editor. Form on the left, a mockup of
 * the post per platform on the right, so Sean sees what he is about to upload.
 *
 *   - several platforms at once: one post per platform is created, sharing a
 *     groupId, each with a format that platform accepts;
 *   - date in words with quick picks, time as 12-hour slots;
 *   - caption and hashtags are separate fields;
 *   - photos and videos are dropped in, compressed in the browser
 *     (utils/mediaPrep.js), previewed at once and uploaded to the home's
 *     Cloudinary folder when the media API is on. Removing a frame here also
 *     deletes it from Cloudinary; cancelling a new post deletes everything it
 *     uploaded. Without Cloudinary the compressed preview stays on the post.
 */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/pms/Icon/Icon';
import { PLATFORMS, PLATFORM, STATUSES, FORMATS, PLATFORM_FORMATS, PROPS, HANDLES } from '../../data/social';
import { addDays, fmtTime12 } from '../../utils/dates';
import { zoneOf, zoneLabel, zoneName, dateStrIn, hhmmIn, zonedDate, fmtTimePair, fmtWhenPair } from '../../utils/zones';
import { prepareMedia, fmtBytes } from '../../utils/mediaPrep';
import { mediaConfig, uploadMedia, deleteMedia, thumbUrl } from '../../services/media';
import { MEMBER } from '../../data/team';
import { pillarsFor } from '../../data/pillars';
import './PostEditor.css';

const pad = (n) => String(n).padStart(2, '0');
const dateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromDateStr = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const MAX_MEDIA = 10;
const newId = (prefix = 'm') => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** 15-minute slots from 6 AM to 10 PM, labelled the way people say them. */
const SLOTS = Array.from({ length: (22 - 6) * 4 + 1 }, (_, i) => {
  const mins = 6 * 60 + i * 15;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return { value: `${pad(h)}:${pad(m)}`, label: fmtTime12(new Date(2000, 0, 1, h, m)) };
});
const slotFor = (hhmm) => (SLOTS.some((s) => s.value === hhmm) ? hhmm : SLOTS.find((s) => s.value >= hhmm)?.value ?? SLOTS[0].value);
/** The form's date and time are the home's own clock; this is the instant they name. */
const startOf = (f) => {
  const [y, mo, d] = f.date.split('-').map(Number);
  const [h, mi] = f.time.split(':').map(Number);
  return zonedDate(y, mo, d, h, mi, zoneOf(f.property));
};

export function PlatformMark({ id, size = 24 }) {
  const p = PLATFORM[id];
  return (
    <span className={`pmark pmark--${id}`} style={{ width: size, height: size }} title={p.label}>
      <Icon name={p.icon} size={Math.round(size * 0.55)} />
    </span>
  );
}

/** Words, not numbers: "Friday, November 27" with a native picker behind it. */
export function WordDate({ value, onChange, todayStr }) {
  const ref = useRef(null);
  const d = fromDateStr(value);
  const today = todayStr ? fromDateStr(todayStr) : new Date();
  const label = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
  const rel = dateStr(today) === value ? 'Today' : dateStr(addDays(today, 1)) === value ? 'Tomorrow' : null;
  const pick = () => { try { ref.current?.showPicker(); } catch { ref.current?.focus(); } };
  return (
    <div className="wdate">
      <div className="wdate__row">
        <button type="button" className="btn btn--icon btn--light wdate__arrow" aria-label="Previous day" onClick={() => onChange(dateStr(addDays(d, -1)))}><Icon name="chevronLeft" size={14} /></button>
        <button type="button" className="wdate__label" onClick={pick} title="Pick a date">
          <Icon name="calendar" size={14} />
          <span>{label}</span>
          {rel && <span className="chip chip--yellow">{rel}</span>}
        </button>
        <button type="button" className="btn btn--icon btn--light wdate__arrow" aria-label="Next day" onClick={() => onChange(dateStr(addDays(d, 1)))}><Icon name="chevronRight" size={14} /></button>
        <input ref={ref} type="date" className="wdate__native" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} tabIndex={-1} aria-hidden="true" />
      </div>
      <div className="wdate__quick">
        {[['Today', 0], ['Tomorrow', 1], ['In 3 days', 3], ['Next week', 7]].map(([l, n]) => (
          <button type="button" key={l} className={`chip chip--ghost wdate__q ${dateStr(addDays(today, n)) === value ? 'is-on' : ''}`} onClick={() => onChange(dateStr(addDays(today, n)))}>{l}</button>
        ))}
      </div>
    </div>
  );
}

/* ---------- Upload box ---------- */

/**
 * Drop zone + thumbnails. `items` is the post's media list:
 *   { id, url|null, cloudId|null, kind: 'image'|'video', preview, width, height, bytes, name, uploading?, error? }
 * `onRemoved(item)` fires after a frame is taken off the list (used for Cloudinary cleanup bookkeeping).
 */
export function UploadBox({ items, onChange, folder = 'brand', compact = false, onUploaded, onRemoved }) {
  const inputRef = useRef(null);
  const [over, setOver] = useState(false);
  const [cloud, setCloud] = useState(null); // null unknown, true on, false off
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    mediaConfig().then((c) => alive && setCloud(Boolean(c.enabled))).catch(() => alive && setCloud(false));
    return () => { alive = false; };
  }, []);

  const patch = (id, p) => onChange((list) => list.map((m) => (m.id === id ? { ...m, ...p } : m)));

  const addFiles = async (files) => {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    const room = MAX_MEDIA - items.length;
    if (room <= 0) { setNote(`Up to ${MAX_MEDIA} frames per post.`); return; }
    setNote('');
    for (const file of list.slice(0, room)) {
      const id = newId();
      onChange((cur) => [...cur, { id, url: null, cloudId: null, kind: /^video\//.test(file.type) ? 'video' : 'image', preview: null, name: file.name, bytes: file.size, preparing: true }]);
      let prepared;
      try {
        prepared = await prepareMedia(file);
      } catch (err) {
        patch(id, { preparing: false, error: err.message });
        continue;
      }
      patch(id, { preparing: false, preview: prepared.preview, width: prepared.width, height: prepared.height, duration: prepared.duration, bytes: prepared.bytes, originalBytes: prepared.originalBytes, name: prepared.name, reencoded: prepared.reencoded ?? null, uploading: cloud !== false, localUrl: prepared.kind === 'video' ? URL.createObjectURL(prepared.blob) : null });
      if (cloud === false) continue;
      try {
        const upload = new File([prepared.blob], prepared.name, { type: prepared.type });
        const r = await uploadMedia(upload, folder);
        const cloudId = r.public_id ?? null;
        patch(id, { uploading: false, url: r.secure_url ?? r.url ?? null, cloudId, kind: r.resource_type === 'video' ? 'video' : prepared.kind, format: r.format ?? null, bytes: r.bytes ?? prepared.bytes, width: r.width ?? prepared.width, height: r.height ?? prepared.height });
        onUploaded?.(cloudId);
      } catch (err) {
        patch(id, { uploading: false, error: err.offline ? 'Kept locally (API off).' : err.message });
      }
    }
  };

  const remove = async (item) => {
    onChange((list) => list.filter((m) => m.id !== item.id));
    if (item.cloudId) {
      const ok = await deleteMedia(item.cloudId);
      if (!ok) setNote('Removed from the post; Cloudinary did not confirm the delete.');
    }
    onRemoved?.(item);
  };
  // Reorder by dragging a tile onto the spot it should take.
  const [dragIdx, setDragIdx] = useState(null);
  const [dropIdx, setDropIdx] = useState(null);
  const endDrag = () => { setDragIdx(null); setDropIdx(null); };
  const reorder = (from, to) => onChange((list) => {
    if (from == null || to == null || from === to) return list;
    const n = [...list]; const [it] = n.splice(from, 1); n.splice(to, 0, it); return n;
  });

  return (
    <div className="upbox">
      <button
        type="button"
        className={`upbox__drop ${over ? 'is-over' : ''} ${compact ? 'upbox__drop--compact' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { if (dragIdx != null) return; e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { if (dragIdx != null) return; e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}
      >
        <Icon name="image" size={18} />
        <span className="upbox__text">
          <strong>Drop photos or videos</strong> or click to choose
          <span className="muted"> · originals kept, nothing is compressed{cloud === false ? ' · Cloudinary off, previews only' : cloud ? ` · saved to ${folder}, deleted there when removed here` : ''}</span>
        </span>
      </button>
      <input ref={inputRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      {note && <div className="muted soc-note">{note}</div>}
      {items.length > 0 && (
        <div className="upbox__grid">
          {items.map((m, idx) => (
            <div
              key={m.id}
              className={`upbox__item ${m.error ? 'is-error' : ''} ${dragIdx === idx ? 'is-dragging' : ''} ${dropIdx === idx && dragIdx !== idx ? 'is-drop' : ''}`}
              title={m.name ? `${m.name} · drag to reorder` : 'Drag to reorder'}
              draggable
              onDragStart={(e) => { setDragIdx(idx); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', m.id); }}
              onDragOver={(e) => { if (dragIdx == null) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dropIdx !== idx) setDropIdx(idx); }}
              onDrop={(e) => { if (dragIdx == null) return; e.preventDefault(); e.stopPropagation(); reorder(dragIdx, idx); endDrag(); }}
              onDragEnd={endDrag}
            >
              <span className="upbox__order">{idx + 1}</span>
              {m.preview || m.url
                ? <img src={m.preview ?? thumbUrl(m, 300, 225)} alt="" />
                : <span className="upbox__blank"><Icon name={m.kind === 'video' ? 'video' : 'image'} size={18} /></span>}
              {m.kind === 'video' && <span className="upbox__badge"><Icon name="video" size={10} /> {m.duration ? `${Math.round(m.duration)}s` : 'video'}</span>}
              {(m.preparing || m.uploading) && <span className="upbox__state">{m.preparing ? 'Reading…' : 'Uploading…'}</span>}
              {m.error && <span className="upbox__state upbox__state--err">{m.error}</span>}
              {m.reencoded && !m.error && <span className="upbox__state upbox__state--warn" title={m.reencoded}>Re-encoded: {m.reencoded}</span>}
              {!m.preparing && !m.uploading && !m.error && (
                <span className="upbox__size">{m.originalBytes && m.originalBytes !== m.bytes ? `${fmtBytes(m.originalBytes)} → ` : ''}{fmtBytes(m.bytes)}{m.url ? '' : ' · local'}</span>
              )}
              <span className="upbox__tools">
                <button type="button" className="upbox__tool" aria-label="Remove" onClick={() => remove(m)}><Icon name="x" size={11} strokeWidth={2.6} /></button>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Platform mockups ---------- */

/** Platform crop limits, as width/height. Instagram feed accepts 4:5 up to 1.91:1; Pinterest shows pins at 2:3. */
const RATIO = {
  instagram: { min: 4 / 5, max: 1.91, ideal: '1080 × 1350 (4:5) or 1080 × 1080' },
  facebook: { min: 4 / 5, max: 1.91, ideal: '1200 × 1500 (4:5) or 1200 × 630 for links' },
  pinterest: { min: 2 / 3, max: 2 / 3, ideal: '1000 × 1500 (2:3)' },
  threads: { min: 4 / 5, max: 1.91, ideal: '1080 × 1350 (4:5)' },
  tiktok: { min: 9 / 16, max: 9 / 16, ideal: '1080 × 1920 (9:16)' },
};
const ratioOf = (m) => (m?.width && m?.height ? m.width / m.height : null);
/** The ratio a platform would show a frame at: the frame's own, clamped to what the platform allows. */
const shownRatio = (m, platform, fallback) => {
  const r = ratioOf(m);
  const lim = RATIO[platform];
  if (!r || !lim) return fallback;
  return Math.min(lim.max, Math.max(lim.min, r));
};

/** A video that behaves like the apps: starts muted and looping, tap to pause, a button for sound. */
function VideoFrame({ m }) {
  const ref = useRef(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const src = m.localUrl ?? m.url;
  const toggle = () => { const v = ref.current; if (!v) return; if (v.paused) { v.play().catch(() => {}); setPaused(false); } else { v.pause(); setPaused(true); } };
  return (
    <>
      <video ref={ref} className="mk__video" src={src} poster={m.preview ?? undefined} autoPlay muted={muted} loop playsInline onClick={toggle} />
      {paused && <span className="mk__pausemark" onClick={toggle}><Icon name="video" size={18} /></span>}
      <button type="button" className="mk__sound" onClick={(e) => { e.stopPropagation(); setMuted((v) => !v); }} aria-label={muted ? 'Sound on' : 'Sound off'} title={muted ? 'Sound on' : 'Sound off'}>{muted ? '🔇' : '🔊'}</button>
    </>
  );
}

const Frame = ({ m, className = '', ratio, children }) => {
  const playable = m?.kind === 'video' && (m.localUrl || m.url);
  return (
    <span className={`mk__frame ${className}`} style={ratio ? { aspectRatio: String(ratio) } : undefined}>
      {!m && <span className="mk__blank"><Icon name="image" size={22} /><span>Drop a photo or video</span></span>}
      {m && playable && <VideoFrame m={m} />}
      {m && !playable && <img src={m.preview ?? thumbUrl(m, 800, 800)} alt="" />}
      {m?.kind === 'video' && !playable && <span className="mk__play" title="Poster only: the video file is not stored without Cloudinary"><Icon name="video" size={14} /></span>}
      {children}
    </span>
  );
};

const Avatar = ({ home, size = 'sm' }) => <span className={`avatar avatar--${size} avatar--yellow mk__avatar`}>{home.short.slice(0, 2).toUpperCase()}</span>;

const Text = ({ caption, hashtags, muted = 'Caption to come', tagClass = 'mk__tags', limit = 0 }) => {
  const full = caption.trim();
  const shown = limit && full.length > limit ? `${full.slice(0, limit).trimEnd()}… ` : full;
  return (
    <>
      {full ? <span className="mk__caption">{shown}{limit && full.length > limit ? <span className="mk__more">more</span> : null}</span> : <span className="mk__caption muted">{muted}</span>}
      {hashtags.trim() && <span className={tagClass}>{hashtags.trim()}</span>}
    </>
  );
};

/** Swipe, drag, arrow keys or arrows to move between frames, the way the app does. */
function Carousel({ frames, ratio, className = '' }) {
  const [i, setI] = useState(0);
  const drag = useRef(null);
  const n = frames.length;
  const idx = Math.min(i, n - 1);
  const go = (d) => setI((x) => Math.max(0, Math.min(n - 1, x + d)));
  const down = (e) => {
    if (e.target.closest?.('.mk__arrow')) return; // the arrow buttons click; capturing the pointer here would swallow that click
    drag.current = { x: e.clientX, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => { if (drag.current && Math.abs(e.clientX - drag.current.x) > 6) drag.current.moved = true; };
  const up = (e) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    drag.current = null;
    if (dx < -40) go(1);
    else if (dx > 40) go(-1);
  };
  return (
    <>
      <span
        className={`mk__frame mk__carousel ${className}`}
        style={ratio ? { aspectRatio: String(ratio) } : undefined}
        tabIndex={0}
        role="group"
        aria-label={`Frame ${idx + 1} of ${n}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => { drag.current = null; }}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}
      >
        <span className="mk__track" style={{ transform: `translateX(-${idx * 100}%)` }}>
          {frames.map((m) => <span key={m.id} className="mk__slide"><Frame m={m} /></span>)}
        </span>
        <span className="mk__count">{idx + 1}/{n}</span>
        {idx > 0 && <button type="button" className="mk__arrow mk__arrow--l" aria-label="Previous frame" onClick={() => go(-1)}><Icon name="chevronLeft" size={14} strokeWidth={2.6} /></button>}
        {idx < n - 1 && <button type="button" className="mk__arrow mk__arrow--r" aria-label="Next frame" onClick={() => go(1)}><Icon name="chevronRight" size={14} strokeWidth={2.6} /></button>}
      </span>
      <span className="mk__dots">{frames.slice(0, 10).map((f, k) => <i key={f.id} className={k === idx ? 'is-on' : ''} onClick={() => setI(k)} />)}</span>
    </>
  );
}

const STORY_MS = 4000;

/**
 * A story with several frames, the way Instagram plays it: a segment per frame
 * along the top, auto-advance every few seconds, hover to pause, tap the left
 * third to go back or anywhere else to go forward.
 */
function StoryFrames({ frames, children }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = Math.max(1, frames.length);
  const idx = Math.min(i, n - 1);
  useEffect(() => {
    if (paused || n < 2) return undefined;
    const t = setTimeout(() => setI((x) => (x + 1) % n), STORY_MS);
    return () => clearTimeout(t);
  }, [idx, paused, n]);
  const tap = (e) => {
    if (n < 2) return;
    const r = e.currentTarget.getBoundingClientRect();
    const back = e.clientX - r.left < r.width / 3;
    setI((x) => (back ? Math.max(0, x - 1) : (x + 1) % n));
  };
  return (
    <span className="mk__story" role="group" aria-label={`Story frame ${idx + 1} of ${n}`} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onClick={tap}>
      <Frame m={frames[idx]} className="mk__frame--916">
        {children}
        <span className="mk__storybar">
          {Array.from({ length: n }).map((_, k) => (
            <i key={k} className={k < idx ? 'is-done' : k === idx ? 'is-on' : ''}>
              {k === idx && n > 1 && <span key={`${idx}-${paused}`} style={{ animationDuration: `${STORY_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }} />}
            </i>
          ))}
        </span>
        {n > 1 && <span className="mk__count mk__count--story">{idx + 1}/{n}</span>}
      </Frame>
    </span>
  );
}

function InstagramMock({ home, handle, frames, caption, hashtags, format }) {
  const vertical = format === 'reel' || format === 'story';
  const first = frames[0];
  if (format === 'story') {
    return (
      <div className="mk mk--phone">
        <StoryFrames frames={frames}>
          <span className="mk__overlay mk__overlay--ig mk__overlay--story">
            <span className="mk__row"><Avatar home={home} /> <strong>{handle}</strong> <span className="muted" style={{ color: '#ddd' }}>now</span></span>
            <span className="mk__overlay-text"><Text caption={caption} hashtags={hashtags} limit={90} tagClass="mk__tags mk__tags--light" /></span>
          </span>
        </StoryFrames>
        <span className="mk__story-note">{frames.length > 1 ? `${frames.length} frames · one story each, in this order` : 'One frame · drop more to make a sequence'}</span>
      </div>
    );
  }
  if (vertical) {
    return (
      <div className="mk mk--phone">
        <Frame m={first} className="mk__frame--916">
          <span className="mk__overlay mk__overlay--ig">
            <span className="mk__row"><Avatar home={home} /> <strong>{handle}</strong> <span className="mk__follow">Follow</span></span>
            <span className="mk__overlay-text"><Text caption={caption} hashtags={hashtags} limit={90} tagClass="mk__tags mk__tags--light" /></span>
          </span>
          <span className="mk__side">
            <span><Icon name="heart" size={22} /><small>1.2K</small></span>
            <span><Icon name="message" size={22} /><small>48</small></span>
            <span><Icon name="send" size={22} /></span>
            <span><Icon name="more" size={22} /></span>
          </span>
        </Frame>
      </div>
    );
  }
  return (
    <div className="mk mk--ig">
      <div className="mk__head"><Avatar home={home} /><span className="mk__who"><strong>{handle}</strong><span className="muted">{home.name}</span></span><Icon name="more" size={14} /></div>
      {frames.length > 1
        ? <Carousel frames={frames} ratio={shownRatio(first, 'instagram', 1)} />
        : <Frame m={first} className="mk__frame--sq" ratio={shownRatio(first, 'instagram', 1)} />}
      <div className="mk__actions"><Icon name="heart" size={20} /><Icon name="message" size={20} /><Icon name="send" size={20} /><span className="mk__spacer" /><Icon name="pin" size={20} /></div>
      <div className="mk__body">
        <span className="mk__likes">1,204 likes</span>
        <span className="mk__line"><strong>{handle}</strong> <Text caption={caption} hashtags={hashtags} limit={125} /></span>
        <span className="muted mk__meta">View all 48 comments · 2 hours ago</span>
      </div>
    </div>
  );
}

function FacebookMock({ home, handle, frames, caption, hashtags, format }) {
  const first = frames[0];
  const grid = frames.slice(0, 4);
  return (
    <div className="mk mk--fb">
      <div className="mk__head"><Avatar home={home} size="lg" /><span className="mk__who"><strong>{handle}</strong><span className="muted">2h · <Icon name="globe" size={10} /></span></span><Icon name="more" size={14} /></div>
      <div className="mk__body mk__body--top"><Text caption={caption} hashtags={hashtags} tagClass="mk__tags mk__tags--fb" /></div>
      {format === 'link' ? (
        <div className="mk__link"><Frame m={first} className="mk__frame--wide" /><span className="mk__linkmeta"><span className="muted">ALTITUDE22MAINE.COM</span><strong>{home.name}</strong></span></div>
      ) : grid.length > 1 ? (
        <div className={`mk__grid mk__grid--${grid.length}`}>{grid.map((m, i) => <Frame key={m.id} m={m}>{i === 3 && frames.length > 4 && <span className="mk__moreframes">+{frames.length - 4}</span>}</Frame>)}</div>
      ) : (
        <Frame m={first} className="mk__frame--43" ratio={shownRatio(first, 'facebook', 4 / 3)} />
      )}
      <div className="mk__reactions"><span className="mk__react">👍❤️ 86</span><span className="muted">12 comments · 4 shares</span></div>
      <div className="mk__fbbar"><span><Icon name="heart" size={14} /> Like</span><span><Icon name="message" size={14} /> Comment</span><span><Icon name="send" size={14} /> Share</span></div>
    </div>
  );
}

function TikTokMock({ home, handle, frames, caption, hashtags }) {
  const first = frames.find((f) => f.kind === 'video') ?? frames[0];
  return (
    <div className="mk mk--phone mk--tt">
      <Frame m={first} className="mk__frame--916">
        <span className="mk__ttnav"><span>Following</span><strong>For You</strong></span>
        <span className="mk__side mk__side--tt">
          <Avatar home={home} size="lg" />
          <span><Icon name="heart" size={26} /><small>12.4K</small></span>
          <span><Icon name="message" size={26} /><small>231</small></span>
          <span><Icon name="star" size={26} /><small>540</small></span>
          <span><Icon name="send" size={26} /><small>88</small></span>
        </span>
        <span className="mk__overlay mk__overlay--tt">
          <strong>@{handle}</strong>
          <span className="mk__overlay-text"><Text caption={caption} hashtags={hashtags} limit={100} tagClass="mk__tags mk__tags--light" /></span>
          <span className="mk__sound">♫ original sound · {handle}</span>
        </span>
      </Frame>
    </div>
  );
}

function ThreadsMock({ home, handle, frames, caption, hashtags }) {
  const text = [caption.trim(), hashtags.trim()].filter(Boolean).join('\n\n');
  const over = text.length > 500;
  return (
    <div className="mk mk--th">
      <div className="mk__thread">
        <Avatar home={home} size="lg" />
        <div className="mk__threadmain">
          <div className="mk__row"><strong>{handle}</strong><span className="muted">2h</span><span className="mk__spacer" /><Icon name="more" size={14} /></div>
          <span className="mk__line"><Text caption={caption} hashtags={hashtags} tagClass="mk__tags mk__tags--th" /></span>
          {frames.length > 0 && <div className={`mk__strip ${frames.length === 1 ? 'mk__strip--one' : ''}`}>{frames.slice(0, 4).map((m) => <Frame key={m.id} m={m} className="mk__frame--43" />)}</div>}
          <div className="mk__actions mk__actions--th"><Icon name="heart" size={18} /><Icon name="message" size={18} /><Icon name="refresh" size={18} /><Icon name="send" size={18} /></div>
          <span className="muted mk__meta">48 replies · 212 likes</span>
        </div>
      </div>
      <div className={`mk__counter ${over ? 'is-over' : ''}`}>{text.length}/500{over ? ' · too long for Threads' : ''}</div>
    </div>
  );
}

function PinterestMock({ home, handle, frames, caption, hashtags, title }) {
  const first = frames[0];
  return (
    <div className="mk mk--pin">
      <Frame m={first} className="mk__frame--23 mk__frame--round" />
      <div className="mk__pinbar"><span className="mk__row"><Icon name="send" size={14} /><Icon name="more" size={14} /></span><span className="mk__pinsave">Save</span></div>
      <div className="mk__body">
        <strong className="mk__pintitle">{title.trim() || 'Pin title'}</strong>
        <span className="mk__line"><Text caption={caption} hashtags={hashtags} muted="Description to come. Pinterest is searchable, say where and what." /></span>
        <div className="mk__row mk__pinwho"><Avatar home={home} /><span>{handle}</span></div>
      </div>
    </div>
  );
}

const MOCKS = { instagram: InstagramMock, facebook: FacebookMock, tiktok: TikTokMock, threads: ThreadsMock, pinterest: PinterestMock };

export function Mockups({ platforms, formats, property, media, caption, hashtags, title }) {
  const [active, setActive] = useState(platforms[0]);
  const current = platforms.includes(active) ? active : platforms[0];
  const home = PROPS[property] ?? PROPS.brand;
  const handle = HANDLES[home.id]?.[current] ?? HANDLES.brand[current];
  const frames = media.filter((m) => m.preview || m.url);
  const Mock = MOCKS[current];
  return (
    <div className="mocks">
      <div className="mocks__tabs" role="tablist">
        {platforms.map((id) => (
          <button type="button" key={id} role="tab" aria-selected={id === current} className={`mocks__tab ${id === current ? 'is-active' : ''}`} onClick={() => setActive(id)}>
            <PlatformMark id={id} size={18} /> {PLATFORM[id].label}
            <span className="muted">{FORMATS[formats[id]]?.label}</span>
          </button>
        ))}
      </div>
      <div className="mocks__stage">
        {Mock && <Mock home={home} handle={handle} frames={frames} caption={caption} hashtags={hashtags} format={formats[current]} title={title} />}
      </div>
    </div>
  );
}

/* ---------- Comments and approval, next to the mockups ---------- */

const fmtWhen = (d) => (d ? `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${fmtTime12(d)}` : '');

/**
 * The thread on an existing post. Sean sends for review here; Yash and Khush
 * approve or decline with a note; anyone comments. Same records as the drawer.
 */
export function Thread({ post, me, ceo, onComment, onUncomment, onDecide, onReview }) {
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const comments = post.comments ?? [];
  const submit = () => { if (text.trim()) { onComment(post.id, text); setText(''); } };
  const inReview = post.status === 'review';
  const canAsk = ['idea', 'draft', 'declined'].includes(post.status);
  return (
    <div className="thread">
      <div className="thread__head">
        <span className="eyebrow">Comments</span>
        {inReview && <span className="chip chip--pink">Waiting for Yash or Khush</span>}
        {post.approval && !inReview && <span className={`chip ${post.approval.decision === 'approved' ? 'chip--green' : 'chip--coral'}`}>{post.approval.decision === 'approved' ? 'Approved' : 'Declined'} by {post.approval.by}</span>}
      </div>

      {inReview && ceo && (
        <div className="thread__decide">
          <p className="thread__lede">{post.owner} is asking for a go-ahead. Check the mockups above, then decide.</p>
          <textarea className="input soc-textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="A note for Sean (optional, kept on the post)" />
          <div className="hstack" style={{ justifyContent: 'flex-end', marginTop: '0.45rem' }}>
            <button type="button" className="btn btn--light btn--sm" onClick={() => { onDecide(post.id, 'declined', note); setNote(''); }}>Decline</button>
            <button type="button" className="btn btn--sm" onClick={() => { onDecide(post.id, 'approved', note); setNote(''); }}><Icon name="check" size={12} strokeWidth={3} /> Approve and schedule</button>
          </div>
        </div>
      )}
      {canAsk && !ceo && onReview && (
        <div className="thread__decide thread__decide--ask">
          <p className="thread__lede">Happy with the mockups? Send it to Yash and Khush. They see it here, in Approvals and in #marketing.</p>
          <div className="hstack" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn--sm" onClick={() => onReview(post.id)}><Icon name="send" size={12} /> Send for review</button>
          </div>
        </div>
      )}

      {comments.length > 0 ? (
        <ul className="soc-comments">
          {comments.map((c) => (
            <li key={c.id} className={`soc-comment ${c.kind === 'approved' ? 'soc-comment--approved' : c.kind === 'declined' ? 'soc-comment--declined' : ''}`}>
              <span className={`avatar avatar--sm avatar--${MEMBER[c.authorId]?.tone ?? 'beige'}`}>{MEMBER[c.authorId]?.initials ?? (c.author ?? '?').slice(0, 2).toUpperCase()}</span>
              <span className="soc-comment__main">
                <span className="soc-comment__head"><strong>{c.author}</strong>{c.kind !== 'comment' && <span className={`chip ${c.kind === 'approved' ? 'chip--green' : 'chip--coral'}`}>{c.kind}</span>}<span className="muted">{fmtWhen(c.at)}</span></span>
                <span className="soc-comment__text">{c.text}</span>
              </span>
              {c.authorId === me?.id && <button type="button" className="soc-link__x" aria-label="Delete comment" onClick={() => onUncomment(post.id, c.id)}><Icon name="x" size={11} strokeWidth={2.6} /></button>}
            </li>
          ))}
        </ul>
      ) : <div className="muted soc-note">No comments yet. {ceo ? 'Tell Sean what to change, or what you like.' : 'Add context for Yash and Khush.'}</div>}

      <div className="thread__form">
        <textarea className="input soc-textarea" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={ceo ? 'Leave a note for Sean' : 'Add context for Yash and Khush'} aria-label="Comment" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} />
        <button type="button" className="btn btn--light btn--sm" onClick={submit} disabled={!text.trim()}>Comment</button>
      </div>
      <span className="muted thread__hint">Enter sends, Shift+Enter for a new line. Comments save at once, no need to click Save changes.</span>
    </div>
  );
}

/* ---------- Editor ---------- */

/** The fields of a frame that are saved on the post (no upload bookkeeping). */
const keepMedia = ({ id, url = null, cloudId = null, kind = 'image', preview = null, name = null, bytes = null, width = null, height = null, duration = null }) => ({ id, url, cloudId, kind, preview, name, bytes, width, height, duration });

const normaliseTags = (s) => s.split(/[\s,]+/).filter(Boolean).map((t) => (t.startsWith('#') ? t : `#${t.replace(/^#+/, '')}`)).join(' ');

/**
 * @param draft     fields to start from; `id` present means editing an existing post
 * @param siblings  when editing, the other posts in the same group (one per platform)
 * @param onSave    (fields) => void, where fields.platforms is the full list chosen; when
 *                  editing, platforms without a post yet get a matching one and unticked
 *                  siblings are removed
 */
/**
 * `post` is the live record when editing (comments update as others write);
 * `me`, `ceo` and the on* handlers power the thread beside the mockups.
 */
export default function PostEditor({ draft, siblings = [], campaigns, owners, onSave, onClose, post = null, me = null, ceo = false, onComment, onUncomment, onDecide, onReview }) {
  const isNew = !draft.id;
  const startPlatform = draft.platform ?? 'instagram';
  const startProperty = typeof draft.property === 'string' ? draft.property : draft.property?.id ?? 'a22';
  const startZone = zoneOf(startProperty);
  const okFormat = (platform, format) => (format && PLATFORM_FORMATS[platform]?.includes(format) ? format : PLATFORM_FORMATS[platform][0]);
  const [f, setF] = useState(() => ({
    title: draft.title ?? '',
    // Editing a grouped post: its siblings show as ticked too, so adding a platform never duplicates one.
    platforms: [startPlatform, ...siblings.map((s) => s.platform).filter((id) => id !== startPlatform && PLATFORM_FORMATS[id])],
    formats: {
      [startPlatform]: okFormat(startPlatform, draft.format),
      ...Object.fromEntries(siblings.filter((s) => PLATFORM_FORMATS[s.platform]).map((s) => [s.platform, okFormat(s.platform, s.format)])),
    },
    property: startProperty,
    status: draft.status ?? 'draft',
    date: dateStrIn(draft.start ?? new Date(), startZone),
    time: slotFor(draft.start ? hhmmIn(draft.start, startZone) : '10:00'),
    campaign: draft.campaign ?? '',
    pillar: draft.pillar ?? draft.brief?.fourP ?? '',
    owner: draft.owner ?? 'Sean',
    ugc: Boolean(draft.ugc),
    caption: draft.caption ?? '',
    plan: draft.plan ?? '',
    hashtags: draft.hashtags ?? '',
  }));
  const [media, setMedia] = useState(() => draft.media ?? []);
  const uploadedHere = useRef(new Set()); // Cloudinary ids this session created, deleted again on Cancel of a new post
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') cancel(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePlatform = (id) => setF((x) => {
    const on = x.platforms.includes(id);
    if (on && x.platforms.length === 1) return x; // keep at least one
    const platforms = on ? x.platforms.filter((p) => p !== id) : [...x.platforms, id];
    return { ...x, platforms, formats: { ...x.formats, [id]: x.formats[id] ?? PLATFORM_FORMATS[id][0] } };
  });
  const setFormat = (id, format) => setF((x) => ({ ...x, formats: { ...x.formats, [id]: format } }));

  const busy = media.some((m) => m.preparing || m.uploading);
  const valid = f.title.trim().length > 0 && f.platforms.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(f.date) && !busy;

  const cancel = () => {
    if (isNew && uploadedHere.current.size) {
      // Nothing was saved, so the frames uploaded while drafting are orphans: clean them up.
      [...uploadedHere.current].forEach((id) => deleteMedia(id));
      uploadedHere.current.clear();
    }
    onClose();
  };

  const submit = (e) => {
    e.preventDefault();
    if (!valid) return;
    uploadedHere.current.clear(); // saved: these frames now belong to the post
    onSave({
      title: f.title.trim(),
      platforms: f.platforms,
      formats: f.formats,
      property: f.property,
      status: f.status,
      start: startOf(f),
      campaign: f.campaign.trim() || undefined,
      pillar: f.pillar || null,
      owner: f.owner.trim() || 'Sean',
      ugc: f.ugc,
      caption: f.caption,
      plan: f.plan.trim(),
      hashtags: normaliseTags(f.hashtags),
      media: media.filter((m) => !m.preparing && !m.error).map(keepMedia),
      assets: media.length,
    });
  };

  const folder = f.property === 'brand' ? 'brand' : f.property;
  const zone = zoneOf(f.property);
  const start = startOf(f);
  const onUploaded = (cloudId) => { if (cloudId) uploadedHere.current.add(cloudId); };
  const onRemoved = (item) => { if (item.cloudId) uploadedHere.current.delete(item.cloudId); };

  return (
    <div className="pmodal" role="dialog" aria-modal="true" aria-label={isNew ? 'New post' : 'Edit post'}>
      <form className="pmodal__box" onSubmit={submit}>
        <div className="pmodal__head">
          <div>
            <div className="eyebrow">{isNew ? 'New post' : 'Edit post'}</div>
            <h2 className="drawer__title">{f.title.trim() || 'Untitled post'}</h2>
          </div>
          <div className="hstack">
            <span className="muted pmodal__esc">Esc to close</span>
            <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={cancel}><Icon name="x" size={16} /></button>
          </div>
        </div>

        <div className="pmodal__panes">
          {/* ---------- Left: the form ---------- */}
          <div className="pmodal__form soc-form">
            <label className="field">
              <span className="field__label">Title <span className="muted">· internal, and the pin title on Pinterest</span></span>
              <input className="input" value={f.title} onChange={set('title')} placeholder="What is the post about?" autoFocus required />
            </label>

            <label className={`field soc-plan ${['idea', 'draft'].includes(f.status) ? 'soc-plan--lead' : ''}`}>
              <span className="field__label">The plan <span className="muted">· how you will make it: the idea, the angle, the shots, what has to happen first</span></span>
              <textarea className="input soc-textarea" rows={['idea', 'draft'].includes(f.status) ? 4 : 3} value={f.plan} onChange={set('plan')} placeholder={"e.g. Film the hot tub at blue hour on Saturday, drone pull-back from the deck, voice-over about the 19 beds. Needs: Kim to confirm the house is empty, music cleared."} />
            </label>

            <div className="field">
              <span className="field__label">Platforms <span className="muted">· {isNew ? 'pick as many as you like, one post each' : 'tick another to add a matching post, untick to remove it'}</span></span>
              <div className="soc-plat">
                {PLATFORMS.map((pl) => {
                  const on = f.platforms.includes(pl.id);
                  return (
                    <button type="button" key={pl.id} className={`soc-plat__btn ${on ? 'is-active' : ''}`} onClick={() => togglePlatform(pl.id)} aria-pressed={on}>
                      <PlatformMark id={pl.id} size={18} /> {pl.label}
                      {on && <Icon name="check" size={11} strokeWidth={3} />}
                    </button>
                  );
                })}
              </div>
              <div className="soc-fmt">
                {f.platforms.map((id) => (
                  <label key={id} className="soc-fmt__row">
                    <PlatformMark id={id} size={16} />
                    <span className="soc-fmt__name">{PLATFORM[id].label}</span>
                    <select className="input select soc-fmt__select" value={f.formats[id]} onChange={(e) => setFormat(id, e.target.value)}>
                      {PLATFORM_FORMATS[id].map((fid) => <option key={fid} value={fid}>{FORMATS[fid]?.label ?? fid}</option>)}
                    </select>
                    <span className="muted soc-fmt__path">{PLATFORM[id].publish}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="soc-form__row">
              <label className="field">
                <span className="field__label">Home</span>
                <select className="input select" value={f.property} onChange={set('property')}>
                  {Object.values(PROPS).map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span className="field__label">Time <span className="muted">· {zoneLabel(zone)}</span></span>
                <select className="input select" value={f.time} onChange={set('time')}>
                  {SLOTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </label>
            </div>
            <div className="muted soc-note soc-note--zone">{PROPS[f.property]?.name ?? 'This home'} posts on {zoneName(zone)}. {fmtTimePair(start, zone)}.</div>

            <div className="field">
              <span className="field__label">Date</span>
              <WordDate value={f.date} todayStr={dateStrIn(new Date(), zone)} onChange={(v) => setF((x) => ({ ...x, date: v }))} />
            </div>

            <div className="field">
              <span className="field__label">Photos and videos <span className="muted">· first frame leads; drag the tiles to reorder</span></span>
              <UploadBox items={media} onChange={(fn) => setMedia((cur) => (typeof fn === 'function' ? fn(cur) : fn))} folder={folder} onUploaded={onUploaded} onRemoved={onRemoved} />
            </div>

            <label className="field">
              <span className="field__label">Caption</span>
              <textarea className="input soc-textarea" rows={5} value={f.caption} onChange={set('caption')} placeholder="The words. Hashtags go in the next box." />
            </label>
            <label className="field">
              <span className="field__label">Hashtags <span className="muted">· space or comma separated, # added for you</span></span>
              <textarea className="input soc-textarea soc-tags" rows={2} value={f.hashtags} onChange={set('hashtags')} onBlur={() => setF((x) => ({ ...x, hashtags: normaliseTags(x.hashtags) }))} placeholder="#Altitude22 #BethelMaine #MaineVacationRental" />
            </label>

            <details className="soc-more">
              <summary>Status, owner, campaign, pillar, UGC</summary>
              <div className="soc-form__row" style={{ marginTop: '0.6rem' }}>
                <label className="field">
                  <span className="field__label">Status</span>
                  <select className="input select" value={f.status} onChange={set('status')}>
                    {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span className="field__label">Owner</span>
                  <input className="input" list="soc-owners" value={f.owner} onChange={set('owner')} />
                  <datalist id="soc-owners">{owners.map((o) => <option key={o} value={o} />)}</datalist>
                </label>
              </div>
              <div className="soc-form__row" style={{ marginTop: '0.6rem' }}>
                <label className="field">
                  <span className="field__label">Campaign</span>
                  <input className="input" list="soc-campaigns" value={f.campaign} onChange={set('campaign')} placeholder="Optional" />
                  <datalist id="soc-campaigns">{campaigns.map((c) => <option key={c} value={c} />)}</datalist>
                </label>
                <label className="field">
                  <span className="field__label">Content pillar <span className="muted">· the 4P this post serves</span></span>
                  <select className="input select" value={f.pillar} onChange={set('pillar')}>
                    <option value="">Not set</option>
                    {pillarsFor(f.property).map((p) => <option key={p.id} value={p.id}>{p.label} · {p.job}</option>)}
                  </select>
                </label>
              </div>
              <label className="check" style={{ padding: '0.5rem 0 0.2rem' }}>
                <input type="checkbox" checked={f.ugc} onChange={set('ugc')} style={{ display: 'none' }} />
                <span className={`check__box ${f.ugc ? 'is-on' : ''}`}>{f.ugc && <Icon name="check" size={11} strokeWidth={3} />}</span>
                <span className="check__label">Guest content (UGC), permission needed before scheduling</span>
              </label>
            </details>
          </div>

          {/* ---------- Right: the mockups ---------- */}
          <div className="pmodal__preview">
            <Mockups platforms={f.platforms} formats={f.formats} property={f.property} media={media} caption={f.caption} hashtags={f.hashtags} title={f.title} />
            {post && onComment && <Thread post={post} me={me} ceo={ceo} onComment={onComment} onUncomment={onUncomment} onDecide={onDecide} onReview={onReview} />}
            {!post && <div className="muted thread__hint thread__hint--new">Save it first, then Yash and Khush can comment on the mockups here.</div>}
          </div>
        </div>

        <div className="pmodal__foot">
          <span className="muted pmodal__summary">
            {f.platforms.length} platform{f.platforms.length === 1 ? '' : 's'} · {media.filter((m) => !m.error).length} frame{media.length === 1 ? '' : 's'} · {fmtWhenPair(start, zone)}
          </span>
          <span className="mk__spacer" />
          <button type="button" className="btn btn--light" onClick={cancel}>Cancel</button>
          <button type="submit" className="btn" disabled={!valid} title={busy ? 'Wait for the media to finish' : undefined}>
            {busy ? 'Media still working…' : isNew ? (f.platforms.length > 1 ? `Add ${f.platforms.length} posts to calendar` : 'Add to calendar') : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
