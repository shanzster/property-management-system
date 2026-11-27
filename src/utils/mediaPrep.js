/**
 * Prepare a photo or video for a post before anything leaves the browser.
 *
 *   prepareMedia(file) -> { kind, name, type, blob, preview, width, height, duration, originalBytes, bytes }
 *
 * Images are resized to at most MAX_EDGE on the long side and re-encoded as
 * JPEG (PNG stays PNG only when it is small, to keep transparency). The
 * `preview` is a small JPEG data URL (about 30 KB) stored on the post itself,
 * so the calendar shows the frame even when Cloudinary is not configured.
 * Videos are not re-encoded in the browser; we grab a poster frame for the
 * preview and upload the file as it is.
 */

const MAX_EDGE = 2048;
const JPEG_QUALITY = 0.85;
const PREVIEW_EDGE = 480;
const PREVIEW_QUALITY = 0.7;
const KEEP_PNG_UNDER = 400 * 1024;

export const isImage = (file) => /^image\//.test(file.type);
export const isVideo = (file) => /^video\//.test(file.type);

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read this image.'));
    img.src = src;
  });
}

function fit(w, h, maxEdge) {
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

function draw(source, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
}

const toBlob = (canvas, type, quality) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image.'))), type, quality));

async function prepareImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const full = fit(img.naturalWidth, img.naturalHeight, MAX_EDGE);
    const keepPng = file.type === 'image/png' && file.size <= KEEP_PNG_UNDER && full.w === img.naturalWidth;
    const blob = keepPng ? file : await toBlob(draw(img, full.w, full.h), 'image/jpeg', JPEG_QUALITY);
    const small = fit(img.naturalWidth, img.naturalHeight, PREVIEW_EDGE);
    const preview = draw(img, small.w, small.h).toDataURL('image/jpeg', PREVIEW_QUALITY);
    return {
      kind: 'image',
      name: file.name.replace(/\.[a-z0-9]+$/i, keepPng ? '.png' : '.jpg'),
      type: keepPng ? 'image/png' : 'image/jpeg',
      blob,
      preview,
      width: full.w,
      height: full.h,
      duration: null,
      originalBytes: file.size,
      bytes: blob.size,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function prepareVideo(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const done = (preview, w, h) => {
      URL.revokeObjectURL(url);
      resolve({ kind: 'video', name: file.name, type: file.type, blob: file, preview, width: w, height: h, duration: Number.isFinite(video.duration) ? video.duration : null, originalBytes: file.size, bytes: file.size });
    };
    video.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this video.')); };
    video.onloadedmetadata = () => { video.currentTime = Math.min(0.5, (video.duration || 1) / 2); };
    video.onseeked = () => {
      try {
        const small = fit(video.videoWidth, video.videoHeight, PREVIEW_EDGE);
        done(draw(video, small.w, small.h).toDataURL('image/jpeg', PREVIEW_QUALITY), video.videoWidth, video.videoHeight);
      } catch {
        done(null, video.videoWidth, video.videoHeight);
      }
    };
    video.src = url;
  });
}

/** Compress (images) or inspect (videos) one file. Throws for anything else. */
export function prepareMedia(file) {
  if (isImage(file)) return prepareImage(file);
  if (isVideo(file)) return prepareVideo(file);
  return Promise.reject(new Error(`${file.name}: only photos and videos.`));
}

export function fmtBytes(n) {
  if (n == null) return '';
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
