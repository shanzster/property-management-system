/**
 * Media library client. The browser never sees the Cloudinary secret: the Node
 * API (server/media.mjs) lists a home's folder and signs uploads; the upload
 * itself goes straight from the browser to Cloudinary.
 *
 *   GET  /api/media/config          -> { enabled, cloudName, folder }
 *   GET  /api/media?folder=a22      -> { items: [...] }
 *   POST /api/media/sign {folder}   -> { cloudName, apiKey, timestamp, signature, folder }
 */
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, apiOfflineHint } from './apiBase';

async function call(path, init) {
  let r;
  try {
    r = await fetch(apiUrl(path), { ...init, signal: AbortSignal.timeout(30000) });
  } catch (err) {
    throw Object.assign(new Error(apiOfflineHint), { offline: true, cause: err });
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const offline = r.status === 502 || r.status === 504 || (r.status === 500 && !body.error);
    throw Object.assign(new Error(body.error ?? `Request failed (${r.status}).`), { offline, status: r.status, code: body.code });
  }
  return body;
}

export const mediaConfig = () => call('/api/media/config');
export const listMedia = (folder) => call(`/api/media?folder=${encodeURIComponent(folder)}`);
/** Plan, credits used this month, storage and the per-file caps. */
export const mediaUsage = () => call('/api/media/usage');

/** Delete one Cloudinary asset by public id (type: image | video | raw). Resolves false (never throws) when the API or Cloudinary is off. */
export async function deleteMedia(publicId, type = 'image') {
  if (!publicId) return false;
  try {
    await call(`/api/media?id=${encodeURIComponent(publicId)}&type=${type}`, { method: 'DELETE' });
    return true;
  } catch {
    return false;
  }
}

/** The public id ("nirvana/reports/abc123") of a Cloudinary delivery URL, or null for other hosts. */
export function publicIdOf(url) {
  const m = /res\.cloudinary\.com\/[^/]+\/(?:image|video|raw)\/upload\/(.+)$/.exec(url ?? '');
  if (!m) return null;
  const segs = m[1].split(/[?#]/)[0].split('/');
  while (segs.length > 1 && (/^v\d+$/.test(segs[0]) || segs[0].includes(',') || /^[a-z]{1,3}_[^/]+$/.test(segs[0]))) segs.shift();
  return segs.join('/').replace(/\.[a-z0-9]+$/i, '') || null;
}

/**
 * Keep the original bytes of a PDF where Cloudinary will still serve them: as a
 * raw asset named *.pdfx (the account refuses to deliver anything ending in
 * .pdf). Returns the raw public id; the API streams it back as a real PDF
 * through `pdfFileUrl`.
 */
export async function uploadPdfOriginal(file, folder, { caption } = {}) {
  const sig = await call('/api/media/sign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder, caption }) });
  const renamed = new File([file], `${file.name.replace(/\.pdf$/i, '')}.pdfx`, { type: 'application/octet-stream' });
  const form = new FormData();
  form.append('file', renamed);
  form.append('api_key', sig.apiKey);
  form.append('timestamp', String(sig.timestamp));
  form.append('signature', sig.signature);
  form.append('folder', sig.folder);
  if (sig.context) form.append('context', sig.context);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/raw/upload`, { method: 'POST', body: form });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error?.message ?? `Upload failed (${r.status}).`);
  return body.public_id;
}

/** The app URL that serves a stored PDF original (see uploadPdfOriginal) inline, or as a download. */
export const pdfFileUrl = (rawId, name = 'report.pdf', { download = false } = {}) => (rawId ? apiUrl(`/api/media/file?id=${encodeURIComponent(rawId)}&name=${encodeURIComponent(name)}${download ? '&download=1' : ''}`) : null);

/** Upload one file into a home's folder. Returns the Cloudinary resource. */
export async function uploadMedia(file, folder, { caption } = {}) {
  const sig = await call('/api/media/sign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder, caption }) });
  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sig.apiKey);
  form.append('timestamp', String(sig.timestamp));
  form.append('signature', sig.signature);
  form.append('folder', sig.folder);
  if (sig.context) form.append('context', sig.context);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/auto/upload`, { method: 'POST', body: form });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error?.message ?? `Upload failed (${r.status}).`);
  return body;
}

/**
 * One page of a Cloudinary-hosted PDF as a JPEG URL (page-to-image transforms
 * work even where the account blocks raw PDF delivery). Null for other hosts.
 */
export function pdfPageUrl(url, page = 1, w = 1400) {
  if (!/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url ?? '')) return null;
  return url.replace(/\/image\/upload\/(?:[^/]*\/)?(v\d+\/)/, `/image/upload/pg_${page},w_${w},f_jpg,q_auto/$1`).replace(/\.pdf(\?.*)?$/i, '.jpg');
}

/** True for a Cloudinary video (from the library list, or a post's media frame). */
export const isVideo = (item) => item?.type === 'video' || item?.kind === 'video' || /\/video\/upload\//.test(item?.url ?? '');

/**
 * A sized, optimised delivery URL for a Cloudinary item. A video gets its first
 * frame as a JPEG poster (an <img> cannot show an .mp4), a photo a resized copy.
 */
export function thumbUrl(item, w = 600, h = 450) {
  if (!item?.url) return '';
  if (isVideo(item)) return item.url.replace('/upload/', `/upload/c_fill,w_${w},h_${h},q_auto,so_0/`).replace(/\.[a-z0-9]+(\?.*)?$/i, '.jpg$1');
  return item.url.replace('/upload/', `/upload/c_fill,w_${w},h_${h},q_auto,f_auto/`);
}

/**
 * A home's media folder. status: 'loading' | 'live' | 'off' (API or Cloudinary not configured) | 'error'.
 */
export function useMedia(folder) {
  const [state, setState] = useState({ items: [], status: 'loading', note: '', enabled: false });

  const load = useCallback(async () => {
    if (!folder) return;
    try {
      const cfg = await mediaConfig();
      if (!cfg.enabled) {
        setState({ items: [], status: 'off', note: 'Cloudinary keys are not set. Add CLOUDINARY_* to .env and restart `npm run api`.', enabled: false });
        return;
      }
      const { items } = await listMedia(folder);
      setState({ items, status: 'live', note: '', enabled: true });
    } catch (err) {
      setState({ items: [], status: err.offline ? 'off' : 'error', note: err.offline ? 'Media library needs the API. Run `npm run api`.' : err.message, enabled: false });
    }
  }, [folder]);

  useEffect(() => { load(); }, [load]);

  const upload = useCallback(async (files, opts) => {
    const list = Array.from(files ?? []);
    for (const f of list) await uploadMedia(f, folder, opts); // sequential keeps the order of a multi-select
    await load();
    return list.length;
  }, [folder, load]);

  return { ...state, reload: load, upload };
}
