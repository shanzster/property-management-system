import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import ReportHighlights from '../../components/pms/ReportHighlights/ReportHighlights';
import { useAuth } from '../../context/AuthContext';
import { TEAM, memberFor } from '../../data/team';
import { useSocialPosts } from '../../data/socialStore';
import { useReports, useReportSync, addGeneratedReport, addUploadedReport, addLoomReport, parseLoom, canSeeReport, setReportAudience, EVERYONE, removeReport, updateReport, reportSnapshot, restoreReports, metricOf, weekBefore, latestGenerated, weekStart, weekKeyOf, weekLabelOf, addAttachment, removeAttachment, isPdf } from '../../data/reportStore';
import { useMeta } from '../../services/meta';
import { useKlaviyo } from '../../services/klaviyo';
import { useHomesLive } from '../../services/hospitable';
import { mediaConfig, uploadMedia, uploadPdfOriginal, pdfFileUrl, deleteMedia, publicIdOf } from '../../services/media';
import PdfPages from '../../components/pms/PdfPages/PdfPages';
import PdfLightbox from '../../components/pms/PdfPages/PdfLightbox';
import { buildMetrics, sourcesOf, fmtMetric, compareMetric, SECTIONS, HEADLINE_KEYS } from '../../services/reportBuilder';
import './Reports.css';

