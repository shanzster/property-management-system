import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import ReportHighlights from '../../components/pms/ReportHighlights/ReportHighlights';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import { useSocialPosts } from '../../data/socialStore';
import { useReports, useReportSync, addGeneratedReport, addUploadedReport, removeReport, updateReport, reportSnapshot, restoreReports, metricOf, deltaOf } from '../../data/reportStore';
import { useMeta } from '../../services/meta';
import { useKlaviyo } from '../../services/klaviyo';
import { useHomesLive } from '../../services/hospitable';
import { mediaConfig, uploadMedia } from '../../services/media';
import { buildMetrics, sourcesOf, fmtMetric, fmtDelta, SECTIONS, LOWER_IS_BETTER } from '../../services/reportBuilder';
import './Reports.css';

const fmtWhen = (d) => d?.toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) ?? '';
const fmtDay = (d) => d?.toLocaleDateString([], { month: 'short', day: 'numeric' }) ?? '';
const bytes = (n) => (n == null ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const SOURCE_LABEL = { meta: 'Meta', klaviyo: 'Klaviyo', hospitable: 'Hospitable', calendar: 'Calendar', inbox: 'Inbox', sample: 'sample', off: 'off' };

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

function UploadDrawer({ onClose, onSave, me }) {
  const [form, setForm] = useState({ title: '', period: '', note: '', link: '' });
  const [file, setFile] = useState(null);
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
        const up = await uploadMedia(file, 'reports', { caption: form.title || file.name });
        rec = { url: up.secure_url ?? up.url, name: file.name, bytes: file.size, type: file.type || up.resource_type };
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
          <div><h2 className="drawer__title">Upload a report</h2><div className="muted" style={{ fontSize: '0.74rem' }}>A PDF, sheet or screenshot, or a link to one in Drive.</div></div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <form className="drawer__body" onSubmit={save}>
          <label className="rp-field"><span className="eyebrow">Title</span><input className="input" value={form.title} onChange={set('title')} placeholder="November social report" autoFocus /></label>
          <label className="rp-field"><span className="eyebrow">Period</span><input className="input" value={form.period} onChange={set('period')} placeholder="Nov 2026" /></label>
          <label className="rp-field">
            <span className="eyebrow">File</span>
            <input className="input" type="file" accept=".pdf,.csv,.xlsx,.xls,.png,.jpg,.jpeg,.webp,.docx,.pptx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={cloud === false} />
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

function GenerateDrawer({ onClose, onSave, metrics, sources, me }) {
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
            <div className="block__label">Preview · {filled} of {metrics.length} metrics have a value</div>
            <ul className="rp-preview">
              {SECTIONS.map((s) => {
                const rows = metrics.filter((x) => x.section === s.id);
                return (
                  <li key={s.id}>
                    <span className={`chip chip--${s.tone}`}>{s.label}</span>
                    <span className="rp-preview__vals">{rows.slice(0, 4).map((x) => <span key={x.key}><small>{x.label.split(' · ')[0]}</small><strong className="tabular">{fmtMetric(x)}</strong></span>)}</span>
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

function DetailDrawer({ report, previous, onClose, onDelete, onNote }) {
  const [note, setNote] = useState(report.note ?? '');
  useEffect(() => setNote(report.note ?? ''), [report.id, report.note]);
  const exportCsv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Section', 'Metric', 'Value', 'Formatted', 'Source', 'Change vs previous']];
    report.metrics.forEach((mt) => rows.push([mt.section, mt.label, mt.value ?? '', fmtMetric(mt), mt.source, fmtDelta(mt, previous ? deltaOf(report, previous, mt.key) : null) ?? '']));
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
      return `<h2>${s.label}</h2><table><thead><tr><th>Metric</th><th>Value</th><th>Change</th><th>Source</th></tr></thead><tbody>${rows.map((mt) => `<tr><td>${esc(mt.label)}</td><td class="n">${esc(fmtMetric(mt))}</td><td class="n">${esc(fmtDelta(mt, previous ? deltaOf(report, previous, mt.key) : null) ?? '')}</td><td>${esc(SOURCE_LABEL[mt.source] ?? mt.source)}</td></tr>`).join('')}</tbody></table>`;
    }).join('');
    w.document.write(`<!doctype html><title>${esc(report.title)}</title><style>body{font:13px/1.45 Poppins,system-ui,sans-serif;color:#141414;margin:32px;max-width:760px}h1{font-size:22px;margin:0 0 4px}h2{font-size:14px;margin:22px 0 6px;text-transform:uppercase;letter-spacing:.06em;color:#55524C}p.meta{color:#8B867D;margin:0 0 12px}table{width:100%;border-collapse:collapse}td,th{padding:6px 8px;border-bottom:1px solid #E3DCCF;text-align:left}th{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#8B867D}.n{text-align:right;font-variant-numeric:tabular-nums}@media print{body{margin:0}}</style><h1>${esc(report.title)}</h1><p class="meta">Nirvana Stays · ${esc(fmtWhen(report.createdAt))}${previous ? ` · changes vs ${esc(fmtDay(previous.createdAt))}` : ''}</p>${report.note ? `<p>${esc(report.note)}</p>` : ''}${sections}`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };
  const isImage = report.file && /image|\.(png|jpe?g|webp|gif)(\?|$)/i.test(`${report.file.type ?? ''} ${report.file.url ?? ''}`);
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer rp-drawer" aria-label="Report">
        <div className="drawer__head">
          <div>
            <h2 className="drawer__title">{report.title}</h2>
            <div className="muted" style={{ fontSize: '0.74rem' }}>{report.kind === 'generated' ? 'Generated snapshot' : 'Uploaded'} · {fmtWhen(report.createdAt)}{report.createdBy ? ` · by ${report.createdBy}` : ''}{report.period ? ` · ${report.period}` : ''}</div>
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <div className="drawer__body">
          {report.kind === 'generated' && (
            <>
              <div className="hstack">
                {Object.entries(report.sources ?? {}).map(([k, v]) => <span key={k} className={`chip ${v === 'live' ? 'chip--green' : 'chip--coral'}`}>{SOURCE_LABEL[k]} · {v}</span>)}
                {previous && <span className="chip chip--white">Changes vs {fmtDay(previous.createdAt)}</span>}
              </div>
              {SECTIONS.map((s) => {
                const rows = report.metrics.filter((x) => x.section === s.id);
                if (!rows.length) return null;
                return (
                  <div key={s.id} className="rp-section">
                    <div className="rp-section__head"><span className={`chip chip--${s.tone}`}>{s.label}</span></div>
                    <ul className="rp-metrics">
                      {rows.map((mt) => {
                        const d = previous ? deltaOf(report, previous, mt.key) : null;
                        const good = d == null || d === 0 ? null : (LOWER_IS_BETTER.has(mt.key) ? d < 0 : d > 0);
                        return (
                          <li key={mt.key} className="rp-metric">
                            <span className="rp-metric__label">{mt.label}{mt.note && <small>{mt.note}</small>}</span>
                            <span className="rp-metric__value tabular">{fmtMetric(mt)}{mt.value == null && <small className="muted"> {SOURCE_LABEL[mt.source] ?? mt.source}</small>}</span>
                            <span className={`rp-metric__delta ${good === true ? 'is-good' : good === false ? 'is-bad' : ''}`}>{d != null && d !== 0 ? fmtDelta(mt, d) : ''}</span>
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
              <a className="btn btn--block" href={report.file.url} target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={14} /> {report.file.external ? 'Open link' : 'Open file'}</a>
            </div>
          )}
          <label className="rp-field"><span className="eyebrow">Note</span><textarea className="input rp-textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note !== (report.note ?? '')) onNote(report, note); }} placeholder="Saved when you click away" /></label>
        </div>
        <div className="drawer__foot">
          <button type="button" className="btn btn--light btn--sm" onClick={() => onDelete(report)}><Icon name="x" size={12} /> Delete</button>
          <span style={{ flex: 1 }} />
          {report.kind === 'generated' && <button type="button" className="btn btn--light btn--sm" onClick={exportCsv}><Icon name="download" size={12} /> CSV</button>}
          {report.kind === 'generated' && <button type="button" className="btn btn--sm" onClick={print}><Icon name="file" size={12} /> Print / PDF</button>}
        </div>
      </aside>
    </>
  );
}

/* ---------- page ---------- */

function Reports() {
  const { user } = useAuth();
  const me = memberFor(user);
  const list = useReports();
  const sync = useReportSync();
  const meta = useMeta();
  const klaviyo = useKlaviyo();
  const homes = useHomesLive();
  const posts = useSocialPosts();
  const [drawer, setDrawer] = useState(null); // 'upload' | 'generate' | { id }
  const [filter, setFilter] = useState('all');
  const [trendKey, setTrendKey] = useState('email.bounceRate');
  const [toast, setToast] = useState(null);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 6000); return () => clearTimeout(t); }, [toast]);
  const notify = (text, undo) => setToast({ text, undo, key: Date.now() });

  const metricsNow = useMemo(() => buildMetrics({ meta, klaviyo, homes, posts }), [meta, klaviyo, homes, posts]);
  const sources = sourcesOf({ meta, klaviyo, homes });
  const generated = list.filter((r) => r.kind === 'generated');
  const shown = list.filter((r) => filter === 'all' || r.kind === filter);
  const openReport = typeof drawer === 'object' && drawer ? list.find((r) => r.id === drawer.id) : null;
  const previousOf = (r) => generated[generated.findIndex((x) => x.id === r.id) + 1] ?? null;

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
  const upload = (f) => {
    const r = addUploadedReport(f);
    setDrawer(null);
    notify(`Uploaded “${r.title}”.`);
  };
  const remove = (r) => {
    const before = reportSnapshot();
    removeReport(r.id);
    setDrawer(null);
    notify(`Deleted “${r.title}”.`, () => restoreReports(before));
  };

  const keyNumbers = (r) => ['email.bounceRate', 'social.igViews', 'social.igReach28', 'email.openRate'].map((k) => metricOf(r, k)).filter((mt) => mt && mt.value != null).slice(0, 3);

  return (
    <div className="page rp">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Reports</h1>
          <p className="page-head__lede">Generate a snapshot of the live numbers (bounce rate, social views, reach, open rate, occupancy, posts, inbox) or upload a report someone made. Snapshots build a trend over time, and the latest one shows on the dashboard.</p>
        </div>
        <div className="page-head__tools">
          <div className="seg">{[['all', 'All'], ['generated', 'Generated'], ['upload', 'Uploaded']].map(([k, l]) => <button type="button" key={k} className={`seg__btn ${filter === k ? 'is-active' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}</div>
          <button type="button" className="btn btn--light" onClick={() => setDrawer('upload')}><Icon name="file" size={14} /> Upload report</button>
          <button type="button" className="btn" onClick={() => setDrawer('generate')}><Icon name="sparkle" size={14} /> Generate report</button>
        </div>
      </div>

      <div className="rp-layout">
        <div className="stack">
          <ReportHighlights tone="white" />

          <Panel tone="white" flush title="All reports" action={<span className="chip chip--white">{shown.length}</span>}>
            <div className="table-wrap">
              <table className="table rp-table">
                <thead><tr><th>Date</th><th>Report</th><th>Kind</th><th>Key numbers</th><th>By</th><th /></tr></thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.id} className="is-clickable" onClick={() => setDrawer({ id: r.id })}>
                      <td style={{ fontWeight: 400 }}>{fmtDay(r.createdAt)}<span className="sub">{r.createdAt?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></td>
                      <td style={{ whiteSpace: 'normal', minWidth: 200 }}>{r.title}{r.note && <span className="sub">{r.note.slice(0, 80)}{r.note.length > 80 ? '…' : ''}</span>}</td>
                      <td><span className={`chip ${r.kind === 'generated' ? 'chip--green' : 'chip--blue'}`}>{r.kind === 'generated' ? 'Snapshot' : r.file?.external ? 'Link' : 'File'}</span></td>
                      <td style={{ fontWeight: 400 }}>
                        {r.kind === 'generated'
                          ? <span className="rp-keys">{keyNumbers(r).map((mt) => <span key={mt.key}><strong className="tabular">{fmtMetric(mt)}</strong><small>{mt.label.split(' · ')[0]}</small></span>)}{keyNumbers(r).length === 0 && <span className="muted">no live sources at the time</span>}</span>
                          : <span className="muted">{r.period || r.file?.name || '—'}{r.file?.bytes ? ` · ${bytes(r.file.bytes)}` : ''}</span>}
                      </td>
                      <td style={{ fontWeight: 400 }} className="muted">{r.createdBy ?? '—'}</td>
                      <td className="num" onClick={(e) => e.stopPropagation()}>
                        {r.kind === 'upload' && r.file?.url && <a className="btn btn--light btn--sm" href={r.file.url} target="_blank" rel="noreferrer">Open</a>}
                        {r.kind === 'generated' && <button type="button" className="btn btn--light btn--sm" onClick={() => setDrawer({ id: r.id })}>View</button>}
                      </td>
                    </tr>
                  ))}
                  {shown.length === 0 && <tr><td colSpan={6}><div className="empty">{list.length === 0 ? 'No reports yet. Generate the first snapshot or upload one.' : 'Nothing in this filter.'}</div></td></tr>}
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

          <Panel tone="beige" title="Right now" sub="What a snapshot would record this minute">
            <div className="hstack" style={{ marginBottom: '0.6rem' }}>
              {Object.entries(sources).map(([k, v]) => <span key={k} className={`chip ${v === 'live' ? 'chip--green' : v === 'loading' ? 'chip--yellow' : 'chip--coral'}`}>{SOURCE_LABEL[k]} · {v}</span>)}
            </div>
            <ul className="rp-now">
              {['email.bounceRate', 'social.igViews', 'social.igReach28', 'social.igFollowers', 'email.openRate', 'inbox.open'].map((k) => { const mt = metricsNow.find((x) => x.key === k); return mt ? <li key={k}><span>{mt.label}</span><strong className="tabular">{fmtMetric(mt)}</strong></li> : null; })}
            </ul>
            {sources.meta !== 'live' && <div className="muted" style={{ fontSize: '0.72rem', marginTop: 6 }}>{meta.note || 'Meta is not live; social and inbox metrics will be empty.'}</div>}
          </Panel>

          <Panel tone="beige" title="Where this shows">
            <p className="muted" style={{ fontSize: '0.78rem', lineHeight: 1.5, margin: 0 }}>The newest snapshot&apos;s headline numbers sit on the <Link to="/pms" className="link">dashboard</Link> as a &ldquo;Latest report&rdquo; panel, with the change since the snapshot before. Generate one a week and the trend line here fills in.</p>
          </Panel>
        </aside>
      </div>

      {drawer === 'upload' && <UploadDrawer me={me} onClose={() => setDrawer(null)} onSave={upload} />}
      {drawer === 'generate' && <GenerateDrawer me={me} metrics={metricsNow} sources={sources} onClose={() => setDrawer(null)} onSave={generate} />}
      {openReport && <DetailDrawer report={openReport} previous={openReport.kind === 'generated' ? previousOf(openReport) : null} onClose={() => setDrawer(null)} onDelete={remove} onNote={(r, note) => { updateReport(r.id, { note }); notify('Note saved.'); }} />}
      {toast && <div className="rp-toast" role="status" key={toast.key}><span>{toast.text}</span>{toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}</div>}
    </div>
  );
}

export default Reports;
