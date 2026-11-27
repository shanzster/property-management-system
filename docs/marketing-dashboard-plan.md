# Nirvana Stays PMS: Marketing Account Dashboard Plan

| | |
|---|---|
| **Owner** | Sean (CEO) |
| **Account type** | Marketing (CEO-level, full visibility) |
| **Status** | Draft v2, 2026-11-20 |
| **Related** | Operations Dashboard (Kim, Operations Manager), to be planned from Kim's SOP |

---

## 1. What Sean asked for

Six things, in Sean's words, turned into requirements:

| # | Request | What it becomes |
|---|---|---|
| 1 | "Connect an API that pulls metrics" | A sync layer that pulls numbers from every connected tool on a schedule, stores them, and powers every chart. No manual entry. |
| 2 | "Connect Google Ads so I can see what's working and what's not" | Google Ads integration: campaigns, ad groups, ads, keywords, spend, clicks, conversions, cost per conversion, with winners and losers surfaced automatically. |
| 3 | "Connect Meta ads metrics" | Meta Marketing API integration: campaigns, ad sets, ads, spend, reach, CTR, CPC, leads and purchases, ROAS. Same winner/loser view as Google. |
| 4 | "A real content calendar where what I put there gets posted, or even just a draft" | Content calendar that publishes directly to Instagram and Facebook, and pushes drafts to TikTok. Falls back to draft mode anywhere direct publishing is not allowed. |
| 5 | "A way to track my tasks" | Built-in task manager for Sean, with the ability to assign tasks to Kim. Tasks can be created from anywhere in the dashboard (a bad review, a losing ad, a lead). |
| 6 | "See bookings booked using Hospitable" | Hospitable integration: properties, reservations, guests, channel, revenue, upcoming check-ins, with webhooks so new bookings appear in real time. |
| 7 | "A CRM that checks whether an email has been opened, like Klaviyo" | Klaviyo integration: contacts and their email history, per-person open and click status, campaign and flow performance. Used for owner leads and guest remarketing. |

The dashboard is integration-first. Everything on screen comes from a live connection, and each connection shows its status and last sync time.

---

## 2. Who uses it

| Role | Access |
|---|---|
| **Sean, CEO** | Full read and write everywhere. |
| **Kim, Operations Manager** | Reads bookings (from Hospitable) and the task list. Sees tasks assigned to her. No ad spend, no Klaviyo, no owner CRM. |

Roles are enforced in the database (row-level security) and in the UI.

---

## 3. Dashboard structure

```
Marketing
├── Overview              today's numbers across every source, attention list
├── Bookings              Hospitable: reservations, revenue, occupancy, upcoming
├── Ads                   Google Ads + Meta Ads side by side, what's working / not
├── Content Calendar      plan, schedule, publish to Instagram / Facebook / TikTok
├── CRM & Email           contacts, per-person email opens/clicks, Klaviyo campaigns
├── Tasks                 Sean's tasks, tasks assigned to Kim
└── Settings              integrations (connect / status / last sync), targets, users
```

---

## 4. Section by section

### 4.1 Overview

**KPI tiles**

| Tile | Source |
|---|---|
| Revenue MTD and next 30 days on the books | Hospitable |
| Occupancy MTD and next 30 days | Hospitable |
| Ad spend MTD (Google + Meta) | Google Ads, Meta |
| Blended ROAS (attributed booking revenue / ad spend) | Hospitable + ads |
| Cost per booking | Hospitable + ads |
| Email open rate, last 30 days | Klaviyo |

**Widgets**

- **Bookings this week** feed, newest first, from Hospitable webhooks.
- **Ads: top 3 and bottom 3** campaigns across both platforms by cost per result.
- **Attention list.** Ad campaign spending with zero conversions for 7 days, booking pace below target, Klaviyo campaign with open rate under 20 percent, overdue task, content item scheduled today with no asset attached, integration sync failed.
- **Today's content.** What is scheduled to publish today and its status.
- **My tasks due today.**

Global filters: date range and property. They persist across every section.

---

### 4.2 Bookings (Hospitable)

**What we pull**

- Properties: name, address, bedrooms, capacity, listing IDs per channel.
- Reservations: dates, nights, guests, channel (Airbnb, VRBO, Booking.com, direct), status, gross payout, host fees, net, booking date (for lead time), guest name and contact.
- Reviews, if available on the Hospitable plan.
- Calendar availability and nightly prices, for occupancy and ADR.

