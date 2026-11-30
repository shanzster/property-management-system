/**
 * Campaigns: the marketing pushes (Ski season, Christmas, New Year…), the
 * home's content pillars with this month's mix against the target, and the
 * idea dump that feeds the calendar. Everything is shared through Firestore
 * (campaigns, ideas, socialPosts) with the usual local fallback.
 *
 * A post belongs to a campaign by name (its `campaign` field), so the cards
 * here count the posts already on the calendar and open it filtered.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import { PROPS, STATUSES, STATUS, FORMATS } from '../../data/social';
import { useSocialPosts } from '../../data/socialStore';
import {
  useCampaigns, useCampaignSync, addCampaign, updateCampaign, removeCampaign, addKeyDate, removeKeyDate, campaignPhase,
  CAMPAIGN_STATUSES, CAMPAIGN_STATUS, CAMPAIGN_TONES,
} from '../../data/campaignStore';
import { useIdeas, addIdea, toggleIdea, removeIdea, ideaToTask, ideaToPost } from '../../data/ideaStore';
import { pillarsFor, PILLARS, PILLAR, HOOK_TYPES } from '../../data/pillars';
import { SLOT_TIME } from '../../data/calendarImport.js';
import { zonedDate, zoneOf, zoneLabel, fmtPostWhen, dateStrIn } from '../../utils/zones';
import './Campaigns.css';

const HOMES = ['a22', 'samaya', 'brand'];
const IDEA_FORMATS = ['reel', 'carousel', 'photo', 'story'];
const SLOTS = [['morning', 'Morning'], ['single', 'Midday'], ['carousel', 'Afternoon'], ['evening', 'Evening']];
const NOTE_TONES = ['yellow', 'pink', 'blue', 'green', 'lilac'];

const fmtDay = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '');
const fmtRange = (c) => (c.start || c.end ? `${c.start ? fmtDay(c.start) : '…'} – ${c.end ? fmtDay(c.end) : 'open'}` : 'No dates yet');
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const weeksIn = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() / 7;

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

/* ---------- Pillar mix for a set of posts ---------- */

function PillarMix({ posts, pillars, compact = false }) {
  const withPillar = posts.filter((p) => p.brief?.fourP);
  const total = withPillar.length;
  return (
    <div className={`pmix ${compact ? 'pmix--compact' : ''}`}>
      {pillars.map((pl) => {
        const n = withPillar.filter((p) => p.brief.fourP === pl.id).length;
        const pct = total ? Math.round((n / total) * 100) : 0;
        return (
          <div key={pl.id} className="pmix__row">
            <span className="pmix__label"><span className={`dot dot--${pl.tone}`} /> {pl.label}</span>
            <span className="bar"><span className={`bar__fill bar__fill--${pl.tone}`} style={{ width: `${pct}%` }} /></span>
            <span className="pmix__n tabular">{n}</span>
          </div>
        );
      })}
      {!total && <div className="muted pmix__empty">Pillars come from the sheet import or the idea dump.</div>}
    </div>
  );
}

/* ---------- One campaign ---------- */

