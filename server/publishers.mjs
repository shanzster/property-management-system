/**
 * Platform publishers. Each takes a calendar post ({ platform, format, caption,
 * title, media: [{ id, url }] }) and returns { id, permalink }. An Instagram
 * story with several frames returns { id, ids, permalink, count } after posting
 * one story per frame, in order.
 *
 *   Threads     THREADS_USER_ID + THREADS_ACCESS_TOKEN        (graph.threads.net)
 *   Instagram   IG_USER_ID + META_PAGE_ACCESS_TOKEN            (graph.facebook.com)
 *   Facebook    FB_PAGE_ID + META_PAGE_ACCESS_TOKEN
 *
 * Media must be public URLs (Cloudinary). TikTok and Pinterest stay manual.
 */

const THREADS = 'https://graph.threads.net/v1.0';
const GRAPH = 'https://graph.facebook.com/v21.0';
const CONTAINER_WAIT_MS = 120000;

const env = (k) => (process.env[k] || '').trim();

/** AUTO_POST=off in .env keeps every token but posts nothing: the calendar says "post by hand, then mark it published". */
export const autoPostOff = () => env('AUTO_POST').toLowerCase() === 'off';

export function publisherStatus() {
  const off = autoPostOff();
  return {
    threads: !off && Boolean(env('THREADS_USER_ID') && env('THREADS_ACCESS_TOKEN')),
    instagram: !off && Boolean(env('IG_USER_ID') && env('META_PAGE_ACCESS_TOKEN')),
    facebook: !off && Boolean(env('FB_PAGE_ID') && env('META_PAGE_ACCESS_TOKEN')),
    tiktok: false,
    pinterest: false,
  };
}

