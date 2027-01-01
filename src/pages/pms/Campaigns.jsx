/**
 * Campaigns: one card per marketing push (Ski season, Christmas, New Year…)
 * with its goal, dates, KPIs and the posts already on the calendar. Click a
 * card to open the full record in a drawer; "New campaign" opens the same
 * drawer empty. Below the cards sits the idea dump that feeds the calendar.
 *
 * Content pillars are chosen on each post (post editor on the calendar), so
 * this page only reports the mix per campaign.
 *
 * A campaign can carry Claude artifact links (and any other page). They show
 * on the card, in the drawer and on the CEO dashboard, so Yash follows the
 * live artifact rather than a copy. The CEOs open this page read only;
 * `?open=<campaign id>` opens a campaign's drawer straight away.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import { isCeo } from '../../data/roles';
import { PROPS, STATUSES, STATUS, FORMATS } from '../../data/social';
import { useSocialPosts } from '../../data/socialStore';
import {
  useCampaigns, useCampaignSync, addCampaign, updateCampaign, removeCampaign, addKpi, updateKpi, removeKpi, addKeyDate, removeKeyDate, addUpdate, updateUpdate, removeUpdate, todayStr,
  addCampaignLink, updateCampaignLink, removeCampaignLink, makeLink, linkTitle, LINK_KIND_LABEL,
  campaignPhase, campaignProgress, daysUntil, CAMPAIGN_STATUSES, CAMPAIGN_STATUS, CAMPAIGN_TONES, KPI_PRESETS,
} from '../../data/campaignStore';
import { useIdeas, addIdea, toggleIdea, removeIdea, ideaToTask, ideaToPost } from '../../data/ideaStore';
import { generateIdeas } from '../../services/ideas';
import { useClaudeState } from '../../data/claudeStore';
import { pillarsFor, pillarOf, PILLAR, HOOK_TYPES } from '../../data/pillars';
import { kindOf } from '../../data/brandLinkStore';
import { SLOT_TIME } from '../../data/calendarImport.js';
import { zonedDate, zoneOf, zoneLabel, fmtPostWhen, dateStrIn } from '../../utils/zones';
import './Campaigns.css';

const HOMES = ['a22', 'samaya', 'brand'];
const IDEA_FORMATS = ['reel', 'carousel', 'photo', 'story'];
const SLOTS = [['morning', 'Morning'], ['single', 'Midday'], ['carousel', 'Afternoon'], ['evening', 'Evening']];
const NOTE_TONES = ['yellow', 'pink', 'blue', 'green', 'lilac'];

const fmtDay = (iso, opts = { month: 'short', day: 'numeric' }) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString([], opts) : '');
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const fmtNum = (v, unit = '') => (v === null || v === undefined ? '–' : `${unit === '$' ? '$' : ''}${Number(v).toLocaleString()}${unit && unit !== '$' ? ` ${unit}` : ''}`);
const calendarTo = (c) => `/pms/social?home=${c.property}&campaign=${encodeURIComponent(c.name)}&view=monthly${c.start ? `&date=${c.start}` : ''}`;

/** "Dec 1 – Jan 31 · 23 days left", "starts in 5 days", "ended" */
function whenLine(c) {
  const phase = campaignPhase(c);
  const range = c.start || c.end ? `${c.start ? fmtDay(c.start) : '…'} – ${c.end ? fmtDay(c.end) : 'open'}` : 'No dates yet';
  if (phase === 'live' && c.end) { const n = daysUntil(c.end); return `${range} · ${n === 0 ? 'last day' : `${n} day${n === 1 ? '' : 's'} left`}`; }
  if (phase === 'planning' && c.start) { const n = daysUntil(c.start); return `${range} · starts in ${n} day${n === 1 ? '' : 's'}`; }
  if (phase === 'done' && c.end) return `${range} · ended`;
  return range;
}

/* ---------- Status bar: one segment per post status ---------- */

function StatusBar({ posts }) {
  const total = posts.length;
  if (!total) return <div className="cmp__bar cmp__bar--empty">No posts on the calendar yet</div>;
  const counts = STATUSES.map((s) => ({ ...s, n: posts.filter((p) => p.status === s.id).length })).filter((s) => s.n);
  return (
    <div className="cmp__bar" title={counts.map((s) => `${s.n} ${s.label.toLowerCase()}`).join(' · ')}>
      {counts.map((s) => <span key={s.id} className={`cmp__seg cmp__seg--${s.tone || 'none'}`} style={{ flex: s.n }}><span>{s.n} {s.label}</span></span>)}
    </div>
  );
}

/* ---------- KPI tile ---------- */

function KpiTile({ k }) {
  const target = num(k.target);
  const actual = num(k.actual) ?? 0;
  const pct = target ? Math.min(100, Math.round((actual / target) * 100)) : null;
  return (
    <div className="kpi">
      <span className="kpi__label">{k.label}</span>
      <span className="kpi__value tabular">{fmtNum(actual, k.unit)}{target !== null && <span className="muted"> / {fmtNum(target, k.unit)}</span>}</span>
      {pct !== null && <span className="bar"><span className={`bar__fill ${pct >= 100 ? 'bar__fill--green' : 'bar__fill--yellow'}`} style={{ width: `${pct}%` }} /></span>}
    </div>
  );
}

/** The KPIs every campaign has for free, from the calendar. */
const autoKpis = (posts) => [
  { id: 'auto-planned', label: 'Posts planned', actual: posts.length, target: null, unit: '' },
  { id: 'auto-live', label: 'Published', actual: posts.filter((p) => p.status === 'published').length, target: posts.length || null, unit: '' },
];