**Views**

- **Reservations table.** Filter by property, channel, status, date range. Export CSV.
- **By property and by channel** metrics: occupancy, ADR, RevPAR, revenue, average length of stay, lead time.
- **Pace chart.** Nights booked for the next 90 days vs. same point last year.
- **Pace calendar.** Month grid per property, colored by occupancy.
- **Upcoming check-ins and check-outs** for the next 14 days (Kim sees this too).

**Real time.** Hospitable webhooks for reservation created, changed, and cancelled update the dashboard within seconds. A nightly full sync catches anything missed.

**Attribution hook.** Direct reservations carry the booking site's UTM or promo code when available, so a booking can be tied back to a Google or Meta campaign.

---

### 4.3 Ads (Google Ads + Meta Ads)

Both platforms in one place, with the same columns, so comparing them is trivial.

**What we pull, daily, per campaign, ad set / ad group, and ad**

| Metric | Google Ads | Meta |
|---|---|---|
| Spend | cost_micros | spend |
| Impressions, clicks, CTR, CPC | yes | yes |
| Conversions and conversion value | conversions, conversions_value | actions (lead, purchase), action_values |
| Cost per conversion | derived | derived |
| ROAS | derived | purchase_roas or derived |
| Reach and frequency | n/a | yes |
| Search terms and keywords | yes | n/a |
| Audience and placement breakdown | yes | yes |
| Creative preview | ad final URL and headlines | ad creative image or video thumbnail |

**Views**

- **Performance table** with platform toggle (Google, Meta, both). Sortable by any metric. Period-over-period change on every cell.
- **What's working / what's not.** Automatic scoring: each active campaign gets a label.
  - *Scale*: cost per conversion below target and spend under budget.
  - *Keep*: at or near target.
  - *Fix*: CTR dropped more than 30 percent week over week or cost per conversion above 1.5x target.
  - *Kill*: 7 days of spend with zero conversions.
  Sean sets the target cost per conversion per platform in Settings.
- **Spend vs. budget** by platform and by campaign for the month.
- **Trend chart** for any metric, any campaign, any range.
- **Creative gallery.** Every active ad's creative with its CTR and cost per result, sorted best to worst. Fastest way to see which images and hooks win.
- **Search terms (Google only).** Terms that triggered ads, with spend and conversions, to find negatives.

**Actions in v1.** Read-only. Pausing or changing budgets from the dashboard is Phase 3 once the read side is trusted. Every row has a "create task" button so a decision becomes a tracked to-do.

---

### 4.4 Content Calendar

**Calendar.** Month and week views. Each item has: title, caption, platform(s), media (image or video), property featured, scheduled date and time, status, first comment (for Instagram hashtags), link.

**Status flow:** Idea → Draft → Scheduled → Publishing → Published, or → Failed with the error shown.

**Publishing behaviour per platform**

| Platform | What happens at the scheduled time | Notes |
|---|---|---|
| Instagram (business or creator account) | Publishes directly: single image, carousel, Reel | Media must be hosted at a public URL at publish time; we upload to our own storage first |
| Facebook Page | Publishes directly: photo, video, link post | Same app and token as Instagram |
| TikTok | Uploads to the account's inbox as a **draft**; Sean finishes posting in the TikTok app | TikTok's direct-post mode needs an app audit; draft mode works without it, which matches "even just a draft" |
| Anything else (Pinterest, YouTube, LinkedIn) | Marked "manual" with a reminder task | Add later if used |

**Also**

- **Asset library.** Uploaded photos and videos tagged by property and room, reusable across posts.
- **Post performance.** After publishing, pull likes, comments, saves, reach, and video views for each post, so the calendar doubles as a performance log.
- **Account stats.** Followers and engagement rate per connected account, daily snapshot.

---

### 4.5 CRM & Email (Klaviyo)

Two groups of people live here: **owner leads** (property owners Sean wants to sign) and **guests** (past and prospective, for remarketing). Both are Klaviyo profiles.

**Contacts table.** Name, email, phone, type (owner lead or guest), source, lists and segments, last email sent, last opened, last clicked, lifetime emails opened, unsubscribed flag.

