import { useState } from 'react';
import { Link } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { DailyBars, HBars } from '../../components/pms/Bars/Bars';
import { useSite } from '../../services/google';
import { SITE, SITE_STATS, TRAFFIC_7D, SOURCES, PAGES, PAGE_STATUS, INQUIRIES, INQUIRY_STATUS, BLOG, BLOG_STATUS, QUERIES, SITE_CHECKS } from '../../data/website';
import { ago, num, pct, fmtShort } from '../../utils/format';
import './Website.css';

const PROP_TONE = { A22: 'yellow', SAM: 'pink' };
const CHANNEL_TONE = { 'Organic Search': 'yellow', 'Organic Social': 'pink', 'Paid Social': 'blue', Direct: 'ink', Referral: 'coral', Email: 'green', 'Paid Search': 'blue', Unassigned: 'green' };
const COUNTRY = { usa: 'United States', can: 'Canada', gbr: 'United Kingdom', phl: 'Philippines', aus: 'Australia', ind: 'India', deu: 'Germany', fra: 'France', mex: 'Mexico', bra: 'Brazil' };
const posChange = (q) => (q.prevPos == null ? 0 : Math.round(q.prevPos - q.pos));
const pctDelta = (now, prev) => (prev ? { text: `${now >= prev ? '+' : ''}${Math.round(((now - prev) / prev) * 100)}%`, tone: now >= prev ? 'green' : 'coral' } : null);

function delta(now, prev) {
  const d = (now - prev) / prev;
  return { text: `${d >= 0 ? '+' : ''}${Math.round(d * 100)}%`, tone: d >= 0 ? 'green' : 'coral' };
}

