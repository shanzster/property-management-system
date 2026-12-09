import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { sopDocs } from '../../services/sop';
import './Library.css';

const TAG_TONE = { ALL: '', A22: 'yellow', SAM: 'pink' };
const KIND_TONE = { POLICY: 'ink', SOP: 'blue', REFERENCE: '' };
const kindLabel = (k) => (k ? k.charAt(0) + k.slice(1).toLowerCase() : '—');

/**
 * The SOP library as it really is: every document in the index the "Ask the
 * SOPs" bot answers from (server/data/sop-index.json, built from the Drive
 * folder). Titles, kinds, tags and folders come from the files themselves;
 * there is no invented version or approval state.
 */
function Library() {
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [tag, setTag] = useState('ALL');
  const [kind, setKind] = useState('all');
  const [state, setState] = useState({ status: 'loading', docs: [], builtAt: null, error: '' });

  useEffect(() => {
    let on = true;
    sopDocs()
      .then((r) => { if (on) setState({ status: 'ready', docs: r.docs ?? [], builtAt: r.builtAt ?? null, error: '' }); })
      .catch((e) => { if (on) setState({ status: 'error', docs: [], builtAt: null, error: e.message }); });
    return () => { on = false; };
  }, []);

  const docs = state.docs;
  const kinds = useMemo(() => [...new Set(docs.map((d) => d.kind).filter(Boolean))], [docs]);
  const shown = docs.filter((d) =>
    (tag === 'ALL' || d.tag === tag || d.tag === 'ALL') &&
    (kind === 'all' || d.kind === kind) &&
    (!query || d.title.toLowerCase().includes(query.toLowerCase()))
  );
  const byCategory = useMemo(() => {
    const m = new Map();
    docs.forEach((d) => m.set(d.category ?? 'Other', (m.get(d.category ?? 'Other') ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [docs]);

  return (
    <div className="page page--rail lib">
      <div className="page__main">
        <div className="page-head">
          <div>
            <h1 className="page-head__title">SOP library</h1>
            <p className="page-head__lede">Every policy, SOP and reference document the PMS has indexed from the Drive folder. Open one here to read it section by section, or ask the SOPs a question and get an answer with the exact passage cited.</p>
          </div>
          <div className="page-head__tools">
            {state.status === 'ready' && <span className="chip chip--green">{docs.length} documents{state.builtAt ? ` · indexed ${new Date(state.builtAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : ''}</span>}
            <Link to="/pms/ask" className="btn"><Icon name="sparkle" size={14} /> Ask the SOPs</Link>
          </div>
        </div>

        <div className="filters">
          <input className="input" placeholder="Search titles" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search documents" />
          <div className="seg">
            {['ALL', 'A22', 'SAM'].map((t) => <button type="button" key={t} className={`seg__btn ${tag === t ? 'is-active' : ''}`} onClick={() => setTag(t)}>{t}</button>)}
          </div>
          {kinds.length > 1 && (
            <div className="seg">
              <button type="button" className={`seg__btn ${kind === 'all' ? 'is-active' : ''}`} onClick={() => setKind('all')}>Any type</button>
              {kinds.map((k) => <button type="button" key={k} className={`seg__btn ${kind === k ? 'is-active' : ''}`} onClick={() => setKind(k)}>{kindLabel(k)}</button>)}
            </div>
          )}
        </div>

        <Panel tone="white" flush>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Title</th><th>Type</th><th>Tag</th><th>Folder</th><th className="num">Sections</th><th className="num">Words</th><th /></tr></thead>
              <tbody>
                {shown.map((d) => (
                  <tr key={d.id}>
                    <td style={{ whiteSpace: 'normal', minWidth: 220 }}>{d.title}</td>
                    <td><span className={`chip ${KIND_TONE[d.kind] ? `chip--${KIND_TONE[d.kind]}` : ''}`}>{kindLabel(d.kind)}</span></td>
                    <td><span className={`chip ${TAG_TONE[d.tag] ? `chip--${TAG_TONE[d.tag]}` : ''}`}>{d.tag ?? 'ALL'}</span></td>
                    <td className="muted">{d.category ?? '—'}</td>
                    <td className="num">{d.sections ?? '—'}</td>
                    <td className="num">{d.words != null ? d.words.toLocaleString() : '—'}</td>
                    <td className="num"><Link className="btn btn--light btn--sm" to={`/pms/ask?q=${encodeURIComponent(`What does “${d.title}” say?`)}`}><Icon name="sparkle" size={12} /> Read</Link></td>
                  </tr>
                ))}
                {state.status === 'loading' && <tr><td colSpan={7} className="empty">Loading the index…</td></tr>}
                {state.status === 'error' && <tr><td colSpan={7} className="empty">The SOP index is not available: {state.error}</td></tr>}
                {state.status === 'ready' && shown.length === 0 && <tr><td colSpan={7} className="empty">No documents match.</td></tr>}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <aside className="page__rail">
        <Panel tone="beige" title="By folder" sub="How the library is organised">
          <ul className="rows">
            {byCategory.map(([cat, n]) => (
              <li key={cat} className="row row--static">
                <span className="row__main"><span className="row__title">{cat}</span></span>
                <span className="chip chip--white">{n}</span>
              </li>
            ))}
            {byCategory.length === 0 && <li className="empty">{state.status === 'loading' ? 'Loading…' : 'Nothing indexed.'}</li>}
          </ul>
        </Panel>
        <Panel tone="pink" shape="star" title="Where the files live" sub="The PMS never stores a copy">
          <p className="muted" style={{ margin: 0, fontSize: '0.78rem', lineHeight: 1.5 }}>The documents are the .docx files in the SOP Drive folder. Re-run the indexer after editing one there and the library and the bot pick up the change.</p>
        </Panel>
      </aside>
    </div>
  );
}

export default Library;
