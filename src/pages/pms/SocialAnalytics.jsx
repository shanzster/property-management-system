import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { PLATFORM } from '../../data/social';
import { DailyBars as Bars, HBars } from '../../components/pms/Bars/Bars';
import { useMeta } from '../../services/meta';
import { num, pct } from '../../utils/format';
import './SocialAnalytics.css';

const TYPE_LABEL = { REEL: 'Reels', POST: 'Posts', CAROUSEL_CONTAINER: 'Carousels', STORY: 'Stories', AD: 'Ads', IGTV: 'Video' };

function Stat({ tone, shape, value, label, sub }) {
  return (
    <Panel tone={tone} shape={shape}>
      <div className="stat"><span className="stat__value">{value}</span><span className="stat__label">{label}</span></div>
      {sub && <div className="panel__sub" style={{ marginTop: 4 }}>{sub}</div>}
    </Panel>
  );
}

/* ---------- page ---------- */

function SocialAnalytics() {
  const meta = useMeta();
  const live = meta.status === 'live' && meta.data;
  const ig = live ? meta.data.instagram : null;
  const fb = live ? meta.data.facebook : null;
  const [win, setWin] = useState('d28');
  const [sort, setSort] = useState('views');
  const days = win === 'd7' ? 7 : 28;
  const t = ig?.totals?.[win] ?? {};
  const engagementRate = t.total_interactions && t.reach ? t.total_interactions / t.reach : null;

  const posts = useMemo(() => (ig?.posts ?? []).filter((p) => p.reach != null || p.views != null).slice().sort((a, b) => (b[sort] ?? 0) - (a[sort] ?? 0)), [ig, sort]);
  const fbPosts = useMemo(() => (fb?.posts ?? []).slice().sort((a, b) => (b.likes + b.comments + b.shares) - (a.likes + a.comments + a.shares)).slice(0, 8), [fb]);
  const cut = (series) => (series ?? []).slice(-days);
  const interactions = [
    { key: 'likes', label: 'Likes', value: t.likes ?? 0 },
    { key: 'comments', label: 'Comments', value: t.comments ?? 0 },
    { key: 'shares', label: 'Shares', value: t.shares ?? 0 },
    { key: 'saves', label: 'Saves', value: t.saves ?? 0 },
    { key: 'replies', label: 'Story replies', value: t.replies ?? 0 },
  ].sort((a, b) => b.value - a.value);
  const fbEng = cut(fb?.engagementsSeries);
  const fbViews = cut(fb?.pageViewsSeries);
  const fbFollows = cut(fb?.followSeries);

  return (
    <div className="page sa">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Social analytics</h1>
          <p className="page-head__lede">Total views, engagement, reach and followers for @altitude22maine and the Altitude22 Maine Page, live from Meta. Views count every play or display across posts, reels, stories and ads; engagement is likes, comments, shares, saves and story replies added up.</p>
        </div>
        <div className="page-head__tools">
          {live ? <span className="chip chip--green" title={meta.fetchedAt ? `Fetched ${meta.fetchedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}><span className="dot dot--live" /> Live</span> : <span className="chip chip--yellow" title={meta.note}>{meta.status === 'loading' || meta.status === 'idle' ? 'Loading…' : 'Not connected'}</span>}
          <div className="seg">{[['d7', 'Last 7 days'], ['d28', 'Last 28 days']].map(([k, l]) => <button type="button" key={k} className={`seg__btn ${win === k ? 'is-active' : ''}`} onClick={() => setWin(k)}>{l}</button>)}</div>
          <Link to="/pms/reports" className="btn btn--light">Snapshot in Reports</Link>
          <button type="button" className="btn btn--icon btn--light" aria-label="Refresh" onClick={meta.reload} disabled={meta.status === 'loading'}><Icon name="refresh" size={15} /></button>
        </div>
      </div>

      {!live && (
        <Panel tone="yellow" shape="cross">
          <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>{meta.status === 'loading' || meta.status === 'idle' ? 'Asking Meta…' : 'Meta is not connected'}</div>
          <div style={{ fontSize: '0.84rem', marginTop: 4 }}>{meta.note || 'The numbers appear once the API answers. Nothing on this page is sample data.'}</div>
        </Panel>
      )}

      {ig && (
        <>
          <div className="section-head"><h2><span className="pmark pmark--instagram" style={{ width: 22, height: 22 }}><Icon name="instagram" size={12} /></span> Instagram · {ig.handle}</h2><span className="muted" style={{ fontSize: '0.76rem' }}>{num(ig.followers)} followers · {num(ig.mediaCount)} posts</span></div>
          <div className="grid-4">
            <Stat tone="pink" shape="heart" value={num(t.views ?? 0)} label={`Total views · ${days}d`} sub={ig.viewsByType?.[0] ? `${TYPE_LABEL[ig.viewsByType[0].key] ?? ig.viewsByType[0].key} lead with ${num(ig.viewsByType[0].value)} over 28d` : null} />
            <Stat tone="yellow" shape="cross" value={num(t.total_interactions ?? 0)} label={`Total engagement · ${days}d`} sub={engagementRate != null ? `${pct(engagementRate)} of reach engaged` : null} />
            <Stat tone="blue" shape="star" value={num(t.reach ?? 0)} label={`Accounts reached · ${days}d`} sub={t.accounts_engaged != null ? `${num(t.accounts_engaged)} engaged · ${num(t.profile_views ?? 0)} profile views` : null} />
            <Stat tone="green" shape="triangle" value={`+${num(days === 7 ? ig.newFollowers7 : ig.newFollowers28)}`} label={`New followers · ${days}d`} sub={`${num(ig.followers)} now`} />
          </div>

          <div className="grid-split">
            <Panel tone="white" title="Views by content type" sub="Last 28 days · where the plays come from">
              <HBars rows={(ig.viewsByType ?? []).map((r) => ({ ...r, label: TYPE_LABEL[r.key] ?? r.key }))} label="views" tone="pink" />
            </Panel>
            <Panel tone="white" title="Engagement by action" sub={`Last ${days} days · what people did`}>
              <HBars rows={interactions} label="actions" tone="yellow" total={t.total_interactions} />
            </Panel>
          </div>

          <div className="grid-split">
            <Panel tone="white" title="Reach per day" sub="Unique accounts that saw something, by day">
              <Bars series={cut(ig.reachSeries)} label="reached" tone="blue" />
            </Panel>
            <Panel tone="white" title="New followers per day" sub="Follows minus unfollows, by day">
              <Bars series={cut(ig.followerSeries)} label="followers" tone="green" />
            </Panel>
          </div>

          <Panel tone="white" flush title="Top posts" sub="The latest posts with insights · lifetime numbers per post" action={
            <div className="seg seg--white">{[['views', 'Views'], ['reach', 'Reach'], ['interactions', 'Engagement'], ['saved', 'Saves']].map(([k, l]) => <button type="button" key={k} className={`seg__btn ${sort === k ? 'is-active' : ''}`} onClick={() => setSort(k)}>{l}</button>)}</div>
          }>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Post</th><th>Type</th><th>Posted</th><th className="num">Views</th><th className="num">Reach</th><th className="num">Engagement</th><th className="num">Likes</th><th className="num">Comments</th><th className="num">Saves</th><th className="num">Shares</th><th className="num">Eng. rate</th><th /></tr></thead>
                <tbody>
                  {posts.map((p) => (
                    <tr key={p.id}>
                      <td style={{ whiteSpace: 'normal', minWidth: 240 }}><span className="hstack" style={{ flexWrap: 'nowrap' }}>{p.thumb && <img className="sa-thumb" src={p.thumb} alt="" />}<span>{p.title}</span></span></td>
                      <td><span className="chip chip--white">{p.type}</span></td>
                      <td className="muted">{new Date(p.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</td>
                      <td className="num">{p.views != null ? num(p.views) : '—'}</td>
                      <td className="num">{p.reach != null ? num(p.reach) : '—'}</td>
                      <td className="num">{p.interactions != null ? num(p.interactions) : '—'}</td>
                      <td className="num">{num(p.likes ?? 0)}</td>
                      <td className="num">{num(p.comments ?? 0)}</td>
                      <td className="num">{p.saved != null ? num(p.saved) : '—'}</td>
                      <td className="num">{p.shares != null ? num(p.shares) : '—'}</td>
                      <td className="num">{p.reach && p.interactions != null ? pct(p.interactions / p.reach) : '—'}</td>
                      <td className="num"><a className="btn btn--light btn--sm" href={p.permalink} target="_blank" rel="noreferrer">Open</a></td>
                    </tr>
                  ))}
                  {posts.length === 0 && <tr><td colSpan={12}><div className="empty">No post insights yet.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </Panel>

          <div className="grid-3">
            <Panel tone="beige" title="Followers by age" sub="Lifetime audience"><HBars rows={ig.audience?.age ?? []} label="followers" tone="pink" /></Panel>
            <Panel tone="beige" title="Followers by city" sub="Top ten"><HBars rows={ig.audience?.city ?? []} label="followers" tone="pink" /></Panel>
            <Panel tone="beige" title="Followers by country" sub="Top ten"><HBars rows={ig.audience?.country ?? []} label="followers" tone="pink" /></Panel>
          </div>
        </>
      )}

      {fb && (
        <>
          <div className="section-head" style={{ marginTop: '0.5rem' }}><h2><span className="pmark pmark--facebook" style={{ width: 22, height: 22 }}><Icon name="facebook" size={12} /></span> Facebook · {fb.name}</h2><span className="muted" style={{ fontSize: '0.76rem' }}>{num(fb.followers)} followers</span></div>
          <div className="grid-4">
            <Stat tone="blue" shape="star" value={num(fbEng.reduce((s, d) => s + d.value, 0))} label={`Post engagements · ${days}d`} sub="reactions, comments, shares, clicks" />
            <Stat tone="yellow" shape="cross" value={num(fbViews.reduce((s, d) => s + d.value, 0))} label={`Page views · ${days}d`} />
            <Stat tone="green" shape="triangle" value={`+${num(fbFollows.reduce((s, d) => s + d.value, 0))}`} label={`New followers · ${days}d`} sub={`${num(fb.followers)} now`} />
            <Stat tone="pink" shape="heart" value={num(fb.posts?.length ?? 0)} label="Recent posts" sub={fbPosts[0] ? `top: ${fbPosts[0].title}` : null} />
          </div>
          <div className="grid-split">
            <Panel tone="white" title="Page engagements per day" sub="Every reaction, comment, share and click on Page posts">
              <Bars series={fbEng} label="engagements" tone="blue" />
            </Panel>
            <Panel tone="white" title="New Page followers per day">
              <Bars series={fbFollows} label="followers" tone="green" />
            </Panel>
          </div>
          <Panel tone="white" flush title="Top Page posts" sub="By reactions, comments and shares">
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Post</th><th>Posted</th><th className="num">Reactions</th><th className="num">Comments</th><th className="num">Shares</th><th /></tr></thead>
                <tbody>
                  {fbPosts.map((p) => (
                    <tr key={p.id}>
                      <td style={{ whiteSpace: 'normal', minWidth: 260 }}><span className="hstack" style={{ flexWrap: 'nowrap' }}>{p.thumb && <img className="sa-thumb" src={p.thumb} alt="" />}<span>{p.title}</span></span></td>
                      <td className="muted">{new Date(p.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</td>
                      <td className="num">{num(p.likes)}</td>
                      <td className="num">{num(p.comments)}</td>
                      <td className="num">{num(p.shares)}</td>
                      <td className="num"><a className="btn btn--light btn--sm" href={p.permalink} target="_blank" rel="noreferrer">Open</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}

      {live && (
        <p className="muted" style={{ fontSize: '0.72rem' }}>
          Not connected yet: {['tiktok', 'pinterest', 'threads'].map((id) => PLATFORM[id].label).join(', ')}. Instagram daily series come from Meta&apos;s day-level insights; views and engagement totals are Meta&apos;s own 7- and 28-day windows, so they will not add up exactly to the per-post table, which is lifetime per post.
        </p>
      )}
    </div>
  );
}

export default SocialAnalytics;