/* ---------- Campaign card ---------- */

function CampaignCard({ c, posts, onOpen }) {
  const phase = campaignPhase(c);
  const st = CAMPAIGN_STATUS[phase];
  const progress = campaignProgress(c);
  const kpis = c.kpis.length ? c.kpis.slice(0, 3) : autoKpis(posts);
  return (
    <article className={`cmp cmp--${c.tone}`}>
      <button type="button" className="cmp__hit" onClick={() => onOpen(c.id)} aria-label={`Open ${c.name}`} />
      <div className="cmp__head">
        <h3 className="cmp__title">{c.name}</h3>
        <span className={`chip ${st?.tone ? `chip--${st.tone}` : 'chip--white'}`}>{st?.label ?? phase}</span>
      </div>
      <p className={`cmp__goal ${c.objective ? '' : 'muted'}`}>{c.objective || 'No goal written yet. Open the card to add one.'}</p>
      <div className="cmp__when">
        <Icon name="calendar" size={12} /> {whenLine(c)}
        {progress !== null && <span className="bar cmp__progress"><span className={`bar__fill bar__fill--${c.tone}`} style={{ width: `${Math.round(progress * 100)}%` }} /></span>}
      </div>
      <div className="cmp__kpis">{kpis.map((k) => <KpiTile key={k.id} k={k} />)}</div>
      {c.updates?.[0] && (
        <div className="cmp__latest">
          <span className="tabular cmp__latest__date">{fmtDay(c.updates[0].date)}</span>
          <span className="cmp__latest__text">{c.updates[0].text}</span>
          {c.updates.length > 1 && <span className="muted">+{c.updates.length - 1}</span>}
        </div>
      )}
      {c.links?.length > 0 && (
        <div className="cmp__links">
          {c.links.map((l) => <LinkChip key={l.id} l={l} />)}
        </div>
      )}
      <StatusBar posts={posts} />
      <div className="cmp__foot">
        <span className="muted">{posts.length} post{posts.length === 1 ? '' : 's'}{c.keyDates.length ? ` · ${c.keyDates.length} key date${c.keyDates.length === 1 ? '' : 's'}` : ''}</span>
        <Link to={calendarTo(c)} className="btn btn--ghost btn--sm"><Icon name="calendar" size={12} /> Calendar</Link>
      </div>
    </article>
  );
}

/* ---------- Links: Claude artifacts and other pages shared with the CEOs ---------- */

const LINK_ICON = { artifact: 'sparkle', pdf: 'file', link: 'link' };
const fmtStamp = (iso) => (iso ? new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '');

/** A small pill on the card: opens the artifact in a new tab without opening the drawer. */
export function LinkChip({ l }) {
  return (
    <a className={`cmp__link cmp__link--${l.kind}`} href={l.url} target="_blank" rel="noreferrer" title={l.note ? `${l.title} · ${l.note}` : `${LINK_KIND_LABEL[l.kind] ?? 'Link'}: ${l.title}`}>
      <Icon name={LINK_ICON[l.kind] ?? 'link'} size={11} />
      <span>{l.title}</span>
      <Icon name="arrowUpRight" size={10} />
    </a>
  );
}

/** One shared link in the drawer. The note is a line for Yash: what to look at. */
function LinkRow({ l, readOnly, onNote, onRemove }) {
  const [note, setNote] = useState(l.note ?? '');
  useEffect(() => setNote(l.note ?? ''), [l.id, l.note]);
  return (
    <li className="clink">
      <span className={`clink__icon clink__icon--${l.kind}`}><Icon name={LINK_ICON[l.kind] ?? 'link'} size={14} /></span>
      <div className="clink__main">
        <a className="clink__title" href={l.url} target="_blank" rel="noreferrer">{l.title}</a>
        <span className="clink__meta muted">{LINK_KIND_LABEL[l.kind] ?? 'Link'}{l.at ? ` · ${fmtStamp(l.at)}` : ''}{l.by ? ` · ${l.by}` : ''}</span>
        {readOnly
          ? (l.note && <span className="clink__note-ro">{l.note}</span>)
          : <input className="input clink__note" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note !== (l.note ?? '')) onNote(note); }} placeholder="One line for Yash: what this shows, what changed" aria-label={`Note on ${l.title}`} />}
      </div>
      <div className="hstack clink__tools">
        <a className="btn btn--sm" href={l.url} target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={12} /> Open</a>
        {!readOnly && <button type="button" className="btn btn--ghost btn--sm" onClick={onRemove} aria-label={`Remove ${l.title}`}><Icon name="x" size={12} /></button>}
      </div>
    </li>
  );
}

