import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import {
  addDays, at, fmtDate, fmtTime12, isSameDay, minutesOf, monthGrid, weekDays, WEEKDAYS_MED,
} from '../../utils/dates';
import {
  PLATFORMS, PLATFORM, STATUSES, STATUS, FORMATS, PROPS, CADENCE, SOCIAL_HOURS, CHECKLIST_BRAND,
} from '../../data/social';
import {
  useSocialPosts, useSocialSync, addPost, updatePost, setStatus as storeSetStatus, movePost, removePost, duplicatePost,
  snapshot, restore, campaignsOf, importPosts,
  sendForReview, decidePost, addComment, removeComment, addLink, removeLink, markPublished,
  ensureShareKey, shareUrl,
} from '../../data/socialStore';
import { isCeo } from '../../data/roles';
import { memberFor, MEMBER } from '../../data/team';
import { usePublishStatus, publishNow } from '../../services/publish';
import { fmtPostTime, fmtPostWhen, fmtTimePair, zoneOf, zoneLabel, placeOf, wallClock, fromWallClock, fmtTimeIn, fmtDateIn } from '../../utils/zones';
import { useOpenDates } from '../../services/hospitable';
import { findBanned, voiceFor } from '../../utils/voice';
import { rewriteCaption } from '../../services/rewrite';
import { useMedia, thumbUrl } from '../../services/media';
import { canShareFiles, downloadPost, fetchFrameFile, frameDownloadUrl, frameName, frameSource, shareFiles } from '../../services/postDownload';
import PostEditor, { UploadBox } from './PostEditor';
import PostBrief from './PostBrief';
import { postsFromWorkbook } from '../../data/calendarImport.js';
import { useCampaigns } from '../../data/campaignStore';
import { pillarOf, PILLAR } from '../../data/pillars';
import './SocialCalendar.css';

const PX_PER_MIN = 1.8; // 108px per hour
const CARD_H = 114;

/** The hour window for a week: the social hours, widened to include any post outside them. */
function hoursFor(posts) {
  let first = SOCIAL_HOURS[0];
  let last = SOCIAL_HOURS[SOCIAL_HOURS.length - 1];
  posts.forEach((p) => {
    first = Math.min(first, p.start.getHours());
    last = Math.max(last, p.start.getHours() + 1);
  });
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  return { hours, dayStart: first * 60, dayEnd: (last + 1) * 60 };
}

const pad = (n) => String(n).padStart(2, '0');
const dateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtWhen = (d) => `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${fmtTime12(d)}`;
/** Minutes since midnight for a pointer position inside a day column, snapped to `step`. */
const minutesAt = (e, el, step, dayStart, dayEnd) => {
  const r = el.getBoundingClientRect();
  const raw = dayStart + (e.clientY - r.top) / PX_PER_MIN;
  return Math.max(dayStart, Math.min(dayEnd - 60, Math.round(raw / step) * step));
};
const withMinutes = (day, mins) => at(day, Math.floor(mins / 60), mins % 60);
const homeId = (post) => (post.property.id === 'brand' ? null : post.property.id);

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function PlatformMark({ id, size = 24 }) {
  const p = PLATFORM[id];
  return (
    <span className={`pmark pmark--${id}`} style={{ width: size, height: size }} title={p.label}>
      <Icon name={p.icon} size={Math.round(size * 0.55)} />
    </span>
  );
}

function StatusChip({ id, lg = false }) {
  const s = STATUS[id];
  return <span className={`chip ${s.tone ? `chip--${s.tone}` : ''} ${lg ? 'chip--lg' : ''}`}>{s.label}</span>;
}

/* ---------- Post card ---------- */

function PostCard({ post, compact = false, thumb = false, onOpen, draggable = false }) {
  const p = PLATFORM[post.platform];
  const [dragging, setDragging] = useState(false);
  return (
    <button
      type="button"
      className={`soc-card soc-card--${p.tone} ${compact ? 'soc-card--compact' : ''} ${post.status === 'failed' ? 'is-failed' : ''} ${post.status === 'declined' ? 'is-declined' : ''} ${post.status === 'review' ? 'is-review' : ''} ${dragging ? 'is-dragging' : ''}`}
      onClick={() => onOpen(post)}
      draggable={draggable}
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', post.id); e.dataTransfer.effectAllowed = 'move'; setDragging(true); }}
      onDragEnd={() => setDragging(false)}
      title={draggable ? 'Drag to move' : undefined}
    >
      <span className="soc-card__top">
        <PlatformMark id={post.platform} size={compact ? 18 : 22} />
        <span className="soc-card__format"><Icon name={FORMATS[post.format]?.icon ?? 'image'} size={11} /> {FORMATS[post.format]?.label ?? post.format}{post.format === 'story' && post.media?.length > 1 ? ` · ${post.media.length} frames` : ''}</span>
      </span>
      <span className="soc-card__title">{post.title}</span>
      <span className="soc-card__time">{fmtPostTime(post, post.real ?? post.start)} · {post.property.short}</span>
      {thumb && (post.media?.[0]?.preview || post.media?.[0]?.url) && <img className="soc-card__thumb" src={post.media[0].preview ?? thumbUrl(post.media[0], 320, 140)} alt="" loading="lazy" />}
      {!compact && (
        <span className="soc-card__foot">
          <StatusChip id={post.status} />
          {pillarOf(post) && PILLAR[pillarOf(post)] && <span className="chip chip--ghost soc-card__pillar" title={`Content pillar: ${PILLAR[pillarOf(post)].label}`}><span className={`dot dot--${PILLAR[pillarOf(post)].tone}`} /> {PILLAR[pillarOf(post)].label}</span>}
          {post.ugc && <span className="chip chip--ghost">UGC</span>}
        </span>
      )}
    </button>
  );
}

/* ---------- Availability (from Hospitable): is anybody in the house that night? ---------- */

function AvailMark({ avail, date, compact = false }) {
  const key = dateStr(date);
  if (key < avail.today || key >= avail.horizon) return null;
  const homes = Object.entries(avail.byHome);
  const open = homes.filter(([, g]) => !g.booked.has(key));
  if (compact) {
    return <span className={`soc-avail soc-avail--dot ${open.length ? 'is-open' : 'is-booked'}`} title={open.length ? `Open: ${open.map(([, g]) => g.name).join(', ')}` : 'Guests in'} />;
  }
  return (
    <span className={`soc-avail ${open.length ? 'is-open' : 'is-booked'}`} title={open.length ? `No guests at ${open.map(([, g]) => g.name).join(', ')} this night` : 'Guests in the house'}>
      <span className="soc-avail__led" /> {open.length ? (homes.length > 1 ? `${open.map(([id]) => PROPS[id]?.short ?? id).join(' ')} open` : 'Open') : 'Guests in'}
    </span>
  );
}

/* ---------- Weekly grid ---------- */

