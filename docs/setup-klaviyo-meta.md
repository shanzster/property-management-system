# Setup: Klaviyo key and Meta token

Follow top to bottom. Part A takes about 5 minutes. Part B takes about 30 minutes the first time.
When you are done, `.env` has four new values and both tiles on the Marketing home go live.

Rule for every key below: **paste it only into `.env`.** Never into chat, Slack, a screenshot or a Google Doc. `.env` is git-ignored.

---

## Part A: Klaviyo private key (5 minutes)

### A1. Create the key

1. Sign in at https://www.klaviyo.com as the Nirvana Stays account.
2. Bottom-left, click the account name, then **Settings**.
3. Left menu, click **API keys** (it is under the "Account" group).
4. Click **Create Private API Key**.
5. Name it `Nirvana PMS`.
6. Under access level choose **Custom key**, then set these scopes to **Read-only access**:
   - Accounts
   - Campaigns
   - Events
   - Flows
   - Lists
   - Metrics
   - Profiles
   - Segments
   - Subscriptions
   Leave everything else at **No access**.
7. Click **Create**.
8. Copy the key. It starts with `pk_` and is shown **once**. If you lose it, delete it and create a new one.

### A2. Paste it

Open `.env` and add this line under the Hospitable block:

```
KLAVIYO_API_KEY=pk_your_key_here
```

### A3. Check it works

In Git Bash (not PowerShell, where `curl` means something else):

```bash
curl -s https://a.klaviyo.com/api/lists \
  -H "Authorization: Klaviyo-API-Key $(grep ^KLAVIYO_API_KEY= .env | cut -d= -f2)" \
  -H "revision: 2025-07-15" | head -c 400
```

You should see JSON starting with `{"data":[{"type":"list"`. If you see `"status":401`, the key is wrong. If you see `"status":403`, a scope is missing; go back to A1 step 6.

Part A done. Tell me and I will build the Klaviyo route.

---

## Part B: Meta token (Instagram + Facebook)

One token covers auto-posting, the social inbox and, later, ads metrics. We use a **System User** token because it never expires. A token made in Graph API Explorer dies after 60 days and you would redo this every two months.

### B0. Prerequisites (check before you start)

Tick each one. If any is false, fix it first; the later steps fail silently otherwise.

- [ ] There is a **Meta Business Portfolio** (old name: Business Manager) for Nirvana Stays at https://business.facebook.com. If not, create one there: **Create a business portfolio**.
- [ ] The **Nirvana Stays Facebook Page** is owned by that portfolio. Check: business.facebook.com > **Settings** (gear) > **Accounts** > **Pages**. If the Page is missing, click **Add** > **Add a Page** and claim it.
- [ ] The **Instagram account is a Business or Creator account**. Check in the Instagram app: Settings > Account type and tools. If it says Personal, switch it to Business.
- [ ] The Instagram account is **linked to that Facebook Page**. Check: on the Page, Settings > Linked accounts > Instagram. Connect it if it is not.
- [ ] The Instagram account is in the portfolio: business.facebook.com > Settings > **Accounts** > **Instagram accounts**. Add it if missing.
- [ ] You are an **Admin** of the portfolio. Settings > **Users** > **People**, your name, "Full control".

### B1. The developer app

If you already made the app for Threads, reuse it. Otherwise:

1. Go to https://developers.facebook.com/apps and click **Create App**.
2. Use case: choose **Other**, then app type **Business**.
3. Name: `Nirvana PMS`. Business portfolio: pick **Nirvana Stays**. Create.
4. In the app dashboard, left menu **Add product** (or "Use cases"). Add:
   - **Instagram** (the one described as Instagram Graph API / "Instagram API with Facebook Login").
   - **Facebook Login for Business**.
   - **Marketing API** (for the Ads page later; harmless now).
   - **Threads API** if you have not already.
5. Leave the app in **Development mode**. It only ever touches your own Page and Instagram, which is allowed without App Review.
6. Note the **App ID** from the top of the dashboard. You will pick this app in B3.

### B2. Create the System User

1. Go to https://business.facebook.com > **Settings** (gear, bottom-left) > **Users** > **System users**.
2. Click **Add**. Name: `nirvana-pms`. Role: **Admin**. Click **Create system user**.
3. With `nirvana-pms` selected, click **Assign assets** (or "Add assets"). Assign all four, each with **Full control**:
   - **Pages** > Nirvana Stays Page.
   - **Instagram accounts** > the Nirvana Stays Instagram.
   - **Apps** > Nirvana PMS.
   - **Ad accounts** > the Nirvana Stays ad account (for the Ads page later).
   Click **Save changes** after each.

### B3. Generate the token