/** The drawer section: paste a Claude artifact link (or any page), it shows for Yash. */
function LinksSection({ links, readOnly, onAdd, onNote, onRemove }) {
  const [form, setForm] = useState({ url: '', title: '', note: '' });
  const url = form.url.trim();
  const valid = /^https?:\/\//i.test(url);
  const kind = valid ? kindOf(url) : null;
  const dup = valid && links.some((l) => l.url === url);
  const submit = (e) => {
    e.preventDefault();
    if (!valid) return;
    if (onAdd(form)) setForm({ url: '', title: '', note: '' });
  };
  return (
    <section>
      <div className="spread" style={{ marginBottom: '0.4rem' }}>
        <span className="eyebrow">Claude artifacts &amp; links <span className="muted" style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>· shared with Yash and Khush</span></span>
        <span className="muted" style={{ fontSize: '0.68rem' }}>{links.length ? `${links.length} link${links.length === 1 ? '' : 's'}` : readOnly ? '' : 'The artifact updates in place; link it once'}</span>
      </div>
      {links.length > 0 && <ul className="clinks">{links.map((l) => <LinkRow key={l.id} l={l} readOnly={readOnly} onNote={(n) => onNote(l.id, n)} onRemove={() => onRemove(l.id)} />)}</ul>}
      {links.length === 0 && readOnly && <div className="empty" style={{ padding: '0.5rem 0' }}>Sean has not linked an artifact to this campaign yet.</div>}
      {!readOnly && (
        <form className="clink-form" onSubmit={submit}>
          <input className="input clink-form__url" value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))} placeholder="https://claude.ai/public/artifacts/… or any link" aria-label="Link" autoComplete="off" />
          <input className="input" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder={valid ? linkTitle(url) : 'Title, e.g. Ski season tracker'} aria-label="Title" />
          <input className="input clink-form__note" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="One line for Yash (optional)" aria-label="Note" />
          <span className="hstack" style={{ gap: '0.4rem' }}>
            {kind && <span className={`chip chip--${kind === 'artifact' ? 'lilac' : kind === 'pdf' ? 'coral' : 'blue'}`}>{dup ? 'Already linked' : LINK_KIND_LABEL[kind]}</span>}
            <button type="submit" className="btn btn--sm" disabled={!valid || dup}><Icon name="plus" size={12} strokeWidth={2.6} /> Link</button>
          </span>
        </form>
      )}
    </section>
  );
}

/** One dated line of the progress log. Click the text to edit it in place. */
function UpdateRow({ u, onEdit, onRemove }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(u.text);
  useEffect(() => setText(u.text), [u.text]);
  const today = u.date === todayStr();
  const commit = () => { setEditing(false); if (text.trim() && text.trim() !== u.text) onEdit({ text: text.trim() }); else setText(u.text); };
  return (
    <li className={`cmp__entry ${today ? 'is-today' : ''}`}>
      <span className="cmp__entry__when">
        <span className="tabular cmp__entry__date">{today ? 'Today' : fmtDay(u.date, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
        {u.by && <span className="muted cmp__entry__by">{u.by}</span>}
      </span>
      {editing
        ? <input className="input cmp__entry__edit" value={text} autoFocus onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setText(u.text); setEditing(false); } }} aria-label="Edit update" />
        : <button type="button" className="cmp__entry__text" onClick={() => setEditing(true)} title="Click to edit">{u.text}</button>}
      <button type="button" className="btn btn--ghost btn--sm cmp__x" onClick={onRemove} aria-label="Remove update"><Icon name="x" size={11} /></button>
    </li>
  );
}

/* ---------- Drawer: the whole record, new or existing ---------- */

function KpiRows({ kpis, onAdd, onChange, onRemove }) {
  const [draft, setDraft] = useState({ label: '', target: '', unit: '' });
  const submit = (e) => { e.preventDefault(); if (onAdd(draft)) setDraft({ label: '', target: '', unit: '' }); };
  const unused = KPI_PRESETS.filter((p) => !kpis.some((k) => k.label.toLowerCase() === p.label.toLowerCase()));
  return (
    <div className="kpirows">
      {kpis.length > 0 && (
        <div className="kpirows__grid">
          <span className="eyebrow">KPI</span><span className="eyebrow">Target</span><span className="eyebrow">So far</span><span className="eyebrow">Unit</span><span />
          {kpis.map((k) => (
            <KpiRow key={k.id} k={k} onChange={(patch) => onChange(k.id, patch)} onRemove={() => onRemove(k.id)} />
          ))}
        </div>
      )}
      <form className="kpirows__add" onSubmit={submit}>
        <input className="input" value={draft.label} onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))} placeholder="KPI, e.g. Direct bookings" aria-label="KPI" />
        <input className="input" type="number" min="0" step="any" value={draft.target} onChange={(e) => setDraft((d) => ({ ...d, target: e.target.value }))} placeholder="Target" aria-label="Target" />
        <input className="input" value={draft.unit} onChange={(e) => setDraft((d) => ({ ...d, unit: e.target.value }))} placeholder="Unit" aria-label="Unit" />
        <button type="submit" className="btn btn--light btn--sm" disabled={!draft.label.trim()}><Icon name="plus" size={12} strokeWidth={2.6} /> Add</button>
      </form>
      {unused.length > 0 && (
        <div className="kpirows__presets">
          {unused.map((p) => <button type="button" key={p.label} className="chip chip--ghost" onClick={() => onAdd({ label: p.label, unit: p.unit })}>+ {p.label}</button>)}
        </div>
      )}
    </div>
  );
}

function KpiRow({ k, onChange, onRemove }) {
  const [target, setTarget] = useState(k.target ?? '');
  const [actual, setActual] = useState(k.actual ?? 0);
  useEffect(() => { setTarget(k.target ?? ''); setActual(k.actual ?? 0); }, [k.target, k.actual]);
  return (
    <>
      <span className="kpirows__label">{k.label}</span>
      <input className="input" type="number" min="0" step="any" value={target} onChange={(e) => setTarget(e.target.value)} onBlur={() => onChange({ target: num(target) })} aria-label={`${k.label} target`} />
      <input className="input" type="number" min="0" step="any" value={actual} onChange={(e) => setActual(e.target.value)} onBlur={() => onChange({ actual: num(actual) ?? 0 })} aria-label={`${k.label} so far`} />
      <span className="muted">{k.unit || '–'}</span>
      <button type="button" className="btn btn--ghost btn--sm" onClick={onRemove} aria-label={`Remove ${k.label}`}><Icon name="x" size={11} /></button>
    </>
  );
}

