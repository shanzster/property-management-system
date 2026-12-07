/**
 * /review/:id?k=KEY — a post's review page for someone without a PMS account.
 * Sean copies the link from the calendar and sends it to Yash or Khush; they
 * see the mockups, the reel or photos, the caption and when it goes out, pick
 * their name, then approve, decline or comment. Same records as the PMS: the
 * decision lands on the post, in Approvals and in #marketing.
 *
 * The key on the link is the post's shareKey, so a guessed post id opens nothing.
 */
import { useMemo } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { MEMBER, CEO_IDS } from '../../data/team';
import { PLATFORM, STATUS, FORMATS } from '../../data/social';
import { useSocialPosts, useSocialSync, addComment, removeComment, decidePost, undoDecision } from '../../data/socialStore';
import { Mockups, Thread, PlatformMark } from './PostEditor';
import PostBrief from './PostBrief';
import { fmtDateIn, fmtTimePair, postZone, zoneName } from '../../utils/zones';
import './pms-theme.css';
import './cc.css';
import './SocialCalendar.css';
import './PublicReview.css';

const REVIEWER_KEY = 'nirvana:share-reviewer';
const HOME_TONE = { a22: 'yellow', samaya: 'pink', brand: 'beige' };

function Shell({ children }) {
  return (
    <div className="pms-theme pub">
      <header className="pub__top">
        <img className="pub__mark" src="/nirvanastays-mark.svg" alt="" />
        <span className="pub__brand"><strong>nirvana</strong><span className="muted">Post review</span></span>
      </header>
      <main className="pub__main">{children}</main>
      <footer className="pub__foot muted">Nirvana Stays · this page was shared by Sean and needs no sign-in.</footer>
    </div>
  );
}

function Notice({ icon, title, text }) {
  return (
    <div className="pub__notice">
      <Icon name={icon} size={22} />
      <strong>{title}</strong>
      <span className="muted">{text}</span>
    </div>
  );
}