**Contact detail.** Timeline of every Klaviyo event for that person: Received Email, Opened Email, Clicked Email, Bounced, Unsubscribed, plus Nirvana Stays events we push in (Booked, Checked Out, Lead Created, Proposal Sent). This answers "did they open my email?" in one glance.

**Owner lead pipeline.** Kanban: Lead → Contacted → Meeting → Proposal Sent → Negotiating → Signed → Lost. Each card shows last email status (opened or not) pulled from Klaviyo. Moving a card can trigger a Klaviyo flow (for example, Proposal Sent starts a follow-up sequence).

**Campaign and flow performance.** Every Klaviyo campaign and flow: recipients, open rate, click rate, unsubscribes, revenue if attributed. Trend over time.

**Actions.** Add contact (creates Klaviyo profile), add to list, move pipeline stage, create task from a contact, open the person in Klaviyo.

**Two-way sync.** Hospitable guests are pushed into Klaviyo as profiles with booking properties (property stayed, dates, channel), so Sean can build remarketing segments like "stayed in a cabin, not booked in 12 months".

---

### 4.6 Tasks

Simple and fast. Built in-app, not a third-party tool.

**Task fields.** Title, notes, assignee (Sean or Kim), due date, priority, status (To do, Doing, Done), linked object (a reservation, an ad campaign, a content item, a contact, a review).

**Views.** My tasks, assigned to Kim, all tasks, by due date, by linked object type. Overdue tasks turn red and appear on the Overview.

**Create from anywhere.** Every table row and card in the dashboard has a "create task" action that pre-fills the link, so "this ad is dying, fix it" is one click.

**Later.** Optional push to Notion or Todoist if Sean prefers to see tasks there too.

---

### 4.7 Settings

- **Integrations.** One card per connection: Hospitable, Google Ads, Meta Ads (and Instagram/Facebook publishing), TikTok, Klaviyo. Each shows connected or not, which account, last successful sync, last error, and a Reconnect button.
- **Targets.** Monthly revenue and occupancy per property. Target cost per conversion per ad platform. Minimum acceptable email open rate.
- **Users.** Sean, Kim, roles.
- **Attribution rules.** How direct bookings are matched to campaigns (UTM, promo code, time window).

---

## 5. Integration details

Each integration below lists what it provides, how it authenticates, what Sean has to set up, and known limits. Endpoint names reflect the APIs as of this writing and will be confirmed during build.

### 5.1 Hospitable

| | |
|---|---|
| API | Hospitable Public API v2, `https://public.api.hospitable.com/v2` |
| Auth | Personal Access Token created in the Hospitable dashboard (Apps → API access), sent as a Bearer token. Hospitable also offers OAuth for vendor apps; not needed for a single account. |
| Data | `/properties`, `/reservations` (filter by property, dates, include guest and financials), `/reviews`, calendar and pricing per property |
| Webhooks | Reservation created, updated, cancelled; message received. Point them at our backend endpoint. |
| Setup for Sean | Generate a Personal Access Token in Hospitable. Paste into Settings. Done. |
| Limits | Rate limits apply; nightly full sync plus webhooks keeps calls low. Financial fields depend on the Hospitable plan. |

Easiest integration. Build it first.

### 5.2 Klaviyo

| | |
|---|---|
| API | Klaviyo REST API, `https://a.klaviyo.com/api/`, with a required `revision` header (date-based versioning) |
| Auth | Private API key with read scopes for profiles, events, metrics, campaigns, flows, lists, segments; write scope for profiles and events |
| Data | Profiles and their properties; Events filtered by metric (Opened Email, Clicked Email, Received Email, Bounced, Unsubscribed) and by profile; Campaigns and campaign reports; Flows and flow reports; Lists and Segments |
| Writes | Create or update profiles (owner leads, Hospitable guests), create custom events (Booked, Lead Stage Changed), subscribe profiles to lists |
| Webhooks | Klaviyo does not push events; we poll events incrementally every 15 minutes using the event timestamp cursor |
| Setup for Sean | Create a Private API key in Klaviyo (Settings → API keys). Paste into Settings. |
| Limits | Rate limits per endpoint; per-profile event queries are the main cost, so we cache the last-opened and last-clicked status on our side. Email opens are undercounted where Apple Mail Privacy Protection is on; clicks are reliable. |

