# API Status: what has to be fixed for the site to be fully functional

Audited 2026-11-27 against the code in `server/`, `src/services/`, `src/data/` and `.env`.

**Short version.** The code for seven integrations is written. Three work today (Firebase, Hospitable, Klaviyo read). Four are dead right now because the key in `.env` is blank. Everything else on the PMS (ads, Klaviyo, website, inbox, finance, pricing, email triage, SOP library, scorecard numbers) is still sample data with no API behind it. The public booking site is a template with six fictional villas and no booking engine.

Status key: **LIVE** works today · **KEYED** code done, `.env` blank · **SAMPLE** hard-coded data, no code · **STUB** fake implementation

---

## 1. Fix today: code is done, just paste the key

These four take minutes each. Paste the value into `.env`, restart `npm run api`, done.

| # | Integration | `.env` key(s) | What comes alive | Where to get it |
|---|---|---|---|---|
| 1 | **Anthropic (Claude)** | `ANTHROPIC_API_KEY` | Newsletter digest (`POST /api/summarize`), caption rewrite in brand voice (`POST /api/rewrite`) | console.anthropic.com > API keys. Or run `ant auth login` and leave the key blank. |
| 3 | **Cloudinary** | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Media library per home, direct browser uploads, media attached to posts (publishers need public URLs, so Instagram and Facebook posting depends on this too) | cloudinary.com console > Settings > API keys |
| 4 | **Threads** | `THREADS_APP_ID`, `THREADS_APP_SECRET`, then `npm run threads:token` fills `THREADS_USER_ID` + `THREADS_ACCESS_TOKEN` | Auto-post text, image, video, carousel to Threads from the content calendar | developers.facebook.com > create app > Threads API use case. Token is long-lived (60 days) and needs a refresh job (see section 4). |
| 5 | **Instagram + Facebook** | `IG_USER_ID`, `FB_PAGE_ID`, `META_PAGE_ACCESS_TOKEN` | Auto-post photo, carousel, Reel, Story to Instagram; text, photo, video to the Facebook Page | Same Meta app. Add Instagram Graph API + Pages products. Instagram must be a Business or Creator account linked to the Page. Generate a Page token with `instagram_content_publish`, `pages_manage_posts`, `pages_read_engagement`. Use a System User token from Business Manager so it never expires. |

Also blank but harmless: `VITE_FIREBASE_MEASUREMENT_ID` (Analytics only, optional).

**LIVE today:**
- **Firebase.** Firestore holds posts, tasks, leads, chat, presence, approvals and comments.
- **Hospitable.** `HOSPITABLE_TOKEN` is set and `GET /api/hospitable/status` reports connected with **1 property**. Only one of the two homes is in Hospitable, so Samaya still shows "No listing". Token expires one year after creation; put the date on Settings.
- **Klaviyo, read only (2026-11-27).** `KLAVIYO_API_KEY` is set. `server/klaviyo.mjs` serves `GET /api/klaviyo/snapshot`: list size, 30-day open, click, unsubscribe, bounce and spam rates, campaigns with per-send numbers, flows with 30-day numbers, lists and segments with profile counts. Cached 15 minutes. The Email marketing page and the Klaviyo tile on the marketing home read it. The key was pasted in chat once; rotate it in Klaviyo when convenient.

---

## 2. Fix next: in the UI but there is no code at all

Everything below renders fictional numbers. The pages look finished, which is the risk: a CEO reading the Ads page today sees made-up spend. Order is by value to marketing per hour of work.