/** Image or video, read off the Cloudinary delivery URL. */
export function mediaKind(url = '') {
  if (/\/video\/upload\//.test(url) || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url)) return 'video';
  return 'image';
}

/** Instagram's own caps for a photo sent by URL: JPEG only, at most 8 MB. */
const IG_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

/**
 * The URL Instagram downloads. The stored file is the original Sean uploaded,
 * and that is what goes when Instagram can take it. Instagram only accepts JPEG
 * photos up to 8 MB, so a PNG, HEIC or WebP, or a JPEG over the cap, is served
 * through a Cloudinary transformation instead: same pixels, JPEG at
 * q_auto:best (or, over the cap, a 4000px long edge, still far above the 1440px
 * Instagram keeps). Videos always go as stored.
 */
export function instagramUrl(m) {
  const url = m.url ?? '';
  if (mediaKind(url) === 'video' || !url.includes('/image/upload/')) return url;
  const fmt = (m.format ?? url.split('?')[0].split('.').pop() ?? '').toLowerCase();
  const isJpeg = fmt === 'jpg' || fmt === 'jpeg';
  const tooBig = typeof m.bytes === 'number' && m.bytes > IG_IMAGE_MAX_BYTES;
  if (isJpeg && !tooBig) return url;
  const t = tooBig ? 'f_jpg,q_auto:best,c_limit,w_4000,h_4000' : 'f_jpg,q_auto:best';
  return url.replace('/image/upload/', `/image/upload/${t}/`).replace(/\.(png|heic|heif|webp|avif|tiff?|bmp|gif)(\?|$)/i, '.jpg$2');
}

async function graph(url, params = {}, method = 'POST') {
  const body = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') body.set(k, String(v)); });
  const r = method === 'GET'
    ? await fetch(`${url}?${body}`, { signal: AbortSignal.timeout(60000) })
    : await fetch(url, { method, body, signal: AbortSignal.timeout(60000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) {
    const e = data.error ?? {};
    throw Object.assign(new Error(e.message ?? e.error_user_msg ?? `${method} ${url} failed (${r.status})`), { status: r.status, code: e.code, subcode: e.error_subcode });
  }
  return data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Posting to a Page needs a Page access token. META_PAGE_ACCESS_TOKEN is a
 * System User token (one token for Instagram, the Page and ads), so swap it for
 * the Page's own token on first use. The swap is cached for the process.
 */
const pageTokens = new Map();
async function pageToken(page, userToken) {
  const key = `${page}:${userToken.slice(-12)}`;
  if (!pageTokens.has(key)) {
    const data = await graph(`${GRAPH}/${page}`, { fields: 'access_token', access_token: userToken }, 'GET');
    if (!data.access_token) throw new Error('Could not get a Page token for FB_PAGE_ID. Check that the System User is assigned to the Page.');
    pageTokens.set(key, data.access_token);
  }
  return pageTokens.get(key);
}

/**
 * Poll a media container until the platform has finished processing it.
 * The two APIs name things differently: an Instagram container has
 * `status_code` (FINISHED / IN_PROGRESS / ERROR / EXPIRED / PUBLISHED) and a
 * readable `status`; a Threads container has `status` and `error_message`.
 * Asking Instagram for `error_message` is a (#100) nonexisting field error on
 * every poll, which is what every Instagram publish failed with before 2026-12-11.
 */
async function waitForContainer(url, token, statusField, messageField) {
  const started = Date.now();
  const fields = messageField && messageField !== statusField ? `${statusField},${messageField}` : statusField;
  for (;;) {
    const data = await graph(url, { fields, access_token: token }, 'GET');
    const status = data[statusField];
    if (status === 'FINISHED' || status === 'PUBLISHED') return;
    if (status === 'ERROR' || status === 'EXPIRED') throw new Error((messageField && data[messageField]) || `Media container ${status.toLowerCase()}.`);
    if (Date.now() - started > CONTAINER_WAIT_MS) throw new Error('Timed out waiting for the platform to process the media.');
    await sleep(5000);
  }
}

function text(post) {
  return (post.caption || post.title || '').trim();
}

/* ---------- Threads ---------- */

export async function publishThreads(post) {
  const user = env('THREADS_USER_ID');
  const token = env('THREADS_ACCESS_TOKEN');
  if (!user || !token) throw new Error('Threads is not connected. Run `npm run threads:token` and put THREADS_USER_ID and THREADS_ACCESS_TOKEN in .env.');
  const body = text(post);
  if (body.length > 500) throw new Error(`Threads allows 500 characters, this caption has ${body.length}.`);
  const media = post.media ?? [];
  if (!body && media.length === 0) throw new Error('A Threads post needs text or media.');

  let container;
  if (media.length === 0) {
    container = await graph(`${THREADS}/${user}/threads`, { media_type: 'TEXT', text: body, access_token: token });
  } else if (media.length === 1) {
    const kind = mediaKind(media[0].url);
    container = await graph(`${THREADS}/${user}/threads`, {
      media_type: kind === 'video' ? 'VIDEO' : 'IMAGE',
      [kind === 'video' ? 'video_url' : 'image_url']: media[0].url,
      text: body,
      access_token: token,
    });
  } else {
    const children = [];
    for (const m of media.slice(0, 20)) {
      const kind = mediaKind(m.url);
      const item = await graph(`${THREADS}/${user}/threads`, {
        media_type: kind === 'video' ? 'VIDEO' : 'IMAGE',
        [kind === 'video' ? 'video_url' : 'image_url']: m.url,
        is_carousel_item: 'true',
        access_token: token,
      });
      children.push(item.id);
    }
    container = await graph(`${THREADS}/${user}/threads`, { media_type: 'CAROUSEL', children: children.join(','), text: body, access_token: token });
  }

  await waitForContainer(`${THREADS}/${container.id}`, token, 'status', 'error_message');
  const published = await graph(`${THREADS}/${user}/threads_publish`, { creation_id: container.id, access_token: token });
  const info = await graph(`${THREADS}/${published.id}`, { fields: 'permalink', access_token: token }, 'GET').catch(() => ({}));
  return { id: published.id, permalink: info.permalink ?? null };
}

/* ---------- Instagram ---------- */

export async function publishInstagram(post) {
  const user = env('IG_USER_ID');
  const token = env('META_PAGE_ACCESS_TOKEN');
  if (!user || !token) throw new Error('Instagram is not connected. Put IG_USER_ID and META_PAGE_ACCESS_TOKEN in .env.');
  const media = post.media ?? [];
  if (media.length === 0) throw new Error('Instagram needs at least one image or video attached.');
  const caption = text(post);

  // A story with several frames is a sequence: each frame is its own story,
  // published in order, so the account shows them as one tappable set.
  // storyIds carries the frames already up, so a retry after a failure
  // resumes instead of posting the first frames twice.
  if (post.format === 'story') {
    const frames = media.slice(0, 10);
    const ids = Array.isArray(post.storyIds) ? [...post.storyIds] : [];
    let permalink = post.permalink ?? null;
    for (let i = ids.length; i < frames.length; i += 1) {
      const kind = mediaKind(frames[i].url);
      try {
        const c = await graph(`${GRAPH}/${user}/media`, { media_type: 'STORIES', [kind === 'video' ? 'video_url' : 'image_url']: instagramUrl(frames[i]), access_token: token });
        await waitForContainer(`${GRAPH}/${c.id}`, token, 'status_code', 'status');
        const pub = await graph(`${GRAPH}/${user}/media_publish`, { creation_id: c.id, access_token: token });
        ids.push(pub.id);
        if (!permalink) {
          const info = await graph(`${GRAPH}/${pub.id}`, { fields: 'permalink', access_token: token }, 'GET').catch(() => ({}));
          permalink = info.permalink ?? null;
        }
      } catch (err) {
        throw Object.assign(new Error(`Story frame ${i + 1} of ${frames.length} failed: ${err.message}${ids.length ? ` (${ids.length} already up; a retry continues from frame ${ids.length + 1})` : ''}`), { status: err.status, code: err.code, partial: ids });
      }
    }
    return { id: ids[0], ids, permalink, count: ids.length };
  }

  let container;
  if (post.format === 'carousel' || media.length > 1) {
    const children = [];
    for (const m of media.slice(0, 10)) {
      const kind = mediaKind(m.url);
      const item = await graph(`${GRAPH}/${user}/media`, {
        [kind === 'video' ? 'video_url' : 'image_url']: instagramUrl(m),
        media_type: kind === 'video' ? 'VIDEO' : undefined,
        is_carousel_item: 'true',
        access_token: token,
      });
      await waitForContainer(`${GRAPH}/${item.id}`, token, 'status_code', 'status');
      children.push(item.id);
    }
    container = await graph(`${GRAPH}/${user}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption, access_token: token });
  } else {
    const kind = mediaKind(media[0].url);
    const params = { caption, access_token: token };
    if (kind === 'video' || post.format === 'reel') {
      if (kind !== 'video') throw new Error('A Reel needs a video, this frame is an image.');
      params.media_type = 'REELS';
      params.video_url = media[0].url;
    } else {
      params.image_url = instagramUrl(media[0]);
    }
    container = await graph(`${GRAPH}/${user}/media`, params);
  }

  await waitForContainer(`${GRAPH}/${container.id}`, token, 'status_code', 'status');
  const published = await graph(`${GRAPH}/${user}/media_publish`, { creation_id: container.id, access_token: token });
  const info = await graph(`${GRAPH}/${published.id}`, { fields: 'permalink', access_token: token }, 'GET').catch(() => ({}));
  return { id: published.id, permalink: info.permalink ?? null };
}

/* ---------- Facebook Page ---------- */

export async function publishFacebook(post) {
  const page = env('FB_PAGE_ID');
  const userToken = env('META_PAGE_ACCESS_TOKEN');
  if (!page || !userToken) throw new Error('Facebook is not connected. Put FB_PAGE_ID and META_PAGE_ACCESS_TOKEN in .env.');
  const token = await pageToken(page, userToken);
  const message = text(post);
  const media = post.media ?? [];
  let result;

  if (media.length === 0) {
    if (!message) throw new Error('A Facebook post needs text or media.');
    result = await graph(`${GRAPH}/${page}/feed`, { message, link: post.link, access_token: token });
  } else if (media.length === 1 && mediaKind(media[0].url) === 'video') {
    result = await graph(`${GRAPH}/${page}/videos`, { file_url: media[0].url, description: message, access_token: token });
  } else {
    // One or more photos: upload each unpublished, then one feed post that carries them all.
    const attached = [];
    for (const m of media.filter((x) => mediaKind(x.url) === 'image').slice(0, 10)) {
      const photo = await graph(`${GRAPH}/${page}/photos`, { url: m.url, published: 'false', access_token: token });
      attached.push(photo.id);
    }
    const params = { message, access_token: token };
    attached.forEach((id, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
    result = await graph(`${GRAPH}/${page}/feed`, params);
  }

  const id = result.post_id ?? result.id;
  const info = await graph(`${GRAPH}/${id}`, { fields: 'permalink_url', access_token: token }, 'GET').catch(() => ({}));
  return { id, permalink: info.permalink_url ?? null };
}

export const PUBLISHERS = { threads: publishThreads, instagram: publishInstagram, facebook: publishFacebook };

export function publisherFor(platform) {
  if (autoPostOff()) return null;
  return PUBLISHERS[platform] ?? null;
}
