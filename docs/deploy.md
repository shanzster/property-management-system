# Deploying: Vercel for the app, Railway for the API

The project is two pieces that must be hosted separately.

| Piece | What it is | Where it runs | Why |
|---|---|---|---|
| **App** | React + Vite build in `dist/` | **Vercel** | Static files, free, fast. |
| **API** | `server/summarize.mjs` and friends, started by `npm run api` | **Railway** (or Render) | Holds every secret, talks to Hospitable, Klaviyo, Cloudinary, Claude and Meta, and runs the auto-poster every minute and the chat digest daily. It must stay on when nobody has a tab open, which a static host cannot do. |

In development Vite proxies `/api` to the API on port 8787, so nothing extra is needed. On Vercel there is no proxy. The app reads `VITE_API_BASE` at build time and sends every API call there instead.

---

## Part A: put the API on Railway (15 minutes)

1. Go to https://railway.app and sign in with GitHub.
2. **New Project** → **Deploy from GitHub repo** → pick `shanzster/property-management-system`.
3. When the service appears, open it → **Settings**:
   - **Start Command:** `npm run api`
   - **Build Command:** leave empty (Railway runs `npm install` on its own).
   - **Root Directory:** leave `/`.
4. **Variables** tab → **Raw Editor** → paste the server-side keys from your local `.env`, one per line:

   ```
   HOSPITABLE_TOKEN=
   KLAVIYO_API_KEY=
   CLOUDINARY_CLOUD_NAME=
   CLOUDINARY_API_KEY=
   CLOUDINARY_API_SECRET=
   CLOUDINARY_FOLDER=nirvana
   ANTHROPIC_API_KEY=
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_APP_ID=
   CHAT_DIGEST_HOUR=17
   CHAT_DIGEST_TZ=America/New_York
   ```

   The three `VITE_FIREBASE_*` lines are what the scheduler and the chat digest use to reach Firestore. Add the Threads and Meta lines too when you have them. Do **not** set `API_PORT`; Railway provides `PORT` and the server picks it up.
5. **Settings → Networking → Generate Domain.** You get something like `https://property-management-system-production.up.railway.app`. Copy it; that is your API address.
6. Check it: open `https://<your-api-domain>/api/health` in a browser. You should see `{"ok":true,...,"hospitable":true,"klaviyo":true,"media":true}`.

Render works the same way: **New Web Service** → repo → Start Command `npm run api` → Environment variables → copy the `onrender.com` URL. Render's free tier sleeps after 15 minutes idle, which breaks the auto-poster and the daily digest, so use a paid instance there or prefer Railway.

---

## Part B: point Vercel at it (5 minutes)

1. Vercel → your project → **Settings → Environment Variables**. Add, for **Production** and **Preview**:

   ```
   VITE_API_BASE=https://<your-api-domain>        (no trailing slash)
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_AUTH_DOMAIN=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_STORAGE_BUCKET=
   VITE_FIREBASE_MESSAGING_SENDER_ID=
   VITE_FIREBASE_APP_ID=
   ```

   Values come from your local `.env`. Without the Firebase ones the hosted app runs on this-device-only data, which is why posts and chat would not be shared.
2. **Deployments → ⋯ on the latest → Redeploy.** Vite bakes `VITE_*` values in at build time, so a redeploy is required after changing them.
3. Open the site. On the marketing home the Hospitable and Klaviyo chips should read **Live**. Open the content calendar, add a post, drop a photo: the upload box should say "saved to a22".

---

## What still needs the API on your laptop

Nothing, once Part A is done. The Railway instance is the API. You can stop running `npm run api` locally except when developing.

## Troubleshooting

| Symptom on the hosted site | Cause | Fix |
|---|---|---|
| Chips say Sample, upload box says "API is not answering" | `VITE_API_BASE` missing or wrong, or no redeploy after setting it | Check the value has `https://` and no trailing slash, then Redeploy. |
| `/api/health` works in the browser but the app still fails | Browser blocked the cross-origin call | The API answers every request with `Access-Control-Allow-Origin: *`. Make sure you are hitting the Railway domain, not `localhost`. |
| `hospitable: false` or `klaviyo: false` on `/api/health` | Variable not set on Railway | Variables tab, add it, Railway restarts on save. |
| Posts, tasks, chat not shared between people | `VITE_FIREBASE_*` missing on Vercel | Add them, Redeploy. |
| Auto-poster or digest did nothing overnight | Host asleep (Render free) or Firebase variables missing on the API host | Use Railway or a paid Render instance; add the three Firebase lines to the API host. |
| Klaviyo snapshot slow the first time | It makes ten calls, one per second, then caches 15 minutes | Normal. The second load is instant. |

## Security notes for a public URL

- Login is still four dev accounts with a shared password. Turn on **Vercel Deployment Protection** (Settings → Deployment Protection → Vercel Authentication or Password) until Firebase Auth replaces the stub.
- Firestore rules are open so the scheduler can write with the web SDK. Move the API to a service account and lock the rules before giving the URL to anyone outside the team.
- Rotate any key that has ever been pasted into a chat.
