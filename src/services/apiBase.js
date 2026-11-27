/**
 * Where the Node API lives.
 *
 * In development Vite proxies `/api` to localhost:8787, so relative paths work.
 * On a static host (Vercel) there is no proxy: set VITE_API_BASE to the API's
 * address, for example https://nirvana-api.up.railway.app, and every service
 * call goes there instead. No trailing slash.
 */
const base = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');

/** Absolute URL for an API path such as '/api/health'. */
export const apiUrl = (path) => `${base}${path.startsWith('/') ? path : `/${path}`}`;

/** True when the app is pointed at a remote API rather than the dev proxy. */
export const apiIsRemote = Boolean(base);

/** Short hint for "the API is not running" messages, right for either setup. */
export const apiOfflineHint = apiIsRemote
  ? `The API at ${base} is not answering. Check the host (Railway or Render) is up.`
  : 'The API is not running. Start it with `npm run api`.';