const fmtWhen = (d) => d?.toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) ?? '';
const fmtDay = (d) => d?.toLocaleDateString([], { month: 'short', day: 'numeric' }) ?? '';
const bytes = (n) => (n == null ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const SOURCE_LABEL = { meta: 'Meta', klaviyo: 'Klaviyo', hospitable: 'Hospitable', calendar: 'Calendar', inbox: 'Inbox', sample: 'sample', off: 'off' };

/** The change column, always filled: a signed delta (with % for counts), "no change", "new this week" or "—". */
function Change({ mt, last, className = '' }) {
  const c = compareMetric(mt, last);
  const tone = c.good === true ? 'is-good' : c.good === false ? 'is-bad' : c.delta == null ? 'is-muted' : '';
  return <span className={`rp-change ${tone} ${className}`}>{c.text}{c.rel && <small>{c.rel}</small>}</span>;
}

/** "This week · Dec 5" / "Last week · Nov 28" labels for a pair of snapshots. */
const weekLabel = (r, fallback) => (r ? fmtDay(r.createdAt) : fallback);

/** A snapshot taken this calendar week (Monday start) counts as "this week"; older ones are flagged. */
const isThisWeek = (r) => r?.createdAt && r.createdAt >= weekStart();

/* ---------- this week vs last week ---------- */

function WeekCompare({ list, metricsNow, onOpen, onGenerate, canGenerate }) {
  const [all, setAll] = useState(false);
  const { latest, previous } = latestGenerated(list);
  if (!latest) {
    return (
      <Panel tone="white" title="This week vs last week" sub="Every report reads against the snapshot from the week before">
        <div className="empty">No snapshot yet. Generate one now, another next week, and this panel fills in with both weeks side by side.</div>
      </Panel>
    );
  }
  const stale = !isThisWeek(latest);
  const rows = (all ? latest.metrics : HEADLINE_KEYS.map((k) => metricOf(latest, k)).filter(Boolean));
  const sections = SECTIONS.map((sec) => ({ sec, items: rows.filter((mt) => mt.section === sec.id) })).filter((x) => x.items.length);
  return (
    <Panel tone="white" flush title="This week vs last week" sub={previous ? `${latest.title} · vs ${fmtDay(previous.createdAt)}` : `${latest.title} · first snapshot, nothing to compare yet`} action={
      <div className="hstack" style={{ gap: '0.4rem' }}>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAll((v) => !v)}>{all ? 'Headline only' : 'All metrics'}</button>
        <button type="button" className="btn btn--light btn--sm" onClick={() => onOpen(latest)}>Open</button>
      </div>
    }>
      {stale && (
        <div className="rp-stale">
          <span><strong>Latest snapshot is from {fmtDay(latest.createdAt)}</strong>, not this week. {canGenerate ? 'Generate one so this week has its own numbers.' : 'Sean generates one each week.'}</span>
          {canGenerate && <button type="button" className="btn btn--sm" onClick={onGenerate}><Icon name="sparkle" size={12} /> Generate</button>}
        </div>
      )}
      <div className="table-wrap">
        <table className="table rp-compare">
          <thead>
            <tr>
              <th>Metric</th>
              <th className="num">Last week<span className="sub">{weekLabel(previous, '—')}</span></th>
              <th className="num">This week<span className="sub">{fmtDay(latest.createdAt)}</span></th>
              <th className="num">Change</th>
              {metricsNow && <th className="num">Live now</th>}
            </tr>
          </thead>
          <tbody>
            {sections.map(({ sec, items }) => (
              <Fragment key={sec.id}>
                {all && <tr className="rp-compare__sec"><td colSpan={metricsNow ? 5 : 4}><span className={`chip chip--${sec.tone}`}>{sec.label}</span></td></tr>}
                {items.map((mt) => {
                  const last = previous ? metricOf(previous, mt.key) : null;
                  const now = metricsNow?.find((x) => x.key === mt.key);
                  return (
                    <tr key={mt.key}>
                      <td style={{ whiteSpace: 'normal', fontWeight: 400 }}>{mt.label}</td>
                      <td className="num tabular muted">{fmtMetric(last)}</td>
                      <td className="num tabular"><strong>{fmtMetric(mt)}</strong></td>
                      <td className="num"><Change mt={mt} last={last} /></td>
                      {metricsNow && <td className="num tabular muted">{fmtMetric(now)}</td>}
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/* ---------- a single-series line with hover ---------- */

function Trend({ points, fmt }) {
  const [hover, setHover] = useState(null);
  const W = 560; const H = 150; const PX = 14; const PY = 16;
  const vals = points.map((p) => p.value);
  if (points.length === 0) return <div className="empty">No values for this metric yet.</div>;
  const min = Math.min(...vals); const max = Math.max(...vals);
  const span = max - min || Math.abs(max) || 1;
  const lo = min - span * 0.15; const hi = max + span * 0.15;
  const x = (i) => (points.length === 1 ? W / 2 : PX + (i * (W - PX * 2)) / (points.length - 1));
  const y = (v) => PY + (H - PY * 2) * (1 - (v - lo) / (hi - lo));
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const ticks = [lo + (hi - lo) * 0.2, lo + (hi - lo) * 0.5, lo + (hi - lo) * 0.8];
  return (
    <div className="rp-trend">
      <svg viewBox={`0 0 ${W} ${H}`} className="rp-trend__svg" role="img" aria-label="Metric over time">
        {ticks.map((t) => <line key={t} x1={PX} x2={W - PX} y1={y(t)} y2={y(t)} className="rp-trend__grid" />)}
        <path d={d} className="rp-trend__line" />
        {points.map((p, i) => (
          <g key={p.id} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <circle cx={x(i)} cy={y(p.value)} r={14} fill="transparent" />
            <circle cx={x(i)} cy={y(p.value)} r={hover === i ? 6 : 4} className="rp-trend__dot" />
          </g>
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={PY / 2} y2={H - PY / 2} className="rp-trend__cross" />}
      </svg>
      <div className="rp-trend__axis">
        <span>{fmtDay(points[0].at)}</span>
        {hover != null ? <span className="rp-trend__tip"><strong className="tabular">{fmt(points[hover].value)}</strong> · {fmtDay(points[hover].at)} · {points[hover].title}</span> : <span className="muted">{points.length} snapshot{points.length === 1 ? '' : 's'} · hover a dot</span>}
        <span>{fmtDay(points[points.length - 1].at)}</span>
      </div>
    </div>
  );
}

/* ---------- drawers ---------- */

/* ---------- Loom ---------- */

/** Who can watch a Loom: one toggle chip per person. The person adding it is always in. */
function AudiencePicker({ value, onChange, me }) {
  const others = TEAM.filter((m) => m.id !== me?.id);
  const all = others.every((m) => value.includes(m.id));
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="rp-audience">
      <button type="button" className={`chip ${all ? 'chip--ink' : 'chip--white'} rp-audience__chip`} onClick={() => onChange(all ? [me?.id].filter(Boolean) : EVERYONE)}>Everyone</button>
      {others.map((m) => <button type="button" key={m.id} className={`chip ${value.includes(m.id) ? `chip--${m.tone}` : 'chip--white'} rp-audience__chip`} onClick={() => toggle(m.id)} aria-pressed={value.includes(m.id)}>{value.includes(m.id) ? '✓ ' : ''}{m.name}</button>)}
    </div>
  );
}
const audienceLine = (r) => {
  if (!Array.isArray(r.audience)) return 'Everyone';
  const others = TEAM.filter((m) => m.id !== r.createdById && r.audience.includes(m.id));
  if (others.length === TEAM.length - (r.createdById ? 1 : 0)) return 'Everyone';
  return others.length ? others.map((m) => m.name).join(', ') : 'Only you';
};

function LoomDrawer({ onClose, onSave, me }) {
  const [form, setForm] = useState({ title: '', url: '', note: '', audience: EVERYONE });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const loom = parseLoom(form.url);
  const bad = form.url.trim() && !loom;
  const save = (e) => {
    e.preventDefault();
    if (!loom) return;
    onSave({ title: form.title, url: form.url, note: form.note.trim(), createdBy: me?.name ?? null, createdById: me?.id ?? null, audience: [...new Set([...form.audience, me?.id].filter(Boolean))] });
  };
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer rp-drawer" aria-label="Add a Loom">
        <div className="drawer__head">
          <div>
            <div className="eyebrow">Reports</div>
            <h2 className="drawer__title">Add a Loom</h2>
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <form className="drawer__body" onSubmit={save}>
          <label className="rp-field">
            <span className="eyebrow">Loom link</span>
            <input className="input" value={form.url} onChange={set('url')} placeholder="https://www.loom.com/share/…" autoFocus />
            {bad && <span className="rp-error">That is not a Loom link. Copy it from the Share button in Loom.</span>}
            {loom && <span className="muted" style={{ fontSize: '0.72rem' }}>Plays here on the page. The video must be shared as “anyone with the link” in Loom, or it asks the viewer to sign in.</span>}
          </label>
          <label className="rp-field">
            <span className="eyebrow">Title</span>
            <input className="input" value={form.title} onChange={set('title')} placeholder="Walkthrough of the December calendar" />
          </label>
          <label className="rp-field">
            <span className="eyebrow">Note (optional)</span>
            <textarea className="input rp-textarea" value={form.note} onChange={set('note')} placeholder="What it covers, who it is for" />
          </label>
          <div className="rp-field">
            <span className="eyebrow">Who can watch it</span>
            <AudiencePicker value={form.audience} onChange={(audience) => setForm((f) => ({ ...f, audience }))} me={me} />
            <span className="muted" style={{ fontSize: '0.72rem' }}>Only the people ticked see this Loom on their Reports page. You can change it on the card later.</span>
          </div>
          {loom && (
            <div className="rp-loom__player rp-loom__player--preview">
              <iframe src={loom.embed} title="Loom preview" allowFullScreen allow="autoplay; fullscreen; picture-in-picture" />
            </div>
          )}
          <div className="drawer__foot" style={{ padding: 0, borderTop: 0 }}>
            <button type="button" className="btn btn--light" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn" disabled={!loom}><Icon name="video" size={13} /> Add Loom</button>
          </div>
        </form>
      </aside>
    </>
  );
}

/** One Loom: a play tile until clicked, then the player inline. The newest one starts open. */
function LoomCard({ r, open, onToggle, onDelete, canEdit = true, me }) {
  const [picking, setPicking] = useState(false);
  return (
    <article className={`rp-loom ${open ? 'is-open' : ''}`}>
      {open
        ? <div className="rp-loom__player"><iframe src={r.loom.embed} title={r.title} allowFullScreen allow="autoplay; fullscreen; picture-in-picture" /></div>
        : (
          <button type="button" className="rp-loom__tile" onClick={onToggle} aria-label={`Play ${r.title}`}>
            <span className="rp-loom__play"><Icon name="video" size={20} /></span>
            <span>Play</span>
          </button>
        )}
      <div className="rp-loom__meta">
        <div className="rp-loom__title">{r.title}</div>
        <div className="muted rp-loom__sub">{fmtDay(r.createdAt)}{r.createdBy ? ` · ${r.createdBy}` : ''}{r.note ? ` · ${r.note}` : ''}</div>
        {canEdit && (
          <div className="rp-loom__who">
            <button type="button" className="link" onClick={() => setPicking((v) => !v)}><Icon name="users" size={12} /> {audienceLine(r)}{picking ? '' : ' · change'}</button>
            {picking && <AudiencePicker value={Array.isArray(r.audience) ? r.audience : EVERYONE} onChange={(a) => setReportAudience(r.id, [...new Set([...a, me?.id].filter(Boolean))])} me={me} />}
          </div>
        )}
        <div className="hstack rp-loom__tools">
          {open && <button type="button" className="btn btn--ghost btn--sm" onClick={onToggle}>Close player</button>}
          <a className="btn btn--light btn--sm" href={r.loom.url} target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={12} /> Open in Loom</a>
          {canEdit && <button type="button" className="btn btn--ghost btn--sm" onClick={() => onDelete(r)}>Delete</button>}
        </div>
      </div>
    </article>
  );
}

function UploadDrawer({ onClose, onSave, me, initialFile = null }) {
  const [form, setForm] = useState({ title: initialFile ? initialFile.name.replace(/\.[a-z0-9]+$/i, '') : '', period: `Week of ${weekLabelOf(weekKeyOf(new Date()))}`, note: '', link: '' });
  const [file, setFile] = useState(initialFile);
  const [cloud, setCloud] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { mediaConfig().then((c) => setCloud(Boolean(c.enabled))).catch(() => setCloud(false)); }, []);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const valid = Boolean(file || form.link.trim());
  const save = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true); setError('');
    try {
      let rec = null;
      if (file) {
        const pdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name);
        const [up, raw] = await Promise.all([uploadMedia(file, 'reports', { caption: form.title || file.name }), pdf ? uploadPdfOriginal(file, 'reports', { caption: form.title || file.name }) : null]);
        rec = { url: up.secure_url ?? up.url, name: file.name, bytes: file.size, type: file.type || up.resource_type, pages: up.pages ?? null, raw };
      } else {
        rec = { url: form.link.trim(), name: form.title.trim() || form.link.trim(), external: true, type: 'link' };
      }
      onSave({ title: form.title, file: rec, note: form.note, period: form.period, createdBy: me.id });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label="Upload a report">
        <div className="drawer__head">
          <div><h2 className="drawer__title">Upload a report</h2><div className="muted" style={{ fontSize: '0.74rem' }}>A custom-made PDF report, a sheet or a screenshot, or a link to one in Drive. PDFs preview right on the page.</div></div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <form className="drawer__body" onSubmit={save}>
          <label className="rp-field"><span className="eyebrow">Title</span><input className="input" value={form.title} onChange={set('title')} placeholder="November social report" autoFocus /></label>
          <label className="rp-field"><span className="eyebrow">Period</span><input className="input" value={form.period} onChange={set('period')} placeholder="Nov 2026" /></label>
          <label className="rp-field">
            <span className="eyebrow">File</span>
            <input className="input" type="file" accept=".pdf,.csv,.xlsx,.xls,.png,.jpg,.jpeg,.webp,.docx,.pptx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={cloud === false} />
            {initialFile && !file && <span className="muted" style={{ fontSize: '0.7rem' }}>Dropped file cleared. Pick it again or drop it on the list.</span>}
            {cloud === false && <span className="muted" style={{ fontSize: '0.7rem' }}>Cloudinary is not configured (or the API is off), so files cannot be stored. Paste a link instead.</span>}
            {file && <span className="muted" style={{ fontSize: '0.7rem' }}>{file.name} · {bytes(file.size)}</span>}
          </label>
          <label className="rp-field"><span className="eyebrow">Or a link</span><input className="input" value={form.link} onChange={set('link')} placeholder="https://drive.google.com/…" disabled={Boolean(file)} /></label>
          <label className="rp-field"><span className="eyebrow">Note</span><textarea className="input rp-textarea" rows={3} value={form.note} onChange={set('note')} placeholder="What it covers, who made it, anything to remember" /></label>
          {error && <div className="rp-error">{error}</div>}
          <div className="drawer__foot" style={{ padding: 0, borderTop: 0 }}>
            <button type="button" className="btn btn--light" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn" disabled={!valid || busy}>{busy ? 'Uploading…' : 'Save report'}</button>
          </div>
        </form>
      </aside>
    </>
  );
}

function GenerateDrawer({ onClose, onSave, metrics, sources, me, lastWeek }) {
  const [title, setTitle] = useState(`Marketing report · ${new Date().toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`);
  const [note, setNote] = useState('');
  const live = Object.values(sources).filter((s) => s === 'live').length;
  const filled = metrics.filter((x) => x.value != null).length;
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label="Generate a report">
        <div className="drawer__head">
          <div><h2 className="drawer__title">Generate a report</h2><div className="muted" style={{ fontSize: '0.74rem' }}>A snapshot of the live sources as they are right now.</div></div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <form className="drawer__body" onSubmit={(e) => { e.preventDefault(); onSave({ title, note, metrics, sources, createdBy: me.id }); }}>
          <label className="rp-field"><span className="eyebrow">Title</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus /></label>
          <div className="block">
            <div className="block__label">Sources</div>
            <div className="hstack" style={{ marginTop: 4 }}>
              {Object.entries(sources).map(([k, v]) => <span key={k} className={`chip ${v === 'live' ? 'chip--green' : v === 'loading' ? 'chip--yellow' : 'chip--coral'}`}>{SOURCE_LABEL[k]} · {v}</span>)}
              <span className="chip chip--white">Calendar · live</span>
            </div>
            {live < 3 && <div className="muted" style={{ fontSize: '0.72rem', marginTop: 6 }}>A source that is not live leaves its metrics empty in this report. Wait for it or start the API, then generate again.</div>}
          </div>
          <div className="block">
            <div className="block__label">Preview · {filled} of {metrics.length} metrics have a value{lastWeek ? ` · vs last week (${fmtDay(lastWeek.createdAt)})` : ' · first snapshot, no last week yet'}</div>
            <ul className="rp-preview">
              {SECTIONS.map((s) => {
                const rows = metrics.filter((x) => x.section === s.id);
                return (
                  <li key={s.id}>
                    <span className={`chip chip--${s.tone}`}>{s.label}</span>
                    <span className="rp-preview__vals">{rows.slice(0, 4).map((x) => {
                      const last = lastWeek ? metricOf(lastWeek, x.key) : null;
                      return <span key={x.key}><small>{x.label.split(' · ')[0]}</small><strong className="tabular">{fmtMetric(x)}</strong>{lastWeek && <Change mt={x} last={last} className="rp-change--sm" />}</span>;
                    })}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <label className="rp-field"><span className="eyebrow">Note</span><textarea className="input rp-textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Context for whoever reads it: campaigns that ran, anything unusual" /></label>
          <div className="drawer__foot" style={{ padding: 0, borderTop: 0 }}>
            <button type="button" className="btn btn--light" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn"><Icon name="sparkle" size={14} /> Save snapshot</button>
          </div>
        </form>
      </aside>
    </>
  );
}

function DetailDrawer({ report, previous, onClose, onDelete, onNote, canEdit }) {
  const [note, setNote] = useState(report.note ?? '');
  useEffect(() => setNote(report.note ?? ''), [report.id, report.note]);
  const [attaching, setAttaching] = useState(false);
  const [attachMsg, setAttachMsg] = useState('');
  const [preview, setPreview] = useState(null); // url of the PDF showing inline
  const [reader, setReader] = useState(null); // { url, pages, title } open full screen
  const attachRef = useRef(null);
  const onAttach = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttaching(true); setAttachMsg('');
    try {
      const [up, raw] = await Promise.all([uploadMedia(file, 'reports', { caption: `${report.title} · ${file.name}` }), uploadPdfOriginal(file, 'reports', { caption: `${report.title} · ${file.name}` })]);
      addAttachment(report.id, { url: up.secure_url ?? up.url, name: file.name, bytes: file.size, type: file.type || up.resource_type, pages: up.pages ?? null, raw });
      setAttachMsg(`Attached ${file.name}.`);
    } catch (err) {
      setAttachMsg(err.message);
    } finally {
      setAttaching(false);
      e.target.value = '';
    }
  };
  const attachments = report.attachments ?? [];
  const exportCsv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lastLabel = previous ? `Last week (${fmtDay(previous.createdAt)})` : 'Last week';
    const rows = [['Section', 'Metric', lastLabel, `This week (${fmtDay(report.createdAt)})`, 'Change', 'Change %', 'Raw value', 'Source']];
    report.metrics.forEach((mt) => {
      const last = previous ? metricOf(previous, mt.key) : null;
      const c = compareMetric(mt, last);
      rows.push([mt.section, mt.label, fmtMetric(last), fmtMetric(mt), c.text, c.rel ?? '', mt.value ?? '', mt.source]);
    });
    const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${report.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
  const print = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const sections = SECTIONS.map((s) => {
      const rows = report.metrics.filter((x) => x.section === s.id);
      if (!rows.length) return '';
      const cell = (mt) => { const last = previous ? metricOf(previous, mt.key) : null; const c = compareMetric(mt, last); const cls = c.good === true ? 'good' : c.good === false ? 'bad' : 'mut'; return `<tr><td>${esc(mt.label)}</td><td class="n mut">${esc(fmtMetric(last))}</td><td class="n"><b>${esc(fmtMetric(mt))}</b></td><td class="n ${cls}">${esc(c.text)}${c.rel ? ` <small>${esc(c.rel)}</small>` : ''}</td><td>${esc(SOURCE_LABEL[mt.source] ?? mt.source)}</td></tr>`; };
      return `<h2>${s.label}</h2><table><thead><tr><th>Metric</th><th class="n">Last week<br><small>${previous ? esc(fmtDay(previous.createdAt)) : '—'}</small></th><th class="n">This week<br><small>${esc(fmtDay(report.createdAt))}</small></th><th class="n">Change</th><th>Source</th></tr></thead><tbody>${rows.map(cell).join('')}</tbody></table>`;
    }).join('');
    w.document.write(`<!doctype html><title>${esc(report.title)}</title><style>body{font:13px/1.45 Poppins,system-ui,sans-serif;color:#141414;margin:32px;max-width:760px}h1{font-size:22px;margin:0 0 4px}h2{font-size:14px;margin:22px 0 6px;text-transform:uppercase;letter-spacing:.06em;color:#55524C}p.meta{color:#8B867D;margin:0 0 12px}table{width:100%;border-collapse:collapse}td,th{padding:6px 8px;border-bottom:1px solid #E3DCCF;text-align:left}th{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#8B867D}th small{display:block;text-transform:none;letter-spacing:0;font-weight:400}.n{text-align:right;font-variant-numeric:tabular-nums}.mut{color:#8B867D}.good{color:#5F7A2E}.bad{color:#B4472F}td small{color:#8B867D}@media print{body{margin:0}}</style><h1>${esc(report.title)}</h1><p class="meta">Nirvana Stays · ${esc(fmtWhen(report.createdAt))} · ${previous ? `this week vs last week (${esc(fmtDay(previous.createdAt))})` : 'first snapshot, no last week to compare'}</p>${report.note ? `<p>${esc(report.note)}</p>` : ''}${sections}`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };
  const isImage = report.file && /image|\.(png|jpe?g|webp|gif)(\?|$)/i.test(`${report.file.type ?? ''} ${report.file.url ?? ''}`);
  const filePdf = isPdf(report.file);
  const showing = preview ?? (filePdf && !report.file.external ? report.file.url : null);
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer rp-drawer" aria-label="Report">
        <div className="drawer__head">
          <div>
            <h2 className="drawer__title">{report.title}</h2>
            <div className="muted" style={{ fontSize: '0.74rem' }}>{report.kind === 'generated' ? 'Generated snapshot' : 'Uploaded'} · {fmtWhen(report.createdAt)}{report.createdBy ? ` · by ${report.createdBy}` : ''}{report.period ? ` · ${report.period}` : ` · week of ${weekLabelOf(weekKeyOf(report.createdAt))}`}</div>
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <div className="drawer__body">
          {report.kind === 'generated' && (
            <>
              <div className="hstack">
                {Object.entries(report.sources ?? {}).map(([k, v]) => <span key={k} className={`chip ${v === 'live' ? 'chip--green' : 'chip--coral'}`}>{SOURCE_LABEL[k]} · {v}</span>)}
                <span className="chip chip--white">{previous ? `This week vs last week · ${fmtDay(previous.createdAt)}` : 'First snapshot · no last week yet'}</span>
              </div>
              <div className="rp-metric rp-metric--head">
                <span />
                <span className="rp-metric__last">Last week<small>{weekLabel(previous, '—')}</small></span>
                <span className="rp-metric__value">This week<small>{fmtDay(report.createdAt)}</small></span>
                <span className="rp-metric__delta">Change</span>
              </div>
              {SECTIONS.map((s) => {
                const rows = report.metrics.filter((x) => x.section === s.id);
                if (!rows.length) return null;
                return (
                  <div key={s.id} className="rp-section">
                    <div className="rp-section__head"><span className={`chip chip--${s.tone}`}>{s.label}</span></div>
                    <ul className="rp-metrics">
                      {rows.map((mt) => {
                        const last = previous ? metricOf(previous, mt.key) : null;
                        return (
                          <li key={mt.key} className="rp-metric">
                            <span className="rp-metric__label">{mt.label}{mt.note && <small>{mt.note}</small>}</span>
                            <span className="rp-metric__last tabular">{fmtMetric(last)}</span>
                            <span className="rp-metric__value tabular">{fmtMetric(mt)}{mt.value == null && <small className="muted"> {SOURCE_LABEL[mt.source] ?? mt.source}</small>}</span>
                            <Change mt={mt} last={last} className="rp-metric__delta" />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </>
          )}
          {report.kind === 'upload' && report.file && (
            <div className="rp-file">
              {isImage ? <a href={report.file.url} target="_blank" rel="noreferrer"><img src={report.file.url} alt="" className="rp-file__img" /></a> : (
                <div className="rp-file__card">
                  <span className="row__icon"><Icon name="file" size={16} /></span>
                  <span className="row__main"><span className="row__title">{report.file.name ?? 'File'}</span><span className="row__meta">{report.file.external ? 'Link' : report.file.type ?? 'file'}{report.file.bytes ? ` · ${bytes(report.file.bytes)}` : ''}</span></span>
                </div>
              )}
              {filePdf && !report.file.external && <PdfPages url={report.file.url} pages={report.file.pages} title={report.title} />}
              {filePdf && !report.file.external && publicIdOf(report.file.url)
                ? (
                  <div className="hstack" style={{ gap: '0.4rem' }}>
                    <button type="button" className="btn" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setReader({ url: report.file.url, pages: report.file.pages, title: report.title, original: pdfFileUrl(report.file.raw, report.file.name) })}><Icon name="arrowUpRight" size={14} /> Open PDF full size</button>
                    {report.file.raw && <a className="btn btn--light" href={pdfFileUrl(report.file.raw, report.file.name, { download: true })}><Icon name="download" size={14} /> Download</a>}
                  </div>
                )
                : <a className="btn btn--block" href={report.file.url} target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={14} /> {report.file.external ? 'Open link' : 'Open file'}</a>}
            </div>
          )}
          <div className="rp-attach">
            <div className="spread">
              <span className="eyebrow">Attached PDFs{attachments.length ? ` · ${attachments.length}` : ''}</span>
              {canEdit && (
                <>
                  <input ref={attachRef} type="file" accept="application/pdf,.pdf" hidden onChange={onAttach} />
                  <button type="button" className="btn btn--light btn--sm" onClick={() => attachRef.current?.click()} disabled={attaching}><Icon name="file" size={12} /> {attaching ? 'Uploading…' : 'Attach PDF'}</button>
                </>
              )}
            </div>
            {attachments.length === 0 && <div className="muted" style={{ fontSize: '0.72rem' }}>{canEdit ? 'Attach a custom-made PDF report to this week. It previews here.' : 'No PDFs attached.'}</div>}
            {attachments.map((a) => (
              <div key={a.url} className="rp-attach__row">
                <span className="row__icon"><Icon name="file" size={14} /></span>
                <span className="row__main"><span className="row__title">{a.name}</span><span className="row__meta">{isPdf(a) ? 'PDF' : a.type ?? 'file'}{a.bytes ? ` · ${bytes(a.bytes)}` : ''}</span></span>
                {isPdf(a) && <button type="button" className="btn btn--light btn--sm" onClick={() => setPreview(showing === a.url ? null : a.url)}>{showing === a.url ? 'Showing' : 'Preview'}</button>}
                {isPdf(a) && publicIdOf(a.url)
                  ? <button type="button" className="btn btn--light btn--sm" onClick={() => setReader({ url: a.url, pages: a.pages, title: a.name, original: pdfFileUrl(a.raw, a.name) })} aria-label={`Open ${a.name} full size`}><Icon name="arrowUpRight" size={12} /></button>
                  : <a className="btn btn--light btn--sm" href={a.url} target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={12} /></a>}
                {canEdit && <button type="button" className="btn btn--ghost btn--sm" onClick={() => { if (window.confirm(`Remove ${a.name}? The file is deleted from Cloudinary too.`)) { removeAttachment(report.id, a.url); deleteMedia(publicIdOf(a.url)); if (a.raw) deleteMedia(a.raw, 'raw'); } }} aria-label={`Remove ${a.name}`}><Icon name="x" size={12} /></button>}
              </div>
            ))}
            {attachMsg && <div className="muted" style={{ fontSize: '0.72rem' }}>{attachMsg}</div>}
            {preview && preview !== report.file?.url && <PdfPages url={preview} pages={attachments.find((a) => a.url === preview)?.pages} title="Attached PDF" />}
          </div>
          <label className="rp-field"><span className="eyebrow">Note</span><textarea className="input rp-textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note !== (report.note ?? '')) onNote(report, note); }} placeholder="Saved when you click away" /></label>
        </div>
        <div className="drawer__foot">
          {onDelete && <button type="button" className="btn btn--light btn--sm" onClick={() => onDelete(report)}><Icon name="x" size={12} /> Delete</button>}
          <span style={{ flex: 1 }} />
          {report.kind === 'generated' && <button type="button" className="btn btn--light btn--sm" onClick={exportCsv}><Icon name="download" size={12} /> CSV</button>}
          {report.kind === 'generated' && <button type="button" className="btn btn--sm" onClick={print}><Icon name="file" size={12} /> Print / PDF</button>}
        </div>
      </aside>
      {reader && <PdfLightbox url={reader.url} pages={reader.pages} title={reader.title} original={reader.original} onClose={() => setReader(null)} />}
    </>
  );
}

/* ---------- page ---------- */

function Reports() {
  const { user } = useAuth();
  const me = memberFor(user);
  const ceo = user?.role === 'ceo'; // Yash and Khush read; Sean makes and deletes
  const ops = user?.role === 'ops'; // Kim watches the Looms Sean shares with her, nothing else
  const every = useReports();
  const list = useMemo(() => every.filter((r) => canSeeReport(r, me?.id) && (!ops || r.kind === 'loom')), [every, me?.id, ops]);
  const sync = useReportSync();
  const meta = useMeta();
  const klaviyo = useKlaviyo();
  const homes = useHomesLive();
  const posts = useSocialPosts();
  const [drawer, setDrawer] = useState(null); // 'upload' | 'generate' | 'loom' | { id }
  const [openLoom, setOpenLoom] = useState(null); // id of the Loom whose player is showing; null = newest
  const [filter, setFilter] = useState('all');
  const [week, setWeek] = useState('all'); // 'all' | week key (Monday)
  const [dropFile, setDropFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [trendKey, setTrendKey] = useState('email.bounceRate');
  const [toast, setToast] = useState(null);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 6000); return () => clearTimeout(t); }, [toast]);
  const notify = (text, undo) => setToast({ text, undo, key: Date.now() });
  // Cloudinary files of deleted reports wait here until the undo toast is gone, then they are destroyed.
  const purge = useRef([]);
  useEffect(() => { if (toast) return; const ids = purge.current; purge.current = []; ids.forEach((id) => deleteMedia(id.id ?? id, id.type ?? 'image')); }, [toast]);
  const filesOf = (r) => [
    r.file && !r.file.external ? publicIdOf(r.file.url) : null,
    r.file?.raw ? { id: r.file.raw, type: 'raw' } : null,
    ...(r.attachments ?? []).flatMap((a) => [publicIdOf(a.url), a.raw ? { id: a.raw, type: 'raw' } : null]),
  ].filter(Boolean);

  const metricsNow = useMemo(() => buildMetrics({ meta, klaviyo, homes, posts }), [meta, klaviyo, homes, posts]);
  const sources = sourcesOf({ meta, klaviyo, homes });
  const generated = list.filter((r) => r.kind === 'generated');
  const looms = list.filter((r) => r.kind === 'loom' && r.loom?.embed);
  const playing = openLoom === 'none' ? null : openLoom ?? looms[0]?.id ?? null;
  const thisWeek = weekKeyOf(new Date());
  const lastWeek = weekKeyOf(new Date(weekStart().getTime() - 1));
  const weeks = useMemo(() => {
    const keys = new Set(list.map((r) => weekKeyOf(r.createdAt)).filter(Boolean));
    keys.add(thisWeek);
    return [...keys].sort().reverse();
  }, [list, thisWeek]);
  const weekName = (k) => (k === thisWeek ? 'This week' : k === lastWeek ? 'Last week' : weekLabelOf(k));
  const shown = list.filter((r) => (filter === 'all' || r.kind === filter) && (week === 'all' || weekKeyOf(r.createdAt) === week));
  const onDrop = (e) => {
    e.preventDefault(); setDragging(false);
    if (ceo) return;
    const file = [...(e.dataTransfer?.files ?? [])].find((f) => /pdf/i.test(f.type) || /\.pdf$/i.test(f.name)) ?? e.dataTransfer?.files?.[0];
    if (file) { setDropFile(file); setDrawer('upload'); }
  };
  const openReport = typeof drawer === 'object' && drawer ? list.find((r) => r.id === drawer.id) : null;
  const previousOf = (r) => weekBefore(list, r);
  const lastWeekForNow = latestGenerated(list).latest; // what a snapshot taken now reads against

  const trendOptions = useMemo(() => {
    const keys = new Map();
    generated.forEach((r) => r.metrics.forEach((mt) => { if (!keys.has(mt.key)) keys.set(mt.key, mt); }));
    if (!keys.size) metricsNow.forEach((mt) => keys.set(mt.key, mt));
    return [...keys.values()];
  }, [generated, metricsNow]);
  const trendMetric = trendOptions.find((x) => x.key === trendKey) ?? trendOptions[0];
  const trendPoints = generated.slice().reverse().map((r) => ({ id: r.id, at: r.createdAt, title: r.title, value: metricOf(r, trendMetric?.key)?.value })).filter((p) => typeof p.value === 'number');

  const generate = (f) => {
    const r = addGeneratedReport(f);
    setDrawer({ id: r.id });
    notify(`Saved “${r.title}” with ${r.metrics.filter((x) => x.value != null).length} live metrics.`);
  };
  const addLoom = (f) => {
    const r = addLoomReport(f);
    if (!r) return;
    setDrawer(null);
    setOpenLoom(r.id);
    notify(`Added “${r.title}”.`);
  };
  const upload = (f) => {
    const r = addUploadedReport(f);
    setDrawer(null);
    notify(`Uploaded “${r.title}”.`);
  };
  const remove = (r) => {
    const before = reportSnapshot();
    const ids = filesOf(r);
    removeReport(r.id);
    setDrawer(null);
    purge.current = [...purge.current, ...ids];
    notify(`Deleted “${r.title}”${ids.length ? ' and its files' : ''}.`, () => { purge.current = purge.current.filter((id) => !ids.includes(id)); restoreReports(before); });
  };

  const keyNumbers = (r) => ['email.bounceRate', 'social.igViews', 'social.igReach28', 'email.openRate'].map((k) => metricOf(r, k)).filter((mt) => mt && mt.value != null).slice(0, 3);

  if (ops) {
    return (
      <div className="page rp">
        <div className="page-head">
          <div>
            <h1 className="page-head__title">Reports</h1>
            <p className="page-head__lede">Walkthrough videos Sean recorded for you. They play right here; no Loom account needed. New ones appear as soon as he shares them.</p>
          </div>
        </div>
        <Panel tone="white" title="Loom walkthroughs" sub={looms.length ? `${looms.length} video${looms.length === 1 ? '' : 's'}` : undefined}>
          {looms.length === 0
            ? <div className="empty">Nothing shared with you yet. When Sean records a walkthrough for you, it shows up here.</div>
            : <div className="rp-looms">{looms.map((r) => <LoomCard key={r.id} r={r} open={playing === r.id} onToggle={() => setOpenLoom(playing === r.id ? 'none' : r.id)} canEdit={false} me={me} />)}</div>}
        </Panel>
      </div>
    );
  }

  return (
    <div className="page rp">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Reports</h1>
          <p className="page-head__lede">One report a week: generate a snapshot of the live numbers (bounce rate, social views, reach, open rate, occupancy, posts, inbox), or upload a custom-made PDF. Filter by week to see one week at a time. Every report reads this week against last week, side by side, and the latest one shows on the dashboard.</p>
        </div>
        <div className="page-head__tools">
          <select className="input select rp-pick rp-week" value={week} onChange={(e) => setWeek(e.target.value)} aria-label="Week">
            <option value="all">All weeks</option>
            {weeks.map((k) => <option key={k} value={k}>{weekName(k)}{k === thisWeek || k === lastWeek ? ` · ${weekLabelOf(k)}` : ''}</option>)}
          </select>
          <div className="seg">{[['all', 'All'], ['generated', 'Generated'], ['upload', 'PDFs & files'], ['loom', 'Loom']].map(([k, l]) => <button type="button" key={k} className={`seg__btn ${filter === k ? 'is-active' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}</div>
          {!ceo && <button type="button" className="btn btn--light" onClick={() => setDrawer('loom')}><Icon name="video" size={14} /> Add Loom</button>}
          {!ceo && <button type="button" className="btn btn--light" onClick={() => { setDropFile(null); setDrawer('upload'); }}><Icon name="file" size={14} /> Upload PDF</button>}
          {!ceo && <button type="button" className="btn" onClick={() => setDrawer('generate')}><Icon name="sparkle" size={14} /> Generate report</button>}
        </div>
      </div>

      <div className="rp-layout">
        <div className="stack">
          <WeekCompare list={list} metricsNow={metricsNow} onOpen={(r) => setDrawer({ id: r.id })} onGenerate={() => setDrawer('generate')} canGenerate={!ceo} />

          <ReportHighlights tone="white" />

          <Panel tone="white" title="Loom walkthroughs" sub={looms.length ? `${looms.length} video${looms.length === 1 ? '' : 's'} · play here, no Loom account needed to watch` : 'Paste a Loom link and it plays right here'} action={ceo ? null : <button type="button" className="btn btn--light btn--sm" onClick={() => setDrawer('loom')}><Icon name="plus" size={12} strokeWidth={2.6} /> Add Loom</button>}>
            {looms.length === 0
              ? <div className="empty">{ceo ? 'No Loom walkthroughs from Sean yet.' : 'No Looms yet. Record one, click Share in Loom, paste the link here.'}</div>
              : <div className="rp-looms">{looms.map((r) => <LoomCard key={r.id} r={r} open={playing === r.id} onToggle={() => setOpenLoom(playing === r.id ? 'none' : r.id)} onDelete={remove} canEdit={!ceo} me={me} />)}</div>}
          </Panel>

          <Panel tone="white" flush title={week === 'all' ? 'All reports' : `${weekName(week)} · ${weekLabelOf(week)}`} sub={week === 'all' ? 'Grouped by week, Monday to Sunday' : undefined} action={<span className="hstack" style={{ gap: '0.4rem' }}>{week !== 'all' && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setWeek('all')}>All weeks</button>}<span className="chip chip--white">{shown.length}</span></span>} className={dragging ? 'is-dragover' : ''}>
            <div className="table-wrap" onDragOver={(e) => { if (!ceo) { e.preventDefault(); setDragging(true); } }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
              {dragging && <div className="rp-drop"><Icon name="file" size={22} /> Drop the PDF to upload it as this week&apos;s report</div>}
              <table className="table rp-table">
                <thead><tr><th>Date</th><th>Report</th><th>Kind</th><th>Key numbers</th><th>By</th><th /></tr></thead>
                <tbody>
                  {shown.map((r, i) => {
                    const wk = weekKeyOf(r.createdAt);
                    const head = week === 'all' && wk !== weekKeyOf(shown[i - 1]?.createdAt);
                    return (
                    <Fragment key={r.id}>
                    {head && <tr className="rp-week__row"><td colSpan={6}><span className={`chip ${wk === thisWeek ? 'chip--yellow' : 'chip--white'}`}>{weekName(wk)}</span><span className="muted">{weekLabelOf(wk)}</span><button type="button" className="link rp-week__only" onClick={() => setWeek(wk)}>Only this week</button></td></tr>}
                    <tr className="is-clickable" onClick={() => (r.kind === 'loom' ? setOpenLoom(r.id) : setDrawer({ id: r.id }))}>
                      <td style={{ fontWeight: 400 }}>{fmtDay(r.createdAt)}<span className="sub">{r.createdAt?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></td>
                      <td style={{ whiteSpace: 'normal', minWidth: 200 }}>{r.title}{r.note && <span className="sub">{r.note.slice(0, 80)}{r.note.length > 80 ? '…' : ''}</span>}</td>
                      <td><span className="hstack" style={{ gap: '0.3rem' }}><span className={`chip ${r.kind === 'generated' ? 'chip--green' : r.kind === 'loom' ? 'chip--pink' : isPdf(r.file) ? 'chip--coral' : 'chip--blue'}`}>{r.kind === 'generated' ? 'Snapshot' : r.kind === 'loom' ? 'Loom' : r.file?.external ? 'Link' : isPdf(r.file) ? 'PDF' : 'File'}</span>{r.attachments?.length > 0 && <span className="chip chip--coral" title={r.attachments.map((a) => a.name).join(', ')}><Icon name="file" size={10} /> {r.attachments.length}</span>}</span></td>
                      <td style={{ fontWeight: 400 }}>
                        {r.kind === 'generated'
                          ? <span className="rp-keys">{keyNumbers(r).map((mt) => { const prev = previousOf(r); return <span key={mt.key}><strong className="tabular">{fmtMetric(mt)}</strong><small>{mt.label.split(' · ')[0]}</small>{prev && <Change mt={mt} last={metricOf(prev, mt.key)} className="rp-change--sm" />}</span>; })}{keyNumbers(r).length === 0 && <span className="muted">no live sources at the time</span>}</span>
                          : r.kind === 'loom' ? <span className="muted">video walkthrough</span>
                          : <span className="muted">{r.period || r.file?.name || '—'}{r.file?.bytes ? ` · ${bytes(r.file.bytes)}` : ''}</span>}
                      </td>
                      <td style={{ fontWeight: 400 }} className="muted">{r.createdBy ?? '—'}</td>
                      <td className="num" onClick={(e) => e.stopPropagation()}>
                        {r.kind === 'upload' && r.file?.url && (isPdf(r.file) && !r.file.external
                          ? <button type="button" className="btn btn--light btn--sm" onClick={() => setDrawer({ id: r.id })}>Open</button>
                          : <a className="btn btn--light btn--sm" href={r.file.url} target="_blank" rel="noreferrer">Open</a>)}
                        {r.kind === 'loom' && <button type="button" className="btn btn--light btn--sm" onClick={() => { setOpenLoom(r.id); document.querySelector('.rp-looms')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>Play</button>}
                        {r.kind === 'generated' && <button type="button" className="btn btn--light btn--sm" onClick={() => setDrawer({ id: r.id })}>View</button>}
                        {!ceo && <button type="button" className="btn btn--ghost btn--sm rp-row__del" onClick={() => remove(r)} aria-label={`Delete ${r.title}`} title="Delete (undo for 6 seconds)"><Icon name="x" size={12} /></button>}
                      </td>
                    </tr>
                    </Fragment>
                    );
                  })}
                  {shown.length === 0 && <tr><td colSpan={6}><div className="empty">{list.length === 0 ? 'No reports yet. Generate the first snapshot or upload a PDF.' : week !== 'all' ? `Nothing for ${weekName(week).toLowerCase()} (${weekLabelOf(week)}) yet.${ceo ? '' : ' Generate a snapshot or drop a PDF here.'}` : 'Nothing in this filter.'}</div></td></tr>}
                </tbody>
              </table>
            </div>
            <div className="rp-store muted">
              <span><span className={`dot ${sync.status === 'live' ? 'dot--green' : sync.status === 'error' ? 'dot--coral' : sync.status === 'connecting' ? 'dot--yellow' : ''}`} /> {list.length} reports · {sync.mode === 'firebase' && sync.status === 'live' ? `shared via Firebase (${sync.project})` : sync.mode === 'firebase' && sync.status === 'connecting' ? 'connecting to Firebase…' : 'saved on this device'}</span>
            </div>
          </Panel>
        </div>

        <aside className="stack">
          <Panel tone="white" title="Trend" sub={generated.length < 2 ? 'Generate two or more snapshots to see a line' : `${generated.length} snapshots`} action={
            <select className="input select rp-pick" value={trendMetric?.key ?? ''} onChange={(e) => setTrendKey(e.target.value)} aria-label="Metric">
              {SECTIONS.map((s) => (
                <optgroup key={s.id} label={s.label}>
                  {trendOptions.filter((x) => x.section === s.id).map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                </optgroup>
              ))}
            </select>
          }>
            {trendMetric && <Trend points={trendPoints} fmt={(v) => fmtMetric({ ...trendMetric, value: v })} />}
          </Panel>

          <Panel tone="beige" title="Right now" sub={lastWeekForNow ? `Live, with the change since ${fmtDay(lastWeekForNow.createdAt)}` : 'What a snapshot would record this minute'}>
            <div className="hstack" style={{ marginBottom: '0.6rem' }}>
              {Object.entries(sources).map(([k, v]) => <span key={k} className={`chip ${v === 'live' ? 'chip--green' : v === 'loading' ? 'chip--yellow' : 'chip--coral'}`}>{SOURCE_LABEL[k]} · {v}</span>)}
            </div>
            <ul className="rp-now">
              {['email.bounceRate', 'social.igViews', 'social.igReach28', 'social.igFollowers', 'email.openRate', 'inbox.open'].map((k) => { const mt = metricsNow.find((x) => x.key === k); if (!mt) return null; const last = lastWeekForNow ? metricOf(lastWeekForNow, k) : null; return <li key={k}><span>{mt.label}</span><span className="rp-now__vals"><strong className="tabular">{fmtMetric(mt)}</strong>{lastWeekForNow && <Change mt={mt} last={last} className="rp-change--sm" />}</span></li>; })}
            </ul>
            {sources.meta !== 'live' && <div className="muted" style={{ fontSize: '0.72rem', marginTop: 6 }}>{meta.note || 'Meta is not live; social and inbox metrics will be empty.'}</div>}
          </Panel>

          <Panel tone="beige" title="Where this shows">
            <p className="muted" style={{ fontSize: '0.78rem', lineHeight: 1.5, margin: 0 }}>The newest snapshot&apos;s headline numbers sit on the <Link to="/pms" className="link">dashboard</Link> as a &ldquo;Latest report&rdquo; panel, this week next to last week with the change. Generate one a week, same day each week, and the comparison stays fair.</p>
          </Panel>
        </aside>
      </div>

      {drawer === 'upload' && <UploadDrawer me={me} initialFile={dropFile} onClose={() => { setDrawer(null); setDropFile(null); }} onSave={(f) => { upload(f); setDropFile(null); }} />}
      {drawer === 'loom' && <LoomDrawer me={me} onClose={() => setDrawer(null)} onSave={addLoom} />}
      {drawer === 'generate' && <GenerateDrawer me={me} metrics={metricsNow} sources={sources} lastWeek={lastWeekForNow} onClose={() => setDrawer(null)} onSave={generate} />}
      {openReport && <DetailDrawer report={openReport} previous={openReport.kind === 'generated' ? previousOf(openReport) : null} canEdit={!ceo} onClose={() => setDrawer(null)} onDelete={ceo ? null : remove} onNote={(r, note) => { updateReport(r.id, { note }); notify('Note saved.'); }} />}
      {toast && <div className="rp-toast" role="status" key={toast.key}><span>{toast.text}</span>{toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}</div>}
    </div>
  );
}

export default Reports;