/** Sean's website page: nirvanastays.com on Webflow. */
function Website() {
  const [pageFilter, setPageFilter] = useState('all');
  const [inquiries, setInquiries] = useState(INQUIRIES);
  const [checks, setChecks] = useState(SITE_CHECKS);
  const site = useSite();
  const gsc = site.status === 'live' ? site.data?.searchConsole : null;
  const ga = site.status === 'live' ? site.data?.ga4 : null;
  const gaViewsByPath = ga ? Object.fromEntries(ga.pages.map((p) => [p.path.replace(/\/$/, '') || '/', p.views])) : null;

  const pages = PAGES.filter((p) => pageFilter === 'all' || (pageFilter === 'changes' ? p.status === 'changed' : p.status === pageFilter));
  const changed = PAGES.filter((p) => p.status === 'changed').length;
  const seoIssues = PAGES.filter((p) => p.seo === 'warn').length;
  const openChecks = checks.filter((c) => !c.ok).length;
  const newInquiries = inquiries.filter((i) => i.status === 'new').length;
  const visitors30 = ga ? ga.totals.users : SITE_STATS.visitors30;
  const visitors = ga ? (pctDelta(ga.totals.users, ga.previous?.users) ?? { text: '', tone: 'white' }) : delta(SITE_STATS.visitors30, SITE_STATS.visitorsPrev);
  const inq = delta(SITE_STATS.inquiries30, SITE_STATS.inquiriesPrev);
  const traffic7 = ga ? ga.byDate.slice(-7).map((d) => ({ day: new Date(`${d.date}T12:00:00`).toLocaleDateString([], { weekday: 'short' }), v: d.users })) : TRAFFIC_7D;
  const max = Math.max(1, ...traffic7.map((d) => d.v));
  const sources = ga ? ga.channels.map((c) => ({ name: c.name, share: c.share, tone: CHANNEL_TONE[c.name] ?? 'green' })) : SOURCES;
  const queries = gsc ? gsc.queries.slice(0, 10) : QUERIES;
  const gscDelta = gsc && gsc.previous ? { clicks: pctDelta(gsc.totals.clicks, gsc.previous.clicks), impressions: pctDelta(gsc.totals.impressions, gsc.previous.impressions) } : null;

  const setStatus = (id, status) => setInquiries((xs) => xs.map((x) => (x.id === id ? { ...x, status } : x)));

  return (
    <div className="page website">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Website</h1>
          <p className="page-head__lede">
            {SITE.domain} on {SITE.host}. Traffic, every page and whether it is live, the direct inquiries the site forms bring in, and what Google sends us. Last published {ago(SITE.lastPublished)} ago.
          </p>
        </div>
        <div className="page-head__tools">
          {site.status === 'live' && <span className="chip chip--green" title={site.fetchedAt ? `Fetched ${site.fetchedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}><span className="dot dot--live" /> {[gsc && 'Search Console', ga && 'GA4'].filter(Boolean).join(' + ')} live</span>}
          {(site.status === 'loading' || site.status === 'idle') && <span className="chip chip--yellow">Asking Google…</span>}
          {site.status === 'off' && <span className="chip chip--white" title={site.note}>Google not connected · sample traffic</span>}
          {site.status === 'error' && <span className="chip chip--coral" title={site.note}>Google error</span>}
          <button type="button" className="btn btn--icon btn--light" aria-label="Refresh Google data" onClick={site.reload} disabled={site.status === 'loading'}><Icon name="refresh" size={15} /></button>
          <a className="btn btn--light" href={`https://${SITE.domain}`} target="_blank" rel="noreferrer">
            Open in Webflow <Icon name="arrowUpRight" size={13} strokeWidth={2.4} />
          </a>
          <button type="button" className="btn" disabled={openChecks > 0} title={openChecks ? 'Clear the pre-publish checks first' : 'Publish to nirvanastays.com'}>
            <Icon name="globe" size={14} strokeWidth={2.2} /> Publish site
            {changed > 0 && <span className="website__publish-count">{changed}</span>}
          </button>
        </div>
      </div>

      <div className="grid-4">
        <Panel tone="yellow" shape="cross">
          <div className="stat">
            <span className="stat__value">{num(visitors30)}</span>
            <span className="stat__label">Visitors 30d {visitors.text && <span className={`chip chip--${visitors.tone}`}>{visitors.text}</span>} {ga ? <span className="chip chip--green">GA4</span> : <span className="chip chip--white">sample</span>}</span>
          </div>
          <div className="website__spark" aria-hidden="true">
            {traffic7.map((d, i) => <span key={`${d.day}-${i}`} style={{ height: `${Math.round((d.v / max) * 100)}%` }} title={`${d.day} · ${num(d.v)}`} />)}
          </div>
        </Panel>
        <Panel tone="pink" shape="heart">
          <div className="stat">
            <span className="stat__value">{SITE_STATS.inquiries30}</span>
            <span className="stat__label">Form inquiries 30d <span className={`chip chip--${inq.tone}`}>{inq.text}</span></span>
          </div>
          <p className="website__note">{newInquiries} waiting for a first reply</p>
        </Panel>
        <Panel tone="green" shape="triangle">
          <div className="stat">
            <span className="stat__value">{SITE_STATS.directBookings30}</span>
            <span className="stat__label">Direct bookings from the site</span>
          </div>
          <p className="website__note">${num(SITE_STATS.directRevenue30)} · {pct(SITE_STATS.conversion, 2)} of visitors</p>
        </Panel>
        <Panel tone="blue" shape="star">
          <div className="stat-row">
            <div className="stat"><span className="stat__value">{SITE_STATS.lighthouse.perf}</span><span className="stat__label">Speed</span></div>
            <div className="stat"><span className="stat__value">{SITE_STATS.lighthouse.seo}</span><span className="stat__label">SEO</span></div>
            <div className="stat"><span className="stat__value">{SITE_STATS.lighthouse.a11y}</span><span className="stat__label">Access.</span></div>
          </div>
          <p className="website__note">Lighthouse, home page, mobile · uptime {pct(SITE.uptime30, 2)}</p>
        </Panel>
      </div>

      {site.status === 'off' && (
        <Panel tone="yellow" shape="cross">
          <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Real analytics are one setup away</div>
          <div style={{ fontSize: '0.84rem', marginTop: 4, lineHeight: 1.5 }}>Traffic, sources and the Google searches below are sample numbers. Connect Google Search Console (and GA4 for visitors) by following <code>docs/setup-webflow-search-console.md</code>, Parts B and C: a service account key in <code>.env</code> as <code>GOOGLE_SERVICE_ACCOUNT_JSON</code>, the property in <code>GSC_SITE_URL</code>, the Analytics property in <code>GA4_PROPERTY_ID</code>. Then restart <code>npm run dev</code>. About 15 minutes.</div>
        </Panel>
      )}
      {site.status === 'live' && site.note && (
        <Panel tone="yellow" shape="cross"><div style={{ fontSize: '0.82rem' }}>{site.note}</div></Panel>
      )}

      {gsc && (
        <>
          <div className="section-head"><h2>Google Search</h2><span className="muted" style={{ fontSize: '0.76rem' }}>Search Console · {gsc.range.label} · Google&apos;s data runs {gsc.range.lagDays} days behind</span></div>
          <div className="grid-4">
            <Panel tone="yellow" shape="cross"><div className="stat"><span className="stat__value">{num(gsc.totals.clicks)}</span><span className="stat__label">Clicks from Google {gscDelta?.clicks && <span className={`chip chip--${gscDelta.clicks.tone}`}>{gscDelta.clicks.text}</span>}</span></div><p className="website__note">vs the 28 days before</p></Panel>
            <Panel tone="blue" shape="star"><div className="stat"><span className="stat__value">{num(gsc.totals.impressions)}</span><span className="stat__label">Impressions {gscDelta?.impressions && <span className={`chip chip--${gscDelta.impressions.tone}`}>{gscDelta.impressions.text}</span>}</span></div><p className="website__note">times a page of ours appeared in results</p></Panel>
            <Panel tone="pink" shape="heart"><div className="stat"><span className="stat__value">{pct(gsc.totals.ctr, 1)}</span><span className="stat__label">Click-through rate</span></div><p className="website__note">{gsc.previous ? `was ${pct(gsc.previous.ctr, 1)}` : ''}</p></Panel>
            <Panel tone="green" shape="triangle"><div className="stat"><span className="stat__value">{gsc.totals.position != null ? gsc.totals.position.toFixed(1) : '—'}</span><span className="stat__label">Average position</span></div><p className="website__note">{gsc.previous?.position != null ? `was ${gsc.previous.position.toFixed(1)} · lower is better` : 'lower is better'}</p></Panel>
          </div>
          <div className="grid-split grid-split--wide">
            <Panel tone="white" title="Clicks from Google per day" sub="Every day someone searched, saw us and clicked">
              <DailyBars series={gsc.byDate.map((d) => ({ date: d.date, value: d.clicks }))} label="clicks" tone="yellow" />
            </Panel>
            <div className="stack">
              <Panel tone="beige" title="Devices" sub="Clicks by device"><HBars rows={gsc.devices.map((d) => ({ key: d.key, label: d.key[0].toUpperCase() + d.key.slice(1), value: d.clicks }))} label="clicks" tone="yellow" /></Panel>
              <Panel tone="beige" title="Countries" sub="Clicks by country"><HBars rows={gsc.countries.slice(0, 6).map((c) => ({ key: c.key, label: COUNTRY[c.key.toLowerCase()] ?? c.key, value: c.clicks }))} label="clicks" tone="yellow" /></Panel>
            </div>
          </div>
          <Panel tone="white" title="Pages Google sends people to" sub="Top pages by clicks" flush>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Page</th><th className="num">Clicks</th><th className="num">Impressions</th><th className="num">CTR</th><th className="num">Pos.</th></tr></thead>
                <tbody>
                  {gsc.pages.slice(0, 12).map((p) => (
                    <tr key={p.url}><td style={{ whiteSpace: 'normal' }}><a href={p.url} target="_blank" rel="noreferrer" className="link">{p.path}</a></td><td className="num">{num(p.clicks)}</td><td className="num">{num(p.impressions)}</td><td className="num">{pct(p.ctr, 1)}</td><td className="num">{p.pos.toFixed(1)}</td></tr>
                  ))}
                  {gsc.pages.length === 0 && <tr><td colSpan={5}><div className="empty">No page clicks recorded yet.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}

      <div className="grid-split grid-split--wide">
        <Panel
          tone="white"
          title="Pages"
          sub={`${changed} with unpublished changes · ${seoIssues} with an SEO warning`}
          action={
            <div className="seg">
              {[['all', 'All'], ['changes', 'Changes'], ['draft', 'Drafts'], ['published', 'Live']].map(([k, l]) => (
                <button type="button" key={k} className={`seg__btn ${pageFilter === k ? 'is-active' : ''}`} onClick={() => setPageFilter(k)}>{l}</button>
              ))}
            </div>
          }
        >
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Page</th><th>Type</th><th>Status</th><th className="num">Views 30d</th><th>SEO</th></tr></thead>
              <tbody>
                {pages.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="website__page">
                        <span className="website__page-title">{p.title}</span>
                        <span className="muted website__path">{p.path} · edited {ago(p.edited)} ago</span>
                        {p.seo === 'warn' && <span className="website__seo-note">{p.seoNote}</span>}
                      </span>
                    </td>
                    <td>
                      <span className="hstack">
                        <span className="chip chip--ghost">{p.kind}</span>
                        {p.property && <span className={`chip chip--${PROP_TONE[p.property]}`}>{p.property}</span>}
                      </span>
                    </td>
                    <td><span className={`chip chip--${PAGE_STATUS[p.status].tone}`}>{PAGE_STATUS[p.status].label}</span></td>
                    <td className="num">{gaViewsByPath ? (gaViewsByPath[p.path] != null ? num(gaViewsByPath[p.path]) : '—') : p.views ? num(p.views) : '—'}</td>
                    <td>{p.seo === 'ok' ? <span className="chip chip--green">OK</span> : <span className="chip chip--coral" title={p.seoNote}>Fix</span>}</td>
                  </tr>
                ))}
                {pages.length === 0 && <tr><td colSpan={5} className="empty">Nothing here.</td></tr>}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel tone="beige" title="Before you publish" sub="Clears the Publish button" action={<span className={`chip ${openChecks === 0 ? 'chip--green' : 'chip--yellow'}`}>{checks.length - openChecks}/{checks.length}</span>}>
          <div className="website__checks">
            {checks.map((c) => (
              <button type="button" key={c.id} className={`check ${c.ok ? 'is-on is-done' : ''}`} onClick={() => setChecks((xs) => xs.map((x) => (x.id === c.id ? { ...x, ok: !x.ok } : x)))}>
                <span className="check__box">{c.ok && <Icon name="check" size={11} strokeWidth={3} />}</span>
                <span className="check__label">
                  {c.label}
                  {!c.ok && c.detail && <span className="website__check-detail">{c.detail}</span>}
                </span>
              </button>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid-split grid-split--wide">
        <div>
          <div className="section-head">
            <h2>Inquiries from the site</h2>
            <span className="muted" style={{ fontSize: '0.76rem' }}>“Plan your stay” form · reply within 24h</span>
          </div>
          <ul className="rows">
            {inquiries.map((i) => (
              <li key={i.id} className={`row row--static website__inq ${i.status === 'new' ? 'website__inq--new' : ''}`}>
                <span className={`row__icon row__icon--${PROP_TONE[i.property]}`}><Icon name="home" size={15} /></span>
                <span className="row__main">
                  <span className="row__title">{i.name} · {i.property} · {i.dates} · {i.guests} guests</span>
                  <span className="row__meta">{i.note} · {ago(i.received)} ago</span>
                </span>
                <span className="row__side website__inq-side">
                  <span className={`chip chip--${INQUIRY_STATUS[i.status].tone}`}>{INQUIRY_STATUS[i.status].label}</span>
                  {i.status === 'new' && <button type="button" className="btn btn--sm" onClick={() => setStatus(i.id, 'replied')}>Reply</button>}
                  {i.status === 'replied' && <button type="button" className="btn btn--sm btn--light" onClick={() => setStatus(i.id, 'booked')}>Mark booked</button>}
                  <Link to="/pms/crm" className="btn btn--sm btn--ghost" title="Add to the CRM">To CRM</Link>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="stack">
          <Panel tone="pink" shape="blob" title="Where visitors come from" sub={ga ? 'Last 30 days · GA4 sessions by channel' : 'Last 30 days · sample until GA4 is connected'}>
            <div className="website__sources">
              {sources.map((s) => (
                <div key={s.name} className="website__source">
                  <span className="website__source-name">{s.name}</span>
                  <span className="bar"><span className={`bar__fill ${s.tone !== 'ink' ? `bar__fill--${s.tone}` : ''}`} style={{ width: `${s.share * 100}%` }} /></span>
                  <span className="website__source-pct">{pct(s.share, 0)}</span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel tone="white" title="Google searches" sub={gsc ? `Search Console · ${gsc.range.label} · top queries by clicks` : 'Search Console · sample until connected'}>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Query</th><th className="num">Pos.</th><th className="num">Clicks</th>{gsc && <th className="num">Impr.</th>}</tr></thead>
                <tbody>
                  {queries.map((q) => { const ch = gsc ? posChange(q) : q.change; return (
                    <tr key={q.q}>
                      <td style={{ whiteSpace: 'normal' }}>{q.q}</td>
                      <td className="num">
                        <span className="hstack" style={{ justifyContent: 'flex-end' }}>
                          {gsc ? q.pos.toFixed(1) : q.pos}
                          {ch !== 0 && <span className={`chip chip--${ch > 0 ? 'green' : 'coral'}`} title="Position change vs the previous 28 days">{ch > 0 ? `▲${ch}` : `▼${-ch}`}</span>}
                        </span>
                      </td>
                      <td className="num">{num(q.clicks)}</td>
                      {gsc && <td className="num">{num(q.impressions)}</td>}
                    </tr>
                  ); })}
                  {queries.length === 0 && <tr><td colSpan={4}><div className="empty">Google has not recorded any searches for this period yet.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      </div>

      <Panel tone="beige" title="Journal" sub="Webflow CMS · one post a fortnight keeps the stay pages ranking" action={<button type="button" className="btn btn--sm btn--light"><Icon name="plus" size={12} strokeWidth={2.6} /> New post</button>}>
        <ul className="rows">
          {BLOG.map((b) => (
            <li key={b.id} className="row row--static" style={{ background: 'var(--cc-paper)' }}>
              <span className="row__icon"><Icon name="file" size={15} /></span>
              <span className="row__main">
                <span className="row__title">{b.title}</span>
                <span className="row__meta">
                  {b.status === 'scheduled' && `Goes live ${fmtShort(b.date)}`}
                  {b.status === 'published' && `Published ${fmtShort(b.date)} · ${num(b.views)} views`}
                  {b.status === 'draft' && 'Draft, no date yet'}
                </span>
              </span>
              <span className="row__side hstack">
                {b.property && <span className={`chip chip--${PROP_TONE[b.property]}`}>{b.property}</span>}
                <span className={`chip chip--${BLOG_STATUS[b.status].tone}`}>{BLOG_STATUS[b.status].label}</span>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

export default Website;
