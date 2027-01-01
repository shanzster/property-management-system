# Deploying on Vercel

Everything runs on Vercel: the React app as static files and the Node API as one serverless function at `api/index.mjs` (every `/api/*` request is rewritten to it in `vercel.json`), which wraps the same router the laptop runs (`server/app.mjs`). Nothing else to host.

## What is different from the laptop

On the laptop `npm run api` keeps two loops alive: the auto-poster checks every minute for scheduled posts, and the chat digest runs at 5 PM. A serverless function only wakes when a request arrives, so on Vercel:

- **Scheduled posts publish when someone has the PMS open.** The content calendar polls publish status every minute, and that poll publishes anything due first. If nobody opens the PMS all day, a 10 AM post goes out when the first person opens it.
- **The daily chat digest** runs when someone opens Team chat after 5 PM New York time, or when anyone clicks "Summarise today".
- Hospitable and Klaviyo numbers refresh when a page asks and are cached for a while on a warm function. The first load after a quiet spell takes a few seconds longer.

That matches "open the website and it loads". No 24-hour processes.

## One-time setup

1. **Push to GitHub** (done) and import the repo in Vercel. Framework preset: Vite. Build `npm run build`, output `dist`. Both are already in `vercel.json`.
2. **Environment variables.** Vercel → Project → Settings → Environment Variables. Add for Production and Preview. Copy the values from your local `.env`:

   Browser (Firebase):
   ```
   VITE_FIREBASE_API_KEY
   VITE_FIREBASE_AUTH_DOMAIN
   VITE_FIREBASE_PROJECT_ID
   VITE_FIREBASE_STORAGE_BUCKET
   VITE_FIREBASE_MESSAGING_SENDER_ID
   VITE_FIREBASE_APP_ID
   ```
   Server side (the function reads these; they never reach the browser):
   ```
   HOSPITABLE_TOKEN
   KLAVIYO_API_KEY
   CLOUDINARY_CLOUD_NAME
   CLOUDINARY_API_KEY
   CLOUDINARY_API_SECRET
   CLOUDINARY_FOLDER=nirvana
   META_PAGE_ACCESS_TOKEN
   IG_USER_ID
   FB_PAGE_ID
   META_AD_ACCOUNT_ID            (blank until the ad account is assigned)
   AUTO_POST                     (blank = auto-posting on; "off" to publish by hand)
   ANTHROPIC_API_KEY             (blank for now)
   GOOGLE_SERVICE_ACCOUNT_JSON   (one line; blank until the Google setup is done)
   GSC_SITE_URL
   GA4_PROPERTY_ID
   CHAT_DIGEST_HOUR=17
   CHAT_DIGEST_TZ=America/New_York
   VAPID_PUBLIC_KEY              (push notifications; same pair as the local .env)
   VAPID_PRIVATE_KEY
   VAPID_SUBJECT=mailto:onemancreatives.co@gmail.com
   ```
   The quick way is Settings → Environment Variables → Import .env and pick your local `.env`. Leave `VITE_API_BASE` blank on Vercel (the API is the same origin) and ignore `API_PORT` there. A blank value is fine for anything marked blank above.

   **Auto-posting on Vercel.** The function has no background loop. A scheduled post goes out when any open PMS tab asks the API for the publisher's status, which every page does once a minute. So keep the PMS open in a tab and posts go out on time; close every tab and they wait until one opens.
   Add `THREADS_*`, `IG_USER_ID`, `FB_PAGE_ID`, `META_PAGE_ACCESS_TOKEN` when you have them. Leave `VITE_API_BASE` unset: the API is on the same domain.

   **Push notifications ("time to post" on the phone).** The bell in the top bar subscribes the device to Web Push through the service worker; the API (`server/push.mjs`) pushes when a post is 15 minutes out, due, posted or failed. It needs the two `VAPID_*` keys above on Vercel. The push goes out whenever the API is asked: every status poll from an open tab, plus `.github/workflows/push-tick.yml`, which calls `/api/push/tick` every five minutes from GitHub so a closed PMS still hears about it (Hobby cron jobs can only run daily). Android and desktop browsers get pushes with the browser closed; an iPhone only once the PMS is added to the Home Screen (iOS 16.4+) and alerts are turned on from inside that installed app. Check `/api/push/status` for the device count.
3. **Redeploy.** Deployments → ⋯ → Redeploy. `VITE_*` values are baked in at build time, so every change to them needs a redeploy. Server-side values take effect on the next request.
4. **Check** `https://<your-site>/api/health`. Expect `hospitable`, `klaviyo` and `media` to be `true`.

## Function limits

`vercel.json` gives the API function 60 seconds, the most the Hobby plan allows. The slowest route is the Klaviyo snapshot at about 15 seconds (Klaviyo rate-limits profile counts to one per second). Everything else is under five.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Chips say Sample, upload box says "API is not answering" | `/api/health` fails | Open it directly. A 500 means a server-side variable is missing; the error text names it. |
| `hospitable: false` on `/api/health` | `HOSPITABLE_TOKEN` not set in Vercel | Add it under Environment Variables. No redeploy needed for server values, just reload. |
| Posts, tasks, chat not shared between people | `VITE_FIREBASE_*` missing | Add them, then Redeploy. |
| Scheduled post did not go out | Nobody had the PMS open at that time | Open the calendar; it publishes on the next status poll. |
| Klaviyo page times out | Function duration | Reload once; the second call is served from the warm cache. |
| Everything worked, then `permission-denied` in Firestore; posts vanish on reload; DATA pill reads NOT SAVING | The console's **test mode** rules expired (they carry a 30-day `request.time` limit; ours ran out 2026-12-31) | Firebase console → Firestore Database → Rules → paste `firestore.rules` from the repo → Publish. Or `npx firebase-tools login` then `npx firebase-tools deploy --only firestore:rules`. Changes made while the rules were wrong wait on that device (outbox) and go up by themselves once the rules allow them. |

## Security notes for a public URL

- Login is still four dev accounts with a shared password. Turn on **Vercel Deployment Protection** (Settings → Deployment Protection) until Firebase Auth replaces the stub.
- The function writes Firestore with the web SDK, which relies on open rules. Move it to a service account before locking the rules.
- Rotate any key that has ever been pasted into a chat.