| Priority | Integration | Pages that are fake because of it | What has to be built | Auth / setup | Lead time |
|---|---|---|---|---|---|
| **P1** | **Meta Marketing API** (ads read) | Ads (meta campaigns, creatives), Scorecard "cost per direct booking", Dashboard attention list | `GET /api/ads/meta`: campaigns, ad sets, ads, spend, reach, CTR, CPC, conversions. Nightly sync + 4h refresh. | Same Meta app as publishing, add Marketing API product, `ads_read` scope. Ad account in the same Business Manager. | No review needed. Days. |
| **P1** | **Meta Graph API** (insights + inbox) | Social inbox, engagement rate on Scorecard, MONTHLY_SOCIAL on Marketing home, follower counts | `GET /api/social/insights` daily snapshot (followers, reach, engagement). `GET /api/social/inbox` comments + DMs with 24h SLA timer, `POST /api/social/reply`. | Same token, add `instagram_manage_comments`, `instagram_manage_insights`, `pages_messaging`, `pages_read_user_content`. DM access needs Advanced Access review. | Comments: days. DMs: weeks (app review). |
| **P1** | **Google Ads API** | Ads (google campaigns, search terms, negative keywords), Scorecard CPB | `GET /api/ads/google`: GAQL for campaigns, ad groups, keywords, search terms, spend, conversions. Negative-keyword write in Phase 2. | Google Cloud OAuth client + refresh token + **Developer Token with Basic Access** from the Manager (MCC) account. | **Longest wait, 1 to 2 weeks for Basic Access. Apply now.** |
| ~~P1~~ | ~~Klaviyo API~~ | Done 2026-11-27 for the Email marketing page and home tile. Still to do: CRM contacts with per-person open and click status, Scorecard open rate line. | `GET /api/klaviyo/profiles` with events per profile. | Same key. | Immediate. |
| **P2** | **Google Analytics 4 Data API** | Website page (traffic, sources, top pages), direct-booking attribution on Ads | `GET /api/site/traffic`: sessions, conversions by UTM source/medium/campaign. | Google Cloud service account added to the GA4 property as Viewer. | Immediate. |
| **P2** | **Google Search Console API** | Website page (search queries, clicks, impressions) | `GET /api/site/queries`. | Same service account, added as a Search Console user. | Immediate. |
| **P2** | **Webflow API** | Website page (pages + publish state, form inquiries, blog status) | `GET /api/site/pages`, `GET /api/site/forms`. Webhook for `form_submission`. | Webflow site token (Site settings > Apps & integrations). | Immediate. |
| **P2** | **TikTok** (Content Posting + Display API) | Content calendar "draft to app" for TikTok, inbox comments, engagement | `POST /api/publish` tiktok branch using Content Posting API draft mode. Display API for views/likes/comments. | TikTok for Developers app with Login Kit + Content Posting API. Account must be Business. App audit before unaudited apps can post publicly; drafts work before audit. | Weeks (audit). |
| **P3** | **Pinterest API** | Content calendar (manual pin reminder), engagement | Read first (pins, boards, analytics). Publish only if volume justifies it. | Pinterest developer app, Business account. Trial access is immediate, standard access by application. | Days to weeks. |
| **P3** | **Gmail API** | Email triage, newsletter intake from the `11_Learning_Newsletters` label, contact form inbox | `GET /api/mail/triage`, label watch, push to `/api/summarize`. | Google Cloud OAuth as the business account, `gmail.modify` scope. | Immediate for internal use. |
| **P3** | **Google Drive API** | SOP library (currently a fake list), receipt filing | List SOP folder metadata, link out. | Same OAuth or a service account with folder access. | Immediate. |
| **P3** | **PriceLabs API** | Finance (pricing rec panel), Settings | Read listings, prices, occupancy. Write is Phase 5. | API key from PriceLabs account. Confirm endpoint scope on the plan. | Immediate if plan allows. |
| **P3** | **StayFi** | CRM "new guest emails", Klaviyo list growth | Confirm native Klaviyo sync. If so, no code, Klaviyo covers it. | Check StayFi plan. | Unknown. |
| **P4** | Slack, ClickUp, YoLink, noise sensor, Schlage, Happy Guest, Baselane | Ops pages, Settings automations tab, Finance | Ops modules, outside marketing scope. Baselane has no public API (CSV import). | See `docs/tools.md`. | Varies. |

---

## 3. Stubs that have to be replaced before anyone outside the team touches it

| Stub | File | Problem | Fix |
|---|---|---|---|
| **Login** | `src/services/auth.js` | Four hard-coded accounts, all `password123`, stored in localStorage. Anyone who opens `/pms` and reads the bundle can sign in. Firestore rules are presumably open to match. | Firebase Auth (email + password, or Google sign-in restricted to the company domain). Store `role` as a custom claim. Lock Firestore rules to `request.auth != null` and per-role writes. |
| **Settings > Integrations** | `src/data/admin.js` `INTEGRATIONS` | Shows "Connected" for 12 tools that are not connected. Misleading to CEOs. | Drive the cards from `GET /api/health` (already returns `media`, `publishers`, `hospitable`) and extend health per integration. |
| **Scheduler Firestore access** | `server/scheduler.mjs` | Uses the browser web SDK config to write Firestore from the server. Works only while rules are open. | Firebase Admin SDK with a service account once rules are locked. |
| ~~Public landing page~~ | removed 2026-11-27 | The React app shipped a template customer site (six fictional villas, fake contact form). This is an internal management system; the guest site is Webflow. | Done. `/` now redirects to `/pms`. Website inquiries come from Webflow forms (see Webflow API in section 2). |
| **Token expiry** | `.env` | Hospitable token dies after a year, Threads token after 60 days, user-generated Meta tokens after 60 days. Nothing refreshes them. | Nightly job: `GET graph.threads.net/refresh_access_token`. Use a Meta System User token (no expiry). Calendar reminder for Hospitable. Surface expiry on Settings. |

---

## 4. Platform work the integrations depend on

- **Host the API.** `npm run api` runs on Sean's laptop. The scheduler only posts while the laptop is awake, and Hospitable webhooks have nowhere to land. Railway, Render or Fly.io, as `docs/tools.md` already says. One small box.
- **Secrets off the laptop.** Move `.env` values to the host's secret store. Never commit `.env`.
- **Health endpoint per integration.** `GET /api/health` already exists. Extend it to report each key present, last sync, last error, token expiry.
- **Hospitable webhooks.** Once hosted, register `reservation.created|updated|cancelled` so bookings show in seconds instead of the two-minute cache.

---

## 5. Order of work

1. **Today.** Paste the four keys in section 1. Restart `npm run api`. Everything with code behind it lights up. Add Samaya to Hospitable so both homes go live.
2. **This week.** Apply for Google Ads Developer Token Basic Access (the long pole). Create the Klaviyo private key. Add Marketing API + Insights scopes to the Meta app. Host the API.
3. **Week 2.** Build `/api/ads/meta`. Replace `admin.js` INTEGRATIONS with live health. Firebase Auth.
4. **Week 3.** `/api/ads/google` when Basic Access arrives. Social inbox + insights. GA4 + Search Console + Webflow for the Website page.
5. **Week 4.** TikTok draft upload. Token refresh job. Webflow form inquiries into the CRM.