### 5.3 Meta Ads, Instagram, Facebook

One Meta app covers ads reading and content publishing.

| | |
|---|---|
| API | Meta Graph API and Marketing API (current version at build time) |
| Auth | A Meta app created in Meta for Developers, owned by the Nirvana Stays Business Manager. Sean logs in through Facebook Login once; we store a long-lived user token and derive Page and Instagram tokens. System User tokens from Business Manager are the alternative for no-expiry server access. |
| Permissions | `ads_read`, `ads_management` (read is enough for v1), `business_management`, `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights` |
| Ads data | `act_{ad_account_id}/insights` with level campaign, adset, ad; fields spend, impressions, reach, clicks, ctr, cpc, actions, action_values, purchase_roas; daily time increments; breakdowns by age, gender, placement |
| Publishing | Instagram: create media container (`/{ig-user-id}/media`), then publish (`/{ig-user-id}/media_publish`). Carousels create child containers first. Reels use `media_type=REELS`. Facebook: `/{page-id}/photos`, `/{page-id}/videos`, `/{page-id}/feed`. |
| Post insights | `/{ig-media-id}/insights`, `/{post-id}/insights` |
| Setup for Sean | Create the Meta app, add Marketing API and Instagram Graph API products, make sure the Instagram account is a Business or Creator account linked to the Facebook Page, ad account is in the same Business Manager. Connect once from Settings. |
| App review | Not required while the app is in Development mode and only Sean (an app admin) uses it. If a second person needs to connect their own Meta account, Advanced Access through App Review becomes necessary. |
| Limits | Instagram publishing cap is 25 posts per 24 hours per account. Media must be reachable at a public URL, so we upload to our storage and hand Meta the URL. Ads insights have per-account rate limits; daily sync is well within them. |

### 5.4 Google Ads

| | |
|---|---|
| API | Google Ads API (current version at build time), queried with GAQL |
| Auth | Google Cloud project with OAuth 2.0 client; Sean signs in once; refresh token stored server-side. Plus a Developer Token from the Google Ads Manager (MCC) account's API Center. |
| Developer token access | Test access is immediate but only works on test accounts. **Basic Access** is required for real data and is granted by application; usually a few days. Apply early. |
| Data | `campaign`, `ad_group`, `ad_group_ad`, `keyword_view`, `search_term_view` resources with metrics `cost_micros`, `impressions`, `clicks`, `ctr`, `average_cpc`, `conversions`, `conversions_value`, `cost_per_conversion`, segmented by date |
| Writes | None in v1. Phase 3: pause campaign, adjust budget, add negative keyword. |
| Setup for Sean | Create (or confirm) a Google Ads Manager account that has the Nirvana Stays ad account linked. Apply for a Developer Token with Basic Access. Create a Google Cloud project and OAuth client (we can do this together). Connect once from Settings. |
| Limits | Daily operation quota is generous for one account. Conversion data lags up to 3 days as Google attributes late conversions; the dashboard re-pulls the last 7 days every night to pick up changes. |

### 5.5 TikTok

| | |
|---|---|
| API | TikTok for Developers, Content Posting API |
| Auth | TikTok app with Login Kit; Sean authorizes once; scopes `video.upload` (draft to inbox) and `video.publish` (direct post) |
| Behaviour | **Draft (inbox) mode** uploads the video to the account where Sean finishes the post in the TikTok app. Works for unaudited apps and matches Sean's "even just a draft". **Direct post** requires passing TikTok's app audit; apply later if drafts become annoying. |
| Data | Video list and basic stats (views, likes, comments, shares) via Display API |
| Setup for Sean | Register a TikTok developer app, add Login Kit and Content Posting API. Connect once from Settings. |

### 5.6 Direct website analytics (recommended addition)

Not in Sean's list but needed to make "what's working" honest for direct bookings. Google Analytics 4 Data API gives sessions and conversions by UTM source, medium, and campaign. Setup is a Google Cloud service account added to the GA4 property. Low effort, high value. Marked optional for Phase 2.

---

## 6. Architecture

