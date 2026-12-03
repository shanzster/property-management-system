import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { DOCUMENTS, LAUNCH_COMPLETENESS } from '../../data/admin';
import './Library.css';

const TAG_TONE = { ALL: '', A22: 'yellow', SAM: 'pink' };
const TYPE_TONE = { Policy: 'ink', SOP: 'blue', Reference: '' };
const STATUS_TONE = { Draft: 'white', 'In review': 'pink', Approved: 'green' };

function Library() {
  const [tag, setTag] = useState('ALL');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [docs, setDocs] = useState(DOCUMENTS);

  const shown = docs.filter((d) =>
    (tag === 'ALL' || d.tag === tag || d.tag === 'ALL') &&
    (type === 'all' || d.type === type) &&
    (status === 'all' || d.status === status) &&
    (!query || d.title.toLowerCase().includes(query.toLowerCase()))
  );
  const inReview = docs.filter((d) => d.status === 'In review');
  const approve = (id) => setDocs((xs) => xs.map((d) => (d.id === id ? { ...d, status: 'Approved', approvedBy: 'Sean', approvedAt: new Date().toISOString().slice(0, 10) } : d)));

  return (
    <div className="page page--rail lib">
      <div className="page__main">
        <div className="page-head">
          <div>
            <h1 className="page-head__title">SOP library</h1>
            <p className="page-head__lede">Every policy, SOP and reference doc with its tag, version and approval state. The PMS links to Drive and never stores a copy.</p>
          </div>
          <div className="page-head__tools">
            <button type="button" className="btn"><Icon name="plus" size={14} strokeWidth={2.4} /> Register document</button>
          </div>
        </div>

        <div className="filters">
          <input className="input" placeholder="Search titles" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search documents" />
          <div className="seg">
            {['ALL', 'A22', 'SAM'].map((t) => <button type="button" key={t} className={`seg__btn ${tag === t ? 'is-active' : ''}`} onClick={() => setTag(t)}>{t}</button>)}
          </div>
          <div className="seg">
            {[['all', 'Any type'], ['Policy', 'Policy'], ['SOP', 'SOP'], ['Reference', 'Reference']].map(([k, l]) => <button type="button" key={k} className={`seg__btn ${type === k ? 'is-active' : ''}`} onClick={() => setType(k)}>{l}</button>)}
          </div>
          <div className="seg">
            {[['all', 'Any status'], ['Draft', 'Draft'], ['In review', 'In review'], ['Approved', 'Approved']].map(([k, l]) => <button type="button" key={k} className={`seg__btn ${status === k ? 'is-active' : ''}`} onClick={() => setStatus(k)}>{l}</button>)}
          </div>
        </div>

        <Panel tone="white" flush>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Title</th><th>Type</th><th>Tag</th><th className="num">Version</th><th>Approved</th><th>Status</th><th /></tr></thead>
              <tbody>
                {shown.map((d) => (
                  <tr key={d.id}>
                    <td>{d.title}</td>
                    <td><span className={`chip ${TYPE_TONE[d.type] ? `chip--${TYPE_TONE[d.type]}` : ''}`}>{d.type}</span></td>
                    <td><span className={`chip ${TAG_TONE[d.tag] ? `chip--${TAG_TONE[d.tag]}` : ''}`}>{d.tag}</span></td>
                    <td className="num">v{d.version}</td>
                    <td className="muted">{d.approvedBy ? `${d.approvedBy} · ${d.approvedAt}` : '—'}</td>
                    <td><span className={`chip chip--${STATUS_TONE[d.status]}`}>{d.status}</span></td>
                    <td className="num"><a className="btn btn--light btn--sm" href="https://drive.google.com" target="_blank" rel="noreferrer"><Icon name="link" size={12} /> Open in Drive</a></td>
                  </tr>
                ))}
                {shown.length === 0 && <tr><td colSpan={7} className="empty">No documents match.</td></tr>}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <aside className="page__rail">
        <Panel tone="beige" title="Per-property completeness" sub="Launch documents approved">
          <div className="lib-completeness">
            {LAUNCH_COMPLETENESS.map((p) => (
              <div key={p.tag}>
                <div className="spread" style={{ fontSize: '0.78rem', marginBottom: '0.25rem' }}>
                  <span><span className={`chip chip--${p.tone}`}>{p.tag}</span> {p.name}</span>
                  <strong>{p.done}/{p.total}</strong>
                </div>
                <div className="bar"><span className={`bar__fill bar__fill--${p.tone}`} style={{ width: `${(p.done / p.total) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel tone="pink" shape="star" title="Awaiting your approval" sub="Only the CEO moves a document to Approved">
          <ul className="rows">
            {inReview.map((d) => (
              <li key={d.id} className="row row--static" style={{ background: 'color-mix(in srgb, var(--cc-raise) 60%, transparent)' }}>
                <span className="row__main"><span className="row__title">{d.title}</span><span className="row__meta">v{d.version} · {d.tag}</span></span>
                <button type="button" className="btn btn--sm" onClick={() => approve(d.id)}>Approve</button>
              </li>
            ))}
            {inReview.length === 0 && <li className="empty">Nothing in review.</li>}
          </ul>
        </Panel>
      </aside>
    </div>
  );
}

export default Library;
