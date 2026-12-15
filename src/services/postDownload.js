/**
 * Download a post's frames so Sean can post by hand from the phone or desktop
 * without parking the files in Drive first.
 *
 *   frameDownloadUrl(item, name)  -> a URL the browser saves instead of showing
 *                                    (Cloudinary `fl_attachment`); other hosts
 *                                    and local previews come back as they are.
 *   downloadPost(post)            -> one zip: the frames in order (01-…, 02-…)
 *                                    plus caption.txt (title, when, caption,
 *                                    hashtags). JSZip is lazy-loaded.
 *
 * Cloudinary answers cross-origin fetches with `Access-Control-Allow-Origin: *`,
 * so the frames can be read into the zip in the browser; a frame that cannot
 * be fetched is listed in the zip's README and the caller gets its name back.
 */
import { fmtPostWhen } from '../utils/zones';

const slug = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'post';
const pad = (n) => String(n).padStart(2, '0');

/** File extension for a media frame: Cloudinary's format, else the URL's, else by kind. */
export function frameExt(item) {
  if (item?.format) return String(item.format).toLowerCase();
  const m = /\.([a-z0-9]{2,5})(?:\?.*)?$/i.exec(item?.url ?? item?.name ?? '');
  if (m) return m[1].toLowerCase();
  return item?.kind === 'video' ? 'mp4' : 'jpg';
}

/** The frame's file name inside the bundle: 01-title.jpg, 02-title.mp4 … */
export const frameName = (post, item, i) => `${pad(i + 1)}-${slug(post.title)}.${frameExt(item)}`;

/** The bytes to save: the Cloudinary original, or the local preview while an upload is still pending. */
export const frameSource = (item) => item?.url || item?.localUrl || item?.preview || null;

/** A URL the browser downloads rather than opens. */
export function frameDownloadUrl(item, name) {
  const src = frameSource(item);
  if (!src) return null;
  if (/res\.cloudinary\.com\/[^/]+\/(?:image|video|raw)\/upload\//.test(src)) {
    const base = name.replace(/\.[a-z0-9]+$/i, '').replace(/[^a-z0-9_-]/gi, '_');
    return src.replace('/upload/', `/upload/fl_attachment:${base}/`);
  }
  return src;
}

/** caption.txt contents: everything Sean pastes into the app by hand. */
export function captionText(post) {
  const lines = [post.title, `${post.platform} · ${post.format} · ${fmtPostWhen(post)}`, ''];
  if (post.caption?.trim()) lines.push(post.caption.trim(), '');
  if (post.hashtags?.trim()) lines.push(post.hashtags.trim(), '');
  return lines.join('\n');
}

/** Hand a Blob to the browser as a file download. */
export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/**
 * Zip the post's frames and caption and save it. Resolves with the names of
 * frames that could not be fetched (empty when everything made it in).
 */
export async function downloadPost(post, { onProgress } = {}) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const frames = post.media ?? [];
  const failed = [];
  zip.file('caption.txt', captionText(post));
  for (let i = 0; i < frames.length; i += 1) {
    const item = frames[i];
    const name = frameName(post, item, i);
    onProgress?.(i + 1, frames.length);
    const src = frameSource(item);
    try {
      if (!src) throw new Error('no file');
      const r = await fetch(src, { signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      zip.file(name, await r.blob());
    } catch {
      failed.push(name);
    }
  }
  if (failed.length) zip.file('README.txt', `These frames could not be fetched and are not in the zip:\n${failed.join('\n')}\n\nDownload them one by one from the post drawer.`);
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  const day = String(post.start ?? '').slice(0, 10);
  saveBlob(blob, `${day ? `${day}-` : ''}${slug(post.title)}.zip`);
  return failed;
}

/* ---------- Phone path: the share sheet (Instagram, Photos, AirDrop…) ---------- */

/** True where the browser can hand files to the share sheet (iOS Safari, Android Chrome). */
export function canShareFiles() {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function'
      && navigator.canShare({ files: [new File(['x'], 'x.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };

/** Fetch one frame as a File named like it is in the zip. */
export async function fetchFrameFile(post, item, i) {
  const src = frameSource(item);
  if (!src) throw new Error('no file');
  const r = await fetch(src, { signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const blob = await r.blob();
  const name = frameName(post, item, i);
  return new File([blob], name, { type: blob.type || MIME[frameExt(item)] || 'application/octet-stream' });
}

/**
 * Open the share sheet with the files. Sharing is only allowed right after a
 * tap, so callers prefetch the files and pass them in. Resolves true when the
 * sheet opened, false when the person closed it.
 */
export async function shareFiles(files, title) {
  try {
    await navigator.share({ files, title });
    return true;
  } catch (err) {
    if (err?.name === 'AbortError') return false;
    throw err;
  }
}