const tmpId = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function CampaignDrawer({ campaign, home, posts, pillars, me, readOnly = false, onClose }) {
  const isNew = !campaign;
  const [draft, setDraft] = useState(() => ({ name: '', objective: '', start: '', end: '', status: 'planning', tone: CAMPAIGN_TONES[0], budget: null, notes: '', kpis: [], keyDates: [], updates: [], links: [] }));
  const c = campaign ?? draft;
  const [kd, setKd] = useState({ label: '', date: '' });
  const [up, setUp] = useState({ text: '', date: todayStr() });
  const phase = isNew ? draft.status : campaignPhase(campaign);
  const st = CAMPAIGN_STATUS[phase];

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);

  // Existing campaigns save as you type; a new one saves on Create.
  const patch = (fields) => (isNew ? setDraft((d) => ({ ...d, ...fields })) : updateCampaign(campaign.id, fields));
  const set = (k) => (e) => patch({ [k]: e.target.value });
  const setDate = (k) => (e) => patch({ [k]: e.target.value || null });
  const kpiAdd = ({ label, target, unit }) => {
    if (!(label ?? '').trim()) return false;
    if (isNew) setDraft((d) => ({ ...d, kpis: [...d.kpis, { id: tmpId('kpi'), label: label.trim(), target: num(target), actual: 0, unit: unit ?? '' }] }));
    else addKpi(campaign.id, { label, target: num(target), unit });
    return true;
  };
  const kpiChange = (kpiId, p) => (isNew ? setDraft((d) => ({ ...d, kpis: d.kpis.map((k) => (k.id === kpiId ? { ...k, ...p } : k)) })) : updateKpi(campaign.id, kpiId, p));
  const kpiRemove = (kpiId) => (isNew ? setDraft((d) => ({ ...d, kpis: d.kpis.filter((k) => k.id !== kpiId) })) : removeKpi(campaign.id, kpiId));
  const keyAdd = (e) => {
    e.preventDefault();
    if (!kd.label.trim() || !kd.date) return;
    if (isNew) setDraft((d) => ({ ...d, keyDates: [...d.keyDates, { id: tmpId('kd'), label: kd.label.trim(), date: kd.date }].sort((a, b) => a.date.localeCompare(b.date)) }));
    else addKeyDate(campaign.id, kd.label, kd.date);
    setKd({ label: '', date: '' });
  };
  const keyRemove = (id) => (isNew ? setDraft((d) => ({ ...d, keyDates: d.keyDates.filter((k) => k.id !== id) })) : removeKeyDate(campaign.id, id));
  const upAdd = (e) => {
    e.preventDefault();
    if (!up.text.trim()) return;
    const entry = { id: tmpId('up'), date: up.date || todayStr(), text: up.text.trim(), by: me?.name ?? null, at: new Date().toISOString() };
    if (isNew) setDraft((d) => ({ ...d, updates: [entry, ...(d.updates ?? [])].sort((a, b) => b.date.localeCompare(a.date)) }));
    else addUpdate(campaign.id, { text: up.text, date: up.date, by: me?.name ?? null });
    setUp({ text: '', date: todayStr() });
  };
  const upEdit = (id, patch) => (isNew ? setDraft((d) => ({ ...d, updates: (d.updates ?? []).map((u) => (u.id === id ? { ...u, ...patch } : u)) })) : updateUpdate(campaign.id, id, patch));
  const upRemove = (id) => (isNew ? setDraft((d) => ({ ...d, updates: (d.updates ?? []).filter((u) => u.id !== id) })) : removeUpdate(campaign.id, id));
  const linkAdd = (form) => {
    const entry = makeLink({ ...form, by: me?.name ?? null });
    if (!entry) return false;
    if (isNew) setDraft((d) => ({ ...d, links: [...d.links.filter((l) => l.url !== entry.url), entry] }));
    else addCampaignLink(campaign.id, { ...form, member: me });
    return true;
  };
  const linkNote = (id, note) => (isNew ? setDraft((d) => ({ ...d, links: d.links.map((l) => (l.id === id ? { ...l, note } : l)) })) : updateCampaignLink(campaign.id, id, { note }));
  const linkRemove = (id) => (isNew ? setDraft((d) => ({ ...d, links: d.links.filter((l) => l.id !== id) })) : removeCampaignLink(campaign.id, id));
  const create = () => {
    const made = addCampaign({ ...draft, property: home, start: draft.start || null, end: draft.end || null, createdBy: me?.id ?? null });
    if (made) onClose(made.id);
  };
  const withPillar = posts.filter(pillarOf);

  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={() => onClose()} />
      <aside className={`drawer cdrawer cdrawer--${c.tone}`} role="dialog" aria-label={isNew ? 'New campaign' : c.name}>
        <div className="drawer__head">
          <div className="cdrawer__headmain">
            <div className="hstack" style={{ gap: '0.4rem', marginBottom: '0.35rem' }}>
              <span className="chip chip--white">{PROPS[home].short}</span>
              <span className={`chip ${st?.tone ? `chip--${st.tone}` : 'chip--white'}`}>{st?.label ?? phase}</span>
              {!isNew && <Link to={calendarTo(campaign)} className="chip chip--ghost"><Icon name="calendar" size={10} /> Open on the calendar</Link>}
            </div>
            <input className="cdrawer__name" value={c.name} onChange={set('name')} placeholder="Campaign name, e.g. New Year" aria-label="Campaign name" autoFocus={isNew} />
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={() => onClose()}><Icon name="x" size={16} /></button>
        </div>

        <fieldset className={`drawer__body cdrawer__body ${readOnly ? 'is-readonly' : ''}`} disabled={readOnly}>
          {readOnly && <p className="cdrawer__ro-note muted"><Icon name="shield" size={12} /> Sean&apos;s campaign record, read only. Open the linked artifacts for the live picture.</p>}
          <label className="field">
            <span className="field__label">Goal <span className="muted">· one sentence, what this push is for</span></span>
            <textarea className="input" rows={2} value={c.objective} onChange={set('objective')} placeholder="Fill Christmas week and the January ski weekends with direct bookings from Boston groups." />
          </label>

          <div className="cdrawer__row">
            <label className="field"><span className="field__label">Starts</span><input className="input" type="date" value={c.start ?? ''} onChange={setDate('start')} /></label>
            <label className="field"><span className="field__label">Ends</span><input className="input" type="date" value={c.end ?? ''} onChange={setDate('end')} /></label>
            <label className="field"><span className="field__label">Status</span>
              <select className="input" value={c.status} onChange={set('status')}>{CAMPAIGN_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
            </label>
            <label className="field"><span className="field__label">Budget <span className="muted">· optional</span></span><input className="input" type="number" min="0" step="any" value={c.budget ?? ''} onChange={(e) => patch({ budget: num(e.target.value) })} placeholder="$" /></label>
          </div>
          {!readOnly && <div className="field">
            <span className="field__label">Colour</span>
            <div className="cmp__tones">{CAMPAIGN_TONES.map((t) => <button type="button" key={t} className={`cmp__tone cmp__tone--${t} ${c.tone === t ? 'is-on' : ''}`} onClick={() => patch({ tone: t })} aria-label={t} />)}</div>
          </div>}

          <LinksSection links={c.links ?? []} readOnly={readOnly} onAdd={linkAdd} onNote={linkNote} onRemove={linkRemove} />

          <section>
            <div className="eyebrow" style={{ marginBottom: '0.4rem' }}>KPIs</div>
            {readOnly
              ? (c.kpis.length ? <div className="cdrawer__auto">{c.kpis.map((k) => <KpiTile key={k.id} k={k} />)}</div> : <div className="muted" style={{ fontSize: '0.78rem' }}>No KPIs set yet.</div>)
              : <KpiRows kpis={c.kpis} onAdd={kpiAdd} onChange={kpiChange} onRemove={kpiRemove} />}
            {!isNew && (
              <div className="cdrawer__auto">
                {autoKpis(posts).map((k) => <KpiTile key={k.id} k={k} />)}
                <div className="kpi">
                  <span className="kpi__label">Pillar mix</span>
                  <span className="cdrawer__mix">
                    {withPillar.length
                      ? pillars.map((pl) => { const n = withPillar.filter((p) => pillarOf(p) === pl.id).length; return n ? <span key={pl.id} className="chip chip--white"><span className={`dot dot--${pl.tone}`} /> {pl.label} {n}</span> : null; })
                      : <span className="muted">Pick pillars on the posts</span>}
                  </span>
                </div>
              </div>
            )}
          </section>

          <section>
            <div className="spread" style={{ marginBottom: '0.4rem' }}>
              <span className="eyebrow">Progress &amp; updates</span>
              <span className="muted" style={{ fontSize: '0.68rem' }}>{(c.updates ?? []).length ? `${c.updates.length} entr${c.updates.length === 1 ? 'y' : 'ies'} · newest first` : 'What got done, and when'}</span>
            </div>
            {!readOnly && <form className="cmp__upform" onSubmit={upAdd}>
              <input className="input" type="date" value={up.date} onChange={(e) => setUp((x) => ({ ...x, date: e.target.value }))} aria-label="Update date" />
              <input className="input" value={up.text} onChange={(e) => setUp((x) => ({ ...x, text: e.target.value }))} placeholder="Today: sent the retargeting follow-up to past guests…" aria-label="Update" />
              <button type="submit" className="btn btn--sm" disabled={!up.text.trim()}><Icon name="plus" size={12} strokeWidth={2.6} /> Log</button>
            </form>}
            {(c.updates ?? []).length > 0 && (
              <ol className="cmp__log">
                {c.updates.map((u) => <UpdateRow key={u.id} u={u} onEdit={(p) => upEdit(u.id, p)} onRemove={() => upRemove(u.id)} />)}
              </ol>
            )}
          </section>

          <section>
            <div className="eyebrow" style={{ marginBottom: '0.4rem' }}>Key dates</div>
            <ul className="cmp__dates">
              {c.keyDates.map((k) => (
                <li key={k.id}>
                  <span className="tabular cmp__date">{fmtDay(k.date, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                  <span>{k.label}</span>
                  <button type="button" className="btn btn--ghost btn--sm cmp__x" onClick={() => keyRemove(k.id)} aria-label={`Remove ${k.label}`}><Icon name="x" size={11} /></button>
                </li>
              ))}
            </ul>
            {!readOnly && <form className="cmp__kd" onSubmit={keyAdd}>
              <input className="input" type="date" value={kd.date} onChange={(e) => setKd((x) => ({ ...x, date: e.target.value }))} aria-label="Key date" />
              <input className="input" value={kd.label} onChange={(e) => setKd((x) => ({ ...x, label: e.target.value }))} placeholder="Christmas week opens, MLK weekend, last call…" aria-label="Key date label" />
              <button type="submit" className="btn btn--light btn--sm" disabled={!kd.label.trim() || !kd.date}>Add</button>
            </form>}
          </section>

          {!isNew && (
            <section>
              <div className="eyebrow" style={{ marginBottom: '0.4rem' }}>Posts on the calendar</div>
              <StatusBar posts={posts} />
            </section>
          )}

          <label className="field">
            <span className="field__label">Notes</span>
            <textarea className="input" rows={4} value={c.notes} onChange={set('notes')} placeholder="Offer, hashtags, the hook bank to pull from, what to avoid…" />
          </label>
        </fieldset>

        <div className="drawer__foot">
          {isNew ? (
            <>
              <button type="button" className="btn btn--light" onClick={() => onClose()}>Cancel</button>
              <button type="button" className="btn" onClick={create} disabled={!draft.name.trim()}><Icon name="plus" size={13} strokeWidth={2.6} /> Create campaign</button>
            </>
          ) : readOnly ? (
            <>
              <span className="muted" style={{ fontSize: '0.7rem', alignSelf: 'center', marginRight: 'auto' }}>Read only · Sean keeps this up to date</span>
              <button type="button" className="btn" onClick={() => onClose()}>Close</button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn--ghost btn--sm" style={{ marginRight: 'auto' }} onClick={() => { if (window.confirm(`Delete “${campaign.name}”? Its posts stay on the calendar.`)) { removeCampaign(campaign.id); onClose(); } }}>Delete</button>
              <span className="muted" style={{ fontSize: '0.7rem', alignSelf: 'center' }}>Saves as you type</span>
              <button type="button" className="btn" onClick={() => onClose()}>Done</button>
            </>
          )}
        </div>
      </aside>
    </>
  );
}

/* ---------- Idea dump ---------- */

function IdeaCard({ idea, tone, home, onPlaced, me }) {
  const [placing, setPlacing] = useState(false);
  const [when, setWhen] = useState(() => ({ date: dateStrIn(new Date(Date.now() + 864e5), zoneOf(home)), slot: 'single' }));
  const tz = zoneOf(home);
  const pillar = idea.pillar ? PILLAR[idea.pillar] : null;
  const place = (e) => {
    e.preventDefault();
    const [y, m, d] = when.date.split('-').map(Number);
    const [h, min] = SLOT_TIME[when.slot] ?? [12, 0];
    const post = ideaToPost(idea, { start: zonedDate(y, m, d, h, min, tz), me });
    setPlacing(false);
    onPlaced(post);
  };
  return (
    <div className={`cidea cidea--${tone}`}>
      <p className="cidea__text">{idea.text}</p>
      <div className="cidea__tags">
        {idea.campaign && <span className="chip chip--white">{idea.campaign}</span>}
        {pillar && <span className="chip chip--white"><span className={`dot dot--${pillar.tone}`} /> {pillar.label}</span>}
        {idea.format && <span className="chip chip--white">{FORMATS[idea.format]?.label ?? idea.format}</span>}
        {idea.hookType && <span className="chip chip--white">{idea.hookType}</span>}
      </div>
      {placing ? (
        <form className="cidea__place" onSubmit={place}>
          <input className="input" type="date" value={when.date} onChange={(e) => setWhen((w) => ({ ...w, date: e.target.value }))} required aria-label="Date" />
          <select className="input" value={when.slot} onChange={(e) => setWhen((w) => ({ ...w, slot: e.target.value }))} aria-label="Time of day">
            {SLOTS.map(([id, label]) => <option key={id} value={id}>{label} · {SLOT_TIME[id][0] % 12 || 12}{SLOT_TIME[id][0] >= 12 ? ' PM' : ' AM'} {zoneLabel(tz)}</option>)}
          </select>
          <button type="submit" className="btn btn--sm"><Icon name="calendar" size={12} /> Put on calendar</button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPlacing(false)}>Cancel</button>
        </form>
      ) : (
        <div className="cidea__actions">
          <button type="button" className="btn btn--sm btn--light" onClick={() => setPlacing(true)} title="Create an Idea post on the calendar at a date and time"><Icon name="calendar" size={12} /> Calendar</button>
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => ideaToTask(idea, me?.id ?? 'sean')} title="Make it a task, due in a week"><Icon name="check" size={12} /> Task</button>
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => toggleIdea(idea.id)} title="Mark done">Done</button>
          <button type="button" className="btn btn--sm btn--ghost cidea__x" onClick={() => removeIdea(idea.id)} aria-label="Delete idea"><Icon name="x" size={12} /></button>
        </div>
      )}
    </div>
  );
}

