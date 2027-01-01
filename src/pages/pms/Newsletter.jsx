import { useEffect, useMemo, useState } from 'react';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { fmtDate } from '../../utils/dates';
import { TOPICS } from '../../data/newsletter';
import { useDigests, addDigest, toggleDigest, markRead, removeDigest } from '../../data/newsletterStore';
import { summarizeArticle, findArticles } from '../../services/summarize';
import { useClaudeState } from '../../data/claudeStore';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import './Newsletter.css';

/* ---------- One digest: source, title, gist; open for the three points and the one action ---------- */

function Digest({ d, onToggle, onOpen, onRemove, open }) {
  return (
    <article className={`nl-card ${d.read ? 'is-read' : ''} ${open ? 'is-open' : ''}`}>
      <button type="button" className="nl-card__head" onClick={() => onOpen(d.id)} aria-expanded={open}>
        <span className="nl-card__source">
          <span className="nl-card__favicon">{d.source[0]}</span>
          <span>{d.source}</span>
          <span className="muted">· {fmtDate(d.receivedAt)}</span>
          {d.saved && <Icon name="bookmark" size={11} />}
          <span className="nl-card__chev"><Icon name="chevronDown" size={14} strokeWidth={2.4} /></span>
        </span>
        <span className="nl-card__title">{d.title}</span>
        <span className="nl-card__gist">{d.gist}</span>
      </button>

      {open && (
        <div className="nl-card__body">
          <div className="nl-card__cols">
            <ol className="nl-points">
              {d.points.map((p, i) => <li key={i}>{p}</li>)}
            </ol>
            <div className="nl-action">
              <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Do this</div>
              <p>{d.forNirvana}</p>
            </div>
          </div>
          <div className="nl-card__foot">
            <div className="hstack">
              {d.url && <a className="btn btn--light btn--sm" href={d.url} target="_blank" rel="noreferrer"><Icon name="link" size={12} /> Read the original</a>}
            </div>
            <div className="hstack">
              <button type="button" className={`btn btn--sm ${d.saved ? '' : 'btn--light'}`} onClick={() => onToggle(d.id, 'saved')}><Icon name="bookmark" size={12} /> {d.saved ? 'Saved' : 'Save'}</button>
              <button type="button" className="btn btn--light btn--sm" onClick={() => onToggle(d.id, 'read')}>{d.read ? 'Mark unread' : 'Mark read'}</button>
              <button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Remove" title="Remove" onClick={() => onRemove(d.id)}><Icon name="x" size={12} /></button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

/* ---------- Add article drawer ---------- */

function AddDrawer({ onClose, onAdd, claude }) {
  const [mode, setMode] = useState('url');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const input = mode === 'url' ? { url: url.trim() } : { text: text.trim(), source: source.trim() || undefined };
    try {
      const digest = await summarizeArticle(input);
      onAdd(digest);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const valid = mode === 'url' ? /^https?:\/\/\S+$/i.test(url.trim()) : text.trim().length > 200;

  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label="Add article">
        <div className="drawer__head">
          <div>
            <h2 className="drawer__title">Add an article</h2>
            <div className="muted" style={{ fontSize: '0.76rem' }}>Claude reads it and writes the 30-second version.</div>
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <form className="drawer__body" onSubmit={submit}>
          <div className="seg">
            <button type="button" className={`seg__btn ${mode === 'url' ? 'is-active' : ''}`} onClick={() => setMode('url')}>Paste a link</button>
            <button type="button" className={`seg__btn ${mode === 'text' ? 'is-active' : ''}`} onClick={() => setMode('text')}>Paste the text</button>
          </div>
          {mode === 'url' ? (
            <label className="nl-field">
              <span className="eyebrow">Article URL</span>
              <input className="input" type="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} autoFocus disabled={busy} />
            </label>
          ) : (
            <>
              <label className="nl-field">
                <span className="eyebrow">Source (optional)</span>
                <input className="input" placeholder="Newsletter or site name" value={source} onChange={(e) => setSource(e.target.value)} disabled={busy} />
              </label>
              <label className="nl-field">
                <span className="eyebrow">Article text</span>
                <textarea className="input nl-textarea" rows={10} placeholder="Paste the article or the newsletter section here (at least a few paragraphs)." value={text} onChange={(e) => setText(e.target.value)} disabled={busy} />
              </label>
            </>
          )}

          <Panel tone={claude.state === 'off' ? 'yellow' : 'green'} style={{ padding: '0.7rem 0.9rem' }}>
            <div style={{ fontSize: '0.78rem' }}>
              {claude.state === 'off'
                ? <><strong>Claude is offline.</strong> The bridge on Sean’s laptop is not running, so nothing can read the article right now.</>
                : <><strong>Claude is listening.</strong> It reads the page on the laptop and writes the digest here, usually within a minute.</>}
            </div>
          </Panel>

          {error && <Panel tone="coral" style={{ padding: '0.7rem 0.9rem', fontSize: '0.8rem' }}>{error}</Panel>}

          <div className="drawer__foot" style={{ padding: 0, borderTop: 0 }}>
            <button type="button" className="btn btn--light" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="btn" disabled={!valid || busy}>
              <Icon name="sparkle" size={13} /> {busy ? 'Reading…' : 'Summarize'}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}

/* ---------- Page: one list, newest first ---------- */

function Newsletter() {
  const items = useDigests();
  const claude = useClaudeState();
  const { user } = useAuth();
  const me = memberFor(user);
  const [filter, setFilter] = useState('unread');
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [finding, setFinding] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const shown = useMemo(() => {
    let list = items;
    if (filter === 'unread') list = list.filter((d) => !d.read);
    if (filter === 'saved') list = list.filter((d) => d.saved);
    return list;
  }, [items, filter]);

  const unread = items.filter((d) => !d.read).length;
  const offline = claude.state === 'off';

  const open = (id) => {
    setOpenId((cur) => (cur === id ? null : id));
    markRead(id);
  };
  const remove = (id) => { removeDigest(id); if (openId === id) setOpenId(null); };
  const add = (digest) => {
    const d = addDigest(digest, { via: 'link', by: me?.id ?? null });
    setAdding(false);
    if (!d) { setToast('That article is already here.'); return; }
    setOpenId(d.id);
    setFilter('all');
    setToast('Added.');
  };
  // Claude searches the web for new STR marketing articles, reads them and writes the digests.
  const find = async () => {
    setFinding(true);
    setToast('Claude is looking. A few minutes; you can leave the page.');
    try {
      const r = await findArticles({
        count: 5,
        topics: Object.keys(TOPICS).filter((t) => t !== 'other'),
        already: items.slice(0, 80).map((d) => d.url || d.title),
      });
      const added = (r?.digests ?? []).map((d) => addDigest(d, { via: 'search', by: me?.id ?? null })).filter(Boolean);
      setFilter('unread');
      if (added.length) setOpenId(added[0].id);
      setToast(added.length ? `${added.length} new.` : 'Nothing new this time.');
    } catch (err) {
      setToast(err.message);
    } finally {
      setFinding(false);
    }
  };

  return (
    <div className="page nl">
      <div className="nl-main">
        <div className="page-head">
          <div>
            <h1 className="page-head__title">Newsletter</h1>
            <p className="page-head__lede">{unread === 0 ? 'You are caught up.' : `${unread} to read, thirty seconds each.`}</p>
          </div>
          <div className="page-head__tools">
            <div className="seg">
              {[['unread', 'Unread'], ['saved', 'Saved'], ['all', 'All']].map(([k, l]) => (
                <button type="button" key={k} className={`seg__btn ${filter === k ? 'is-active' : ''}`} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
            <button type="button" className="btn btn--light" onClick={find} disabled={finding || offline} title={offline ? 'Claude is offline' : 'Claude finds five new articles and writes the digests'}>
              <Icon name="search" size={14} strokeWidth={2.4} /> {finding ? 'Looking…' : 'Find articles'}
            </button>
            <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" size={14} strokeWidth={2.4} /> Add article</button>
          </div>
        </div>

        {toast && <div className="chip chip--ink chip--lg" role="status">{toast}</div>}

        {shown.length === 0 && (
          <Panel tone="white"><div className="empty">{items.length === 0 ? 'Nothing yet. Press Find articles.' : filter === 'unread' ? 'You are caught up.' : 'Nothing saved.'}</div></Panel>
        )}

        <div className="nl-list">
          {shown.map((d) => <Digest key={d.id} d={d} open={openId === d.id} onOpen={open} onToggle={(id, key) => toggleDigest(id, key)} onRemove={remove} />)}
        </div>
      </div>

      {adding && <AddDrawer onClose={() => setAdding(false)} onAdd={add} claude={claude} />}
    </div>
  );
}

export default Newsletter;