function PublicReview() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const key = params.get('k') ?? '';
  const posts = useSocialPosts();
  const sync = useSocialSync();
  const [reviewerId, setReviewerId] = useLocalStorage(REVIEWER_KEY, null);
  const me = reviewerId && CEO_IDS.includes(reviewerId) ? MEMBER[reviewerId] : null;

  const post = posts.find((p) => p.id === id);
  const siblings = useMemo(() => {
    if (!post) return [];
    const group = post.groupId ? posts.filter((p) => p.groupId === post.groupId) : [post];
    return [post, ...group.filter((p) => p.id !== post.id)];
  }, [post, posts]);

  if (!post) {
    const waiting = sync.mode === 'firebase' && sync.status === 'connecting';
    return (
      <Shell>
        {waiting
          ? <Notice icon="refresh" title="Loading the post…" text="One moment while it comes in." />
          : <Notice icon="search" title="This post is not here." text="It may have been deleted, or the link is incomplete. Ask Sean for a fresh one." />}
      </Shell>
    );
  }
  if (!post.shareKey || key !== post.shareKey) {
    return <Shell><Notice icon="shield" title="This link is not valid." text="Ask Sean to copy the link again from the calendar." /></Shell>;
  }

  const platforms = siblings.map((p) => p.platform);
  const formats = Object.fromEntries(siblings.map((p) => [p.platform, p.format]));
  const st = STATUS[post.status];
  const tz = postZone(post);
  const files = (post.media ?? []).filter((m) => m.url);
  const decided = post.approval && post.status !== 'review';

  return (
    <Shell>
      <div className="pub__head">
        <div className="pub__title-block">
          <div className="hstack pub__chips">
            <span className={`chip chip--${HOME_TONE[post.property.id] ?? 'beige'}`}>{post.property.name}</span>
            <span className="chip"><PlatformMark id={post.platform} size={14} /> {PLATFORM[post.platform]?.label} · {FORMATS[post.format]?.label ?? post.format}</span>
            {st && <span className={`chip ${st.tone ? `chip--${st.tone}` : ''}`}>{st.label}</span>}
          </div>
          <h1 className="pub__title">{post.title}</h1>
          <div className="muted pub__by">Planned by {post.owner}{post.campaign ? ` · ${post.campaign}` : ''}{siblings.length > 1 ? ` · ${siblings.length} platforms` : ''}</div>
        </div>
        <div className="pub__when">
          <span className="eyebrow">Goes out</span>
          <strong>{fmtDateIn(post.start, tz, { weekday: 'long', month: 'long', day: 'numeric' })}</strong>
          <span>{fmtTimePair(post.start, tz)}</span>
          <span className="muted">{zoneName(tz)} time at the home, Philippine time for you</span>
        </div>
      </div>

      {post.status === 'review' && !decided && (
        <div className="pub__ask">
          <Icon name="bell" size={14} />
          <span><strong>{post.owner} is asking for a go-ahead.</strong> Look it over, then approve or decline below. A note is optional and stays on the post.</span>
        </div>
      )}
      {decided && (
        <div className={`pub__ask ${post.approval.decision === 'approved' ? 'pub__ask--ok' : 'pub__ask--no'}`}>
          <Icon name={post.approval.decision === 'approved' ? 'checkCircle' : 'x'} size={14} />
          <span><strong>{post.approval.decision === 'approved' ? 'Approved' : 'Declined'} by {post.approval.by}</strong>{post.approval.note ? `: “${post.approval.note}”` : '.'} You can still leave a comment.</span>
          {me && me.id === post.approval.byId && post.status !== 'published' && (
            <button type="button" className="btn btn--light btn--sm pub__undo" onClick={() => undoDecision(post.id, me)} title="Put it back to waiting, as if you had not decided">Undo my decision</button>
          )}
        </div>
      )}

      <div className="pub__panes">
        <div className="pub__mocks">
          <Mockups platforms={platforms} formats={formats} property={post.property.id} media={post.media ?? []} caption={post.caption ?? ''} hashtags={post.hashtags ?? ''} title={post.title} />
          <div className="pub__text">
            <div className="eyebrow">Caption</div>
            <p>{post.caption?.trim() ? post.caption : <span className="muted">No caption yet.</span>}</p>
            {post.hashtags?.trim() && <p className="pub__tags">{post.hashtags}</p>}
            {post.plan?.trim() && <><div className="eyebrow" style={{ marginTop: '0.8rem' }}>How {post.owner} will make it</div><p className="pub__plan">{post.plan}</p></>}
          </div>
          {(files.length > 0 || (post.links ?? []).length > 0) && (
            <div className="pub__files">
              <div className="eyebrow">Files</div>
              <ul>
                {files.map((m, i) => (
                  <li key={m.id ?? i}>
                    <Icon name={m.kind === 'video' ? 'video' : 'image'} size={13} />
                    <span>{m.kind === 'video' ? 'Video' : 'Photo'} {i + 1}{m.name ? ` · ${m.name}` : ''}</span>
                    <a className="link" href={m.url} target="_blank" rel="noreferrer">Open full size</a>
                  </li>
                ))}
                {(post.links ?? []).map((l) => (
                  <li key={l.url}>
                    <Icon name="link" size={13} />
                    <span>{l.title}{l.kind && l.kind !== l.title ? ` · ${l.kind}` : ''}</span>
                    <a className="link" href={l.url} target="_blank" rel="noreferrer">Open</a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <PostBrief brief={post.brief} />
        </div>

        <aside className="pub__thread">
          <div className="pub__who">
            {me ? (
              <>
                <span className={`avatar avatar--sm avatar--${me.tone}`}>{me.initials}</span>
                <span>Reviewing as <strong>{me.name}</strong></span>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setReviewerId(null)}>Not you?</button>
              </>
            ) : (
              <>
                <span className="pub__who-ask">Who is reviewing?</span>
                {CEO_IDS.map((cid) => (
                  <button type="button" key={cid} className="btn btn--light btn--sm" onClick={() => setReviewerId(cid)}>
                    <span className={`avatar avatar--sm avatar--${MEMBER[cid].tone}`}>{MEMBER[cid].initials}</span> {MEMBER[cid].name}
                  </button>
                ))}
              </>
            )}
          </div>
          {me ? (
            <Thread
              post={post}
              me={me}
              ceo
              onComment={(pid, text) => addComment(pid, text, me)}
              onUncomment={removeComment}
              onDecide={(pid, decision, note) => decidePost(pid, decision, note, me)}
            />
          ) : (
            <div className="pub__locked muted">
              Pick your name to approve, decline or comment.
              {(post.comments ?? []).length > 0 && ` ${(post.comments ?? []).length} comment${(post.comments ?? []).length === 1 ? '' : 's'} so far.`}
            </div>
          )}
        </aside>
      </div>
    </Shell>
  );
}

export default PublicReview;
