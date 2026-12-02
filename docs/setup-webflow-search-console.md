# Setup: Webflow token and Google Search Console service account

Companion to `docs/setup-klaviyo-meta.md`. Follow top to bottom. Part A takes about 5 minutes, Part B about 15.
When you are done, `.env` has three new values and the Website page (`/pms/website`) can stop showing sample data.

Rule for every key below: **paste it only into `.env`.** Never into chat, Slack, a screenshot or a Google Doc. `.env` is git-ignored. On the hosted build, paste the same values into Vercel > Project > Settings > Environment Variables.

What each one unlocks on the Website page:

| Source | Panels it feeds | What it cannot give |
|---|---|---|
| Webflow | Pages table and publish state, "Inquiries from the site" (form submissions), Journal (CMS posts), last-published time | Visitor counts. Webflow's own analytics have no public API. Traffic comes from GA4 (Part C, same service account). |
| Search Console | "Google searches" panel: queries, clicks, impressions, position, 28 days | Anything that is not Google organic search |

---

## Part A: Webflow site token (5 minutes)

### A1. Create the token

1. Sign in at https://webflow.com and open the **nirvanastays.com** site in the Designer, or from the dashboard click the site's **...** menu > **Settings**.
2. Site settings, left menu: **Apps & integrations**.
3. Scroll to **API access**, click **Generate API token**.
4. Name: `Nirvana PMS`.
5. Permissions. Set these to **Read-only** and leave the rest at **No access**:
   - Sites
   - Pages
   - CMS
   - Forms
   - Site activity (optional, shows who published what)
6. Click **Generate token**. Copy it. It is shown **once**. If you lose it, delete it and make a new one.

### A2. Paste it

In `.env`, under the Klaviyo block:

```
WEBFLOW_TOKEN=your_token_here
```

### A3. Check it works and grab the site ID

Git Bash, from the project folder:

```bash
TOKEN=$(grep ^WEBFLOW_TOKEN= .env | cut -d= -f2)
curl -s https://api.webflow.com/v2/sites -H "Authorization: Bearer $TOKEN" -H "accept: application/json" | head -c 600
```

You should see `{"sites":[{"id":"...","displayName":"Nirvana Stays",...`. Copy that `id` into `.env`:

```
WEBFLOW_SITE_ID=the_id_here
```

If you see `401`, the token is wrong. If you see `403` on a later call, a permission in A1 step 5 is missing.

Quick second check that form submissions come through (this is what fills the Inquiries panel):

```bash
SITE=$(grep ^WEBFLOW_SITE_ID= .env | cut -d= -f2)
curl -s "https://api.webflow.com/v2/sites/$SITE/form_submissions?limit=3" -H "Authorization: Bearer $TOKEN" | head -c 600
```

### A4. Form webhook (so inquiries land in seconds, not on the next poll)

Only after the API is deployed on Vercel (see `docs/deploy.md`), because Webflow needs a public URL.

1. Site settings > **Apps & integrations** > **Webhooks** > **Add webhook**.
2. Trigger type: **Form submission**.
3. Webhook URL: `https://<your-vercel-domain>/api/webflow/form`.
4. Save. Submit a test inquiry on the live site once the route exists and it appears in the CRM.

Part A done. Tell me and I will build `server/webflow.mjs` (`GET /api/site/pages`, `GET /api/site/forms`, `POST /api/webflow/form`).

---

## Part B: Google Search Console (15 minutes)

We use a **service account**: a robot Google identity with its own key file. No browser login, no refresh tokens, nothing expires. The same account also reads Google Analytics (Part C).

### B1. Pick the Google Cloud project

The Firebase project the PMS already uses **is** a Google Cloud project, so reuse it instead of making another.

1. Go to https://console.cloud.google.com and sign in as the Google account that owns the Firebase project.
2. Project picker, top-left: select the PMS Firebase project (the one whose ID is in `VITE_FIREBASE_PROJECT_ID`).

### B2. Enable the API

1. Left menu **APIs & Services** > **Library**.
2. Search **Google Search Console API**, open it, click **Enable**.
3. While you are here, also enable **Google Analytics Data API** for Part C.

### B3. Create the service account

