import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { fmtDate, isSameDay, isoWeek, startOfWeek } from '../../utils/dates';
import { TOPICS } from '../../data/newsletter';
import { useDigests, useDigestSync, addDigest, toggleDigest, markRead, removeDigest } from '../../data/newsletterStore';
import { summarizeArticle, findArticles } from '../../services/summarize';
import { useClaudeState } from '../../data/claudeStore';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import './Newsletter.css';

function weekLabel(d) {
  const monday = startOfWeek(d);
  const thisMonday = startOfWeek(new Date());
  if (isSameDay(monday, thisMonday)) return 'This week';
  if (isSameDay(monday, new Date(thisMonday.getTime() - 7 * 86400000))) return 'Last week';
  return `Week ${isoWeek(monday)} · ${fmtDate(monday)}`;
}

function TopicChip({ id }) {
  const t = TOPICS[id] ?? TOPICS.other;
  return <span className={`chip ${t.tone ? `chip--${t.tone}` : ''}`}>{t.label}</span>;
}

/* ---------- One digest ---------- */

function Digest({ d, onToggle, onOpen, onRemove, open }) {
  return (
    <article className={`nl-card ${d.read ? 'is-read' : ''} ${open ? 'is-open' : ''}`}>
      <button type="button" className="nl-card__head" onClick={() => onOpen(d.id)} aria-expanded={open}>
        <span className="nl-card__source">
          <span className="nl-card__favicon">{d.source[0]}</span>
          <span>{d.source}</span>
          <span className="muted">· {fmtDate(d.receivedAt)}</span>
          {d.via === 'search' && <span className="chip chip--white" title="Claude found this one"><Icon name="search" size={10} /> Found by Claude</span>}
          {d.model && d.via !== 'search' && <span className="chip chip--white" title={`Summarized by ${d.model}`}><Icon name="sparkle" size={10} /> Claude</span>}
        </span>
        <span className="nl-card__title">{d.title}</span>
        <span className="nl-card__gist">{d.gist}</span>
        <span className="nl-card__meta">
          <span className="chip chip--ink"><Icon name="clock" size={10} strokeWidth={2.4} /> {d.readSeconds}s read</span>
          {d.topics.map((t) => <TopicChip key={t} id={t} />)}
          <span className="nl-card__chev"><Icon name="chevronDown" size={14} strokeWidth={2.4} /></span>
        </span>
      </button>

      {open && (
        <div className="nl-card__body">
          <div className="nl-card__cols">
            <div>
              <div className="eyebrow">What they said</div>
              <ol className="nl-points">
                {d.points.map((p, i) => <li key={i}>{p}</li>)}
              </ol>
            </div>
            <div className="nl-action">
              <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>For Nirvana</div>
              <p>{d.forNirvana}</p>
            </div>
          </div>
          <div className="nl-card__foot">
            <div className="hstack">
              {d.url && <a className="btn btn--light btn--sm" href={d.url} target="_blank" rel="noreferrer"><Icon name="link" size={12} /> Read the original</a>}
              <Link to="/pms/social" className="btn btn--light btn--sm"><Icon name="calendar" size={12} /> Turn into a post idea</Link>
              <Link to="/pms/tasks" className="btn btn--light btn--sm"><Icon name="check" size={12} /> Make a task</Link>
            </div>
            <div className="hstack">
              <button type="button" className={`btn btn--sm ${d.saved ? '' : 'btn--light'}`} onClick={() => onToggle(d.id, 'saved')}><Icon name="bookmark" size={12} /> {d.saved ? 'Saved' : 'Save'}</button>
              <button type="button" className="btn btn--light btn--sm" onClick={() => onToggle(d.id, 'read')}>{d.read ? 'Mark unread' : 'Mark read'}</button>
              <button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Remove" title="Remove this digest" onClick={() => onRemove(d.id)}><Icon name="x" size={12} /></button>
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

/* ---------- Page ---------- */

function Newsletter() {
  const items = useDigests();
  const sync = useDigestSync();
  const claude = useClaudeState();
  const { user } = useAuth();
  const me = memberFor(user);
  const [filter, setFilter] = useState('unread');
  const [topic, setTopic] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [finding, setFinding] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const shown = useMemo(() => {
    let list = items;
    if (filter === 'unread') list = list.filter((d) => !d.read);
    if (filter === 'saved') list = list.filter((d) => d.saved);
    if (topic) list = list.filter((d) => d.topics.includes(topic));
    return [...list].sort((a, b) => b.receivedAt - a.receivedAt);
  }, [items, filter, topic]);

  const groups = useMemo(() => {
    const map = new Map();
    shown.forEach((d) => {
      const k = weekLabel(d.receivedAt);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(d);
    });
    return [...map.entries()];
  }, [shown]);

  const unread = items.filter((d) => !d.read);
  const minutes = Math.round(unread.reduce((s, d) => s + d.readSeconds, 0) / 60 * 10) / 10;
  const topicCounts = Object.keys(TOPICS).map((t) => ({ id: t, n: items.filter((d) => d.topics.includes(t)).length })).filter((t) => t.n > 0);

  const toggle = (id, key) => toggleDigest(id, key);
  const open = (id) => {
    setOpenId((cur) => (cur === id ? null : id));
    markRead(id);
  };
  const remove = (id) => { removeDigest(id); if (openId === id) setOpenId(null); };
  const add = (digest) => {
    const d = addDigest(digest, { via: 'link', by: me?.id ?? null });
    setAdding(false);
    if (!d) { setToast('That article is already in the list.'); return; }
    setOpenId(d.id);
    setFilter('all');
    setToast(`Digested by Claude in a ${d.readSeconds}-second read.`);
  };
  // Claude searches the web for new STR marketing articles, reads them and writes the digests.
  const find = async () => {
    setFinding(true);
    setToast('Claude is searching. This takes a few minutes; you can leave the page.');
    try {
      const r = await findArticles({
        count: 5,
        topics: Object.keys(TOPICS).filter((t) => t !== 'other'),
        already: items.slice(0, 80).map((d) => d.url || d.title),
      });
      const added = (r?.digests ?? []).map((d) => addDigest(d, { via: 'search', by: me?.id ?? null })).filter(Boolean);
      setFilter('unread');
      if (added.length) setOpenId(added[0].id);
      setToast(added.length ? `Claude found ${added.length} new article${added.length === 1 ? '' : 's'}.` : 'Claude found nothing new this time.');
    } catch (err) {
      setToast(err.message);
    } finally {
      setFinding(false);
    }
  };

  return (
    <div className="page page--left-rail nl">
      <aside className="page__rail">
        <Panel tone="yellow" shape="star">
          <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Unread</div>
          <div className="stat__value" style={{ fontSize: '2rem', margin: '0.1rem 0' }}>{unread.length}</div>
          <div className="panel__sub">About {minutes} min to clear. Each digest is a 30-second read.</div>
        </Panel>

        <Panel tone="white" title="Topics" action={topic ? <button type="button" className="btn btn--ghost btn--sm" onClick={() => setTopic(null)}>Clear</button> : null}>
          {topicCounts.map((t) => (
            <button type="button" key={t.id} className={`check ${topic === t.id ? 'is-on' : ''}`} onClick={() => setTopic((x) => (x === t.id ? null : t.id))}>
              <span className="check__box">{topic === t.id && <Icon name="check" size={11} strokeWidth={3} />}</span>
              <span className={`dot ${TOPICS[t.id].tone ? `dot--${TOPICS[t.id].tone}` : ''}`} />
              <span className="check__label">{TOPICS[t.id].label}</span>
              <span className="check__count">{t.n}</span>
            </button>
          ))}
        </Panel>

        <Panel tone="beige" title="Where articles come from">
          <ul className="nl-sources">
            <li><Icon name="search" size={13} /><span>Find articles: Claude searches the web for new STR marketing reads and skips what is already here</span></li>
            <li><Icon name="link" size={13} /><span>A link or text you paste here</span></li>
            <li><Icon name="sparkle" size={13} /><span>Every digest is the gist, three points and one action for Nirvana</span></li>
          </ul>
          <div className="hstack" style={{ marginTop: '0.6rem', gap: '0.4rem' }}>
            <span className={`chip ${claude.state === 'off' ? 'chip--coral' : 'chip--green'}`}><span className="dot" style={{ background: 'currentColor' }} /> Claude {claude.state === 'off' ? 'offline' : claude.state === 'working' ? 'busy' : 'online'}</span>
            {sync.status === 'error' && <span className="chip chip--coral">Not saving</span>}
          </div>
        </Panel>
      </aside>

      <div className="page__main">
        <div className="page-head">
          <div>
            <h1 className="page-head__title">Newsletter</h1>
            <p className="page-head__lede">STR marketing articles, each cut down to the main idea and three points. Thirty seconds a piece, then back to work.</p>
          </div>
          <div className="page-head__tools">
            <div className="seg">
              {[['unread', 'Unread'], ['saved', 'Saved'], ['all', 'All']].map(([k, l]) => (
                <button type="button" key={k} className={`seg__btn ${filter === k ? 'is-active' : ''}`} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
            <button type="button" className="btn btn--light" onClick={find} disabled={finding || claude.state === 'off'} title={claude.state === 'off' ? 'Claude is offline: the bridge on Sean’s laptop is not running' : 'Claude searches the web and writes five new digests'}>
              <Icon name="search" size={14} strokeWidth={2.4} /> {finding ? 'Claude is searching…' : 'Find articles'}
            </button>
            <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" size={14} strokeWidth={2.4} /> Add article</button>
          </div>
        </div>

        {toast && <div className="chip chip--ink chip--lg" role="status">{toast}</div>}

        {groups.length === 0 && (
          <Panel tone="white"><div className="empty">{items.length === 0 ? 'Nothing read yet. Press Find articles and Claude brings five.' : filter === 'unread' ? 'You are caught up.' : 'Nothing under this filter.'}</div></Panel>
        )}

        {groups.map(([label, list]) => (
          <section key={label} className="nl-group">
            <div className="section-head"><h2>{label}</h2><span className="muted" style={{ fontSize: '0.76rem' }}>{list.length} article{list.length === 1 ? '' : 's'}</span></div>
            <div className="nl-list">
              {list.map((d) => <Digest key={d.id} d={d} open={openId === d.id} onOpen={open} onToggle={toggle} onRemove={remove} />)}
            </div>
          </section>
        ))}
      </div>

      {adding && <AddDrawer onClose={() => setAdding(false)} onAdd={add} claude={claude} />}
    </div>
  );
}

export default Newsletter;