function WeekGrid({ anchor, posts, onOpen, onCreate, onMove, avail, now, tzLabel }) {
  const days = weekDays(anchor);
  const isToday = (d) => isSameDay(d, now);
  const [over, setOver] = useState(null); // { i, mins } while a card is dragged over a column
  const weekPosts = posts.filter((p) => p.start >= days[0] && p.start < addDays(days[6], 1));
  const { hours, dayStart, dayEnd } = hoursFor(weekPosts);
  const nowTop = (minutesOf(now) - dayStart) * PX_PER_MIN;
  const showNow = days.some(isToday) && minutesOf(now) >= dayStart && minutesOf(now) <= dayEnd;
  const tz = tzLabel ?? new Date().toLocaleTimeString([], { timeZoneName: 'short' }).split(' ').pop();

  const dragOver = (e, i) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const mins = minutesAt(e, e.currentTarget, 15, dayStart, dayEnd);
    if (!over || over.i !== i || over.mins !== mins) setOver({ i, mins });
  };
  const drop = (e, d) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    const mins = minutesAt(e, e.currentTarget, 15, dayStart, dayEnd);
    setOver(null);
    if (id && onMove) onMove(id, withMinutes(d, mins));
  };
  const clickEmpty = (e, d) => {
    if (!onCreate || e.target !== e.currentTarget) return; // read-only, or a card took the click
    onCreate(withMinutes(d, minutesAt(e, e.currentTarget, 30, dayStart, dayEnd)));
  };

  return (
    <Panel tone="white" flush className="soc-week">
      <div className="soc-week__head">
        <div className="soc-week__tz">{tz}</div>
        {days.map((d, i) => (
          <div key={d.toISOString()} className={`soc-week__day ${isToday(d) ? 'is-today' : ''}`}>
            <span className="soc-week__num">{String(d.getDate()).padStart(2, '0')}</span>
            <span className="soc-week__wd">{WEEKDAYS_MED[i]}</span>
            {avail && <AvailMark avail={avail} date={d} />}
          </div>
        ))}
      </div>

      <div className="soc-week__body" style={{ height: (dayEnd - dayStart) * PX_PER_MIN }}>
        <div className="soc-week__rail">
          {hours.map((h) => (
            <span key={h} className="soc-week__hour" style={{ top: (h * 60 - dayStart) * PX_PER_MIN }}>
              {h % 12 === 0 ? 12 : h % 12} {h < 12 ? 'am' : 'pm'}
            </span>
          ))}
        </div>
        {days.map((d, i) => {
          const dayPosts = posts.filter((p) => isSameDay(p.start, d));
          return (
            <div
              key={d.toISOString()}
              className={`soc-col ${isToday(d) ? 'is-today' : ''} ${i >= 5 ? 'soc-col--weekend' : ''} ${over?.i === i ? 'is-over' : ''}`}
              onClick={(e) => clickEmpty(e, d)}
              onDragOver={(e) => dragOver(e, i)}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }}
              onDrop={(e) => drop(e, d)}
            >
              {hours.map((h) => <span key={h} className="soc-col__line" style={{ top: (h * 60 - dayStart) * PX_PER_MIN }} />)}
              {dayPosts.map((p, idx) => {
                const top = (minutesOf(p.start) - dayStart) * PX_PER_MIN;
                // Posts at the same minute stack side by side.
                const siblings = dayPosts.filter((q) => q.start.getTime() === p.start.getTime());
                const k = siblings.indexOf(p);
                const width = 100 / siblings.length;
                return (
                  <div key={p.id} className="soc-col__slot" style={{ top, height: CARD_H, left: `${k * width}%`, width: `${width}%`, zIndex: idx + 1 }}>
                    <PostCard post={p} compact={siblings.length > 1} onOpen={onOpen} draggable={Boolean(onMove)} />
                  </div>
                );
              })}
              {over?.i === i && (
                <span className="soc-col__ghost" style={{ top: (over.mins - dayStart) * PX_PER_MIN, height: CARD_H }}>
                  {fmtTime12(withMinutes(d, over.mins))}
                </span>
              )}
            </div>
          );
        })}
        {showNow && (
          <>
            <span className="soc-week__now" style={{ top: nowTop }} />
            <span className="soc-week__now-dot" style={{ top: nowTop }} />
          </>
        )}
      </div>
    </Panel>
  );
}

/* ---------- Daily list ---------- */