1. Still on the `nirvana-pms` system user, click **Generate new token**.
2. **App:** Nirvana PMS.
3. **Token expiration:** **Never**. (The token pasted on 2026-12-02 was made with the 60-day option: `debug_token` shows it expiring **2027-01-31**. Regenerate it with Never before then and paste the new value over `META_PAGE_ACCESS_TOKEN` locally and in Vercel.)
4. **Permissions:** tick these and nothing else.

   Pages:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_read_user_content`
   - `pages_manage_posts`
   - `pages_manage_engagement`
   - `pages_manage_metadata`

   Instagram:
   - `instagram_basic`
   - `instagram_content_publish`
   - `instagram_manage_comments`
   - `instagram_manage_insights`

   Business and ads:
   - `business_management`
   - `ads_read`

   Do **not** tick `pages_messaging` or `instagram_manage_messages` yet. Those are DMs and need App Review (B6).

5. Click **Generate token**. Copy it. It is long (200+ characters) and starts with `EAA`. Shown **once**.

### B4. Find the two IDs

Use Git Bash. First put the token in `.env` so the commands can read it:

```
META_PAGE_ACCESS_TOKEN=EAA...your token...
```

Then find the Page ID:

```bash
TOKEN=$(grep ^META_PAGE_ACCESS_TOKEN= .env | cut -d= -f2)
curl -s "https://graph.facebook.com/v21.0/me/accounts?fields=id,name&access_token=$TOKEN"
```

You get `{"data":[{"id":"1234567890","name":"Nirvana Stays"}]}`. That `id` is `FB_PAGE_ID`.

Now the Instagram ID, replacing `PAGE_ID` with the number you just got:

```bash
curl -s "https://graph.facebook.com/v21.0/PAGE_ID?fields=instagram_business_account&access_token=$TOKEN"
```

You get `{"instagram_business_account":{"id":"17841400000000"},"id":"..."}`. That inner `id` is `IG_USER_ID`.

If `instagram_business_account` is missing from the reply, the Instagram account is not linked to the Page or is not a Business account. Go back to B0.

### B5. Paste and verify

`.env` should now have:

```
IG_USER_ID=17841400000000
FB_PAGE_ID=1234567890
META_PAGE_ACCESS_TOKEN=EAA...
```

Verify the token has the right scopes and no expiry:

```bash
curl -s "https://graph.facebook.com/v21.0/debug_token?input_token=$TOKEN&access_token=$TOKEN" | head -c 600
```

Look for `"expires_at":0` (never expires) and your scopes listed under `"scopes"`.

Then restart the API and confirm it sees everything:

```bash
npm run api
```

The startup line should read `[publish] auto-posting on: instagram, facebook` (plus `threads` if that is set). Open http://localhost:3000/pms/social and the Instagram and Facebook chips in the Pipeline panel turn green.

Part B done. Tell me and I will build the inbox route.

### B6. Optional, start now, lands in a month: DMs

Instagram and Facebook direct messages need Meta App Review for `instagram_manage_messages` and `pages_messaging`.

1. App dashboard > **App Review** > **Permissions and features**.
2. Request **Advanced Access** for those two permissions.
3. Meta asks for a screencast of the feature and a text description. The feature is "the Nirvana Stays team reads and replies to guest DMs from one internal inbox". I can write the description and record the screencast once the comment inbox is live.
4. Review takes 1 to 4 weeks. When approved, regenerate the system user token (B3) with the two extra permissions ticked and paste the new value over the old one.

---

## Where each value is used

| `.env` key | Used by | Tile or page |
|---|---|---|
| `KLAVIYO_API_KEY` | `server/klaviyo.mjs` (to build) | Email (Klaviyo) tile, Email marketing page, CRM contacts, Scorecard open rate |
| `META_PAGE_ACCESS_TOKEN` | `server/publishers.mjs` (auto-posting), `server/meta.mjs` (inbox, account stats, Meta Ads; built 2026-12-02) | Auto-posting, Social inbox page, Marketing home "Needs a reply", Ads page |
| `META_AD_ACCOUNT_ID` | `server/meta.mjs` | Optional. The Ads page reads Meta campaigns once the System User can see an ad account: assign it under Business settings → System users → Assign assets → Ad accounts, or paste the `act_…` id here. As of 2026-12-02 no ad account was assigned, so the Ads page still shows sample Meta rows. |
| `FB_PAGE_ID` | same | Facebook posting and comments |
| `IG_USER_ID` | same | Instagram posting, comments, mentions, insights |

## If something breaks later

- **"Error validating access token"**: the system user was removed or an asset was unassigned. Redo B2 step 3 and B3.
- **"(#10) Application does not have permission"**: a scope is missing. Regenerate the token (B3) with the full list.
- **"(#200) The user hasn't authorized the application to perform this action"**: the Page or Instagram account is not assigned to the system user. B2 step 3.
- **Klaviyo 401**: key was deleted or rotated. A1 again.
- **Klaviyo 403**: scope missing. A1 step 6.
