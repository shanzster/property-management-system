import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { fmtDate, isSameDay, isoWeek, startOfWeek } from '../../utils/dates';
import { DIGESTS, TOPICS, sampleDigest } from '../../data/newsletter';
import { summarizeArticle, apiHealth } from '../../services/summarize';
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

function Digest({ d, onToggle, onOpen, open }) {
  return (
    <article className={`nl-card ${d.read ? 'is-read' : ''} ${open ? 'is-open' : ''}`}>
      <button type="button" className="nl-card__head" onClick={() => onOpen(d.id)} aria-expanded={open}>
        <span className="nl-card__source">
          <span className="nl-card__favicon">{d.source[0]}</span>
          <span>{d.source}</span>
          <span className="muted">· {fmtDate(d.receivedAt)}</span>
          {d.via === 'label' && <span className="chip chip--white" title="Arrived via the 11_Learning_Newsletters Gmail label">Gmail</span>}
          {d.model && <span className="chip chip--white" title={`Summarized by ${d.model}`}><Icon name="sparkle" size={10} /> Claude</span>}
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
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

/* ---------- Add article drawer ---------- */

function AddDrawer({ onClose, onAdd, online }) {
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
      if (err.offline) {
        onAdd(sampleDigest(input), true);
      } else {
        setError(err.message);
        setBusy(false);
      }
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

          <Panel tone={online ? 'green' : 'yellow'} style={{ padding: '0.7rem 0.9rem' }}>
            <div style={{ fontSize: '0.78rem' }}>
              {online
                ? <><strong>Summarizer online.</strong> Digests use claude-opus-5-5 through the Node API on port 8787.</>
                : <><strong>Summarizer offline.</strong> Run <code>npm run api</code> with <code>ANTHROPIC_API_KEY</code> set. Until then you get a sample digest.</>}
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
  const [items, setItems] = useState(DIGESTS);
  const [filter, setFilter] = useState('unread');
  const [topic, setTopic] = useState(null);
  const [openId, setOpenId] = useState(DIGESTS.find((d) => !d.read)?.id ?? null);
  const [adding, setAdding] = useState(false);
  const [online, setOnline] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    apiHealth().then((h) => setOnline(Boolean(h.ok)));
  }, [adding]);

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

  const toggle = (id, key) => setItems((xs) => xs.map((d) => (d.id === id ? { ...d, [key]: !d[key] } : d)));
  const open = (id) => {
    setOpenId((cur) => (cur === id ? null : id));
    setItems((xs) => xs.map((d) => (d.id === id ? { ...d, read: true } : d)));
  };
  const add = (digest, sample = false) => {
    const d = { ...digest, id: `n${Date.now()}`, receivedAt: new Date(), read: false, saved: false, via: 'link' };
    setItems((xs) => [d, ...xs]);
    setOpenId(d.id);
    setFilter('all');
    setAdding(false);
    setToast(sample ? 'Added a sample digest (summarizer offline).' : `Digested by Claude in a ${d.readSeconds}-second read.`);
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
            <li><Icon name="inbox" size={13} /><span>Gmail label <code>11_Learning_Newsletters</code>, read nightly</span></li>
            <li><Icon name="link" size={13} /><span>A link or text you paste here</span></li>
            <li><Icon name="sparkle" size={13} /><span>Claude writes the gist, three points and one action</span></li>
          </ul>
          <div className="hstack" style={{ marginTop: '0.6rem' }}>
            <span className={`chip ${online ? 'chip--green' : 'chip--coral'}`}><span className="dot dot--ink" style={{ background: 'currentColor' }} /> API {online ? 'online' : 'offline'}</span>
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
            <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" size={14} strokeWidth={2.4} /> Add article</button>
          </div>
        </div>

        {toast && <div className="chip chip--ink chip--lg" role="status">{toast}</div>}

        {groups.length === 0 && (
          <Panel tone="white"><div className="empty">Nothing here. {filter === 'unread' ? 'You are caught up.' : 'Add an article to get started.'}</div></Panel>
        )}

        {groups.map(([label, list]) => (
          <section key={label} className="nl-group">
            <div className="section-head"><h2>{label}</h2><span className="muted" style={{ fontSize: '0.76rem' }}>{list.length} article{list.length === 1 ? '' : 's'}</span></div>
            <div className="nl-list">
              {list.map((d) => <Digest key={d.id} d={d} open={openId === d.id} onOpen={open} onToggle={toggle} />)}
            </div>
          </section>
        ))}
      </div>

      {adding && <AddDrawer onClose={() => setAdding(false)} onAdd={add} online={online} />}
    </div>
  );
}

export default Newsletter;
