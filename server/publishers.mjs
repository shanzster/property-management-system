/**
 * Platform publishers. Each takes a calendar post ({ platform, format, caption,
 * title, media: [{ id, url }] }) and returns { id, permalink }.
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

export function publisherStatus() {
  return {
    threads: Boolean(env('THREADS_USER_ID') && env('THREADS_ACCESS_TOKEN')),
    instagram: Boolean(env('IG_USER_ID') && env('META_PAGE_ACCESS_TOKEN')),
    facebook: Boolean(env('FB_PAGE_ID') && env('META_PAGE_ACCESS_TOKEN')),
    tiktok: false,
    pinterest: false,
  };
}

/** Image or video, read off the Cloudinary delivery URL. */
export function mediaKind(url = '') {
  if (/\/video\/upload\//.test(url) || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url)) return 'video';
  return 'image';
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

/** Poll a media container until the platform has finished processing it. */
async function waitForContainer(url, token, statusField) {
  const started = Date.now();
  for (;;) {
    const data = await graph(url, { fields: `${statusField},error_message`, access_token: token }, 'GET');
    const status = data[statusField];
    if (status === 'FINISHED' || status === 'PUBLISHED') return;
    if (status === 'ERROR' || status === 'EXPIRED') throw new Error(data.error_message || `Media container ${status.toLowerCase()}.`);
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

  await waitForContainer(`${THREADS}/${container.id}`, token, 'status');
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

  let container;
  if (post.format === 'carousel' || media.length > 1) {
    const children = [];
    for (const m of media.slice(0, 10)) {
      const kind = mediaKind(m.url);
      const item = await graph(`${GRAPH}/${user}/media`, {
        [kind === 'video' ? 'video_url' : 'image_url']: m.url,
        media_type: kind === 'video' ? 'VIDEO' : undefined,
        is_carousel_item: 'true',
        access_token: token,
      });
      await waitForContainer(`${GRAPH}/${item.id}`, token, 'status_code');
      children.push(item.id);
    }
    container = await graph(`${GRAPH}/${user}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption, access_token: token });
  } else {
    const kind = mediaKind(media[0].url);
    const params = { caption, access_token: token };
    if (post.format === 'story') {
      params.media_type = 'STORIES';
      params[kind === 'video' ? 'video_url' : 'image_url'] = media[0].url;
    } else if (kind === 'video' || post.format === 'reel') {
      if (kind !== 'video') throw new Error('A Reel needs a video, this frame is an image.');
      params.media_type = 'REELS';
      params.video_url = media[0].url;
    } else {
      params.image_url = media[0].url;
    }
    container = await graph(`${GRAPH}/${user}/media`, params);
  }

  await waitForContainer(`${GRAPH}/${container.id}`, token, 'status_code');
  const published = await graph(`${GRAPH}/${user}/media_publish`, { creation_id: container.id, access_token: token });
  const info = await graph(`${GRAPH}/${published.id}`, { fields: 'permalink', access_token: token }, 'GET').catch(() => ({}));
  return { id: published.id, permalink: info.permalink ?? null };
}

/* ---------- Facebook Page ---------- */

export async function publishFacebook(post) {
  const page = env('FB_PAGE_ID');
  const token = env('META_PAGE_ACCESS_TOKEN');
  if (!page || !token) throw new Error('Facebook is not connected. Put FB_PAGE_ID and META_PAGE_ACCESS_TOKEN in .env.');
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
  return PUBLISHERS[platform] ?? null;
}
