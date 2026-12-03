import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../Icon/Icon';
import { navFor } from '../../../data/roles';
import { DOCUMENTS } from '../../../data/admin';
import { INBOX } from '../../../data/marketing';
import { PROPS } from '../../../data/ops';
import { useSocialPosts } from '../../../data/socialStore';
import { useLeads } from '../../../data/leadStore';
import { useIncidents } from '../../../data/incidentStore';
import { useMeta } from '../../../services/meta';
import { useKlaviyo } from '../../../services/klaviyo';
import { useHomesLive } from '../../../services/hospitable';
import { useGuestInbox } from '../../../services/guestInbox';
import { sopDocs } from '../../../services/sop';
import { fmtDateIn, PH_ZONE } from '../../../utils/zones';
import './Search.css';

/*
 * The top-bar search. Every scope chip searches the live data of that part of
 * the PMS (posts, social inbox, pages, Klaviyo campaigns, leads and guests for
 * Marketing; reservations, guest threads, incidents and SOP docs for Operations
 * and the CEOs) and a result opens the record itself, not just the page.
 */

const MAX = 8;
const norm = (s) => (s ?? '').toString().toLowerCase();
const words = (q) => norm(q).split(/\s+/).filter(Boolean);
/** Every word of the query appears somewhere in the record's text. */
const hits = (q, ...fields) => { const hay = fields.map(norm).join(' '); return words(q).every((w) => hay.includes(w)); };
const clip = (s, n = 90) => { const t = (s ?? '').toString().replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const propShort = (id) => PROPS[id]?.short ?? (id ? id.toUpperCase() : '');
const day = (d) => (d ? fmtDateIn(new Date(`${d}T12:00:00`), PH_ZONE) : '');

function useSopDocs(wanted) {
  const [docs, setDocs] = useState(null);
  useEffect(() => { if (wanted && docs === null) sopDocs().then((r) => setDocs(r.docs ?? [])).catch(() => setDocs([])); }, [wanted, docs]);
  return docs ?? [];
}

/** Results for one scope: [{ id, icon, title, sub, chip, to }]. */
function useResults(role, q) {
  const posts = useSocialPosts();
  const meta = useMeta();
  const klaviyo = useKlaviyo();
  const leads = useLeads();
  const incidents = useIncidents();
  const guest = useGuestInbox(false);
  const live = useHomesLive();
  const ops = role !== 'marketing';
  const docsApi = useSopDocs(ops && q.length >= 2);
  const pages = useMemo(() => navFor(role).flatMap((g) => g.items.map((i) => ({ ...i, group: g.group }))), [role]);

  return useMemo(() => {
    if (q.trim().length < 2) return {};
    const inbox = meta.status === 'live' && meta.data ? meta.data.inbox : INBOX;
    const r = {
      Posts: posts.filter((p) => hits(q, p.title, p.caption, p.hashtags, p.platform, p.home)).map((p) => ({
        id: p.id, icon: 'calendar', title: p.title, sub: clip(p.caption) || p.platform, chip: p.start ? fmtDateIn(p.start, PH_ZONE) : p.status, to: `/pms/social?post=${p.id}`,
      })),
      Inbox: inbox.filter((i) => hits(q, i.author, i.snippet, i.kind, i.platform, i.property)).map((i) => ({
        id: i.id, icon: i.platform, title: i.author, sub: clip(i.snippet), chip: i.kind, to: `/pms/social-inbox?open=${i.id}`,
      })),
      Pages: pages.filter((p) => hits(q, p.label, p.group)).map((p) => ({ id: p.to, icon: p.icon ?? 'grid', title: p.label, sub: p.group, to: p.to })),
      Emails: (klaviyo.data?.campaigns ?? []).filter((c) => hits(q, c.name, c.subject, c.preview, c.audience, c.status)).map((c) => ({
        id: c.id, icon: 'mail', title: c.subject || c.name, sub: clip(c.preview) || c.audience || '', chip: c.status, to: '/pms/email-marketing',
      })),
      Contacts: [
        ...leads.filter((l) => hits(q, l.name, l.owner, l.meta, l.source, l.stage)).map((l) => ({ id: l.id, icon: 'user', title: l.name, sub: [l.meta, l.owner && `owner ${l.owner}`].filter(Boolean).join(' · '), chip: l.stage, to: '/pms/crm' })),
        ...(guest.data?.conversations ?? []).filter((c) => hits(q, c.guest, c.code, c.platform)).map((c) => ({ id: c.id, icon: 'users', title: c.guest, sub: `${c.platform} · ${day(c.arrival)} to ${day(c.departure)}`, chip: propShort(c.localId), to: `/pms/guests?stay=${c.id}` })),
      ],
      Reservations: live.reservations.filter((x) => hits(q, x.guest, x.code, x.platform, x.status, x.arrival, x.departure, propShort(x.localId))).map((x) => ({
        id: x.id, icon: 'bed', title: x.guest, sub: `${x.platform} · ${day(x.arrival)} to ${day(x.departure)} · ${x.code}`, chip: propShort(x.localId), to: `/pms/guests?stay=${x.id}`,
      })),
      Guests: (guest.data?.conversations ?? []).filter((c) => hits(q, c.guest, c.code, c.platform, ...(c.messages ?? []).map((m) => m.text))).map((c) => {
        const m = (c.messages ?? []).slice().reverse().find((x) => hits(q, x.text));
        return { id: c.id, icon: 'message', title: c.guest, sub: m ? clip(m.text) : `${c.platform} · ${day(c.arrival)} to ${day(c.departure)}`, chip: c.unanswered ? 'Needs reply' : propShort(c.localId), to: `/pms/guests?stay=${c.id}` };
      }),
      Incidents: incidents.filter((i) => hits(q, i.title, i.guest, i.reservation, i.type, i.property, i.did, i.needs)).map((i) => ({
        id: i.id, icon: 'alert', title: i.title, sub: [i.guest, i.type].filter(Boolean).join(' · '), chip: i.status === 'resolved' ? 'Resolved' : propShort(i.property), to: `/pms/incidents?open=${i.id}`,
      })),
      Docs: [
        ...docsApi.flatMap((d) => {
          const own = hits(q, d.title, d.category, d.tag) ? [{ id: d.id, icon: 'book', title: d.title, sub: d.category ?? d.kind, chip: d.tag, to: `/pms/ask?doc=${encodeURIComponent(d.id)}` }] : [];
          const secs = (d.sections ?? []).filter((s) => hits(q, s.heading)).slice(0, 3).map((s) => ({ id: `${d.id}#${s.id}`, icon: 'file', title: s.heading, sub: d.title, chip: d.tag, to: `/pms/ask?doc=${encodeURIComponent(d.id)}&section=${encodeURIComponent(s.id)}` }));
          return [...own, ...secs];
        }),
        ...DOCUMENTS.filter((d) => !docsApi.some((x) => norm(x.title) === norm(d.title)) && hits(q, d.title, d.type, d.tag)).map((d) => ({ id: d.id, icon: 'book', title: d.title, sub: `${d.type} · v${d.version}`, chip: d.status, to: `/pms/library?q=${encodeURIComponent(d.title)}` })),
      ],
    };
    if (ops && q.trim()) r.Docs.push({ id: 'ask', icon: 'sparkle', title: `Ask the SOPs: “${q.trim()}”`, sub: 'Claude answers from the SOP library with citations', to: `/pms/ask?q=${encodeURIComponent(q.trim())}` });
    return r;
  }, [q, posts, meta.status, meta.data, klaviyo.data, leads, incidents, guest.data, live.reservations, docsApi, pages, ops]);
}

export default function Search({ role, scopes }) {
  const navigate = useNavigate();
  const [scope, setScope] = useState(scopes[0]);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const results = useResults(role, query);
  const list = (results[scope] ?? []).slice(0, MAX);
  const counts = scopes.map((s) => [s, results[s]?.length ?? 0]);
  const active = open && query.trim().length >= 2;

  useEffect(() => { setCursor(0); }, [query, scope]);
  useEffect(() => { if (!scopes.includes(scope)) setScope(scopes[0]); }, [scopes, scope]);
  useEffect(() => {
    const onDoc = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && !e.target?.isContentEditable) { e.preventDefault(); inputRef.current?.focus(); }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, []);

  const go = (r) => {
    if (!r) return;
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
    navigate(r.to);
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur(); return; }
    if (!active) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(list.length - 1, c + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
    if (e.key === 'Tab' && !e.shiftKey && scopes.length > 1) {
      e.preventDefault();
      setScope(scopes[(scopes.indexOf(scope) + 1) % scopes.length]);
    }
  };

  return (
    <form className={`top__search ${active ? 'is-open' : ''}`} role="search" ref={boxRef} onSubmit={(e) => { e.preventDefault(); go(list[cursor] ?? list[0]); }}>
      <div className="top__search-field">
        <Icon name="search" size={15} strokeWidth={2.2} aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          placeholder={`Search ${scope.toLowerCase()}…  /`}
          aria-label={`Search ${scope}`}
          aria-expanded={active}
          autoComplete="off"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        <span className="top__search-in">In:</span>
        <div className="top__scopes">
          {scopes.map((s) => (
            <button type="button" key={s} className={`top__scope ${scope === s ? 'is-active' : ''}`} onClick={() => { setScope(s); inputRef.current?.focus(); setOpen(true); }}>{s}</button>
          ))}
        </div>
      </div>

      {active && (
        <div className="srch" role="listbox" aria-label="Results">
          <div className="srch__scopes">
            {counts.map(([s, n]) => (
              <button type="button" key={s} className={`srch__scope ${scope === s ? 'is-active' : ''} ${n === 0 ? 'is-empty' : ''}`} onClick={() => { setScope(s); inputRef.current?.focus(); }}>
                {s}<span className="srch__n">{n}</span>
              </button>
            ))}
          </div>
          {list.length === 0
            ? <div className="srch__empty">Nothing in {scope.toLowerCase()} for “{query.trim()}”.{counts.some(([s, n]) => s !== scope && n > 0) && ' Try another scope above.'}</div>
            : (
              <ul className="srch__list">
                {list.map((r, i) => (
                  <li key={r.id}>
                    <button type="button" role="option" aria-selected={i === cursor} className={`srch__row ${i === cursor ? 'is-active' : ''}`} onMouseEnter={() => setCursor(i)} onClick={() => go(r)}>
                      <span className="srch__icon"><Icon name={r.icon} size={14} /></span>
                      <span className="srch__main">
                        <span className="srch__title">{r.title}</span>
                        {r.sub && <span className="srch__sub">{r.sub}</span>}
                      </span>
                      {r.chip && <span className="chip chip--ghost srch__chip">{r.chip}</span>}
                    </button>
                  </li>
                ))}
                {(results[scope]?.length ?? 0) > MAX && <li className="srch__more">{results[scope].length - MAX} more. Keep typing to narrow it down.</li>}
              </ul>
            )}
          <div className="srch__hint"><kbd>↑</kbd><kbd>↓</kbd> move · <kbd>Enter</kbd> open · <kbd>Tab</kbd> next scope · <kbd>Esc</kbd> close</div>
        </div>
      )}
    </form>
  );
}
