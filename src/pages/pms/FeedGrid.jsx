import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { PLATFORM, STATUS, HANDLES, PROPS } from '../../data/social';
import { useSocialPosts } from '../../data/socialStore';
import { useMeta } from '../../services/meta';
import { thumbUrl } from '../../services/media';
import { fmtDateIn, fmtTimePair, zoneOf } from '../../utils/zones';
import { num } from '../../utils/format';
import './FeedGrid.css';

const HOMES = [PROPS.a22, PROPS.samaya];
const GRID_PLATFORMS = ['instagram', 'facebook'];
/** Statuses that take a tile. Ideas and declined posts never reach the feed. */
const PLANNED = ['draft', 'review', 'scheduled', 'publishing'];
/** Which Meta account each home maps to; only Altitude 22 is connected (2026-12-02). */
const CONNECTED_HOME = 'a22';

const typeOf = (p) => (p.format === 'reel' || p.format === 'video' ? 'Reel' : p.format === 'carousel' || (p.media?.length ?? 0) > 1 ? 'Carousel' : 'Image');
const TYPE_ICON = { Reel: 'video', Video: 'video', Carousel: 'copy', Image: null, Post: null };

function Tile({ tile, ratio, onOpen }) {
  const icon = TYPE_ICON[tile.type];
  return (
    <button type="button" className={`fg-tile fg-tile--${tile.kind} ${tile.missing ? 'is-missing' : ''}`} style={{ aspectRatio: ratio }} onClick={() => onOpen(tile)} title={tile.title}>
      {tile.thumb ? <img src={tile.thumb} alt="" loading="lazy" /> : <span className="fg-tile__blank"><span className="fg-tile__blanktext">{tile.title}</span></span>}
      {icon && <span className="fg-tile__type"><Icon name={icon} size={13} /></span>}
      {tile.kind === 'planned' && (
        <span className="fg-tile__foot">
          <span className={`chip ${STATUS[tile.status]?.tone ? `chip--${STATUS[tile.status].tone}` : 'chip--white'}`}>{STATUS[tile.status]?.label ?? tile.status}</span>
          <span className="fg-tile__date">{tile.when}</span>
        </span>
      )}
      {tile.kind === 'live' && (
        <span className="fg-tile__hover">
          <span><Icon name="heart" size={14} /> {num(tile.likes ?? 0)}</span>
          <span><Icon name="message" size={14} /> {num(tile.comments ?? 0)}</span>
          {tile.reach != null && <span><Icon name="trend" size={14} /> {num(tile.reach)}</span>}
        </span>
      )}
    </button>
  );
}

