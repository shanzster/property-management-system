/**
 * Prepare a photo or video for a post before anything leaves the browser.
 *
 *   prepareMedia(file) -> { kind, name, type, blob, preview, width, height, duration, originalBytes, bytes, reencoded? }
 *
 * The file itself is kept as it is: photos and videos upload byte for byte,
 * so what reaches Instagram is what Sean exported. The only thing made here is
 * the `preview`, a small JPEG data URL (about 30 KB) stored on the post, so the
 * calendar shows the frame even when Cloudinary is not configured.
 *
 * One exception: Cloudinary's plan caps an image at IMAGE_MAX_BYTES and
 * IMAGE_MAX_PX. A photo over either limit is re-encoded once as a full-size
 * JPEG at quality 0.95 (scaled only if it is over the pixel cap), and the tile
 * says so. Videos over VIDEO_MAX_BYTES cannot be uploaded at all.
 */

/** Cloudinary Free plan limits, read from the account on 2026-12-03. */
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const IMAGE_MAX_PX = 25_000_000;
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;

const FALLBACK_QUALITY = 0.95;
const PREVIEW_EDGE = 480;
const PREVIEW_QUALITY = 0.7;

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
    let img;
    try {
      img = await loadImage(url);
    } catch {
      // The browser cannot decode this format (HEIC in Chrome, for one). Upload the
      // original anyway; Cloudinary reads it and the tile shows its thumbnail once it is up.
      return { kind: 'image', name: file.name, type: file.type, blob: file, preview: null, width: null, height: null, duration: null, originalBytes: file.size, bytes: file.size };
    }
    const w = img.naturalWidth; const h = img.naturalHeight;
    const small = fit(w, h, PREVIEW_EDGE);
    const preview = draw(img, small.w, small.h).toDataURL('image/jpeg', PREVIEW_QUALITY);
    const overPx = w * h > IMAGE_MAX_PX;
    if (file.size <= IMAGE_MAX_BYTES && !overPx) {
      return { kind: 'image', name: file.name, type: file.type, blob: file, preview, width: w, height: h, duration: null, originalBytes: file.size, bytes: file.size };
    }
    // Over the plan's cap: one full-size JPEG at 0.95, scaled only if over the pixel cap.
    const scale = overPx ? Math.sqrt(IMAGE_MAX_PX / (w * h)) : 1;
    const fw = Math.max(1, Math.floor(w * scale)); const fh = Math.max(1, Math.floor(h * scale));
    const blob = await toBlob(draw(img, fw, fh), 'image/jpeg', FALLBACK_QUALITY);
    return {
      kind: 'image',
      name: file.name.replace(/\.[a-z0-9]+$/i, '.jpg'),
      type: 'image/jpeg',
      blob,
      preview,
      width: fw,
      height: fh,
      duration: null,
      originalBytes: file.size,
      bytes: blob.size,
      reencoded: overPx ? `over ${IMAGE_MAX_PX / 1e6} megapixels, scaled to ${fw}×${fh} JPEG 95` : `over ${fmtBytes(IMAGE_MAX_BYTES)}, saved as full-size JPEG 95`,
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

/** Read one file: a preview for both, the original bytes kept. Throws for anything else, or a video over the plan cap. */
export function prepareMedia(file) {
  if (isImage(file)) return prepareImage(file);
  if (isVideo(file)) {
    if (file.size > VIDEO_MAX_BYTES) return Promise.reject(new Error(`${fmtBytes(file.size)}: videos up to ${fmtBytes(VIDEO_MAX_BYTES)} on the current Cloudinary plan. Export it shorter or at a lower bitrate.`));
    return prepareVideo(file);
  }
  return Promise.reject(new Error(`${file.name}: only photos and videos.`));
}

export function fmtBytes(n) {
  if (n == null) return '';
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
