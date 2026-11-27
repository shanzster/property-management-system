/**
 * Local entry for the Nirvana API: `npm run api`.
 * Serves server/app.mjs on API_PORT (8787) and runs the background loops the
 * laptop can run (auto-poster every minute, chat digest daily). On Vercel the
 * same router runs as a function and those loops run on demand instead.
 */
import http from 'node:http';
import { handle, MODEL } from './app.mjs';
import { startScheduler } from './scheduler.mjs';
import { startDigest } from './chatdigest.mjs';
import { publisherStatus } from './publishers.mjs';
import { hospitableEnabled } from './hospitable.mjs';
import { klaviyoEnabled } from './klaviyo.mjs';

const PORT = Number(process.env.API_PORT || process.env.PORT || 8787);

http.createServer(handle).listen(PORT, () => {
  console.log(`Nirvana API listening on http://localhost:${PORT} (model ${MODEL})`);
  const pubs = Object.entries(publisherStatus()).filter(([, v]) => v).map(([k]) => k);
  console.log(`[publish] auto-posting ${pubs.length ? `on: ${pubs.join(', ')}` : 'off (no platform tokens in .env; posts are marked published by hand)'}`);
  console.log(`[hospitable] ${hospitableEnabled ? 'connected (HOSPITABLE_TOKEN set)' : 'off: no HOSPITABLE_TOKEN in .env, homes show sample numbers'}`);
  console.log(`[klaviyo] ${klaviyoEnabled ? 'connected (KLAVIYO_API_KEY set)' : 'off: no KLAVIYO_API_KEY in .env, email page shows sample numbers'}`);
  startScheduler();
  startDigest();
});
