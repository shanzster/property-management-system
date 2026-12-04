/**
 * Cloudinary media library for the PMS, mounted by server/summarize.mjs.
 *
 *   GET  /api/media/config          { enabled, cloudName, folder }
 *   GET  /api/media?folder=a22      { items: [{ id, url, width, height, format, bytes, createdAt, caption, tags }] }
 *   POST /api/media/sign {folder, caption?}   signed params for a direct browser upload
 *   GET  /api/media/usage           plan, credits used this month, storage, per-file caps
 *   DELETE /api/media?id=<public_id>
 *
 * Keys come from CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET
 * (or a single CLOUDINARY_URL). Every home lives under <CLOUDINARY_FOLDER>/<homeId>.
 */
import { v2 as cloudinary } from 'cloudinary';

const ROOT = (process.env.CLOUDINARY_FOLDER || 'nirvana').replace(/^\/+|\/+$/g, '');
// 'reports' holds the files dropped on the Reports page (PDFs, sheets, screenshots).
const HOMES = new Set(['a22', 'samaya', 'brand', 'reports']);

const enabled = Boolean(
  process.env.CLOUDINARY_URL || (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET)
);

if (enabled && !process.env.CLOUDINARY_URL) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export const mediaEnabled = enabled;
export const cloudName = () => cloudinary.config().cloud_name ?? null;

/** A home folder, or one sub-folder inside it ("a22/shared" for the PDFs on the Branding page). */
function folderFor(path) {
  const [home, sub, ...rest] = String(path ?? '').split('/');
  if (!HOMES.has(home) || rest.length || (sub !== undefined && !/^[a-z0-9-]{1,40}$/i.test(sub))) {
    throw Object.assign(new Error(`Unknown folder "${path}". Use a22, samaya, brand or reports, or one sub-folder like a22/shared.`), { status: 400 });
  }
  return sub ? `${ROOT}/${home}/${sub}` : `${ROOT}/${home}`;
}

function item(r) {
  return {
    id: r.public_id,
    url: r.secure_url,
    width: r.width,
    height: r.height,
    format: r.format,
    bytes: r.bytes,
    type: r.resource_type,
    createdAt: r.created_at,
    caption: r.context?.caption ?? r.context?.custom?.caption ?? '',
    tags: r.tags ?? [],
  };
}

export async function listMedia(home) {
  const folder = folderFor(home);
  const res = await cloudinary.search
    .expression(`folder:${folder}`)
    .sort_by('created_at', 'desc')
    .with_field('context')
    .with_field('tags')
    .max_results(100)
    .execute();
  return { folder, items: (res.resources ?? []).map(item) };
}

export function signUpload(home, caption) {
  const folder = folderFor(home);
  const timestamp = Math.round(Date.now() / 1000);
  const params = { timestamp, folder };
  if (caption) params.context = `caption=${String(caption).replace(/[|=]/g, ' ')}`;
  const signature = cloudinary.utils.api_sign_request(params, cloudinary.config().api_secret);
  return { cloudName: cloudinary.config().cloud_name, apiKey: cloudinary.config().api_key, timestamp, signature, folder, context: params.context };
}

export async function deleteMedia(publicId, type = 'image') {
  if (!publicId.startsWith(`${ROOT}/`)) throw Object.assign(new Error('Can only delete media under the PMS folder.'), { status: 400 });
  const resource_type = ['image', 'video', 'raw'].includes(type) ? type : 'image';
  const res = await cloudinary.uploader.destroy(publicId, { invalidate: true, resource_type });
  return { id: publicId, result: res.result };
}

/**
 * The bytes of a PDF kept as a raw Cloudinary asset. The account blocks
 * delivery of anything ending in .pdf (401 from the CDN, signed or not), but a
 * raw file named *.pdfx is served, so the browser stores the original under
 * that name and this streams it back as application/pdf.
 */
export async function fetchPdf(publicId) {
  if (!publicId.startsWith(`${ROOT}/`) || !/\.pdfx$/i.test(publicId)) throw Object.assign(new Error('Not a stored PDF.'), { status: 400 });
  const url = `https://res.cloudinary.com/${cloudName()}/raw/upload/${publicId.split('/').map(encodeURIComponent).join('/')}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw Object.assign(new Error(`Cloudinary answered ${r.status} for the file.`), { status: r.status === 404 ? 404 : 502 });
  return Buffer.from(await r.arrayBuffer());
}

/**
 * The account's plan, this month's credits and the per-file caps, so the PMS
 * shows how close the Free plan is before anything is refused. Cached 10 min.
 */
let usageCache = { at: 0, data: null };
export async function usage() {
  if (usageCache.data && Date.now() - usageCache.at < 10 * 60 * 1000) return usageCache.data;
  const u = await cloudinary.api.usage();
  const gb = (n) => (n ?? 0) / 1073741824;
  const data = {
    plan: u.plan ?? null,
    credits: { used: u.credits?.usage ?? null, limit: u.credits?.limit ?? null, pct: u.credits?.used_percent ?? null },
    storageGb: gb(u.storage?.usage),
    bandwidthGb: gb(u.bandwidth?.usage),
    transformations: u.transformations?.usage ?? null,
    resources: u.resources ?? null,
    limits: { imageBytes: u.media_limits?.image_max_size_bytes ?? null, videoBytes: u.media_limits?.video_max_size_bytes ?? null, imagePx: u.media_limits?.image_max_px ?? null },
    lastUpdated: u.last_updated ?? null,
    fetchedAt: new Date().toISOString(),
  };
  usageCache = { at: Date.now(), data };
  return data;
}

/** Route handler. Returns true when it handled the request. */
export async function handleMedia(req, res, { json, readBody }) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/media')) return false;

  if (req.method === 'GET' && url.pathname === '/api/media/config') {
    json(res, 200, { enabled, cloudName: enabled ? cloudName() : null, folder: ROOT });
    return true;
  }
  if (!enabled) {
    json(res, 503, { error: 'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in .env and restart `npm run api`.', code: 'not-configured' });
    return true;
  }
  try {
    if (req.method === 'GET' && url.pathname === '/api/media/usage') {
      json(res, 200, await usage());
    } else if (req.method === 'GET' && url.pathname === '/api/media') {
      json(res, 200, await listMedia(url.searchParams.get('folder') || ''));
    } else if (req.method === 'POST' && url.pathname === '/api/media/sign') {
      const body = JSON.parse((await readBody(req)) || '{}');
      json(res, 200, signUpload(body.folder || '', body.caption));
    } else if (req.method === 'GET' && url.pathname === '/api/media/file') {
      const buf = await fetchPdf(url.searchParams.get('id') || '');
      const name = (url.searchParams.get('name') || 'report.pdf').replace(/[^\w .()-]+/g, '_').replace(/\.pdfx?$/i, '') + '.pdf';
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Length': buf.length,
        'Content-Disposition': `${url.searchParams.get('download') ? 'attachment' : 'inline'}; filename="${name}"`,
        'Cache-Control': 'private, max-age=3600',
      });
      res.end(buf);
    } else if (req.method === 'DELETE' && url.pathname === '/api/media') {
      json(res, 200, await deleteMedia(url.searchParams.get('id') || '', url.searchParams.get('type') || 'image'));
    } else {
      json(res, 404, { error: 'Not found' });
    }
  } catch (err) {
    const status = err.status ?? err.error?.http_code ?? err.http_code ?? 502;
    json(res, status, { error: err.error?.message ?? err.message ?? 'Media request failed.' });
  }
  return true;
}