```
┌───────────────┐      ┌─────────────────────┐      ┌───────────────────────┐
│  React app    │ ───► │  API server (Node)  │ ───► │  Postgres (Supabase)  │
│  Vite, Router │ ◄─── │  Fastify or Express │ ◄─── │  auth + RLS + storage │
└───────────────┘      └─────────┬───────────┘      └───────────────────────┘
                                 │
                 ┌───────────────┼────────────────┬──────────────┐
                 ▼               ▼                ▼              ▼
          Hospitable       Google Ads        Meta Graph       Klaviyo
          (REST+webhooks)  (GAQL, OAuth)     (Ads+IG+FB)      (REST)
                                                  │
                                                  ▼
                                               TikTok
```

**Why a Node API server rather than front-end-only.** Every one of these APIs needs secrets (developer tokens, private keys, refresh tokens) that cannot live in a browser. Webhooks from Hospitable need a server to receive them. Scheduled syncs need something running when nobody has the dashboard open. Google's official Ads client library is Node-friendly; Deno edge functions are awkward for it.

**Why Supabase for the database.** Postgres, built-in auth with roles, row-level security so Kim's queries physically cannot return ad spend, file storage for content media at public URLs (required by Meta publishing), and a hosted dashboard. Could be swapped for plain Postgres plus Auth0 later without changing the React code.

**Sync schedule**

| Source | Cadence |
|---|---|
| Hospitable | Webhooks instantly, full sync nightly |
| Google Ads | Daily at 06:00, re-pulling last 7 days |
| Meta Ads | Daily at 06:00, re-pulling last 7 days |
| Klaviyo events | Every 15 minutes, incremental |
| Klaviyo campaign and flow stats | Hourly |
| Instagram and Facebook post insights | Every 6 hours for posts under 30 days old |
| Content publishing | Scheduler checks every minute for items due |

**Integration token storage.** Encrypted at rest in the database, never returned to the browser. Settings shows connection status only.

**Front-end libraries to add.** TanStack Query (server state and caching), TanStack Table (sortable tables with export), Recharts (charts), dnd-kit (Kanban and calendar drag), react-big-calendar or a custom grid for the content calendar, date-fns, react-hook-form with zod for forms.

---

## 7. Data model

| Table | Key columns | Filled by |
|---|---|---|
| `users` | id, name, email, role | Supabase Auth |
| `integrations` | provider, status, account_id, encrypted_tokens, last_sync_at, last_error | Settings |
| `properties` | hospitable_id, name, address, bedrooms, capacity | Hospitable |
| `reservations` | hospitable_id, property_id, channel, check_in, check_out, nights, status, gross, fees, net, booked_at, guest_id, utm_source, utm_campaign, promo_code | Hospitable |
| `guests` | hospitable_id, name, email, phone, klaviyo_profile_id | Hospitable → Klaviyo |
| `ad_accounts` | platform, external_id, name, currency | Google, Meta |
| `ad_campaigns` | ad_account_id, external_id, name, status, objective, daily_budget | Google, Meta |
| `ad_groups` | campaign_id, external_id, name, status | Google, Meta |
| `ads` | ad_group_id, external_id, name, status, creative_url, headline, final_url | Google, Meta |
| `ad_daily_stats` | level (campaign/group/ad), entity_id, date, spend, impressions, reach, clicks, conversions, conversion_value | Google, Meta |
| `search_terms` | campaign_id, date, term, spend, clicks, conversions | Google |
| `content_items` | title, caption, first_comment, platforms[], media_asset_ids[], property_id, scheduled_at, status, published_ids (json), error | Sean |
| `media_assets` | storage_path, public_url, type, property_id, room, tags[] | Sean |
| `social_accounts` | platform, external_id, handle, followers, engagement_rate, last_synced | Meta, TikTok |
| `post_insights` | content_item_id, platform, date, likes, comments, saves, shares, reach, views | Meta, TikTok |
| `contacts` | klaviyo_profile_id, type (owner_lead/guest), name, email, phone, source, last_sent_at, last_opened_at, last_clicked_at, unsubscribed | Klaviyo, Sean |
| `contact_events` | contact_id, klaviyo_event_id, metric, occurred_at, campaign_id, payload | Klaviyo |
| `owner_leads` | contact_id, stage, property_details, est_monthly_revenue, next_action_at, notes | Sean |
| `email_campaigns` | klaviyo_id, name, sent_at, recipients, opens, clicks, unsubscribes, revenue | Klaviyo |
| `tasks` | title, notes, assignee_id, due_at, priority, status, linked_type, linked_id, created_by | Sean, Kim |
| `targets` | property_id or platform, month, revenue_target, occupancy_target, target_cpa, min_open_rate | Sean |
| `sync_runs` | provider, started_at, finished_at, status, rows, error | Server |