function IdeaDump({ home, campaigns, pillars, me, posts }) {
  const all = useIdeas();
  const [text, setText] = useState('');
  const [campaign, setCampaign] = useState('');
  const [pillar, setPillar] = useState('');
  const [format, setFormat] = useState('reel');
  const [hookType, setHookType] = useState('');
  const [toast, setToast] = useState(null);
  const [showPlaced, setShowPlaced] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [claudeNote, setClaudeNote] = useState('');
  const claude = useClaudeState();

  const mine = all.filter((i) => i.channel === 'social' && (i.property ?? 'a22') === home);
  const open = mine.filter((i) => i.status === 'open');
  const placed = mine.filter((i) => i.status === 'placed');
  const done = mine.filter((i) => i.status === 'done');

  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    addIdea({ text, channel: 'social', property: home, campaign: campaign || null, pillar: pillar || null, format: format || null, hookType: hookType || null, createdBy: me?.id ?? null });
    setText('');
  };
  const placedNote = (post) => {
    setToast({ post });
    setTimeout(() => setToast(null), 8000);
  };
  // Five ideas from Claude Code on Sean's laptop (the bridge), tagged and dropped on the board like typed ones.
  const askClaude = async () => {
    setThinking(true);
    setClaudeNote('');
    try {
      const r = await generateIdeas({
        home,
        homeName: PROPS[home].name,
        campaign: campaign || null,
        campaigns: campaigns.map((c) => ({ name: c.name, goal: c.goal ?? '', start: c.start ?? null, end: c.end ?? null })),
        pillar: pillar || null,
        pillars: pillars.map((p) => ({ id: p.id, label: p.label, note: p.note ?? p.desc ?? '' })),
        format: format || null,
        formats: IDEA_FORMATS,
        hookType: hookType || null,
        hookTypes: HOOK_TYPES.map((h) => h.id),
        count: 5,
        alreadyOnBoard: open.slice(0, 15).map((i) => i.text),
        recentPosts: (posts ?? []).slice(0, 12).map((p) => p.title),
      });
      const list = Array.isArray(r?.ideas) ? r.ideas : [];
      list.forEach((i) => addIdea({ text: String(i.text ?? '').trim(), channel: 'social', property: home, campaign: campaign || null, pillar: i.pillar || pillar || null, format: i.format || format || null, hookType: i.hookType || hookType || null, createdBy: me?.id ?? null }));
      setClaudeNote(list.length ? `${list.length} ideas from Claude added to the board.` : 'Claude sent nothing back.');
    } catch (err) {
      setClaudeNote(err.message);
    } finally {
      setThinking(false);
    }
  };

  return (
    <Panel tone="beige" shape="star" title="Idea dump" sub="One line, Enter, done. Tag it with a campaign and a pillar so it lands in the right place; put it on the calendar when it is time."
      action={<span className="hstack" style={{ gap: '0.4rem' }}>{placed.length > 0 && <button type="button" className="chip chip--ghost" onClick={() => setShowPlaced((v) => !v)}>{showPlaced ? 'Hide' : 'Show'} {placed.length} on the calendar</button>}{done.length > 0 && <span className="chip chip--ghost">{done.length} done</span>}</span>}>
      <form className="cidea-form" onSubmit={submit}>
        <input className="input cidea-form__text" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Idea for ${PROPS[home].name}… e.g. Hot tub steam at -10°, no text, just the sound`} aria-label="New idea" autoComplete="off" />
        <select className="input" value={campaign} onChange={(e) => setCampaign(e.target.value)} aria-label="Campaign">
          <option value="">No campaign</option>
          {campaigns.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
        <select className="input" value={pillar} onChange={(e) => setPillar(e.target.value)} aria-label="Pillar">
          <option value="">Pillar…</option>
          {pillars.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <select className="input" value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Format">
          {IDEA_FORMATS.map((f) => <option key={f} value={f}>{FORMATS[f].label}</option>)}
        </select>
        <select className="input" value={hookType} onChange={(e) => setHookType(e.target.value)} aria-label="Hook type">
          <option value="">Hook type…</option>
          {HOOK_TYPES.map((h) => <option key={h.id} value={h.id}>{h.id}</option>)}
        </select>
        <button type="submit" className="btn btn--sm" disabled={!text.trim()}><Icon name="plus" size={13} strokeWidth={2.6} /> Add</button>
        <button type="button" className="btn btn--light btn--sm" onClick={askClaude} disabled={thinking} title={claude.state === 'off' ? 'Claude is offline: the bridge on Sean\u2019s laptop is not running' : 'Five ideas from Claude, tagged with the campaign, pillar, format and hook chosen here'}>
          <span className={`dot ${claude.state === 'off' ? 'dot--coral' : 'dot--green'}`} /> <Icon name="sparkle" size={13} /> {thinking ? 'Claude is thinking…' : 'Ask Claude for 5'}
        </button>
      </form>
      {claudeNote && <div className="muted" style={{ fontSize: '0.72rem', margin: '0.35rem 0 0.2rem' }}>{claudeNote}</div>}

      {toast && (
        <div className="cidea-toast">
          <span>Added <strong>“{toast.post.title}”</strong> to the calendar for {fmtPostWhen(toast.post)} as an idea.</span>
          <Link to={`/pms/social?post=${encodeURIComponent(toast.post.id)}`} className="btn btn--light btn--sm">Open it</Link>
        </div>
      )}

      {open.length === 0 && <p className="empty cidea-empty">Nothing on the board. Type the first idea above.</p>}
      <div className="cidea-grid">
        {open.map((i, idx) => <IdeaCard key={i.id} idea={i} tone={NOTE_TONES[idx % NOTE_TONES.length]} home={home} me={me} onPlaced={placedNote} />)}
      </div>

      {showPlaced && placed.length > 0 && (
        <ul className="cidea-placed">
          {placed.map((i) => {
            const post = posts.find((p) => p.id === i.postId);
            return (
              <li key={i.id}>
                <Icon name="calendar" size={12} />
                <span className="cidea-placed__text">{i.text}</span>
                {post ? <Link to={`/pms/social?post=${encodeURIComponent(post.id)}`} className="link">{fmtPostWhen(post)} · {STATUS[post.status]?.label ?? post.status}</Link> : <span className="muted">post removed</span>}
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => removeIdea(i.id)} aria-label="Remove from the board"><Icon name="x" size={11} /></button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/* ---------- Page ---------- */

export default function Campaigns() {
  const { user } = useAuth();
  const me = memberFor(user);
  const posts = useSocialPosts();
  const campaigns = useCampaigns();
  const sync = useCampaignSync();
  const [home, setHome] = useState(() => { try { return HOMES.includes(localStorage.getItem('nirvana:cmp-home')) ? localStorage.getItem('nirvana:cmp-home') : 'a22'; } catch { return 'a22'; } });
  const pickHome = (id) => { setHome(id); try { localStorage.setItem('nirvana:cmp-home', id); } catch { /* private mode */ } };
  const readOnly = isCeo(user);
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(() => params.get('open') || null); // campaign id, or 'new'

  // `?open=<id>` (from the CEO dashboard or chat) opens that campaign and switches to its home.
  const wanted = params.get('open');
  useEffect(() => {
    if (!wanted) return;
    const c = campaigns.find((x) => x.id === wanted);
    if (c) { if ((c.property ?? 'a22') !== home) pickHome(c.property ?? 'a22'); setOpen(c.id); }
  }, [wanted, campaigns]); // eslint-disable-line react-hooks/exhaustive-deps

  const pillars = pillarsFor(home);
  const scoped = useMemo(() => posts.filter((p) => p.property.id === home), [posts, home]);
  const here = useMemo(() => campaigns.filter((c) => (c.property ?? 'a22') === home), [campaigns, home]);
  const postsOf = (c) => scoped.filter((p) => p.campaign === c.name);
  const known = new Set(here.map((c) => c.name));
  const suggestions = [...new Set(scoped.map((p) => p.campaign).filter(Boolean))].filter((n) => !known.has(n)).sort();
  const phases = here.reduce((a, c) => { const ph = campaignPhase(c); a[ph] = (a[ph] ?? 0) + 1; return a; }, {});
  const monthNow = monthKey(new Date());
  const monthPosts = scoped.filter((p) => monthKey(p.start) === monthNow).length;
  const ideasOpen = useIdeas().filter((i) => i.channel === 'social' && (i.property ?? 'a22') === home && i.status === 'open').length;
  const openCampaign = open && open !== 'new' ? here.find((c) => c.id === open) ?? null : null;
  const close = (nextId) => { setOpen(typeof nextId === 'string' ? nextId : null); if (params.has('open')) setParams((p) => { p.delete('open'); return p; }, { replace: true }); };
  const linked = here.reduce((n, c) => n + (c.links?.length ?? 0), 0);

  return (
    <div className="page campaigns">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Campaigns {sync.status === 'error' && <span className="chip chip--coral" title={sync.note}>Local copy</span>}</h1>
          <p className="page-head__lede">{readOnly
            ? <>Every push {PROPS[home].name} is working towards, as Sean keeps it: goal, dates, KPIs, progress log and the posts on the calendar. Claude artifacts he links open live, so the newest version is always what you see.</>
            : <>Every push {PROPS[home].name} is working towards: the goal, the dates, the KPIs and how many posts are already on the calendar. Content pillars are picked on each post in the calendar. Link a Claude artifact to a campaign and Yash sees it here and on his dashboard.</>}</p>
        </div>
        <div className="page-head__tools">
          <div className="seg seg--white">
            {HOMES.map((h) => <button type="button" key={h} className={`seg__btn ${home === h ? 'is-active' : ''}`} onClick={() => { pickHome(h); setOpen(null); }}>{PROPS[h].short}</button>)}
          </div>
          <Link to={`/pms/social?home=${home}`} className="btn btn--light btn--sm"><Icon name="calendar" size={13} /> Content calendar</Link>
          {!readOnly && <button type="button" className="btn btn--sm" onClick={() => setOpen('new')}><Icon name="plus" size={13} strokeWidth={2.6} /> New campaign</button>}
        </div>
      </div>

      <div className="stat-row">
        <div className="stat"><span className="stat__label">Live</span><span className="stat__value tabular">{phases.live ?? 0}</span></div>
        <div className="stat"><span className="stat__label">Planning</span><span className="stat__value tabular">{phases.planning ?? 0}</span></div>
        <div className="stat"><span className="stat__label">Posts this month</span><span className="stat__value tabular">{monthPosts}</span></div>
        {readOnly
          ? <div className="stat"><span className="stat__label">Artifacts linked</span><span className="stat__value tabular">{linked}</span></div>
          : <div className="stat"><span className="stat__label">Ideas waiting</span><span className="stat__value tabular">{ideasOpen}</span></div>}
      </div>

      {!readOnly && suggestions.length > 0 && (
        <div className="cmp-suggest">
          <span className="muted">On the calendar but not set up as a campaign yet:</span>
          {suggestions.map((n) => <button type="button" key={n} className="chip chip--yellow" onClick={() => { const c = addCampaign({ name: n, property: home, createdBy: me?.id ?? null }); if (c) setOpen(c.id); }}>+ {n} <span className="tabular">({scoped.filter((p) => p.campaign === n).length})</span></button>)}
        </div>
      )}

      <div className="cmp-grid">
        {here.map((c) => <CampaignCard key={c.id} c={c} posts={postsOf(c)} onOpen={setOpen} />)}
        {!readOnly && (
          <button type="button" className="cmp cmp--new" onClick={() => setOpen('new')}>
            <Icon name="plus" size={22} strokeWidth={2.2} />
            <span>New campaign</span>
            <span className="muted">Goal, dates, KPIs, key dates</span>
          </button>
        )}
        {readOnly && here.length === 0 && <div className="empty" style={{ gridColumn: '1 / -1' }}>Sean has not set up a campaign for {PROPS[home].name} yet.</div>}
      </div>

      {!readOnly && <IdeaDump home={home} campaigns={here} pillars={pillars} me={me} posts={posts} />}

      {open && ((open === 'new' && !readOnly) || openCampaign) && (
        <CampaignDrawer key={open} campaign={openCampaign} home={home} posts={openCampaign ? postsOf(openCampaign) : []} pillars={pillars} me={me} readOnly={readOnly} onClose={close} />
      )}
    </div>
  );
}
