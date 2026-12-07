/**
 * /pms/review/:id — the approval view. Only the mockups and the comment thread,
 * so Yash and Khush see what will go out and can say yes, no, or what to change.
 * Posts made together (one per platform) share a groupId and show as tabs.
 */
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import { useAuth } from '../../context/AuthContext';
import { isCeo } from '../../data/roles';
import { memberFor } from '../../data/team';
import { PLATFORM, STATUS } from '../../data/social';
import { useSocialPosts, addComment, removeComment, decidePost, sendForReview, ensureShareKey, shareUrl } from '../../data/socialStore';
import { Mockups, Thread } from './PostEditor';
import PostBrief from './PostBrief';
import { fmtPostWhen } from '../../utils/zones';
import './PostReview.css';


function PostReview() {
  const { id } = useParams();
  const { user } = useAuth();
  const me = memberFor(user);
  const ceo = isCeo(user);
  const posts = useSocialPosts();
  const post = posts.find((p) => p.id === id);
  const [linkCopied, setLinkCopied] = useState(false);

  const siblings = useMemo(() => {
    if (!post) return [];
    const group = post.groupId ? posts.filter((p) => p.groupId === post.groupId) : [post];
    return [post, ...group.filter((p) => p.id !== post.id)];
  }, [post, posts]);

  if (!post) {
    return (
      <div className="page review">
        <div className="review__missing">
          <Icon name="search" size={22} />
          <strong>That post is not here any more.</strong>
          <span className="muted">It may have been deleted, or this browser has not loaded it yet.</span>
          <Link to="/pms/social" className="btn btn--light btn--sm">Open the calendar</Link>
        </div>
      </div>
    );
  }

  const platforms = siblings.map((p) => p.platform);
  const formats = Object.fromEntries(siblings.map((p) => [p.platform, p.format]));
  const st = STATUS[post.status];
  const copyShareLink = async () => {
    if (['idea', 'draft', 'declined'].includes(post.status)) sendForReview(post.id, me);
    const url = shareUrl({ ...post, shareKey: ensureShareKey(post.id) });
    try { await navigator.clipboard.writeText(url); setLinkCopied(true); setTimeout(() => setLinkCopied(false), 2200); } catch { window.prompt('Copy this link', url); }
  };

  return (
    <div className="page review">
      <div className="review__head">
        <div>
          <div className="eyebrow">Review</div>
          <h1 className="review__title">{post.title}</h1>
          <div className="review__meta muted">
            {post.property.name} · {fmtPostWhen(post)} · by {post.owner}
            {siblings.length > 1 && ` · ${siblings.length} platforms`}
          </div>
        </div>
        <div className="hstack">
          {st && <span className={`chip ${st.tone ? `chip--${st.tone}` : ''} chip--lg`}>{st.label}</span>}
          <Link to={`/pms/social?post=${encodeURIComponent(post.id)}`} className="btn btn--light btn--sm" title="Open on the calendar"><Icon name="calendar" size={13} /> Calendar</Link>
          {!ceo && post.status !== 'published' && <button type="button" className="btn btn--light btn--sm" onClick={copyShareLink} title="A link to this post's review page that opens without signing in"><Icon name="link" size={13} /> {linkCopied ? 'Link copied' : 'Copy link for Yash'}</button>}
          <Link to="/pms/chat/marketing" className="btn btn--ghost btn--sm">#marketing</Link>
        </div>
      </div>

      <div className="review__panes">
        <div className="review__mocks">
          <Mockups platforms={platforms} formats={formats} property={post.property.id} media={post.media ?? []} caption={post.caption ?? ''} hashtags={post.hashtags ?? ''} title={post.title} />
          <div className="review__text">
            <div className="eyebrow">Caption</div>
            <p>{post.caption?.trim() ? post.caption : <span className="muted">No caption yet.</span>}</p>
            {post.hashtags?.trim() && <p className="review__tags">{post.hashtags}</p>}
            {post.plan?.trim() && <><div className="eyebrow" style={{ marginTop: '0.8rem' }}>How {post.owner} will make it</div><p className="review__plan">{post.plan}</p></>}
            <div className="muted review__paths">{siblings.map((p) => `${PLATFORM[p.platform].label}: ${PLATFORM[p.platform].publish}`).join(' · ')}</div>
          </div>
          <PostBrief brief={post.brief} />
        </div>
        <aside className="review__thread">
          <Thread
            post={post}
            me={me}
            ceo={ceo}
            onComment={(pid, text) => addComment(pid, text, me)}
            onUncomment={removeComment}
            onDecide={(pid, decision, note) => decidePost(pid, decision, note, me)}
            onReview={(pid) => sendForReview(pid, me)}
          />
        </aside>
      </div>
    </div>
  );
}

export default PostReview;