---

## 8. Build order

Ordered by value delivered per hour of work, and by how fast each connection can realistically be unlocked. Hospitable and Klaviyo need only a key. Meta needs an app but no review. Google Ads needs a Developer Token approval that takes days, so the application goes in on day one.

### Phase 1: Foundation (week 1)

1. Supabase project, schema from section 7, row-level security for Sean and Kim.
2. Node API server with auth middleware, integration token vault, sync job runner, webhook receiver.
3. React app shell: login, sidebar, global filters, Settings → Integrations page with connect buttons.
4. **Tasks** section, complete. No external dependency, useful on day one.
5. **Apply for Google Ads Developer Token Basic Access** and create the Meta and TikTok developer apps, so approvals run in the background.

### Phase 2: Bookings and CRM (week 2)

6. **Hospitable** sync and webhooks. Bookings section with reservations table, by-property and by-channel metrics, pace chart, upcoming check-ins.
7. **Klaviyo** sync. Contacts table, contact timeline with open and click status, campaign performance. Push Hospitable guests into Klaviyo.
8. **Owner lead** Kanban on top of contacts.
9. Overview page with the booking and email tiles live.

### Phase 3: Ads (week 3)

10. **Meta Ads** connection and daily sync. Ads section with performance table, trend chart, creative gallery.
11. **Google Ads** connection and daily sync once Basic Access is granted. Same views, plus search terms.
12. What's working / what's not scoring, with targets from Settings.
13. Overview ad tiles and top/bottom campaigns widget.
14. Attribution: match direct reservations to campaigns by UTM and promo code.

### Phase 4: Content publishing (week 4)

15. Media asset library on Supabase Storage.
16. Content calendar UI with drag to reschedule.
17. Instagram and Facebook direct publishing through the Meta app, with the scheduler.
18. TikTok draft upload.
19. Post insights sync and account stats.

### Phase 5: Polish and automation

20. GA4 for direct website attribution.
21. Weekly Monday email digest of the Overview to Sean.
22. Write actions on ads: pause, budget change, negative keyword.
23. TikTok direct post after app audit, if wanted.
24. Kim's Operations dashboard, from her SOP, sharing the same bookings and tasks data.

---

## 9. What Sean needs to do before build

Each item unblocks a phase. None takes more than 20 minutes except the Google Ads application, which is a form plus a wait.

- [ ] **Hospitable:** confirm the account has API access on its plan, and create a Personal Access Token.
- [ ] **Klaviyo:** create a Private API key with read access to profiles, events, metrics, campaigns, flows, lists, segments, and write access to profiles and events.
- [ ] **Meta:** confirm the ad account, Facebook Page, and Instagram Business account all sit in one Business Manager that Sean admins. Create a Meta app in Meta for Developers (we can do this together on a call).
- [ ] **Google Ads:** confirm there is a Manager (MCC) account linked to the ad account. Apply for Developer Token Basic Access from the Manager account's API Center. Start this first; it is the long pole.
- [ ] **TikTok:** confirm the TikTok account is a Business account. Register a TikTok developer app.
- [ ] **Domains and hosting:** decide where the API server runs (Railway, Render, Fly.io, or a VPS) and where the React app is hosted (Vercel or Netlify). The webhook URL for Hospitable needs a stable address.

---

## 10. Open questions

1. Does the Hospitable plan include the Public API and financial fields on reservations? If not, which plan upgrade is needed.
2. Are Google Ads and Meta Ads both running today, or is one of them planned? Changes Phase 3 ordering.
3. Which TikTok and Instagram accounts: one brand account, or one per property or region?
4. For the owner lead CRM, is Klaviyo the sending tool for those emails too, or does Sean send them from Gmail? If Gmail, open tracking would need a different approach (Gmail API plus tracking pixels, or moving outreach into Klaviyo).
5. Should guest remarketing in Klaviyo be in scope now, or only the owner lead side?
6. Any preference between Railway, Render, or Fly.io for hosting the API server?