1. **IAM & Admin** > **Service Accounts** > **Create service account**.
2. Name: `nirvana-pms`. The email becomes something like `nirvana-pms@<project-id>.iam.gserviceaccount.com`. Copy that email, you need it in B4.
3. Click **Create and continue**. Grant **no roles** (Search Console permissions are set in Search Console itself, not in Cloud IAM). Click **Done**.
4. Open the new account, tab **Keys** > **Add key** > **Create new key** > **JSON** > **Create**. A `.json` file downloads. This file is the password: do not email it or put it in Drive.

### B4. Give the robot access to the Search Console property

1. Go to https://search.google.com/search-console and pick the **nirvanastays.com** property.
2. Note which kind of property it is. The picker shows either `nirvanastays.com` with a globe icon (a **Domain** property) or `https://www.nirvanastays.com/` (a **URL prefix** property). You need this for B5.
3. Left menu **Settings** > **Users and permissions** > **Add user**.
4. Email: the service account email from B3. Permission: **Restricted** (read-only is enough). Click **Add**.

### B5. Paste it

Two values go into `.env`. The JSON key has to be on a single line because Vercel environment variables are single-line. Git Bash does the flattening:

```bash
echo "GOOGLE_SERVICE_ACCOUNT_JSON=$(tr -d '\n' < ~/Downloads/<project-id>-xxxxxxxx.json)" >> .env
```

Then add the property, written exactly as Search Console names it:

```
# Domain property:
GSC_SITE_URL=sc-domain:nirvanastays.com
# or URL-prefix property:
# GSC_SITE_URL=https://www.nirvanastays.com/
```

Delete the downloaded `.json` from Downloads once it is in `.env`.

### B6. Check it

Search Console > Settings > Users and permissions should now list the service account email with **Restricted**. The API-level check comes with the route: `GET /api/site/snapshot` will report `"error": "User does not have sufficient permission"` if B4 was skipped, or `403 ... API has not been used` if B2 was.

Part B done. The route already exists: `server/google.mjs` serves `GET /api/site/snapshot` (cached for an hour; Search Console data lags about three days) and the Website page switches from sample to live on the next load. Restart `npm run dev` after editing `.env`.

---

## Part C (optional, 3 minutes): the same robot reads Google Analytics

Webflow cannot report visitors, so the Traffic, Sources and conversion panels need GA4.

1. https://analytics.google.com > **Admin** (gear, bottom-left) > under Property, **Property access management**.
2. **+** > **Add users**. Email: the service account email from B3. Role: **Viewer**. Add.
3. Admin > **Property details**, copy the **Property ID** (a number like `123456789`) into `.env`:

```
GA4_PROPERTY_ID=123456789
```

The nirvanastays.com Webflow site must have the GA4 tag installed (Webflow Site settings > Apps & integrations > Google Analytics) for there to be any data.

---

## Where each value is used

| `.env` key | Used by | Panel |
|---|---|---|
| `WEBFLOW_TOKEN`, `WEBFLOW_SITE_ID` | `server/webflow.mjs` (to build) | Pages, publish state, Inquiries from the site, Journal |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | `server/google.mjs` | Shared credential for both Google sources |
| `GSC_SITE_URL` | `server/google.mjs` | Google Search section (clicks, impressions, CTR, position, per day, devices, countries, top pages) and the Google searches table |
| `GA4_PROPERTY_ID` | `server/google.mjs` | Visitors 30d tile and its 7-day sparkline, Where visitors come from, Views 30d in the Pages table |

## If something breaks later

- **Webflow 401**: token deleted or regenerated. A1 again.
- **Webflow 403 `missing_scopes`**: the error names the scope; add it in A1 step 5 (you have to make a new token, permissions cannot be edited).
- **Webflow 429**: the plan's rate limit (60 requests a minute on most plans). The route caches, so this only appears if several laptops poll at once.
- **Search Console `User does not have sufficient permission for site`**: B4 skipped, or `GSC_SITE_URL` names the wrong property type. Check the globe icon in B4 step 2.
- **Search Console `403 ... has not been used in project`**: B2 skipped, or the key belongs to a different Cloud project.
- **`invalid_grant` from Google**: the JSON key was deleted in Cloud, or the laptop clock is off by more than five minutes.