function DayList({ anchor, posts, onOpen, onCreate }) {
  const dayPosts = posts.filter((p) => isSameDay(p.start, anchor)).sort((a, b) => a.start - b.start);
  return (
    <Panel tone="white" className="soc-day">
      <div className="spread" style={{ marginBottom: '0.75rem' }}>
        <strong>{anchor.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</strong>
        <div className="hstack">
          <span className="muted">{dayPosts.length} post{dayPosts.length === 1 ? '' : 's'}</span>
          {onCreate && <button type="button" className="btn btn--light btn--sm" onClick={() => onCreate(at(anchor, 10, 0))}><Icon name="plus" size={12} strokeWidth={2.6} /> Add post this day</button>}
        </div>
      </div>
      {dayPosts.length === 0 && <div className="empty">Nothing planned for this day. Gaps against the cadence show in the left rail.</div>}
      <div className="soc-day__list">
        {dayPosts.map((p) => (
          <div key={p.id} className="soc-day__row">
            <span className="soc-day__time">{fmtPostTime(p, p.real ?? p.start).split(' · ').map((t) => <span key={t}>{t}</span>)}</span>
            <PostCard post={p} onOpen={onOpen} thumb />
            <div className="soc-day__side">
              <div className="muted" style={{ fontSize: '0.72rem' }}>{PLATFORM[p.platform].publish}</div>
              {p.caption && <div className="soc-day__caption">“{p.caption}”</div>}
              {!p.caption && p.plan && <div className="soc-day__caption soc-day__plan"><span className="muted">Plan · </span>{p.plan}</div>}
              {p.error && <div className="chip chip--coral">{p.error}</div>}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* ---------- Monthly grid ---------- */

function MonthGrid({ anchor, posts, onPick, onMoveDay, avail, now }) {
  const rows = monthGrid(anchor);
  const isToday = (d) => isSameDay(d, now);
  const [over, setOver] = useState(null);
  return (
    <Panel tone="white" flush className="soc-month">
      <div className="soc-month__head">{WEEKDAYS_MED.map((w) => <span key={w}>{w}</span>)}</div>
      {rows.map((row) => (
        <div key={row[0].toISOString()} className="soc-month__row">
          {row.map((d) => {
            const key = d.toISOString();
            const dayPosts = posts.filter((p) => isSameDay(p.start, d)).sort((a, b) => a.start - b.start);
            const outside = d.getMonth() !== anchor.getMonth();
            return (
              <button
                type="button"
                key={key}
                className={`soc-month__cell ${outside ? 'is-outside' : ''} ${isToday(d) ? 'is-today' : ''} ${over === key ? 'is-over' : ''}`}
                onClick={() => onPick(d)}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (over !== key) setOver(key); }}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); if (id && onMoveDay) onMoveDay(id, d); }}
              >
                <span className="soc-month__num">{d.getDate()}{avail && <AvailMark avail={avail} date={d} compact />}</span>
                <span className="soc-month__pills">
                  {dayPosts.slice(0, 3).map((p) => (
                    <span
                      key={p.id}
                      className={`soc-month__pill soc-month__pill--${PLATFORM[p.platform].tone}`}
                      draggable={Boolean(onMoveDay)}
                      onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move'; }}
                    >
                      <Icon name={PLATFORM[p.platform].icon} size={10} /> {p.title}
                    </span>
                  ))}
                  {dayPosts.length > 3 && <span className="muted" style={{ fontSize: '0.62rem' }}>+{dayPosts.length - 3} more</span>}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </Panel>
  );
}

/* ---------- Media: the post's frames from the home's Cloudinary folder ---------- */

function MediaPicker({ post, onPatch }) {
  const media = useMedia(homeId(post) ?? 'brand');
  const chosen = post.media ?? [];
  const isOn = (id) => chosen.some((m) => m.id === id);
  const toggle = (item) => onPatch({ media: isOn(item.id) ? chosen.filter((m) => m.id !== item.id) : [...chosen, { id: item.id, url: item.url }] });

  if (media.status === 'loading') return <div className="muted soc-note">Loading the {post.property.short} library…</div>;
  if (media.status !== 'live') return <div className="muted soc-note">{media.note}</div>;
  if (media.items.length === 0) return <div className="muted soc-note">Nothing in the {post.property.short} folder yet. Upload frames on the Homes page.</div>;
  return (
    <div className="soc-media soc-media--pick">
      {media.items.map((item) => (
        <button type="button" key={item.id} className={`soc-media__item ${isOn(item.id) ? 'is-on' : ''}`} onClick={() => toggle(item)} title={item.caption || item.id}>
          <img src={thumbUrl(item, 300, 225)} alt={item.caption || ''} loading="lazy" />
          {isOn(item.id) && <span className="soc-media__tick"><Icon name="check" size={10} strokeWidth={3} /></span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Downloads: the frames + caption, for posting by hand ---------- */

function PostDownloads({ post }) {
  const frames = (post.media ?? []).filter((m) => frameSource(m));
  const shareable = useMemo(canShareFiles, []);
  const [state, setState] = useState({ busy: false, step: 0, note: '' });
  // On a phone the share sheet must open right after the tap, so the files are
  // fetched ahead of time while the drawer is open (keyed by the frame's source).
  const [files, setFiles] = useState({});
  const sources = frames.map(frameSource).join('|');
  useEffect(() => {
    if (!shareable || !frames.length) return undefined;
    let alive = true;
    (async () => {
      for (let i = 0; i < frames.length; i += 1) {
        const key = frameSource(frames[i]);
        try {
          const f = await fetchFrameFile(post, frames[i], i);
          if (alive) setFiles((cur) => ({ ...cur, [key]: f }));
        } catch {
          if (alive) setFiles((cur) => ({ ...cur, [key]: null }));
        }
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareable, sources, post.id]);
  if (!frames.length) return null;
  const ready = frames.map((m) => files[frameSource(m)]).filter(Boolean);
  const fetching = shareable && frames.some((m) => files[frameSource(m)] === undefined);

  const share = async (list, label) => {
    setState((s) => ({ ...s, note: '' }));
    try {
      await shareFiles(list, post.title);
    } catch (err) {
      setState((s) => ({ ...s, note: `Could not open the share sheet for ${label}: ${err.message}. Use the download instead.` }));
    }
  };
  const all = async () => {
    setState({ busy: true, step: 0, note: '' });
    try {
      const failed = await downloadPost(post, { onProgress: (i) => setState((s) => ({ ...s, step: i })) });
      setState({ busy: false, step: 0, note: failed.length ? `${failed.length} frame${failed.length === 1 ? '' : 's'} could not be fetched; use the single downloads below.` : '' });
    } catch (err) {
      setState({ busy: false, step: 0, note: `Could not build the zip: ${err.message}` });
    }
  };
  return (
    <div className="soc-dl">
      <div className="spread">
        <span className="muted" style={{ fontSize: '0.74rem' }}>{shareable ? 'Posting from the phone? Share the frames to Instagram or Photos, then copy the caption above.' : 'Posting by hand? Grab the files here, no Drive needed.'}</span>
        {shareable
          ? <button type="button" className="btn btn--light btn--sm" onClick={() => share(ready, 'the frames')} disabled={fetching || !ready.length}>
            <Icon name="send" size={12} /> {fetching ? `Preparing ${ready.length}/${frames.length}…` : `Share ${ready.length === 1 ? 'frame' : `all ${ready.length} frames`}`}
          </button>
          : <button type="button" className="btn btn--light btn--sm" onClick={all} disabled={state.busy}>
            <Icon name="download" size={12} /> {state.busy ? `Zipping ${state.step}/${frames.length}…` : `Download all (${frames.length}) + caption`}
          </button>}
      </div>
      <div className="soc-dl__frames">
        {frames.map((m, i) => {
          const name = frameName(post, m, i);
          const file = files[frameSource(m)];
          if (shareable && file) {
            return (
              <button type="button" key={m.id ?? i} className="soc-dl__frame" onClick={() => share([file], `frame ${i + 1}`)} title={`Share ${name}`}>
                <img src={m.preview || thumbUrl(m, 160, 160)} alt="" loading="lazy" />
                <span className="soc-dl__badge"><Icon name="send" size={10} strokeWidth={2.5} /> {i + 1}</span>
              </button>
            );
          }
          return (
            <a key={m.id ?? i} className="soc-dl__frame" href={frameDownloadUrl(m, name)} download={name} title={`Download ${name}`}>
              <img src={m.preview || thumbUrl(m, 160, 160)} alt="" loading="lazy" />
              <span className="soc-dl__badge"><Icon name="download" size={10} strokeWidth={2.5} /> {i + 1}</span>
            </a>
          );
        })}
      </div>
      {shareable && (
        <button type="button" className="btn btn--ghost btn--sm" style={{ justifySelf: 'start' }} onClick={all} disabled={state.busy}>
          <Icon name="download" size={12} /> {state.busy ? `Zipping ${state.step}/${frames.length}…` : 'Or download a zip with the caption'}
        </button>
      )}
      {state.note && <div className="muted soc-note">{state.note}</div>}
    </div>
  );
}

/* ---------- Detail drawer ---------- */

function PostDrawer({ post, me, ceo, publishers, apiOnline, onClose, onStatus, onEdit, onDelete, onDuplicate, onPatch, onReview, onDecide, onComment, onUncomment, onLink, onUnlink, onPublished, onPublishNow }) {
  const [pickOpen, setPickOpen] = useState(false);
  const p = PLATFORM[post.platform];
  const checks = post.checks ?? {};
  const allChecked = CHECKLIST_BRAND.every((c) => checks[c.id] || (c.id === 'ugc' && !post.ugc));
  const [caption, setCaption] = useState(post.caption || '');
  const [plan, setPlan] = useState(post.plan || '');
  const savePlan = () => { if (plan.trim() !== (post.plan || '')) onPatch({ plan: plan.trim() }); };
  const [hashtags, setHashtags] = useState(post.hashtags || '');
  const [copied, setCopied] = useState(false);
  const [hits, setHits] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [dupOpen, setDupOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [decision, setDecision] = useState('');
  const [comment, setComment] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [permalink, setPermalink] = useState(post.permalink ?? '');
  const [marking, setMarking] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  useEffect(() => {
    if (!confirm) return undefined;
    const t = setTimeout(() => setConfirm(false), 4000); // the armed Delete disarms itself
    return () => clearTimeout(t);
  }, [confirm]);

  const autoPost = Boolean(publishers?.[post.platform]);
  const canSet = (status) => {
    if (ceo) return true;
    if (['idea', 'draft', 'review', 'published'].includes(status)) return true; // Sean posts by hand, so Published is always his to set
    return false;
  };

  const saveCaption = () => { if (caption !== (post.caption || '')) onPatch({ caption }); };
  const saveHashtags = () => { if (hashtags !== (post.hashtags || '')) onPatch({ hashtags }); };
  const copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { setNote('Could not copy. Select the text and copy it by hand.'); }
  };
  const checkWords = () => setHits(findBanned(caption, homeId(post)));
  // A link Yash or Khush can open without a PMS account. A draft is sent for review first so the page shows the Approve and Decline buttons.
  const copyShareLink = async () => {
    if (['idea', 'draft', 'declined'].includes(post.status)) onReview(post.id);
    const key = ensureShareKey(post.id);
    const url = shareUrl({ ...post, shareKey: key });
    try { await navigator.clipboard.writeText(url); setLinkCopied(true); setTimeout(() => setLinkCopied(false), 2200); } catch { setNote(`Could not copy. The link is ${url}`); }
  };
  const rewrite = async () => {
    setBusy(true);
    setNote('');
    try {
      const r = await rewriteCaption({ caption, title: post.title, platform: p.label, format: FORMATS[post.format]?.label ?? post.format, voice: voiceFor(homeId(post)) });
      setCaption(r.caption);
      onPatch({ caption: r.caption });
      setHits(findBanned(r.caption, homeId(post)));
      setNote(r.changes?.length ? r.changes.join(' · ') : 'Rewritten by Claude.');
    } catch (err) {
      setNote(err.offline ? 'The rewrite needs the API. Run `npm run api` with ANTHROPIC_API_KEY set.' : err.message);
    } finally {
      setBusy(false);
    }
  };
  const submitComment = () => { if (comment.trim()) { onComment(post.id, comment); setComment(''); } };
  const submitLink = () => { if (linkUrl.trim()) { onLink(post.id, linkUrl, linkTitle); setLinkUrl(''); setLinkTitle(''); } };
  const publishNowClick = async () => {
    setPublishing(true);
    setNote('');
    try { await onPublishNow(post); } catch (err) { setNote(err.message); } finally { setPublishing(false); }
  };

  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label="Post details">
        <div className="drawer__head">
          <div>
            <div className="hstack" style={{ marginBottom: '0.4rem' }}>
              <PlatformMark id={post.platform} />
              <span className="chip chip--white">{p.label} · {FORMATS[post.format]?.label ?? post.format}</span>
              <StatusChip id={post.status} />
            </div>
            <h2 className="drawer__title">{post.title}</h2>
            <div className="muted" style={{ fontSize: '0.76rem' }}>{fmtPostWhen(post)} · {post.property.name}</div>
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>

        <div className="drawer__body">
          {post.error && (
            <Panel tone="coral">
              <strong>Publish failed.</strong> {post.error}. Fix the media and retry.
            </Panel>
          )}

          {/* ---------- Approval ---------- */}
          {post.status === 'review' && (
            <Panel tone="pink" className="soc-approve">
              <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Approval</div>
              {ceo ? (
                <>
                  <p className="soc-approve__lede">{post.owner} is asking for a go-ahead. {allChecked ? 'The brand check is complete.' : 'The brand check is not finished yet.'}</p>
                  <textarea className="input soc-textarea" rows={2} value={decision} onChange={(e) => setDecision(e.target.value)} placeholder="A note for Sean (optional, kept on the post)" />
                  <div className="hstack" style={{ justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                    <button type="button" className="btn btn--light btn--sm" onClick={() => { onDecide(post.id, 'declined', decision); setDecision(''); }}>Decline</button>
                    <button type="button" className="btn btn--sm" onClick={() => { onDecide(post.id, 'approved', decision); setDecision(''); }}>Approve and schedule</button>
                  </div>
                </>
              ) : (
                <p className="soc-approve__lede">Waiting on Yash or Khush. They see it in their Approvals queue and in #marketing; add a comment below if there is context they need.</p>
              )}
            </Panel>
          )}
          {post.approval && post.status !== 'review' && (
            <Panel tone={post.approval.decision === 'approved' ? 'green' : 'coral'} className="soc-approve">
              <div className="spread">
                <strong>{post.approval.decision === 'approved' ? 'Approved' : 'Declined'} by {post.approval.by}</strong>
                <span className="muted" style={{ fontSize: '0.7rem' }}>{fmtWhen(post.approval.at)}</span>
              </div>
              {post.approval.note && <p className="soc-approve__note">“{post.approval.note}”</p>}
              {post.status === 'declined' && <div className="hstack" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn--light btn--sm" onClick={() => onStatus(post.id, 'draft')}>Revise as draft</button></div>}
            </Panel>
          )}
          {post.status === 'published' && (
            <Panel tone="beige">
              <div className="spread">
                <strong>Published{post.publishedAt ? ` ${fmtWhen(post.publishedAt)}` : ''}</strong>
                {post.permalink && <a href={post.permalink} target="_blank" rel="noreferrer" className="link" style={{ fontSize: '0.76rem' }}>Open live post</a>}
              </div>
              {post.platformPostId && <div className="muted" style={{ fontSize: '0.7rem' }}>Platform id {post.platformPostId}</div>}
            </Panel>
          )}

          {ceo ? (
            <div>
              {post.plan?.trim() && (
                <>
                  <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>The plan</div>
                  <p className="soc-readcap soc-readcap--plan">{post.plan}</p>
                </>
              )}
              <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Caption</div>
              {caption.trim() ? <p className="soc-readcap">{caption}</p> : <div className="muted soc-note">No caption yet.</div>}
              {hashtags.trim() && <p className="soc-readcap soc-readcap--tags">{hashtags}</p>}
            </div>
          ) : (
          <div>
            <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>The plan <span className="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>· how you will make it</span></div>
            <textarea
              className="input soc-textarea soc-textarea--plan"
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
              onBlur={savePlan}
              placeholder="The idea, the angle, the shots, what has to happen first. Saves when you click away."
              rows={3}
            />
            <div className="eyebrow" style={{ margin: '0.8rem 0 0.3rem' }}>Caption</div>
            <textarea
              className="input soc-textarea"
              value={caption}
              onChange={(e) => { setCaption(e.target.value); setHits(null); }}
              onBlur={saveCaption}
              placeholder="Write the caption. Saves when you click away."
              rows={5}
            />
            <div className="hstack" style={{ marginTop: '0.4rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn--light btn--sm" onClick={rewrite} disabled={busy || !caption.trim()}>
                <Icon name="sparkle" size={13} /> {busy ? 'Rewriting…' : `Rewrite in ${post.property.short} tone`}
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={checkWords} disabled={!caption.trim()}>Check banned words</button>
            </div>
            {hits && (
              <div className="soc-banned">
                {hits.length === 0
                  ? <span className="chip chip--green"><Icon name="check" size={10} strokeWidth={3} /> Clean</span>
                  : hits.map((w) => <span key={w} className="chip chip--coral">“{w}”</span>)}
                {hits.length > 0 && <span className="muted" style={{ fontSize: '0.7rem' }}>on the {post.property.short} never-list</span>}
              </div>
            )}
            {note && <div className="muted soc-note">{note}</div>}
            <div className="eyebrow" style={{ margin: '0.8rem 0 0.3rem' }}>Hashtags</div>
            <textarea
              className="input soc-textarea soc-tags"
              value={hashtags}
              onChange={(e) => setHashtags(e.target.value)}
              onBlur={saveHashtags}
              placeholder="#Altitude22 #BethelMaine"
              rows={2}
            />
            <div className="soc-copy">
              <button type="button" className="btn btn--light btn--sm" onClick={() => copyText([caption.trim(), hashtags.trim()].filter(Boolean).join('\n\n'))} disabled={!caption.trim() && !hashtags.trim()}><Icon name="copy" size={12} /> {copied ? 'Copied' : 'Copy caption + hashtags'}</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => copyText(caption.trim())} disabled={!caption.trim()}>Caption only</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => copyText(hashtags.trim())} disabled={!hashtags.trim()}>Hashtags only</button>
            </div>
          </div>
          )}

          <dl className="facts">
            <dt>Publishing path</dt>
            <dd>{autoPost ? <span className="chip chip--green">Auto-posts at the scheduled time</span> : <>{p.publish}{apiOnline ? ' · post by hand, then mark it published' : ''}</>}</dd>
            <dt>Campaign</dt><dd>{post.campaign ?? <span className="muted">none</span>}</dd>
            <dt>Pillar</dt><dd>{pillarOf(post) && PILLAR[pillarOf(post)] ? <><span className={`dot dot--${PILLAR[pillarOf(post)].tone}`} /> {PILLAR[pillarOf(post)].label} <span className="muted">· {PILLAR[pillarOf(post)].job}</span></> : <span className="muted">not set</span>}</dd>
            <dt>Owner</dt><dd>{post.owner}</dd>
            <dt>Media</dt><dd>{post.media?.length ? `${post.media.length} frame${post.media.length === 1 ? '' : 's'} attached${post.format === 'story' && post.media.length > 1 ? ` · goes up as ${post.media.length} stories, in this order` : ''}` : `${post.assets} asset${post.assets === 1 ? '' : 's'} planned`}</dd>
            <dt>Source</dt><dd>{post.ugc ? 'UGC, permission required' : 'Own content'}</dd>
          </dl>

          <PostBrief brief={post.brief} />

          {/* ---------- Files (Drive, Canva…) ---------- */}
          <div>
            <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Files</div>
            {post.links?.length > 0 && (
              <ul className="soc-links">
                {post.links.map((l) => (
                  <li key={l.url} className="soc-link">
                    <a href={l.url} target="_blank" rel="noreferrer" className="soc-link__main" title={l.url}>
                      <Icon name="link" size={13} />
                      <span className="soc-link__title">{l.title}</span>
                      <span className="soc-link__kind">{l.kind}</span>
                    </a>
                    {!ceo && <button type="button" className="soc-link__x" aria-label="Remove link" onClick={() => onUnlink(post.id, l.url)}><Icon name="x" size={11} strokeWidth={2.6} /></button>}
                  </li>
                ))}
              </ul>
            )}
            {!post.links?.length && ceo && <div className="muted soc-note">No files attached.</div>}
            {!ceo && <div className="soc-linkform">
              <input className="input" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="Paste a Drive, Canva or Dropbox link" aria-label="File link" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitLink(); } }} />
              <input className="input" value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} placeholder="Label (optional)" aria-label="Link label" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitLink(); } }} />
              <button type="button" className="btn btn--light btn--sm" onClick={submitLink} disabled={!/^https?:\/\//i.test(linkUrl.trim())}>Add</button>
            </div>}
          </div>

          {ceo ? (
            <div>
              <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Media</div>
              {post.media?.length
                ? <div className="soc-readmedia">{post.media.map((m) => (m.preview || m.url) ? <img key={m.id} src={m.preview || m.url} alt="" /> : null)}</div>
                : <div className="muted soc-note">No frames attached yet.</div>}
              <Link to={`/pms/review/${encodeURIComponent(post.id)}`} className="link" style={{ fontSize: '0.76rem' }}>See the mockups as they will look on {p.label}</Link>
              <PostDownloads post={post} />
            </div>
          ) : (
          <div>
            <div className="spread" style={{ marginBottom: '0.3rem' }}>
              <span className="eyebrow">Media</span>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPickOpen((v) => !v)}>{pickOpen ? 'Done' : 'Pick from library'}</button>
            </div>
            <UploadBox items={post.media ?? []} onChange={(fn) => onPatch({ media: typeof fn === 'function' ? fn(post.media ?? []) : fn })} folder={homeId(post) ?? 'brand'} compact />
            {pickOpen && <MediaPicker post={post} onPatch={onPatch} />}
            {!pickOpen && !post.media?.length && <div className="muted soc-note">No frames attached yet. Drop them above, pick from the library, or paste a Drive link.</div>}
            {post.format === 'story' && post.media?.length > 0 && <div className="muted soc-note">A story sequence: each frame is published as its own story, in this order, so viewers tap through them like a slideshow. Drag the tiles to reorder. Up to 10 frames.</div>}
            <PostDownloads post={post} />
          </div>

          )}

          <div>
            <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>{ceo ? "Sean's brand check" : 'Brand check before scheduling'}</div>
            <Panel tone="beige" style={{ padding: '0.3rem 0.9rem' }}>
              {CHECKLIST_BRAND.filter((c) => c.id !== 'ugc' || post.ugc).map((c) => (
                <button type="button" key={c.id} className={`check ${checks[c.id] ? 'is-on' : ''}`} disabled={ceo} onClick={() => { if (!ceo) onPatch({ checks: { ...checks, [c.id]: !checks[c.id] } }); }}>
                  <span className="check__box">{checks[c.id] && <Icon name="check" size={11} strokeWidth={3} />}</span>
                  <span className="check__label">{c.label}</span>
                </button>
              ))}
            </Panel>
          </div>

          {/* ---------- Comments ---------- */}
          <div>
            <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Comments</div>
            {post.comments?.length > 0 ? (
              <ul className="soc-comments">
                {post.comments.map((c) => (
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
            ) : <div className="muted soc-note">No comments yet.</div>}
            <div className="soc-linkform soc-linkform--comment">
              <textarea className="input soc-textarea" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={ceo ? 'Leave a note for Sean' : 'Add context for Yash and Khush'} aria-label="Comment" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitComment(); } }} />
              <button type="button" className="btn btn--light btn--sm" onClick={submitComment} disabled={!comment.trim()}>Comment</button>
            </div>
          </div>

          {!ceo && <div>
            <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Status</div>
            <div className="hstack" style={{ flexWrap: 'wrap' }}>
              {STATUSES.map((s) => {
                const locked = !canSet(s.id);
                return (
                  <button type="button" key={s.id} className={`chip chip--lg ${post.status === s.id ? 'chip--ink' : 'chip--white'}`} onClick={() => onStatus(post.id, s.id)} disabled={locked} title={locked ? 'Yash or Khush set this through Approve / Decline' : undefined}>
                    {s.label}
                  </button>
                );
              })}
            </div>
            <div className="muted soc-note">Scheduled and Declined come from Yash or Khush. Send for review when it is ready; once it is live, mark it Published.</div>
          </div>}
        </div>

        {dupOpen && (
          <div className="soc-dup">
            <span className="muted" style={{ fontSize: '0.72rem' }}>Copy as a draft to</span>
            {PLATFORMS.filter((pl) => pl.id !== post.platform).map((pl) => (
              <button type="button" key={pl.id} className="soc-plat__btn" onClick={() => { setDupOpen(false); onDuplicate(post.id, pl.id); }}>
                <PlatformMark id={pl.id} size={18} /> {pl.label}
              </button>
            ))}
          </div>
        )}

        {marking && (
          <div className="soc-dup soc-mark">
            <span className="muted" style={{ fontSize: '0.72rem' }}>Paste the live link (optional) and confirm it went out.</span>
            <input className="input" value={permalink} onChange={(e) => setPermalink(e.target.value)} placeholder="https://www.instagram.com/p/…" aria-label="Live post link" autoFocus />
            <div className="hstack" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn--light btn--sm" onClick={() => setMarking(false)}>Cancel</button>
              <button type="button" className="btn btn--sm" onClick={() => { setMarking(false); onPublished(post.id, permalink); }}>Mark as published</button>
            </div>
          </div>
        )}

        <div className="drawer__foot soc-foot">
          {!ceo && <button type="button" className={`btn btn--ghost btn--sm soc-delete ${confirm ? 'is-armed' : ''}`} onClick={() => (confirm ? onDelete(post.id) : setConfirm(true))}>
            {confirm ? 'Click again to delete' : 'Delete'}
          </button>}
          {!ceo && <button type="button" className="btn btn--light btn--sm" onClick={() => setDupOpen((v) => !v)}><Icon name="copy" size={13} /> Duplicate</button>}
          {ceo
            ? <Link to={`/pms/review/${encodeURIComponent(post.id)}`} className="btn btn--light btn--sm" title="Mockups and the comment thread, nothing else"><Icon name="image" size={13} /> Mockups & comment</Link>
            : <button type="button" className="btn btn--light btn--sm" onClick={() => onEdit(post)} title="Full view: edit, mockups per platform, comments"><Icon name="edit" size={13} /> Edit & preview</button>}
          {!ceo && post.status !== 'published' && <button type="button" className="btn btn--light btn--sm" onClick={copyShareLink} title="A link to this post's review page that opens without signing in; a draft is sent for review as it is copied"><Icon name="link" size={13} /> {linkCopied ? 'Link copied' : 'Copy link for Yash'}</button>}
          {!ceo && (post.status === 'idea' || post.status === 'draft' || post.status === 'declined') && <button type="button" className="btn" onClick={() => onReview(post.id)}>Send for review</button>}
          {post.status === 'review' && !ceo && <span className="chip chip--pink">Waiting for approval</span>}
          {post.status === 'review' && ceo && <button type="button" className="btn btn--light btn--sm" onClick={() => onDecide(post.id, 'declined', decision)}>Decline</button>}
          {post.status === 'review' && ceo && <button type="button" className="btn" onClick={() => onDecide(post.id, 'approved', decision)}>Approve</button>}
          {!ceo && (post.status === 'scheduled' || post.status === 'failed') && autoPost && (
            <button type="button" className="btn" disabled={publishing} onClick={publishNowClick}><Icon name="send" size={13} /> {publishing ? 'Publishing…' : 'Publish now'}</button>
          )}
          {!ceo && (post.status === 'scheduled' || post.status === 'failed' || post.status === 'publishing') && !autoPost && (
            <button type="button" className="btn" onClick={() => setMarking((v) => !v)}><Icon name="check" size={13} strokeWidth={2.6} /> Mark as published</button>
          )}
          {!ceo && post.status === 'failed' && autoPost && <button type="button" className="btn btn--light btn--sm" onClick={() => onStatus(post.id, 'scheduled')}>Retry</button>}
        </div>
      </aside>
    </>
  );
}

/* ---------- Editor (new post, or edit an existing one) ---------- */

/* ---------- Page ---------- */

function SocialCalendar() {
  const { user } = useAuth();
  const me = memberFor(user);
  const ceo = isCeo(user);
  const pub = usePublishStatus();
  const posts = useSocialPosts();
  const sync = useSocialSync();
  const [params] = useSearchParams();
  const [view, setView] = useState(() => {
    if (['daily', 'weekly', 'monthly'].includes(params.get('view'))) return params.get('view');
    // A seven-column week does not fit a phone: open on the day list there.
    return typeof window !== 'undefined' && window.matchMedia?.('(max-width: 700px)').matches ? 'daily' : 'weekly';
  });
  const openDates = useOpenDates(120);
  const gapList = Object.entries(openDates.byHome).flatMap(([id, g]) => g.gaps.map((gap) => ({ ...gap, home: id }))).filter((g) => g.nights >= 2).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 5);
  const [enabled, setEnabled] = useState(() => Object.fromEntries(PLATFORMS.map((p) => [p.id, true])));
  const [home, setHomeState] = useState(() => {
    const fromUrl = params.get('home');
    if (fromUrl && (fromUrl === 'all' || PROPS[fromUrl])) return fromUrl;
    try { const saved = localStorage.getItem('nirvana:soc-home'); if (saved && (saved === 'all' || PROPS[saved])) return saved; } catch { /* private mode */ }
    return 'all';
  });
  const setHome = (id) => { setHomeState(id); try { localStorage.setItem('nirvana:soc-home', id); } catch { /* private mode */ } };
  /** The posts of the chosen home; everything on the page below reads from this. */
  const scoped = useMemo(() => (home === 'all' ? posts : posts.filter((p) => p.property.id === home)), [posts, home]);
  /**
   * With one home chosen the grids run on that home's clock (A22: Bethel,
   * Eastern), so 8 AM on the grid is 8 AM in Bethel, whatever the browser's
   * zone. Each shown post carries its real instant in `real`; anything the
   * grids hand back (a click, a drop) is converted back with fromWallClock.
   */
  // The grid never runs on the team's own (Philippine) clock: that is how posting
  // times get confused. "All homes" uses Altitude 22's clock (Bethel, Maine); a
  // single home uses its own.
  const viewHome = home === 'all' ? 'a22' : home;
  const viewZone = zoneOf(viewHome);
  const nowReal = useNow();
  const now = wallClock(nowReal, viewZone);
  // "Today" is the home's date, not the Philippine one: at 2 AM Tuesday in Manila it is still Monday in Bethel.
  const [anchor, setAnchor] = useState(() => (/^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? new Date(`${params.get('date')}T12:00:00`) : wallClock(new Date(), viewZone)));
  const avail = openDates.status === 'live' && Object.keys(openDates.byHome).length
    ? { byHome: openDates.byHome, today: dateStr(now), horizon: Object.values(openDates.byHome)[0].horizon }
    : null;
  const toView = (p) => ({ ...p, start: wallClock(p.start, viewZone), real: p.start });
  const fromView = (wall) => fromWallClock(wall, viewZone);
  const scopedView = useMemo(() => scoped.map(toView), [scoped, viewZone]); // eslint-disable-line react-hooks/exhaustive-deps
  const campaignFilter = params.get('campaign') || null;
  const campaignNames = useCampaigns().map((c) => c.name);
  const [openId, setOpenId] = useState(null);
  const wantedPost = params.get('post');
  useEffect(() => {
    if (!wantedPost) return;
    const p = posts.find((x) => x.id === wantedPost);
    if (p) { setOpenId(p.id); setAnchor(p.start); }
  }, [wantedPost, posts]);
  const [editor, setEditor] = useState(null); // a draft (new) or an existing post (edit)
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const notify = (text, undo) => setToast({ text, undo, key: Date.now() });

  const visible = useMemo(
    () => scopedView.filter((p) => enabled[p.platform] && (!campaignFilter || p.campaign === campaignFilter)),
    [scopedView, enabled, campaignFilter]
  );

  const days = weekDays(anchor);
  const weekPosts = scopedView.filter((p) => p.start >= days[0] && p.start < addDays(days[6], 1));
  const perPlatform = PLATFORMS.map((pl) => {
    const n = weekPosts.filter((p) => p.platform === pl.id && p.status !== 'idea').length;
    return { ...pl, n, target: CADENCE[pl.id], gap: Math.max(0, CADENCE[pl.id] - n) };
  });
  const gaps = perPlatform.reduce((s, p) => s + p.gap, 0);
  const owners = useMemo(() => [...new Set([user?.name, 'Sean', 'Kim', ...posts.map((p) => p.owner)].filter(Boolean))], [posts, user]);

  const move = (dir) => {
    if (view === 'daily') setAnchor((a) => addDays(a, dir));
    else if (view === 'weekly') setAnchor((a) => addDays(a, 7 * dir));
    else setAnchor((a) => new Date(a.getFullYear(), a.getMonth() + dir, 1));
  };

  const rangeLabel =
    view === 'monthly'
      ? anchor.toLocaleDateString([], { month: 'long', year: 'numeric' })
      : view === 'daily'
        ? anchor.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })
        : `${fmtDate(days[0])} – ${fmtDate(days[6])}, ${days[6].getFullYear()}`;

  const openPost = posts.find((p) => p.id === openId);

  /* --- actions, all persisted through the store --- */
  const create = (wall) => setEditor({ start: fromView(wall), owner: user?.name ?? 'Sean', property: home === 'all' ? 'a22' : home, platform: 'instagram', status: 'draft' });
  const siblingsOf = (post) => (post?.groupId ? posts.filter((p) => p.groupId === post.groupId && p.id !== post.id) : []);
  const save = ({ platforms = [], formats = {}, ...fields }) => {
    if (editor.id) {
      const before = snapshot();
      const current = posts.find((p) => p.id === editor.id) ?? editor;
      const siblings = siblingsOf(current);
      const have = new Map(siblings.map((p) => [p.platform, p]));
      // This post keeps its platform if it is still ticked; otherwise it moves to a ticked platform nobody covers yet.
      const platform = platforms.includes(current.platform) ? current.platform : platforms.find((id) => !have.has(id)) ?? platforms[0] ?? current.platform;
      const added = platforms.filter((id) => id !== platform && !have.has(id));
      const dropped = siblings.filter((p) => !platforms.includes(p.platform));
      const groupId = current.groupId ?? (added.length ? `g-${Date.now().toString(36)}` : undefined);
      updatePost(editor.id, { ...fields, platform, format: formats[platform] ?? current.format, groupId });
      // A grouped post is one post on several platforms: the caption, media, title and timing are shared, so
      // every sibling takes the edit. Status stays in step only for siblings that were in step already.
      siblings.filter((p) => platforms.includes(p.platform)).forEach((p) => updatePost(p.id, {
        ...fields,
        status: p.status === current.status ? fields.status : p.status,
        format: formats[p.platform] ?? p.format,
        groupId,
      }));
      added.forEach((id) => addPost({ ...fields, platform: id, format: formats[id], groupId }));
      dropped.forEach((p) => removePost(p.id));
      const bits = [
        added.length ? `added ${added.map((id) => PLATFORM[id].label).join(', ')}` : '',
        dropped.length ? `removed ${dropped.map((p) => PLATFORM[p.platform].label).join(', ')}` : '',
      ].filter(Boolean);
      const kept = siblings.length - dropped.length;
      notify(bits.length ? `Post updated · ${bits.join(' · ')}.` : kept ? `Post updated on ${kept + 1} platforms.` : 'Post updated.', bits.length ? () => restore(before) : undefined);
    } else {
      const groupId = platforms.length > 1 ? `g-${Date.now().toString(36)}` : undefined;
      const made = platforms.map((platform) => addPost({ ...fields, platform, format: formats[platform], groupId }));
      if (made.length) {
        setAnchor(made[0].start);
        notify(made.length > 1
          ? `Added “${made[0].title}” to ${made.map((p) => PLATFORM[p.platform].label).join(', ')} for ${fmtPostWhen(made[0])}.`
          : `Added “${made[0].title}” for ${fmtPostWhen(made[0])}.`);
      }
    }
    setEditor(null);
  };
  const moveTo = (id, wall) => {
    const post = posts.find((p) => p.id === id);
    const start = fromView(wall);
    if (!post || post.start.getTime() === start.getTime()) return;
    const before = snapshot();
    movePost(id, start);
    notify(`Moved “${post.title}” to ${fmtPostWhen(post, start)}.`, () => restore(before));
  };
  const moveDay = (id, day) => {
    const post = posts.find((p) => p.id === id);
    if (post) { const base = wallClock(post.start, viewZone); moveTo(id, at(day, base.getHours(), base.getMinutes())); }
  };
  const remove = (id) => {
    const post = posts.find((p) => p.id === id);
    const before = snapshot();
    removePost(id);
    setOpenId(null);
    notify(`Deleted “${post?.title ?? 'post'}”.`, () => restore(before));
  };
  const duplicate = (id, platform) => {
    const p = duplicatePost(id, platform);
    if (p) {
      setOpenId(p.id);
      notify(`Draft copied to ${PLATFORM[platform].label}.`);
    }
  };
  const changeStatus = (id, status) => {
    if (status === 'review') return review(id);
    if (status === 'published') return published(id); // stamps the time and tells #marketing
    storeSetStatus(id, status);
    notify(`Marked ${STATUS[status].label.toLowerCase()}.`);
  };
  const review = (id) => {
    sendForReview(id, me);
    notify(ceo ? 'Marked ready for review.' : 'Sent to Yash and Khush for approval. It shows in their queue and in #marketing.');
  };
  const decide = (id, decision, note) => {
    const post = decidePost(id, decision, note, me);
    notify(decision === 'approved' ? `Approved “${post?.title}”. It is scheduled for ${post ? fmtPostWhen(post) : 'its slot'}.` : `Declined “${post?.title}”. Sean sees your note on the post.`);
  };
  const comment = (id, text) => addComment(id, text, me);
  const link = (id, url, title) => { if (!addLink(id, url, title)) notify('That does not look like a link. Paste the full URL starting with https://'); };
  const published = (id, permalink) => {
    markPublished(id, permalink, me);
    notify('Marked as published.');
  };
  const publishPost = async (post) => {
    const before = snapshot();
    updatePost(post.id, { status: 'publishing', error: undefined });
    try {
      const patch = await publishNow(post);
      updatePost(post.id, { ...patch, publishedAt: patch.publishedAt ? new Date(patch.publishedAt) : null });
      if (patch.status === 'published') postSystemPublished(post, patch);
      notify(patch.status === 'published' ? `Published to ${PLATFORM[post.platform].label}.` : `Publish failed: ${patch.error}`);
    } catch (err) {
      restore(before);
      notify(err.offline ? 'The API is not running. Start it with `npm run api`.' : err.message);
      throw err;
    }
  };
  const postSystemPublished = (post, patch) => markPublished(post.id, patch.permalink, me);
  const importSheet = async (file) => {
    if (!file) return;
    const before = snapshot();
    try {
      const propertyId = home === 'all' ? 'a22' : home;
      const { posts, sheet } = await postsFromWorkbook(await file.arrayBuffer(), { propertyId, fileName: file.name });
      if (!posts.length) { notify(`No posts found on sheet "${sheet}". It needs Date, Slot, Format and Hook columns.`); return; }
      const { created, updated } = importPosts(posts);
      const first = posts.map((p) => new Date(p.start)).sort((a, b) => a - b)[0];
      if (first) setAnchor(first);
      notify(`Imported ${created} new post${created === 1 ? '' : 's'}${updated ? `, refreshed ${updated}` : ''} for ${PROPS[propertyId].short} from "${sheet}".`, () => restore(before));
    } catch (err) {
      notify(`Could not read ${file.name}: ${err.message}`);
    }
  };

  return (
    <div className="page page--left-rail soc">
      {/* ---------- Left rail ---------- */}
      <aside className="page__rail">
        <Panel tone="white" title="Platforms" action={<span className="muted" style={{ fontSize: '0.72rem' }}>Show / hide</span>}>
          {perPlatform.map((pl) => (
            <button type="button" key={pl.id} className={`check ${enabled[pl.id] ? 'is-on' : ''}`} onClick={() => setEnabled((e) => ({ ...e, [pl.id]: !e[pl.id] }))}>
              <span className="check__box">{enabled[pl.id] && <Icon name="check" size={11} strokeWidth={3} />}</span>
              <PlatformMark id={pl.id} size={22} />
              <span className="check__label">{pl.label}</span>
              <span className={`chip ${pl.gap ? 'chip--yellow' : 'chip--green'}`}>{pl.n}/{pl.target}</span>
            </button>
          ))}
          <div className="muted" style={{ fontSize: '0.68rem', marginTop: '0.5rem' }}>Count is this week&apos;s planned posts against the cadence target in Settings.</div>
        </Panel>

        {sync.mode === 'firebase' && sync.status !== 'live' && (
          <div className="muted" style={{ fontSize: '0.7rem', padding: '0 0.25rem' }}>
            <span className={`dot ${sync.status === 'error' ? 'dot--coral' : 'dot--yellow'}`} /> {sync.status === 'connecting' ? 'Connecting to Firebase…' : `Saved on this device only${sync.pending ? `, ${sync.pending} waiting to sync` : ''}.`}
          </div>
        )}

        <Panel tone="white" title="Open dates" sub={avail ? 'From Hospitable. Push these on socials.' : 'Needs the API running for Hospitable'}>
          {avail && gapList.length === 0 && <div className="muted" style={{ fontSize: '0.74rem' }}>Every night in the next 120 days has guests.</div>}
          {gapList.map((g) => (
            <button type="button" key={`${g.home}-${g.start}`} className="soc-wait" onClick={() => { setAnchor(new Date(`${g.start}T12:00:00`)); setView('monthly'); }}>
              <span className={`chip chip--${g.home === 'a22' ? 'yellow' : g.home === 'samaya' ? 'pink' : 'blue'}`}>{PROPS[g.home]?.short ?? g.home}</span>
              <span className="soc-wait__main">
                <span className="soc-wait__title">{new Date(`${g.start}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' })} – {new Date(`${g.end}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
                <span className="muted">{g.nights} nights open{g.weekend ? ' · weekend' : ''}</span>
              </span>
              {g.soon && <span className="chip chip--coral">Soon</span>}
            </button>
          ))}
          {avail && <div className="muted" style={{ fontSize: '0.66rem', marginTop: '0.5rem' }}><span className="soc-avail__led soc-avail__led--open" /> open night · <span className="soc-avail__led soc-avail__led--booked" /> guests in, on the week and month views</div>}
        </Panel>

        <Panel tone="yellow" shape="star">
          <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Social inbox</div>
          <div className="stat__value" style={{ margin: '0.2rem 0' }}>5 open</div>
          <div className="panel__sub">2 are past the 24h SLA. <Link to="/pms/social-inbox" className="link">Open inbox</Link></div>
        </Panel>
      </aside>

      {/* ---------- Main ---------- */}
      <div className="page__main">
        {sync.mode === 'firebase' && sync.status === 'error' && (
          <div className="soc-sync-alert" role="alert">
            <span className="dot dot--coral" />
            <div>
              <strong>Not saving to the shared calendar.</strong>{' '}
              {sync.pending
                ? `${sync.pending} change${sync.pending === 1 ? '' : 's'} made here ${sync.pending === 1 ? 'is' : 'are'} waiting on this device and will go up once Firestore accepts them.`
                : 'Anything you add now stays on this device until Firestore accepts it.'}{' '}
              <span className="muted">{sync.note}</span>
            </div>
          </div>
        )}
        <div className="page-head">
          <div>
            <h1 className="page-head__title">Content calendar</h1>
            <p className="page-head__lede">{ceo ? 'What Sean has planned across Instagram, Facebook, TikTok, Pinterest and Threads. Open a post to approve or decline it, or leave him a note; the rest is his.' : 'Plan, review and publish across Instagram, Facebook, TikTok, Pinterest and Threads. Every post passes the brand check before it can be scheduled.'}</p>
          </div>
          <div className="page-head__tools soc-headstats">
            <div className="soc-headstat">
              <span className="soc-headstat__label">Posts this week</span>
              <span className="soc-headstat__value">{weekPosts.filter((p) => p.status !== 'idea').length} <small>planned</small></span>
            </div>
            <span className="soc-headstat__sep" />
            <div className="soc-headstat">
              <span className="soc-headstat__label">Cadence gaps</span>
              <span className="soc-headstat__value">{gaps} <small>to fill</small></span>
            </div>
            {!ceo && <button type="button" className="btn" onClick={() => create(at(anchor, 10, 0))}><Icon name="plus" size={14} strokeWidth={2.4} /> Add post</button>}
          </div>
        </div>

        <div className="soc-homes" role="tablist" aria-label="Which home's calendar">
          {[{ id: 'all', name: 'All homes', short: 'All' }, ...Object.values(PROPS)].map((h) => {
            const n = (h.id === 'all' ? posts : posts.filter((p) => p.property.id === h.id)).filter((p) => p.start >= days[0] && p.start < addDays(days[6], 1) && p.status !== 'idea').length;
            const w = (h.id === 'all' ? posts : posts.filter((p) => p.property.id === h.id)).filter((p) => p.status === 'review').length;
            return (
              <button type="button" key={h.id} role="tab" aria-selected={home === h.id} className={`soc-home soc-home--${h.id} ${home === h.id ? 'is-active' : ''}`} onClick={() => setHome(h.id)}>
                <span className="soc-home__name">{h.name}</span>
                <span className="soc-home__meta">{n} this week{w ? ` · ${w} to approve` : ''}</span>
              </button>
            );
          })}
        </div>

        <div className="soc-toolbar">
          <div className="hstack">
            <h2 className="soc-toolbar__range">{home !== 'all' && <span className={`soc-toolbar__home soc-toolbar__home--${home}`}>{PROPS[home].short}</span>}{rangeLabel}</h2>
            {campaignFilter && <Link to={`/pms/social?home=${home}&view=${view}`} className="chip chip--yellow" title="Showing one campaign. Click to show everything."><Icon name="flag" size={10} /> {campaignFilter} <Icon name="x" size={10} /></Link>}
            <span className="muted soc-toolbar__hint">
              {view === 'weekly' && (ceo ? 'Click a card to open it.' : 'Click an empty slot to add a post, drag a card to move it.')}
              {view === 'monthly' && (ceo ? 'Click a day to open it.' : 'Drag a pill to another day, click a day to open it.')}
              {view === 'daily' && 'Click a card to open it.'}
            </span>
            <span className={`soc-clock soc-clock--${viewHome}`} title={`The grid, the day list and the month all run on ${placeOf(viewHome)} time (${zoneLabel(viewZone)}), never on the Philippine clock. Each post also shows its PH equivalent.${home === 'all' ? ' Pick Samaya to see its day on Sedona time.' : ''}`}>
              <Icon name="clock" size={12} />
              <strong>{placeOf(viewHome)} now</strong> {fmtDateIn(nowReal, viewZone, { weekday: 'short' })} {fmtTimePair(nowReal, viewZone)}
              {home === 'all' && <span className="muted"> · Sedona {fmtTimeIn(nowReal, zoneOf('samaya'))}</span>}
            </span>
          </div>
          <div className="hstack">
            <div className="seg seg--white">
              {['daily', 'weekly', 'monthly'].map((v) => (
                <button type="button" key={v} className={`seg__btn ${view === v ? 'is-active' : ''}`} onClick={() => setView(v)}>{v[0].toUpperCase() + v.slice(1)}</button>
              ))}
            </div>
            {!ceo && <label className="btn btn--light btn--sm" title="Load a month from the planning spreadsheet (.xlsx). Importing the same month again refreshes the briefs and keeps your edits.">
              <Icon name="file" size={13} /> Import sheet
              <input type="file" accept=".xlsx,.xlsm,.xls" hidden onChange={(e) => { importSheet(e.target.files?.[0]); e.target.value = ''; }} />
            </label>}
            {!ceo && <a className="btn btn--light btn--sm" href="/templates/content-calendar-template.xlsx" download="content-calendar-template.xlsx" title="A blank month in the right shape: the columns the import reads, one example row per slot, and a How to sheet."><Icon name="download" size={13} /> Template</a>}
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAnchor(now)} style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}>Today</button>
            <button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Previous" onClick={() => move(-1)}><Icon name="chevronLeft" size={14} strokeWidth={2.4} /></button>
            <button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Next" onClick={() => move(1)}><Icon name="chevronRight" size={14} strokeWidth={2.4} /></button>
          </div>
        </div>

        {view === 'weekly' && <WeekGrid anchor={anchor} posts={visible} onOpen={(p) => setOpenId(p.id)} onCreate={ceo ? null : create} onMove={ceo ? null : moveTo} avail={avail} now={now} tzLabel={`${placeOf(viewHome)} ${zoneLabel(viewZone)}`} />}
        {view === 'daily' && <DayList anchor={anchor} posts={visible} onOpen={(p) => setOpenId(p.id)} onCreate={ceo ? null : create} />}
        {view === 'monthly' && <MonthGrid anchor={anchor} posts={visible} onPick={(d) => { setAnchor(d); setView('daily'); }} onMoveDay={ceo ? null : moveDay} avail={avail} now={now} />}

        <div className="soc-legend">
          {PLATFORMS.map((pl) => (
            <span key={pl.id} className="soc-legend__item"><PlatformMark id={pl.id} size={18} /> {pl.label} <span className="muted">· {pl.publish}</span></span>
          ))}
        </div>
      </div>

      {openPost && !editor && (
        <PostDrawer
          key={openPost.id}
          post={openPost}
          me={me}
          ceo={ceo}
          publishers={pub.online ? pub.publishers : null}
          apiOnline={pub.online}
          onClose={() => setOpenId(null)}
          onStatus={changeStatus}
          onEdit={(p) => setEditor(p)}
          onDelete={remove}
          onDuplicate={duplicate}
          onPatch={(patch) => updatePost(openPost.id, patch)}
          onReview={review}
          onDecide={decide}
          onComment={comment}
          onUncomment={removeComment}
          onLink={link}
          onUnlink={removeLink}
          onPublished={published}
          onPublishNow={publishPost}
        />
      )}
      {editor && (
        <PostEditor
          key={editor.id ?? 'new'}
          draft={editor}
          post={editor.id ? posts.find((p) => p.id === editor.id) ?? null : null}
          siblings={editor.id ? siblingsOf(posts.find((p) => p.id === editor.id) ?? editor) : []}
          me={me}
          ceo={ceo}
          campaigns={[...new Set([...campaignsOf(posts), ...campaignNames])].sort()}
          owners={owners}
          onSave={save}
          onClose={() => setEditor(null)}
          onComment={comment}
          onUncomment={removeComment}
          onDecide={decide}
          onReview={review}
        />
      )}

      {toast && (
        <div className="soc-toast" role="status" key={toast.key}>
          <span>{toast.text}</span>
          {toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}

export default SocialCalendar;
