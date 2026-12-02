/**
 * Meta (Instagram + Facebook Page + Meta Ads), behind the social inbox, the
 * account stats and the Ads page.
 *
 *   GET  /api/meta/status     { enabled, fetchedAt, error, accounts }
 *   GET  /api/meta/snapshot   { fetchedAt, instagram, facebook, inbox, ads, stale }
 *   POST /api/meta/reply      { kind: 'ig_comment'|'fb_comment'|'ig_dm'|'fb_dm', id, recipient?, text }
 *
 * Uses the System User token in META_PAGE_ACCESS_TOKEN with IG_USER_ID and
 * FB_PAGE_ID (the Altitude 22 accounts). Page-level reads and Messenger need
 * the Page's own token, which is swapped in from the user token and cached.
 * Instagram DMs are read with the user token (the Page token returns nothing).
 *
 * Meta Ads needs an ad account the System User can see. Set META_AD_ACCOUNT_ID
 * (act_…) or assign the account to the System User in Business settings; until
 * then `ads.enabled` is false and the page says why.
 *
 * Snapshot cached 5 minutes; a failed refresh serves the last good one.
 */

const GRAPH = 'https://graph.facebook.com/v21.0';
const TTL_MS = 5 * 60 * 1000;
const DAY = 86400000;

const env = (k) => (process.env[k] || '').trim();
const userToken = () => env('META_PAGE_ACCESS_TOKEN');
const igId = () => env('IG_USER_ID');
const pageId = () => env('FB_PAGE_ID');
export const metaEnabled = Boolean(userToken() && (igId() || pageId()));

/* ---------- HTTP ---------- */

