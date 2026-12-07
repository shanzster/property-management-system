/**
 * Local entry for the Nirvana API: `npm run api`.
 * Serves server/app.mjs on API_PORT (8787) and runs the background loops the
 * laptop can run (auto-poster every minute, chat digest daily). On Vercel the
 * same router runs as a function and those loops run on demand instead.
 */
import http from 'node:http';
import { handle, MODEL } from './app.mjs';
import { startScheduler } from './scheduler.mjs';
import { startPushTicker } from './push.mjs';
import { startDigest } from './chatdigest.mjs';
import { publisherStatus, autoPostOff } from './publishers.mjs';
import { hospitableEnabled } from './hospitable.mjs';
import { klaviyoEnabled } from './klaviyo.mjs';
import { metaEnabled } from './meta.mjs';
import { googleEnabled, searchConsoleEnabled, ga4Enabled } from './google.mjs';

const PORT = Number(process.env.API_PORT || process.env.PORT || 8787);

http.createServer(handle).listen(PORT, () => {
  console.log(`Nirvana API listening on http://localhost:${PORT} (model ${MODEL})`);
  const pubs = Object.entries(publisherStatus()).filter(([, v]) => v).map(([k]) => k);
  console.log(`[publish] auto-posting ${pubs.length ? `on: ${pubs.join(', ')}` : autoPostOff() ? 'off (AUTO_POST=off in .env; posts are marked published by hand)' : 'off (no platform tokens in .env; posts are marked published by hand)'}`);
  console.log(`[hospitable] ${hospitableEnabled ? 'connected (HOSPITABLE_TOKEN set)' : 'off: no HOSPITABLE_TOKEN in .env, homes show sample numbers'}`);
  console.log(`[klaviyo] ${klaviyoEnabled ? 'connected (KLAVIYO_API_KEY set)' : 'off: no KLAVIYO_API_KEY in .env, email page shows sample numbers'}`);
  console.log(`[meta] ${metaEnabled ? 'connected (META_PAGE_ACCESS_TOKEN set): inbox, account stats and ads read live' : 'off: no META_PAGE_ACCESS_TOKEN in .env, inbox and ads show sample data'}`);
  console.log(`[google] ${googleEnabled ? `connected: ${[searchConsoleEnabled && 'Search Console', ga4Enabled && 'GA4'].filter(Boolean).join(' + ')} read live on the Website page` : 'off: no GOOGLE_SERVICE_ACCOUNT_JSON (+ GSC_SITE_URL / GA4_PROPERTY_ID) in .env, Website page shows sample traffic. Steps: docs/setup-webflow-search-console.md'}`);
  startScheduler();
  startPushTicker();
  startDigest();
});