function FeedGrid() {
  const navigate = useNavigate();
  const posts = useSocialPosts();
  const meta = useMeta();
  const live = meta.status === 'live' && meta.data;
  const [home, setHome] = useState('a22');
  const [platform, setPlatform] = useState('instagram');
  const [ratio, setRatio] = useState('3 / 4');
  const [preview, setPreview] = useState(false); // off: the phone shows only what is on the account
  const [page, setPage] = useState(0);
  const tz = zoneOf(home);

  const account = live && home === CONNECTED_HOME ? (platform === 'instagram' ? meta.data.instagram : meta.data.facebook) : null;

  const planned = useMemo(() => { const now = new Date(); return posts
    .filter((p) => p.platform === platform && p.property?.id === home && PLANNED.includes(p.status))
    .sort((a, b) => b.start - a.start)
    .map((p) => {
      const m = (p.media ?? []).find((x) => x.preview || x.url);
      return {
        id: p.id,
        kind: 'planned',
        type: typeOf(p),
        title: p.title || (p.caption ?? '').split('\n')[0] || 'Untitled post',
        thumb: m ? (m.preview ?? thumbUrl(m, 600, 800)) : null,
        missing: !m,
        status: p.status,
        start: p.start,
        when: p.start > now ? fmtDateIn(p.start, tz, { month: 'short', day: 'numeric' }) : 'overdue',
        pair: fmtTimePair(p.start, tz),
        post: p,
      };
    }); }, [posts, platform, home, tz]);

  // Posts already on the account: from Meta when connected, else what the calendar marked as published.
  const published = useMemo(() => {
    if (account) {
      return (account.posts ?? []).map((p) => ({
        id: `live_${p.id}`,
        kind: 'live',
        type: p.type ?? 'Post',
        title: p.title,
        thumb: p.thumb,
        likes: p.likes,
        comments: p.comments,
        reach: p.reach ?? null,
        at: new Date(p.at),
        permalink: p.permalink,
      }));
    }
    return posts
      .filter((p) => p.platform === platform && p.property?.id === home && p.status === 'published')
      .sort((a, b) => (b.publishedAt ?? b.start) - (a.publishedAt ?? a.start))
      .map((p) => {
        const m = (p.media ?? []).find((x) => x.preview || x.url);
        return { id: p.id, kind: 'live', type: typeOf(p), title: p.title, thumb: m ? (m.preview ?? thumbUrl(m, 600, 800)) : null, likes: null, comments: null, at: p.publishedAt ?? p.start, permalink: p.permalink, post: p };
      });
  }, [account, posts, platform, home]);

  // The phone shows posts only: a planned post without frames is not a post yet, so it waits in the rail.
  // Only published posts take a tile unless the preview is on; planned ones stay in the Upcoming list.
  const missing = preview ? planned.filter((t) => t.missing) : [];
  const tiles = [...(preview ? planned.filter((t) => !t.missing) : []), ...published];
  const pages = Math.max(1, Math.ceil(tiles.length / 9));
  const at = Math.min(page, pages - 1);
  const shown = tiles.slice(at * 9, at * 9 + 9);
  const nextNine = tiles.slice(0, 9);
  const mix = nextNine.reduce((acc, t) => ({ ...acc, [t.type]: (acc[t.type] ?? 0) + 1 }), {});
  const streak = (() => {
    let best = 1; let run = 1;
    for (let i = 1; i < nextNine.length; i += 1) { run = nextNine[i].type === nextNine[i - 1].type ? run + 1 : 1; best = Math.max(best, run); }
    return best;
  })();

  const open = (tile) => {
    if (tile.kind === 'planned' || tile.post) navigate(`/pms/social?post=${encodeURIComponent(tile.post.id)}`);
    else if (tile.permalink) window.open(tile.permalink, '_blank', 'noreferrer');
  };

  const handle = HANDLES[home]?.[platform] ?? HANDLES.brand[platform];
  const homeRec = PROPS[home];

  return (
    <div className="page page--rail fg">
      <div className="page-head" style={{ gridColumn: '1 / -1' }}>
        <div>
          <h1 className="page-head__title">Feed grid</h1>
          <p className="page-head__lede">The profile as a visitor sees it on a phone: nine tiles, newest first, only what is on the account{account ? ' (live from Meta)' : ''}. Turn on the preview to slot the planned posts in at the top (yellow edge) and see how the grid will look.</p>
        </div>
        <div className="page-head__tools">
          <div className="seg">{HOMES.map((h) => <button type="button" key={h.id} className={`seg__btn ${home === h.id ? 'is-active' : ''}`} onClick={() => setHome(h.id)}>{h.name}</button>)}</div>
          <div className="seg">{GRID_PLATFORMS.map((id) => <button type="button" key={id} className={`seg__btn ${platform === id ? 'is-active' : ''}`} onClick={() => setPlatform(id)}><Icon name={PLATFORM[id].icon} size={13} /> {PLATFORM[id].label}</button>)}</div>
          <Link to="/pms/social" className="btn btn--light">Open calendar</Link>
        </div>
      </div>

      <div className="page__main">
        <div className="fg-stage">
          <div className="fg-device">
            <span className="fg-device__island" />
            <div className="fg-device__status"><span>{new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/ [AP]M$/, '')}</span><span className="fg-device__signal">●●● ▲ ▮</span></div>
            <div className="fg-device__bar"><Icon name="chevronLeft" size={16} /><strong>{platform === 'instagram' ? handle : homeRec.name}</strong><Icon name="more" size={16} /></div>
            <div className="fg-profile">
              <span className="fg-profile__avatar">{account?.avatar ? <img src={account.avatar} alt="" /> : <span className={`avatar avatar--lg avatar--${home === 'a22' ? 'yellow' : 'pink'}`}>{homeRec.short.slice(0, 2)}</span>}</span>
              <div className="fg-profile__stats">
                <span><strong>{num((account?.mediaCount ?? account?.posts?.length ?? published.length) + (preview ? planned.length - missing.length : 0))}</strong><small>posts</small></span>
                <span><strong>{account?.followers != null ? num(account.followers) : '—'}</strong><small>followers</small></span>
                <span><strong>{account?.following != null ? num(account.following) : account?.fans != null ? num(account.fans) : '—'}</strong><small>{platform === 'facebook' ? 'likes' : 'following'}</small></span>
              </div>
            </div>
            <div className="fg-profile__name">
              <strong>{homeRec.name}</strong>
              <span className="muted">{account?.bio?.split('\n')[0] || (platform === 'instagram' ? `@${handle}` : handle)}</span>
            </div>
            <div className="fg-tabs"><span className="is-active"><Icon name="grid" size={16} /></span><span><Icon name="video" size={16} /></span><span><Icon name="user" size={16} /></span></div>
            <div className="fg-grid" style={{ '--tile': ratio }}>
              {shown.map((t) => <Tile key={t.id} tile={t} ratio={ratio} onOpen={open} />)}
              {Array.from({ length: Math.max(0, 9 - shown.length) }, (_, i) => <span key={`pad-${i}`} className="fg-tile fg-tile--pad" style={{ aspectRatio: ratio }} />)}
            </div>
            <div className="fg-device__home" />
          </div>
          <div className="fg-pager">
            <button type="button" className="btn btn--light btn--sm" disabled={at === 0} onClick={() => setPage(at - 1)}><Icon name="chevronLeft" size={13} /> Newer</button>
            <span className="muted">{tiles.length === 0 ? `Nothing to show yet. Plan a post for ${homeRec.name} on ${PLATFORM[platform].label} with frames attached.` : at === 0 ? `Top of the profile · ${Math.min(9, tiles.length)} of ${tiles.length} tiles` : `Scrolled ${at * 3} row${at * 3 === 1 ? '' : 's'} down · tiles ${at * 9 + 1}–${Math.min(at * 9 + 9, tiles.length)} of ${tiles.length}`}</span>
            <button type="button" className="btn btn--light btn--sm" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>Older <Icon name="chevronRight" size={13} /></button>
          </div>
        </div>
      </div>

      <aside className="page__rail">
        <Panel tone={missing.length ? 'coral' : 'green'} shape={missing.length ? 'triangle' : 'heart'} title="Next nine tiles" sub="What a visitor sees without scrolling">
          <div className="fg-mix">
            {['Image', 'Carousel', 'Reel'].map((t) => <span key={t} className="fg-mix__item"><strong>{mix[t] ?? 0}</strong><small>{t === 'Image' ? 'photos' : t === 'Carousel' ? 'carousels' : 'reels'}</small></span>)}
          </div>
          <ul className="fg-notes">
            {streak >= 3 && <li>{streak} of the same type in a row. Mix a photo or carousel in between reels so the grid does not look like one thing.</li>}
            {missing.length > 0 && <li>{missing.length} planned post{missing.length === 1 ? ' has' : 's have'} no frames yet, so {missing.length === 1 ? 'it is' : 'they are'} not on the phone. Attach media and {missing.length === 1 ? 'it takes' : 'they take'} their tile.</li>}
            {preview && planned.filter((t) => t.when === 'overdue').length > 0 && <li>{planned.filter((t) => t.when === 'overdue').length} planned post{planned.filter((t) => t.when === 'overdue').length === 1 ? ' is' : 's are'} past their time and not published. Move or publish them.</li>}
            {streak < 3 && missing.length === 0 && <li>Good mix. The next nine alternate types and every tile has media.</li>}
          </ul>
        </Panel>

        {missing.length > 0 && (
          <Panel tone="coral" title="Waiting for frames" sub="Planned, but not on the grid until media is attached">
            <ul className="rows">
              {missing.slice().sort((a, b) => a.start - b.start).map((t) => (
                <li key={t.id}>
                  <Link to={`/pms/social?post=${encodeURIComponent(t.post.id)}`} className="row" style={{ padding: '0.45rem 0.55rem' }}>
                    <span className="fg-mini"><Icon name="image" size={13} /></span>
                    <span className="row__main">
                      <span className="row__title" style={{ fontSize: '0.8rem' }}>{t.title}</span>
                      <span className="row__meta">{t.pair}</span>
                    </span>
                    <span className="row__side"><span className={`chip ${STATUS[t.status]?.tone ? `chip--${STATUS[t.status].tone}` : ''}`}>{STATUS[t.status]?.label}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        <Panel tone="white" title="Upcoming" sub={planned.length ? `${planned.length} planned on ${PLATFORM[platform].label}` : 'Nothing planned yet'} action={
          <label className="check" style={{ fontSize: '0.72rem' }}><input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} /> <span className="check__label">Preview on the phone</span></label>
        }>
          <ul className="rows">
            {planned.slice().sort((a, b) => a.start - b.start).slice(0, 10).map((t) => (
              <li key={t.id}>
                <Link to={`/pms/social?post=${encodeURIComponent(t.post.id)}`} className="row" style={{ padding: '0.45rem 0.55rem' }}>
                  <span className="fg-mini">{t.thumb ? <img src={t.thumb} alt="" /> : <Icon name="image" size={13} />}</span>
                  <span className="row__main">
                    <span className="row__title" style={{ fontSize: '0.8rem' }}>{t.title}</span>
                    <span className="row__meta">{t.pair}</span>
                  </span>
                  <span className="row__side"><span className={`chip ${STATUS[t.status]?.tone ? `chip--${STATUS[t.status].tone}` : ''}`}>{STATUS[t.status]?.label}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel tone="beige" title="Grid shape">
          <div className="seg seg--white" style={{ display: 'inline-flex' }}>
            <button type="button" className={`seg__btn ${ratio === '3 / 4' ? 'is-active' : ''}`} onClick={() => setRatio('3 / 4')}>3:4 (Instagram now)</button>
            <button type="button" className={`seg__btn ${ratio === '1' ? 'is-active' : ''}`} onClick={() => setRatio('1')}>Square</button>
          </div>
          <p className="muted" style={{ fontSize: '0.74rem', marginTop: '0.6rem', lineHeight: 1.45 }}>Instagram switched its profile grid to 3:4 tiles in 2025, so a 4:5 frame loses a sliver top and bottom and a landscape frame loses its sides. Use 3:4 to check crops, Square to see the older look.</p>
          {live && home === CONNECTED_HOME && <p className="muted" style={{ fontSize: '0.74rem', marginTop: '0.4rem' }}>Live tiles from Meta, fetched {meta.fetchedAt?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. <button type="button" className="link" onClick={meta.reload}>Refresh</button></p>}
        </Panel>
      </aside>
    </div>
  );
}

export default FeedGrid;
