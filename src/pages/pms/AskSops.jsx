/**
 * /pms/ask — Ask the SOPs. A chat with the SOP library: Kim types a question,
 * the API finds the matching SOP sections, Claude answers from them only, and
 * every answer names the SOP and section it came from. Clicking a source opens
 * that section's text beside the chat.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import { askSops, sopDocs, sopSection } from '../../services/sop';
import './AskSops.css';

const STARTERS = [
  'Where is the Wi-Fi info and what do I do if it is down?',
  'A guest is locked out. What do I do?',
  'How much can I spend without Owner approval?',
  'How do I handle a 1-star review?',
  'What are the early check-in rules at Altitude 22?',
  'What has to happen before a direct-booking guest gets door codes?',
];

const KIND_TONE = { POLICY: 'ink', SOP: 'blue', REFERENCE: 'white', ARCHIVED: 'white' };
const TAG_TONE = { A22: 'yellow', SAM: 'pink', ALL: 'ghost' };
const kindLabel = (k) => ({ SOP: 'SOP', POLICY: 'Policy', REFERENCE: 'Ref', ARCHIVED: 'Archived' })[k] ?? k;

function SourceChip({ s, onOpen, active }) {
  return (
    <button type="button" className={`ask-src ${active ? 'is-active' : ''}`} onClick={() => onOpen(s)} title="Open this section">
      <span className={`chip chip--${KIND_TONE[s.kind] ?? 'white'} ask-src__kind`}>{kindLabel(s.kind)}</span>
      <span className={`chip chip--${TAG_TONE[s.tag] ?? 'ghost'} ask-src__tag`}>{s.tag}</span>
      <span className="ask-src__title">{s.title}</span>
      {s.section && <span className="ask-src__section">› {s.section}</span>}
    </button>
  );
}

function BotTurn({ turn, onOpen, activeKey, onAsk }) {
  if (turn.pending) {
    return (
      <div className="ask-turn ask-turn--bot">
        <span className="ask-avatar"><Icon name="sparkle" size={14} /></span>
        <div className="ask-bubble ask-bubble--bot ask-bubble--thinking"><span className="ask-dots"><i /><i /><i /></span> Reading the SOPs…</div>
      </div>
    );
  }
  if (turn.error) {
    return (
      <div className="ask-turn ask-turn--bot">
        <span className="ask-avatar ask-avatar--err"><Icon name="alert" size={14} /></span>
        <div className="ask-bubble ask-bubble--bot ask-bubble--err">
          {turn.error}
          {turn.offline && <div className="muted" style={{ marginTop: '0.3rem' }}>Start the API with <code>npm run api</code> and ask again.</div>}
        </div>
      </div>
    );
  }
  const r = turn.result;
  return (
    <div className="ask-turn ask-turn--bot">
      <span className="ask-avatar"><Icon name="sparkle" size={14} /></span>
      <div className="ask-bubble ask-bubble--bot">
        {!r.found && <div className="chip chip--yellow" style={{ marginBottom: '0.4rem' }}>Not in the SOPs</div>}
        {r.mode === 'search' && <div className="chip chip--yellow" style={{ marginBottom: '0.4rem' }}>Search only · Claude not connected</div>}
        <div className="ask-answer">{r.answer}</div>
        {r.sources.length > 0 && (
          <div className="ask-sources">
            <div className="eyebrow">From</div>
            {r.sources.map((s, i) => (
              <div key={`${s.docId}-${s.sectionId}-${i}`} className="ask-source">
                <SourceChip s={s} onOpen={onOpen} active={activeKey === `${s.docId}/${s.sectionId}`} />
                {s.quote && <blockquote className="ask-quote">“{s.quote}”</blockquote>}
              </div>
            ))}
          </div>
        )}
        {r.related?.length > 0 && (
          <div className="ask-related">
            <span className="muted">Also see:</span>
            {r.related.map((s) => <SourceChip key={s.docId} s={s} onOpen={onOpen} active={false} />)}
          </div>
        )}
        {r.followUp && (
          <button type="button" className="chip chip--ghost ask-follow" onClick={() => onAsk(r.followUp)}><Icon name="arrowUpRight" size={11} /> {r.followUp}</button>
        )}
      </div>
    </div>
  );
}

function SopViewer({ open, onClose, onPick }) {
  const [doc, setDoc] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setErr('');
    sopSection(open.docId, open.sectionId).then((d) => alive && setDoc(d)).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [open]);
  if (!open) return null;
  return (
    <Panel tone="white" className="ask-viewer" title={doc?.title ?? open.title} sub={doc ? `${doc.kind} · ${doc.tag} · ${doc.file}` : 'Loading…'} action={<button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={14} /></button>}>
      {err && <div className="ask-bubble--err" style={{ padding: '0.5rem 0' }}>{err}</div>}
      {doc && (
        <>
          {doc.section ? (
            <>
              <h3 className="ask-viewer__h">{doc.section.heading}</h3>
              <div className="ask-viewer__text">{doc.section.text}</div>
            </>
          ) : <div className="muted">Pick a section.</div>}
          <div className="eyebrow" style={{ marginTop: '0.9rem' }}>Sections in this document</div>
          <div className="ask-viewer__toc">
            {doc.sections.map((s) => (
              <button type="button" key={s.id} className={`ask-viewer__sec ${doc.section?.id === s.id ? 'is-active' : ''}`} onClick={() => onPick({ ...open, sectionId: s.id })}>{s.heading}</button>
            ))}
          </div>
          <div className="muted ask-viewer__foot">The full document lives in Drive under 03 SOPs &amp; Policies / {doc.folder}. <Link to="/pms/library" className="link">SOP library</Link></div>
        </>
      )}
    </Panel>
  );
}

function AskSops() {
  const { user } = useAuth();
  const me = memberFor(user);
  const [turns, setTurns] = useState([]); // { id, role: 'user'|'bot', text?, result?, pending?, error? }
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [docs, setDocs] = useState(null);
  const [docQuery, setDocQuery] = useState('');
  const [open, setOpen] = useState(null); // { docId, sectionId, title }
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => { sopDocs().then(setDocs).catch(() => setDocs({ count: 0, docs: [], error: true })); }, []);
  // From the top-bar search: ?q= asks it, ?doc=&section= opens that part of the library.
  const [params, setParams] = useSearchParams();
  const wantedQ = params.get('q');
  const wantedDoc = params.get('doc');
  const wantedSection = params.get('section');
  useEffect(() => {
    if (wantedQ) { setParams({}, { replace: true }); ask(wantedQ); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedQ]);
  useEffect(() => {
    if (!wantedDoc || !docs) return;
    const d = (docs.docs ?? []).find((x) => x.id === wantedDoc);
    if (d) setOpen({ docId: d.id, sectionId: wantedSection || null, title: d.title });
    setParams({}, { replace: true });
  }, [wantedDoc, wantedSection, docs, setParams]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [turns]);

  const ask = async (text) => {
    const question = (text ?? q).trim();
    if (!question || busy) return;
    setQ('');
    setBusy(true);
    const id = Date.now();
    const history = turns
      .filter((t) => (t.role === 'user') || (t.role === 'bot' && t.result))
      .map((t) => ({ role: t.role === 'user' ? 'user' : 'assistant', text: t.role === 'user' ? t.text : t.result.answer }));
    setTurns((ts) => [...ts, { id, role: 'user', text: question }, { id: id + 1, role: 'bot', pending: true }]);
    try {
      const result = await askSops(question, history);
      setTurns((ts) => ts.map((t) => (t.id === id + 1 ? { id: t.id, role: 'bot', result } : t)));
    } catch (err) {
      setTurns((ts) => ts.map((t) => (t.id === id + 1 ? { id: t.id, role: 'bot', error: err.message, offline: err.offline } : t)));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const openSource = (s) => setOpen({ docId: s.docId, sectionId: s.sectionId ?? null, title: s.title });
  const activeKey = open ? `${open.docId}/${open.sectionId}` : null;
  const shownDocs = (docs?.docs ?? []).filter((d) => !docQuery || d.title.toLowerCase().includes(docQuery.toLowerCase()));
  const byKind = (docs?.docs ?? []).reduce((m, d) => ({ ...m, [d.kind]: (m[d.kind] ?? 0) + 1 }), {});

  return (
    <div className="page ask">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Ask the SOPs</h1>
          <p className="page-head__lede">Ask in plain words. The answer comes only from the SOP library, and every answer says which SOP it came from. {me?.name ? `Signed in as ${me.name}.` : ''}</p>
        </div>
        <div className="page-head__tools">
          <span className={`chip ${docs?.count ? 'chip--green' : 'chip--yellow'}`}>
            <span className={`dot ${docs?.count ? 'dot--live' : ''}`} />
            {docs == null ? 'Checking the library…' : docs.count ? `${docs.count} documents indexed` : 'Library not indexed'}
          </span>
        </div>
      </div>

      <div className={`ask__layout ${open ? 'has-viewer' : ''}`}>
        <Panel tone="white" flush className="ask__chat">
          <div className="ask__list" ref={listRef}>
            {turns.length === 0 && (
              <div className="ask__empty">
                <span className="ask-avatar ask-avatar--big"><Icon name="sparkle" size={20} /></span>
                <strong>What do you need to know?</strong>
                <span className="muted">Try one of these, or type your own.</span>
                <div className="ask__starters">
                  {STARTERS.map((s) => <button type="button" key={s} className="chip chip--ghost ask__starter" onClick={() => ask(s)}>{s}</button>)}
                </div>
              </div>
            )}
            {turns.map((t) => (t.role === 'user'
              ? (
                <div key={t.id} className="ask-turn ask-turn--me">
                  <div className="ask-bubble ask-bubble--me">{t.text}</div>
                </div>
              )
              : <BotTurn key={t.id} turn={t} onOpen={openSource} activeKey={activeKey} onAsk={ask} />))}
          </div>
          <form className="ask__composer" onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <input
              ref={inputRef}
              className="ask__input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="e.g. Where's the Wi-Fi? Who do I call for a water leak?"
              maxLength={1000}
              autoFocus
            />
            <button type="submit" className="btn" disabled={busy || !q.trim()}><Icon name="send" size={13} /> Ask</button>
            {turns.length > 0 && <button type="button" className="btn btn--light" onClick={() => { setTurns([]); setOpen(null); }} title="Start over">Clear</button>}
          </form>
        </Panel>

        <aside className="ask__rail">
          {open && <SopViewer open={open} onClose={() => setOpen(null)} onPick={setOpen} />}
          <Panel tone="white" title="What it can answer from" sub={docs?.builtAt ? `Indexed ${new Date(docs.builtAt).toLocaleDateString([], { month: 'short', day: 'numeric' })} from the Drive export` : 'The SOP library in Drive'}>
            {docs?.error && <div className="muted">The API is not running, so the library list is empty. The bot needs <code>npm run api</code>.</div>}
            {docs?.count > 0 && (
              <>
                <div className="ask__kinds">
                  {Object.entries(byKind).map(([k, n]) => <span key={k} className={`chip chip--${KIND_TONE[k] ?? 'white'}`}>{n} {k.toLowerCase()}{n === 1 ? '' : k === 'POLICY' ? ' policies' : 's'}</span>)}
                </div>
                <input className="input ask__docsearch" placeholder="Find a document" value={docQuery} onChange={(e) => setDocQuery(e.target.value)} />
                <div className="ask__docs">
                  {shownDocs.map((d) => (
                    <button type="button" key={d.id} className={`ask__doc ${open?.docId === d.id ? 'is-active' : ''}`} onClick={() => setOpen({ docId: d.id, sectionId: null, title: d.title })}>
                      <span className={`chip chip--${TAG_TONE[d.tag] ?? 'ghost'}`}>{d.tag}</span>
                      <span className="ask__doc-title">{d.title}</span>
                      <span className="muted">{kindLabel(d.kind)}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}

export default AskSops;