function CampaignCard({ c, posts, pillars, selected, onSelect, home }) {
  const [editing, setEditing] = useState(false);
  const [kd, setKd] = useState({ label: '', date: '' });
  const phase = campaignPhase(c);
  const st = CAMPAIGN_STATUS[phase];
  const set = (k) => (e) => updateCampaign(c.id, { [k]: e.target.value || null });
  const calendarTo = `/pms/social?home=${home}&campaign=${encodeURIComponent(c.name)}&view=monthly${c.start ? `&date=${c.start}` : ''}`;
  const scheduled = posts.filter((p) => ['scheduled', 'published', 'publishing'].includes(p.status)).length;

  return (
    <article className={`cmp cmp--${c.tone} ${selected ? 'is-selected' : ''}`}>
      <button type="button" className="cmp__hit" onClick={() => onSelect(selected ? null : c.id)} aria-pressed={selected} aria-label={`${selected ? 'Stop filtering by' : 'Filter the page by'} ${c.name}`} />
      <div className="cmp__head">
        <div className="cmp__title-wrap">
          <h3 className="cmp__title">{c.name}</h3>
          <div className="cmp__meta">
            <span className={`chip ${st?.tone ? `chip--${st.tone}` : 'chip--white'}`}>{st?.label ?? phase}</span>
            <span className="muted">{fmtRange(c)}</span>
            <span className="muted">· {posts.length} post{posts.length === 1 ? '' : 's'}{scheduled ? `, ${scheduled} locked in` : ''}</span>
          </div>
        </div>
        <div className="cmp__actions">
          <Link to={calendarTo} className="btn btn--light btn--sm" title="Open the calendar showing only this campaign"><Icon name="calendar" size={12} /> Calendar</Link>
          <button type="button" className={`btn btn--sm ${editing ? '' : 'btn--ghost'}`} onClick={() => setEditing((v) => !v)}><Icon name="edit" size={12} /> {editing ? 'Done' : 'Edit'}</button>
        </div>
      </div>
      {c.objective && !editing && <p className="cmp__objective">{c.objective}</p>}
      <StatusBar posts={posts} />
      <div className="cmp__grid">
        <div>
          <div className="eyebrow">Pillar mix</div>
          <PillarMix posts={posts} pillars={pillars} compact />
        </div>
        <div>
          <div className="eyebrow">Key dates</div>
          {c.keyDates.length === 0 && !editing && <div className="muted" style={{ fontSize: '0.74rem' }}>None yet. Edit to add the dates the campaign pushes.</div>}
          <ul className="cmp__dates">
            {c.keyDates.map((k) => (
              <li key={k.id}>
                <span className="tabular cmp__date">{fmtDay(k.date)}</span>
                <span>{k.label}</span>
                {editing && <button type="button" className="btn btn--ghost btn--sm cmp__x" onClick={() => removeKeyDate(c.id, k.id)} aria-label={`Remove ${k.label}`}><Icon name="x" size={11} /></button>}
              </li>
            ))}
          </ul>
          {editing && (
            <form className="cmp__kd" onSubmit={(e) => { e.preventDefault(); if (addKeyDate(c.id, kd.label, kd.date)) setKd({ label: '', date: '' }); }}>
              <input className="input" type="date" value={kd.date} onChange={(e) => setKd((x) => ({ ...x, date: e.target.value }))} aria-label="Key date" required />
              <input className="input" value={kd.label} onChange={(e) => setKd((x) => ({ ...x, label: e.target.value }))} placeholder="Christmas week opens, MLK weekend…" aria-label="Key date label" required />
              <button type="submit" className="btn btn--light btn--sm">Add</button>
            </form>
          )}
        </div>
      </div>

      {editing && (
        <div className="cmp__edit">
          <label className="field"><span className="field__label">Name</span><input className="input" value={c.name} onChange={set('name')} /></label>
          <label className="field"><span className="field__label">Objective <span className="muted">· one sentence, what this push is for</span></span><input className="input" value={c.objective} onChange={set('objective')} placeholder="Fill Christmas week and the January ski weekends with direct bookings" /></label>
          <div className="cmp__edit-row">
            <label className="field"><span className="field__label">Starts</span><input className="input" type="date" value={c.start ?? ''} onChange={set('start')} /></label>
            <label className="field"><span className="field__label">Ends</span><input className="input" type="date" value={c.end ?? ''} onChange={set('end')} /></label>
            <label className="field"><span className="field__label">Status</span>
              <select className="input" value={c.status} onChange={set('status')}>{CAMPAIGN_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
            </label>
            <label className="field"><span className="field__label">Colour</span>
              <div className="cmp__tones">{CAMPAIGN_TONES.map((t) => <button type="button" key={t} className={`cmp__tone cmp__tone--${t} ${c.tone === t ? 'is-on' : ''}`} onClick={() => updateCampaign(c.id, { tone: t })} aria-label={t} />)}</div>
            </label>
          </div>
          <label className="field"><span className="field__label">Notes</span><textarea className="input" rows={3} value={c.notes} onChange={set('notes')} placeholder="Offer, hashtags, the hook bank to pull from, what to avoid…" /></label>
          <div className="spread">
            <span className="muted" style={{ fontSize: '0.7rem' }}>Posts link to this campaign by name. Renaming it does not rename them.</span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => { if (window.confirm(`Delete the campaign “${c.name}”? Its posts stay on the calendar.`)) removeCampaign(c.id); }}>Delete campaign</button>
          </div>
        </div>
      )}
    </article>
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

function IdeaDump({ home, campaigns, selectedName, pillars, me, posts }) {
  const all = useIdeas();
  const [text, setText] = useState('');
  const [campaign, setCampaign] = useState(selectedName ?? '');
  const [pillar, setPillar] = useState('');
  const [format, setFormat] = useState('reel');
  const [hookType, setHookType] = useState('');
  const [toast, setToast] = useState(null);
  const [showPlaced, setShowPlaced] = useState(false);
  const campaignOn = selectedName ?? campaign;

  const mine = all.filter((i) => i.channel === 'social' && (i.property ?? 'a22') === home && (!selectedName || i.campaign === selectedName));
  const open = mine.filter((i) => i.status === 'open');
  const placed = mine.filter((i) => i.status === 'placed');
  const done = mine.filter((i) => i.status === 'done');

  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    addIdea({ text, channel: 'social', property: home, campaign: campaignOn || null, pillar: pillar || null, format: format || null, hookType: hookType || null, createdBy: me?.id ?? null });
    setText('');
  };
  const placedNote = (post) => {
    setToast({ post });
    setTimeout(() => setToast(null), 8000);
  };

  return (
    <Panel tone="beige" shape="star" title="Idea dump" sub="One line, Enter, done. Tag it with a campaign and a pillar so it lands in the right place; put it on the calendar when it is time."
      action={<span className="hstack" style={{ gap: '0.4rem' }}>{placed.length > 0 && <button type="button" className="chip chip--ghost" onClick={() => setShowPlaced((v) => !v)}>{showPlaced ? 'Hide' : 'Show'} {placed.length} on the calendar</button>}{done.length > 0 && <span className="chip chip--ghost">{done.length} done</span>}</span>}>
      <form className="cidea-form" onSubmit={submit}>
        <input className="input cidea-form__text" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Idea for ${PROPS[home].name}… e.g. Hot tub steam at -10°, no text, just the sound`} aria-label="New idea" autoComplete="off" />
        <select className="input" value={campaignOn} onChange={(e) => setCampaign(e.target.value)} aria-label="Campaign" disabled={Boolean(selectedName)}>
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
      </form>

      {toast && (
        <div className="cidea-toast">
          <span>Added <strong>“{toast.post.title}”</strong> to the calendar for {fmtPostWhen(toast.post)} as an idea.</span>
          <Link to={`/pms/social?post=${encodeURIComponent(toast.post.id)}`} className="btn btn--light btn--sm">Open it</Link>
        </div>
      )}

      {open.length === 0 && <p className="empty cidea-empty">{selectedName ? `Nothing waiting for ${selectedName}. Type the first idea above.` : 'Nothing on the board. Type the first idea above.'}</p>}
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
  const [selected, setSelected] = useState(null);
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [draft, setDraft] = useState({ name: '', start: '', end: '' });

  const pillars = pillarsFor(home);
  const scoped = useMemo(() => posts.filter((p) => p.property.id === home), [posts, home]);
  const here = useMemo(() => campaigns.filter((c) => (c.property ?? 'a22') === home), [campaigns, home]);
  const selectedCampaign = here.find((c) => c.id === selected) ?? null;
  const focus = selectedCampaign ? scoped.filter((p) => p.campaign === selectedCampaign.name) : scoped;
  const monthPosts = focus.filter((p) => monthKey(p.start) === monthKey(month));
  const known = new Set(here.map((c) => c.name));
  const suggestions = [...new Set(scoped.map((p) => p.campaign).filter(Boolean))].filter((n) => !known.has(n)).sort();
  const live = here.filter((c) => campaignPhase(c) === 'live').length;
  const ideasOpen = useIdeas().filter((i) => i.channel === 'social' && (i.property ?? 'a22') === home && i.status === 'open').length;

  const pillarRows = pillars.map((pl) => {
    const n = monthPosts.filter((p) => p.brief?.fourP === pl.id).length;
    const target = Math.round(pl.perWeek * weeksIn(month));
    return { ...pl, n, target, gap: target - n };
  });
  const totalPillared = pillarRows.reduce((s, r) => s + r.n, 0);
  const heaviest = pillarRows.reduce((a, b) => (b.n > (a?.n ?? -1) ? b : a), null);
  const lightest = pillarRows.filter((r) => r.gap > 0).sort((a, b) => b.gap - a.gap)[0];

  const create = (e) => {
    e.preventDefault();
    const c = addCampaign({ name: draft.name, property: home, start: draft.start || null, end: draft.end || null, createdBy: me?.id ?? null });
    if (c) { setDraft({ name: '', start: '', end: '' }); setSelected(c.id); }
  };
  const monthLabel = month.toLocaleDateString([], { month: 'long', year: 'numeric' });

  return (
    <div className="page campaigns">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Campaigns {sync.status === 'error' && <span className="chip chip--coral" title={sync.note}>Local copy</span>}</h1>
          <p className="page-head__lede">The pushes the calendar is working towards, {PROPS[home].name}’s content pillars against this month’s mix, and the ideas waiting to become posts. Click a campaign to focus the whole page on it.</p>
        </div>
        <div className="page-head__tools">
          <div className="seg seg--white">
            {HOMES.map((h) => <button type="button" key={h} className={`seg__btn ${home === h ? 'is-active' : ''}`} onClick={() => { pickHome(h); setSelected(null); }}>{PROPS[h].short}</button>)}
          </div>
          <Link to={`/pms/social?home=${home}`} className="btn btn--light btn--sm"><Icon name="calendar" size={13} /> Content calendar</Link>
        </div>
      </div>

      <div className="stat-row">
        <div className="stat"><span className="stat__label">Campaigns live</span><span className="stat__value tabular">{live}<span className="muted"> / {here.length}</span></span></div>
        <div className="stat"><span className="stat__label">Posts in {month.toLocaleDateString([], { month: 'short' })}{selectedCampaign ? ` · ${selectedCampaign.name}` : ''}</span><span className="stat__value tabular">{monthPosts.length}</span></div>
        <div className="stat"><span className="stat__label">Ideas waiting</span><span className="stat__value tabular">{ideasOpen}</span></div>
        <div className="stat"><span className="stat__label">Pillar balance</span><span className="stat__value" style={{ fontSize: '1rem' }}>{totalPillared === 0 ? <span className="muted">No pillared posts</span> : lightest ? `${lightest.label} needs ${lightest.gap}` : 'On mix'}</span></div>
      </div>

      <div className="grid-split grid-split--wide">
        <div className="stack">
          <section className="cmp-list">
            <div className="section-head">
              <h2>Campaigns · {PROPS[home].short}</h2>
              {selectedCampaign && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setSelected(null)}>Show all</button>}
            </div>
            {here.length === 0 && (
              <Panel tone="white">
                <p className="empty" style={{ margin: 0 }}>No campaigns for {PROPS[home].name} yet. Add one below{suggestions.length ? ', or pick one of the names already on the calendar' : ''}.</p>
              </Panel>
            )}
            {here.map((c) => (
              <CampaignCard key={c.id} c={c} home={home} pillars={pillars} posts={scoped.filter((p) => p.campaign === c.name)} selected={selected === c.id} onSelect={setSelected} />
            ))}
            <Panel tone="white" className="cmp-new">
              <form className="cmp-new__form" onSubmit={create}>
                <input className="input" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder="New campaign… e.g. New Year, Presidents' week, Spring skiing" aria-label="Campaign name" />
                <input className="input" type="date" value={draft.start} onChange={(e) => setDraft((d) => ({ ...d, start: e.target.value }))} aria-label="Starts" />
                <input className="input" type="date" value={draft.end} onChange={(e) => setDraft((d) => ({ ...d, end: e.target.value }))} aria-label="Ends" />
                <button type="submit" className="btn btn--sm" disabled={!draft.name.trim()}><Icon name="plus" size={13} strokeWidth={2.6} /> Add campaign</button>
              </form>
              {suggestions.length > 0 && (
                <div className="cmp-new__suggest">
                  <span className="muted">On the calendar but not set up here:</span>
                  {suggestions.map((n) => <button type="button" key={n} className="chip chip--yellow" onClick={() => { const c = addCampaign({ name: n, property: home, createdBy: me?.id ?? null }); if (c) setSelected(c.id); }}>+ {n} <span className="tabular">({scoped.filter((p) => p.campaign === n).length})</span></button>)}
                </div>
              )}
            </Panel>
          </section>
        </div>

        <aside className="stack">
          <Panel tone="white" title="Content pillars" sub={`${PROPS[home].short} · the 4P framework${selectedCampaign ? ` · ${selectedCampaign.name}` : ''}`}
            action={<div className="hstack" style={{ gap: '0.2rem' }}><button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Previous month" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}><Icon name="chevronLeft" size={13} strokeWidth={2.4} /></button><span className="muted" style={{ fontSize: '0.74rem', minWidth: 96, textAlign: 'center' }}>{monthLabel}</span><button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Next month" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}><Icon name="chevronRight" size={13} strokeWidth={2.4} /></button></div>}>
            {!PILLARS[home]?.length && <p className="empty">No pillars written for {PROPS[home].name} yet. Showing Altitude 22’s.</p>}
            <div className="pillars">
              {pillarRows.map((pl) => (
                <div key={pl.id} className={`pillar pillar--${pl.tone}`}>
                  <div className="pillar__head">
                    <span className="pillar__name"><span className={`dot dot--${pl.tone}`} /> {pl.label}</span>
                    <span className="pillar__count tabular" title={`${pl.perWeek} per week × ${weeksIn(month).toFixed(1)} weeks`}>{pl.n}<span className="muted"> / {pl.target}</span></span>
                  </div>
                  <div className="pillar__job">{pl.job} · {pl.perWeek} a week</div>
                  <p className="pillar__about">{pl.about}</p>
                  <span className="bar"><span className={`bar__fill bar__fill--${pl.tone}`} style={{ width: `${Math.min(100, pl.target ? (pl.n / pl.target) * 100 : 0)}%` }} /></span>
                </div>
              ))}
            </div>
            {totalPillared > 0 && heaviest && (
              <p className="muted pillars__note">{heaviest.label} carries {Math.round((heaviest.n / totalPillared) * 100)}% of the pillared posts in {monthLabel}. {lightest ? `${lightest.label} is ${lightest.gap} short of its mix.` : 'Every pillar is at or above its mix.'}</p>
            )}
          </Panel>

          <Panel tone="white" title="Hook types" sub="What each one triggers and the objective it serves">
            <ul className="hooks">
              {HOOK_TYPES.map((h) => {
                const n = focus.filter((p) => p.brief?.hookType === h.id).length;
                return <li key={h.id}><span className="hooks__name">{h.id}</span><span className="muted">{h.trigger}</span><span className={`chip ${n ? 'chip--white' : 'chip--ghost'} tabular`}>{n}</span></li>;
              })}
            </ul>
          </Panel>
        </aside>
      </div>

      <IdeaDump home={home} campaigns={here} selectedName={selectedCampaign?.name ?? null} pillars={pillars} me={me} posts={posts} />
    </div>
  );
}