async function graph(path, params = {}, { method = 'GET', token } = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') qs.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v)); });
  qs.set('access_token', token ?? userToken());
  const url = path.startsWith('http') ? path : `${GRAPH}/${path}`;
  const r = method === 'GET'
    ? await fetch(`${url}?${qs}`, { signal: AbortSignal.timeout(30000) })
    : await fetch(url, { method, body: qs, signal: AbortSignal.timeout(30000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) {
    const e = data.error ?? {};
    const msg = e.code === 190 ? 'Meta rejected the token (META_PAGE_ACCESS_TOKEN). It may have expired: generate a new System User token.'
      : e.code === 10 || e.code === 200 ? `Meta: missing permission for ${path.split('?')[0]} (${e.message}).`
        : e.code === 4 || e.code === 17 || e.code === 32 ? 'Meta rate limit hit, showing the last snapshot.'
          : e.message ?? `Meta ${path} failed (${r.status}).`;
    throw Object.assign(new Error(msg), { status: r.status, code: e.code, subcode: e.error_subcode });
  }
  return data;
}

let pageTokenCache = { key: '', token: '' };
async function pageToken() {
  const key = `${pageId()}:${userToken().slice(-12)}`;
  if (pageTokenCache.key !== key) {
    const data = await graph(pageId(), { fields: 'access_token' });
    if (!data.access_token) throw new Error('Could not get a Page token for FB_PAGE_ID. Assign the Page to the System User.');
    pageTokenCache = { key, token: data.access_token };
  }
  return pageTokenCache.token;
}

const safe = (p, fallback = null) => p.catch((err) => { errors.push(err.message); return fallback; });
let errors = [];

/* ---------- helpers ---------- */

const sum = (xs, f = (x) => x) => xs.reduce((s, x) => s + (f(x) ?? 0), 0);
const lastValue = (metricRows, name) => { const m = metricRows.find((x) => x.name === name); const v = m?.values ?? []; return v.length ? v[v.length - 1].value : null; };
const seriesOf = (metricRows, name) => (metricRows.find((x) => x.name === name)?.values ?? []).map((v) => ({ date: v.end_time?.slice(0, 10), value: typeof v.value === 'number' ? v.value : 0 }));
const totalOf = (metricRows, name) => metricRows.find((x) => x.name === name)?.total_value?.value ?? null;
const insightMap = (rows = []) => Object.fromEntries(rows.map((r) => [r.name, r.values?.[0]?.value ?? r.total_value?.value ?? 0]));
const unix = (d) => Math.floor(d.getTime() / 1000);
const snippet = (s = '', n = 140) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/* ---------- Instagram ---------- */

async function buildInstagram(now) {
  const id = igId();
  if (!id) return null;
  const since28 = unix(new Date(now.getTime() - 28 * DAY));
  const since7 = unix(new Date(now.getTime() - 7 * DAY));
  const until = unix(now);

  const TOTALS = 'views,reach,profile_views,accounts_engaged,total_interactions,likes,comments,shares,saves,replies';
  const [profile, totals28, totals7, daily, mediaRes, tagsRes, byType, byCountry, byCity, byAge] = await Promise.all([
    graph(id, { fields: 'username,name,followers_count,follows_count,media_count,profile_picture_url,biography,website' }),
    safe(graph(`${id}/insights`, { metric: TOTALS, period: 'day', metric_type: 'total_value', since: since28, until }), { data: [] }),
    safe(graph(`${id}/insights`, { metric: TOTALS, period: 'day', metric_type: 'total_value', since: since7, until }), { data: [] }),
    safe(graph(`${id}/insights`, { metric: 'reach,follower_count', period: 'day', since: since28, until }), { data: [] }),
    graph(`${id}/media`, { fields: 'id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count,comments.limit(20){id,text,username,timestamp,like_count,replies.limit(10){id,text,username,timestamp}}', limit: 25 }),
    safe(graph(`${id}/tags`, { fields: 'id,caption,username,timestamp,permalink,media_type,media_url,thumbnail_url', limit: 15 }), { data: [] }),
    safe(graph(`${id}/insights`, { metric: 'views', period: 'day', metric_type: 'total_value', breakdown: 'media_product_type', since: since28, until }), { data: [] }),
    safe(graph(`${id}/insights`, { metric: 'follower_demographics', period: 'lifetime', metric_type: 'total_value', breakdown: 'country' }), { data: [] }),
    safe(graph(`${id}/insights`, { metric: 'follower_demographics', period: 'lifetime', metric_type: 'total_value', breakdown: 'city' }), { data: [] }),
    safe(graph(`${id}/insights`, { metric: 'follower_demographics', period: 'lifetime', metric_type: 'total_value', breakdown: 'age' }), { data: [] }),
  ]);
  const breakdown = (res) => (res.data?.[0]?.total_value?.breakdowns?.[0]?.results ?? []).map((r) => ({ key: r.dimension_values?.[0] ?? '?', value: r.value ?? 0 })).sort((a, b) => b.value - a.value);
  const totalsOf = (res) => Object.fromEntries((res.data ?? []).map((r) => [r.name, r.total_value?.value ?? null]));
  const t28 = totalsOf(totals28);
  const t7 = totalsOf(totals7);

  const media = mediaRes.data ?? [];
  // Per-post insights for the latest 12 (one call each).
  const withInsights = await Promise.all(media.slice(0, 12).map(async (m) => {
    const ins = await safe(graph(`${m.id}/insights`, { metric: 'reach,views,saved,shares,total_interactions,likes,comments' }), { data: [] });
    return { ...m, insights: insightMap(ins.data) };
  }));
  const posts = [...withInsights, ...media.slice(12).map((m) => ({ ...m, insights: null }))].map((m) => ({
    id: m.id,
    caption: m.caption ?? '',
    title: snippet((m.caption ?? '').split('\n')[0], 80) || 'Untitled',
    type: m.media_product_type === 'REELS' ? 'Reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'Carousel' : m.media_type === 'VIDEO' ? 'Video' : 'Image',
    permalink: m.permalink,
    thumb: m.thumbnail_url ?? m.media_url ?? null,
    at: m.timestamp,
    likes: m.like_count ?? m.insights?.likes ?? 0,
    comments: m.comments_count ?? 0,
    reach: m.insights?.reach ?? null,
    views: m.insights?.views ?? null,
    saved: m.insights?.saved ?? null,
    shares: m.insights?.shares ?? null,
    interactions: m.insights?.total_interactions ?? null,
  }));

  const followerSeries = seriesOf(daily.data ?? [], 'follower_count');
  const reachSeries = seriesOf(daily.data ?? [], 'reach');
  const measured = posts.filter((p) => p.reach);
  const engagement = measured.length ? sum(measured, (p) => p.interactions) / sum(measured, (p) => p.reach) : null;

  // Inbox items: comments by others on our posts, DMs, mentions.
  const me = (profile.username ?? '').toLowerCase();
  const comments = [];
  media.forEach((m) => {
    (m.comments?.data ?? []).forEach((c) => {
      if ((c.username ?? '').toLowerCase() === me) return;
      const replies = (c.replies?.data ?? []).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      const ours = replies.filter((r) => (r.username ?? '').toLowerCase() === me);
      comments.push({
        id: `igc_${c.id}`,
        platform: 'instagram',
        kind: 'Comment',
        replyKind: 'ig_comment',
        replyTo: c.id,
        author: `@${c.username}`,
        property: 'A22',
        receivedAt: c.timestamp,
        snippet: snippet(c.text),
        thread: [
          { from: 'them', author: `@${c.username}`, text: c.text, at: c.timestamp },
          ...replies.map((r) => ({ from: (r.username ?? '').toLowerCase() === me ? 'us' : 'them', author: `@${r.username}`, text: r.text, at: r.timestamp })),
        ],
        open: ours.length === 0,
        context: { title: snippet((m.caption ?? '').split('\n')[0], 60), permalink: m.permalink, thumb: m.thumbnail_url ?? m.media_url ?? null },
        likes: c.like_count ?? 0,
      });
    });
  });

  const mentions = (tagsRes.data ?? []).map((t) => ({
    id: `igm_${t.id}`,
    platform: 'instagram',
    kind: 'Mention',
    replyKind: null,
    author: `@${t.username}`,
    property: 'A22',
    receivedAt: t.timestamp,
    snippet: snippet(t.caption ?? 'Tagged @altitude22maine'),
    thread: [{ from: 'them', author: `@${t.username}`, text: t.caption ?? '', at: t.timestamp }],
    open: new Date(t.timestamp).getTime() > now.getTime() - 7 * DAY,
    ugc: true,
    context: { title: 'Tagged post', permalink: t.permalink, thumb: t.thumbnail_url ?? t.media_url ?? null },
  }));

  const dms = [];
  const convs = await safe(graph(`${id}/conversations`, { platform: 'instagram', fields: 'id,updated_time,participants,messages.limit(12){id,message,from,created_time,attachments}', limit: 20 }), { data: [] });
  (convs.data ?? []).forEach((c) => {
    const msgs = (c.messages?.data ?? []).slice().sort((a, b) => a.created_time.localeCompare(b.created_time));
    if (!msgs.length) return;
    const other = (c.participants?.data ?? []).find((p) => p.id !== id) ?? {};
    const last = msgs[msgs.length - 1];
    const text = (m) => m.message || (m.attachments?.data?.length ? `[${m.attachments.data[0].generic_template ? 'card' : 'attachment'}] ${m.attachments.data[0].generic_template?.title?.split('\n')[0] ?? ''}`.trim() : '');
    dms.push({
      id: `igd_${c.id}`,
      platform: 'instagram',
      kind: 'DM',
      replyKind: 'ig_dm',
      replyTo: other.id ?? null,
      author: other.username ? `@${other.username}` : 'Instagram user',
      property: 'A22',
      receivedAt: last.created_time,
      snippet: snippet(text(last)),
      thread: msgs.map((m) => ({ from: m.from?.id === id ? 'us' : 'them', author: m.from?.id === id ? `@${me}` : `@${other.username ?? 'user'}`, text: text(m), at: m.created_time })),
      open: last.from?.id !== id,
      permalink: `https://www.instagram.com/direct/inbox/`,
    });
  });

  return {
    id,
    handle: `@${profile.username}`,
    name: profile.name ?? profile.username,
    avatar: profile.profile_picture_url ?? null,
    bio: profile.biography ?? '',
    website: profile.website ?? null,
    followers: profile.followers_count ?? null,
    following: profile.follows_count ?? null,
    mediaCount: profile.media_count ?? null,
    newFollowers28: sum(followerSeries, (d) => d.value),
    newFollowers7: sum(followerSeries.slice(-7), (d) => d.value),
    followerSeries,
    reachSeries,
    reach28: t28.reach ?? null,
    reach7: t7.reach ?? sum(reachSeries.slice(-7), (d) => d.value),
    profileViews28: t28.profile_views ?? null,
    engaged28: t28.accounts_engaged ?? null,
    interactions28: t28.total_interactions ?? null,
    views28: t28.views ?? null,
    views7: t7.views ?? null,
    engagement,
    /** Account-level totals for the two windows: views, reach, profile_views, accounts_engaged, total_interactions, likes, comments, shares, saves, replies. */
    totals: { d7: t7, d28: t28 },
    /** Views by content type over 28 days: REEL, POST, CAROUSEL_CONTAINER, STORY, AD. */
    viewsByType: breakdown(byType),
    audience: { country: breakdown(byCountry).slice(0, 10), city: breakdown(byCity).slice(0, 10), age: breakdown(byAge) },
    posts,
    inbox: [...comments, ...dms, ...mentions],
  };
}

/* ---------- Facebook Page ---------- */

async function buildFacebook(now) {
  const id = pageId();
  if (!id) return null;
  const token = await pageToken();
  const since28 = unix(new Date(now.getTime() - 28 * DAY));

  const [page, insights, postsRes, convs] = await Promise.all([
    graph(id, { fields: 'name,username,link,followers_count,fan_count,picture{url},about' }, { token }),
    safe(graph(`${id}/insights`, { metric: 'page_follows,page_daily_follows_unique,page_post_engagements,page_views_total', period: 'day', since: since28 }, { token }), { data: [] }),
    graph(`${id}/posts`, { fields: 'id,message,created_time,permalink_url,full_picture,shares,likes.summary(true).limit(0),comments.summary(true).limit(25){id,message,from,created_time,like_count,comments.limit(10){id,message,from,created_time}}', limit: 15 }, { token }),
    safe(graph(`${id}/conversations`, { fields: 'id,updated_time,participants,snippet,unread_count,link,messages.limit(12){id,message,from,created_time}', limit: 20 }, { token }), { data: [] }),
  ]);

  const rows = insights.data ?? [];
  const followSeries = seriesOf(rows, 'page_daily_follows_unique');
  const posts = (postsRes.data ?? []).map((p) => ({
    id: p.id,
    title: snippet((p.message ?? '').split('\n')[0], 80) || 'Untitled',
    message: p.message ?? '',
    permalink: p.permalink_url,
    thumb: p.full_picture ?? null,
    at: p.created_time,
    likes: p.likes?.summary?.total_count ?? 0,
    comments: p.comments?.summary?.total_count ?? 0,
    shares: p.shares?.count ?? 0,
  }));

  const comments = [];
  (postsRes.data ?? []).forEach((p) => {
    (p.comments?.data ?? []).forEach((c) => {
      if (c.from?.id === id) return;
      const replies = (c.comments?.data ?? []).sort((a, b) => a.created_time.localeCompare(b.created_time));
      const author = c.from?.name ?? 'Facebook user';
      comments.push({
        id: `fbc_${c.id}`,
        platform: 'facebook',
        kind: 'Comment',
        replyKind: 'fb_comment',
        replyTo: c.id,
        author,
        property: 'A22',
        receivedAt: c.created_time,
        snippet: snippet(c.message ?? ''),
        thread: [
          { from: 'them', author, text: c.message ?? '', at: c.created_time },
          ...replies.map((r) => ({ from: r.from?.id === id ? 'us' : 'them', author: r.from?.name ?? 'Facebook user', text: r.message ?? '', at: r.created_time })),
        ],
        open: !replies.some((r) => r.from?.id === id),
        context: { title: snippet((p.message ?? '').split('\n')[0], 60), permalink: p.permalink_url, thumb: p.full_picture ?? null },
        likes: c.like_count ?? 0,
      });
    });
  });

  const dms = [];
  (convs.data ?? []).forEach((c) => {
    const msgs = (c.messages?.data ?? []).slice().sort((a, b) => a.created_time.localeCompare(b.created_time));
    if (!msgs.length) return;
    const other = (c.participants?.data ?? []).find((p) => p.id !== id) ?? {};
    const last = msgs[msgs.length - 1];
    // Facebook opens a private thread when someone comments; that system line is not a message from them.
    const auto = /^Facebook created this chat/.test(last.message ?? '');
    const viaComment = msgs.some((m) => /^Facebook created this chat/.test(m.message ?? ''));
    dms.push({
      viaComment,
      id: `fbd_${c.id}`,
      platform: 'facebook',
      kind: 'DM',
      replyKind: 'fb_dm',
      replyTo: other.id ?? null,
      author: other.name ?? 'Facebook user',
      property: 'A22',
      receivedAt: c.updated_time ?? last.created_time,
      snippet: snippet(c.snippet ?? last.message ?? ''),
      thread: msgs.filter((m) => !/^Facebook created this chat/.test(m.message ?? '')).map((m) => ({ from: m.from?.id === id ? 'us' : 'them', author: m.from?.name ?? other.name ?? 'Facebook user', text: m.message ?? '', at: m.created_time })),
      open: !auto && last.from?.id !== id,
      unread: c.unread_count ?? 0,
      permalink: c.link ? `https://www.facebook.com${c.link}` : null,
    });
  });

  return {
    id,
    name: page.name,
    handle: page.username ? `@${page.username}` : page.name,
    link: page.link ?? null,
    avatar: page.picture?.data?.url ?? null,
    followers: page.followers_count ?? lastValue(rows, 'page_follows'),
    fans: page.fan_count ?? null,
    newFollowers28: sum(followSeries, (d) => d.value),
    newFollowers7: sum(followSeries.slice(-7), (d) => d.value),
    followSeries,
    engagementsSeries: seriesOf(rows, 'page_post_engagements'),
    pageViewsSeries: seriesOf(rows, 'page_views_total'),
    engagements28: sum(seriesOf(rows, 'page_post_engagements'), (d) => d.value),
    engagements7: sum(seriesOf(rows, 'page_post_engagements').slice(-7), (d) => d.value),
    pageViews28: sum(seriesOf(rows, 'page_views_total'), (d) => d.value),
    posts,
    inbox: [...comments, ...dms],
  };
}

/* ---------- Meta Ads ---------- */

async function findAdAccount() {
  if (env('META_AD_ACCOUNT_ID')) return env('META_AD_ACCOUNT_ID').startsWith('act_') ? env('META_AD_ACCOUNT_ID') : `act_${env('META_AD_ACCOUNT_ID')}`;
  const mine = await safe(graph('me/adaccounts', { fields: 'id,name,account_status', limit: 5 }), { data: [] });
  if (mine.data?.length) return mine.data[0].id;
  return null;
}

const actionCount = (actions = [], types) => sum(actions.filter((a) => types.includes(a.action_type)), (a) => Number(a.value));
const PURCHASE_TYPES = ['purchase', 'omni_purchase', 'offsite_conversion.fb_pixel_purchase', 'onsite_web_purchase'];
const LEAD_TYPES = ['lead', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead'];

async function buildAds() {
  const account = await findAdAccount();
  if (!account) {
    return { enabled: false, reason: 'No ad account is visible to the System User. In Meta Business settings, assign the Altitude 22 ad account to the "nirvana-pms" System User (Ads: manage), or put its id in .env as META_AD_ACCOUNT_ID.' };
  }
  const [acct, camps] = await Promise.all([
    graph(account, { fields: 'name,currency,account_status,amount_spent,balance' }),
    graph(`${account}/campaigns`, { fields: 'id,name,status,effective_status,objective,daily_budget,lifetime_budget,insights.date_preset(this_month){spend,impressions,clicks,ctr,cpc,actions,action_values,purchase_roas}', limit: 50 }),
  ]);
  const campaigns = (camps.data ?? []).map((c) => {
    const ins = c.insights?.data?.[0] ?? {};
    const purchases = actionCount(ins.actions, PURCHASE_TYPES);
    const leads = actionCount(ins.actions, LEAD_TYPES);
    const revenue = actionCount(ins.action_values, PURCHASE_TYPES);
    return {
      id: c.id,
      name: c.name,
      platform: 'meta',
      status: c.effective_status === 'ACTIVE' ? 'Active' : c.effective_status === 'PAUSED' || c.status === 'PAUSED' ? 'Paused' : c.effective_status?.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (ch) => ch.toUpperCase()) ?? c.status,
      objective: c.objective ?? null,
      budget: c.daily_budget ? Number(c.daily_budget) / 100 : c.lifetime_budget ? Number(c.lifetime_budget) / 100 : null,
      budgetKind: c.daily_budget ? 'daily' : c.lifetime_budget ? 'lifetime' : null,
      spend: Number(ins.spend ?? 0),
      impressions: Number(ins.impressions ?? 0),
      clicks: Number(ins.clicks ?? 0),
      conversions: purchases || leads,
      conversionKind: purchases ? 'purchases' : leads ? 'leads' : null,
      revenue,
      property: /samaya|sedona|roca/i.test(c.name) ? 'SAM' : /a22|altitude|bethel|lodge/i.test(c.name) ? 'A22' : 'Brand',
    };
  });
  return {
    enabled: true,
    account: { id: account, name: acct.name, currency: acct.currency, status: acct.account_status, spentAllTime: Number(acct.amount_spent ?? 0) / 100 },
    period: 'this month',
    campaigns,
  };
}

/* ---------- Build + cache ---------- */

async function build() {
  errors = [];
  const now = new Date();
  const [instagram, facebook, ads] = await Promise.all([
    igId() ? buildInstagram(now) : null,
    pageId() ? buildFacebook(now) : null,
    buildAds().catch((err) => ({ enabled: false, reason: err.message })),
  ]);
  const inbox = [...(instagram?.inbox ?? []), ...(facebook?.inbox ?? [])].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  return {
    fetchedAt: now.toISOString(),
    instagram: instagram ? { ...instagram, inbox: undefined } : null,
    facebook: facebook ? { ...facebook, inbox: undefined } : null,
    inbox,
    ads,
    warnings: errors.slice(0, 5),
  };
}

let cache = { at: 0, data: null, error: null, inflight: null };

export async function snapshot({ force = false } = {}) {
  if (!metaEnabled) throw Object.assign(new Error('META_PAGE_ACCESS_TOKEN or the account ids are empty.'), { status: 503 });
  const fresh = cache.data && Date.now() - cache.at < TTL_MS;
  if (fresh && !force) return cache.data;
  if (!cache.inflight) {
    cache.inflight = build()
      .then((data) => { cache = { at: Date.now(), data, error: null, inflight: null }; return data; })
      .catch((err) => {
        cache.inflight = null;
        cache.error = err.message;
        if (cache.data) return cache.data;
        throw err;
      });
  }
  return cache.inflight;
}

export function metaStatus() {
  return {
    enabled: metaEnabled,
    fetchedAt: cache.data?.fetchedAt ?? null,
    error: cache.error,
    accounts: { instagram: cache.data?.instagram?.handle ?? null, facebook: cache.data?.facebook?.name ?? null, ads: cache.data?.ads?.account?.name ?? null },
  };
}

/* ---------- Replies ---------- */

const WINDOW_RE = /outside of allowed window|#10\)|2534022|24 ?hour/i;

/**
 * Meta lets a business reply to a DM by API only within 24 hours of the
 * person's last message. After that we retry with the HUMAN_AGENT tag, which
 * Meta allows for up to 7 days once the app has the Human Agent feature; if
 * that is refused too, the error says to answer from the app instead.
 */
async function sendDm(path, recipient, text, token, platform) {
  const body = { recipient: { id: recipient }, message: { text } };
  try {
    return await graph(path, { ...body, messaging_type: 'RESPONSE' }, { method: 'POST', token });
  } catch (err) {
    if (!WINDOW_RE.test(err.message)) {
      if (token) return graph(path, body, { method: 'POST' }); // the Instagram endpoint sometimes wants the user token
      throw err;
    }
    try {
      return await graph(path, { ...body, messaging_type: 'MESSAGE_TAG', tag: 'HUMAN_AGENT' }, { method: 'POST', token });
    } catch (err2) {
      throw Object.assign(new Error(`${platform} only lets the PMS reply within 24 hours of the guest's last message, and Meta refused the 7-day human-agent reply too (${err2.message.replace(/^Meta:\s*/, '')}). Reply from the ${platform} app on your phone, then mark it handled here.`), { status: 409, code: 'window' });
    }
  }
}

async function reply({ kind, id, recipient, text }) {
  const message = (text ?? '').trim();
  if (!message) throw Object.assign(new Error('Reply text is empty.'), { status: 400 });
  if (message.length > 2000) throw Object.assign(new Error('Reply is too long (2000 characters max).'), { status: 400 });
  switch (kind) {
    case 'ig_comment':
      return graph(`${id}/replies`, { message }, { method: 'POST' });
    case 'fb_comment':
      return graph(`${id}/comments`, { message }, { method: 'POST', token: await pageToken() });
    case 'ig_dm': {
      if (!recipient) throw Object.assign(new Error('No recipient for this DM.'), { status: 400 });
      const token = await pageToken();
      return sendDm(`${igId()}/messages`, recipient, message, token, 'Instagram');
    }
    case 'fb_dm':
      if (!recipient) throw Object.assign(new Error('No recipient for this message.'), { status: 400 });
      return sendDm(`${pageId()}/messages`, recipient, message, await pageToken(), 'Messenger');
    default:
      throw Object.assign(new Error(`Unknown reply kind "${kind}".`), { status: 400 });
  }
}

/* ---------- Routes ---------- */

export async function handleMeta(req, res, { json, readBody }) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/meta')) return false;

  if (url.pathname === '/api/meta/status' && req.method === 'GET') {
    json(res, 200, metaStatus());
    return true;
  }
  if (url.pathname === '/api/meta/snapshot' && req.method === 'GET') {
    if (!metaEnabled) { json(res, 503, { error: 'Meta is not connected. Put META_PAGE_ACCESS_TOKEN, IG_USER_ID and FB_PAGE_ID in .env and restart npm run api.', enabled: false }); return true; }
    try {
      const data = await snapshot({ force: url.searchParams.get('force') === '1' });
      json(res, 200, { ...data, stale: cache.error ? cache.error : null });
    } catch (err) {
      json(res, err.status === 401 || err.status === 403 ? err.status : 502, { error: err.message, enabled: true });
    }
    return true;
  }
  if (url.pathname === '/api/meta/reply' && req.method === 'POST') {
    if (!metaEnabled) { json(res, 503, { error: 'Meta is not connected.', enabled: false }); return true; }
    try {
      const body = JSON.parse((await readBody(req)) || '{}');
      const result = await reply(body);
      cache.at = 0; // next snapshot read refetches so the thread shows the reply
      json(res, 200, { ok: true, id: result.id ?? result.message_id ?? null });
    } catch (err) {
      json(res, err.status && err.status < 500 ? err.status : 502, { error: err.message });
    }
    return true;
  }
  json(res, 404, { error: 'Not found' });
  return true;
}
