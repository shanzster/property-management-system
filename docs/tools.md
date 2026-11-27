# Tools and Platforms: What We Connect To

| | |
|---|---|
| **Purpose** | Every external tool the business uses or plans to use, what the PMS pulls from or pushes to it, how it authenticates, who sets it up, and what is still unconfirmed. |
| **Source** | REFERENCE - ALL - Tools & Platforms, plus every tool named in the SOPs and in Sean's marketing requirements |
| **Related** | [modules.md](modules.md) for which module uses each tool · [marketing-dashboard-plan.md](marketing-dashboard-plan.md) section 5 for the ad and email APIs in depth |

**Legend.** Connection: **API** (we call it), **Webhook** (it calls us), **Bot** (we run an app inside it), **Export** (CSV or manual), **Link** (we store a URL only), **None** (reference only).
"Confirm" marks a capability we have not verified against the vendor's current documentation.

---

## 1. Core operations

### Hospitable
- **What it is:** Channel manager and unified inbox for Airbnb and Vrbo, plus direct booking. The source of truth for properties, reservations, guests, messages, and automated guest messaging. Also drives AI-generated reviews and replies.
- **Used by:** Kim daily. Every ops module.
- **Pull:** properties, reservations (dates, nights, guests, channel, status, payout, fees, booked at, UTM where present), guests, calendar and availability, nightly prices, message threads and timestamps (for response-time measurement), reviews.
- **Push:** guest messages (screening questions, pre-arrival, code, checkout reminder), calendar blocks for cleaning days.
- **Connection:** API plus Webhooks (reservation created, changed, cancelled). Nightly full sync as a safety net.
- **Auth:** Personal Access Token from the Hospitable dashboard, Bearer header. Confirm the plan includes Public API access and financial fields.
- **Setup for Sean:** Create the token. Decide whether Hospitable manages the Schlage codes (see Smart locks).
- **Phase:** 2.

### PriceLabs
- **What it is:** Dynamic pricing. A third-party revenue manager leads strategy; the Owner makes final pricing decisions; Kim monitors and, after approval, edits.
- **Used by:** Kim (read, then edit once trained), CEO, revenue team.
- **Pull:** per-listing current min and max, stay rules, recommended rate vs actual, occupancy and rate report, comp set where exposed.
- **Push:** none at first. Approved changes are applied by Kim in PriceLabs and confirmed in the PMS. Writing settings through the API is a Phase 5 option.
- **Connection:** API. Confirm which endpoints the customer API exposes (listings, prices, occupancy) and whether the comp set is available.
- **Auth:** API key from the PriceLabs account.
- **Phase:** 3.

### Airbnb and Vrbo host dashboards
- **What they are:** The channels. Reviews, stats, resolution center, Superhost and Premier Host metrics.
- **Used by:** Kim weekly (ranking screenshot, status metrics), CEO (disputes, resolution center).
- **Pull:** through Hospitable for reservations, reviews, messages. No direct Airbnb or Vrbo API for individual hosts.
- **Connection:** Link. Kim screenshots ranking and status metrics into the PMS weekly until a listing-rank tool is connected.
- **Phase:** 2 (links), rank tracking later via Rankbreeze if adopted.

### Happy Guest
- **What it is:** Guest verification portal (ID, age, rental agreement signing, online check-in) and damage protection (up to $5,000 per stay, claims with per-reservation deadlines).
- **Used by:** Kim for every direct booking and every claim.
- **Pull:** verification status per reservation (ID verified, agreement signed, portal complete), claim deadlines and status.
- **Push:** none planned.
- **Connection:** Confirm whether Happy Guest exposes an API or webhooks to Hospitable-connected accounts. Until confirmed, Kim records the four checks by hand and the PMS enforces the gate.
- **Phase:** 2 manual, API when confirmed.

### Smart locks (Schlage at A22), Ring cameras
- **What they are:** Guest and staff access, departure and cleaner-arrival confirmation.
- **Used by:** Kim, cleaners, inspector.
- **Pull:** lock history (who entered when), battery level, code status. Ring motion or doorbell events for departure confirmation.
- **Push:** create, update, expire guest codes per reservation; staff codes.
- **Connection:** Schlage has no open public API for individual accounts. Options: Hospitable's smart lock integration if the account already uses it, or a bridge such as Seam. Ring has no official public API; treat as Link (Kim checks the Ring app) unless a bridge is adopted. Open question 4 in the overview.
- **Phase:** 2 register only, 3 automation once the path is chosen.

### YoLink water leak sensors
- **What it is:** Leak detection at A22 with a documented factory-reset SOP.
- **Pull:** leak alerts, sensor online or offline, battery.
- **Connection:** API (YoLink offers a cloud API; confirm account tier).
- **Result:** alert opens a maintenance ticket and pings Kim.
- **Phase:** 3.

### Noise and occupancy sensor (A22)
- **What it is:** Measures sound levels and occupancy, no audio or video. Alerts drive the approved noise message and escalation.
- **Pull:** alerts with timestamp and level.
- **Connection:** API or webhook depending on vendor. Minut and NoiseAware both offer them. Open question 3: which product is installed.
- **Phase:** 3.

---

## 2. Team and documents

### Slack
- **What it is:** Team communication, cleaning crew coordination, per-property channels (proposed `#a22-turnovers`, `#samaya-turnovers`), maintenance channel, escalation channel. Where Viktor lives today.
- **Pull:** cleaner turnover reports (LOW, OUT, LINENS, DAMAGE), cleaner photos and videos, inspector messages.
- **Push:** Monday cleaning calendar, schedule change updates, urgent pings to Sean, 5 PM MST open-items reminder, EOD digest, 48-hour OUT alerts, missing-report alerts, new ASAP approval notices.
- **Connection:** Bot (Slack app with channel read and post scopes, events API).
- **Setup for Sean:** install the PMS Slack app, pick the channels.
- **Phase:** 2.

### ClickUp
- **What it is:** Today's home for SOP links, checklists, vendor list, maintenance log, turnover inspection reports, product inventory and restock list, lost and found board, pricing change log, property launch tracker.
- **Pull:** one-time imports: inventory items with their fields, vendor directory, open maintenance items, lost and found entries, inspection report history.
- **Push:** none long term. ClickUp is retired board by board as PMS modules land. During transition, optional two-way status sync for inventory and maintenance.
- **Connection:** API (ClickUp API v2, personal token or OAuth).
- **Phase:** 3 imports.

### Google Drive
- **What it is:** Long-term document storage: `03 SOPs & Policies`, Business Brain folder, Receipts tree (`Receipts > Property > Year > Type > Vendor`), Monthly Reports folder, brand guidelines, Insider's Guide, system docs.
- **Pull:** document metadata for the SOP Library (title, link, modified date). Receipt folder listing for matching.
- **Push:** receipts named `YYYY-MM-DD_Property_Vendor_ExpenseType_Amount.pdf` into the right folder; monthly performance report; signed rental agreements if not stored in the eSignature tool.
- **Connection:** API (Drive API, service account or OAuth as Sean).
- **Phase:** 1 links, 3 receipts, 4 reports.

### Gmail (business inbox)
- **What it is:** The business email with the labelling system from the Email Management SOP: five action labels, filing folders 00 to 12, property tags, tripwires, newsletter filters, nothing deleted.
- **Pull:** message metadata and labels, so the PMS can show the unlabelled queue, open `_4_Kim`, stale `_5_Waiting`, bills to pay, and run the filed-without-action audit.
- **Push:** apply and remove labels (within each role's rights), archive. Never delete.
- **Connection:** API (Gmail API with modify scope, OAuth as the business account).
- **Later:** Claude pre-sort of newsletters, paid receipts, notifications, meeting notes, reports. Never Baselane.
- **Phase:** 3 labels, 5 automation.

### WhatsApp
- **What it is:** The direct line to the Owner for escalations and phone calls.
- **Connection:** None. Phone-first escalations stay on the phone. The PMS records the incident afterward.

### Otter
- **What it is:** Meeting notes, filed under `09_Meetings_Reports/Meeting_Notes`.
- **Connection:** None for now. Notes land in Gmail and Drive, which the PMS already reads.

### eSignature (DocuSign, dotloop, BoldSign, Google eSignature)
- **What they are:** Rental agreements and business contracts. All eSignature requests are a tripwire to the Owner.
- **Connection:** Link in Phase 2. If one tool becomes standard for rental agreements, its API can report "signed" to the verification gate.

---

## 3. Money

### Baselane
- **What it is:** Bookkeeping, invoicing, the virtual debit card Kim uses under $200, payouts. Owner-only: Kim never files or archives Baselane email.
- **Pull (CEO only):** payouts received, transactions for receipt matching, card spend.
- **Connection:** No public API known. Options: CSV export imported by the CEO, or Baselane stays external and the PMS tracks receipts and matching status only. Open question 8.
- **Phase:** 3, scope depends on the answer.

### Amazon Business
- **What it is:** Supply purchasing. Card ending 3266 for Maine, 4473 for general business, one card per future property (Sedona, Asheville).
- **Pull:** order confirmations arrive by email; the receipt filer picks them up from Gmail.
- **Connection:** Export. The order form in the PMS shows the right card and expects the receipt upload.
- **Phase:** 3.

---

## 4. Marketing and guest data

### Klaviyo
- **What it is:** Email marketing. Two core flows: new inquiries funnel and past guest funnel. Owner lead CRM lives here too. Monthly flow review, list hygiene, quarterly campaign proposals.
- **Pull:** profiles, lists and segments, events (Received, Opened, Clicked, Bounced, Unsubscribed), campaign and flow metrics.
- **Push:** Hospitable guests as profiles with booking properties, manual adds for direct guests, custom events (Booked, Checked Out, Lead Created, Proposal Sent), list membership, suppression for bounces.
- **Connection:** API (Private API key, read scopes for profiles, events, metrics, campaigns, flows, lists, segments; write for profiles and events).
- **Phase:** 4.

### StayFi
- **What it is:** Guest Wi-Fi captive portal that collects guest emails, plus its own email campaigns. "New guest emails captured" is a monthly report line.
- **Pull:** captured contacts per property per month.
- **Push:** optionally sync captures into Klaviyo.
- **Connection:** API. Confirm StayFi's API or native Klaviyo integration on the current plan.
- **Phase:** 4.

### Meta: Facebook Pages, Instagram, Meta Ads
- **What it is:** Organic publishing to Facebook and Instagram, comments and DMs, post and account insights, paid campaigns.
- **Pull:** campaigns, ad sets, ads, daily spend and results; post insights; account stats; comments and messages.
- **Push:** publish photo, carousel, Reel, video, link posts; reply to comments and messages; later pause or budget changes on ads.
- **Connection:** API (Graph API and Marketing API).
- **Auth:** Meta app owned by the Nirvana Stays Business Manager. Facebook Login once by Sean, long-lived token, Page and Instagram tokens derived. System User token as the no-expiry alternative.
- **Setup for Sean:** confirm ad account, Page and Instagram Business account sit in one Business Manager he admins. Create the app.
- **Phase:** 4.

### Google Ads
- **What it is:** Paid search.
- **Pull:** campaigns, ad groups, ads, keywords, search terms, daily cost, clicks, conversions, conversion value.
- **Push:** later: pause, budget, negative keywords.
- **Connection:** API (GAQL).
- **Auth:** Google Cloud OAuth client plus a Developer Token with Basic Access from the Manager (MCC) account. The approval takes days, so the application goes in during Phase 1.
- **Phase:** 4.

### TikTok
- **What it is:** Short video. The content calendar uploads drafts to the account inbox; the VA finishes in the app.
- **Pull:** account stats, video stats where permitted.
- **Push:** draft upload (video.upload scope). Direct post (video.publish) only after a TikTok app audit.
- **Connection:** API (Login Kit, Content Posting API).
- **Setup:** Business account, developer app.
- **Phase:** 4.

### Pinterest
- **What it is:** Boards per property and theme.
- **Pull:** board and pin stats.
- **Push:** manual at first, API publishing in Phase 5 if volume justifies it.
- **Connection:** API (read first).
- **Phase:** 4 read, 5 publish.

### Google Analytics 4, Google Business Profile, Search Console
- **What they are:** Direct website traffic and conversions by UTM; local listing performance; search visibility. Performance reports already arrive by email into `09_Meetings_Reports/Performance_Reports`.
- **Pull:** GA4 sessions and conversions by source, medium, campaign. Business Profile views, calls, direction requests. Search Console clicks and impressions.
- **Connection:** API (service account on GA4; OAuth for the others).
- **Phase:** 5. GA4 first, for attribution of direct bookings.

### Rankbreeze (or equivalent)
- **What it is:** Airbnb and Vrbo listing rank tracking, named as the example in the Listing Management SOP.
- **Pull:** weekly rank position per listing.
- **Connection:** API if adopted; otherwise Kim's weekly screenshot.
- **Phase:** 5, optional.

### Direct booking websites (altitude22maine.com and others)
- **What they are:** Property sites with the 10 percent direct discount code. Direct reservations flow into Hospitable.
- **Pull:** UTM and promo code on direct reservations (via Hospitable), GA4 data.
- **Push:** none from the PMS. The web developer updates copy and photos after Owner approval.
- **Connection:** Through Hospitable and GA4.

---

## 5. AI

### Claude API (Anthropic)
The SOPs already assign work to Claude. Each becomes a job in the Node server with a run log and an on/off switch.

| Job | Source SOP | Input | Output | Phase |
|---|---|---|---|---|
| **Inventory report parsing** | Inventory & Restock v2 | Cleaner's Slack turnover post | Matched items with LOW or OUT and quantities, unmatched lines flagged, damage lines as ticket drafts. Never guesses. | 3 |
| **Monthly performance report** | Revenue Meeting Prep | Hospitable, PriceLabs, StayFi, Meta, incident log for the month | The 14-line report plus a short narrative and recommendations, saved to the PMS and Drive | 4 |
| **Brand-tone rewrite** | Escalation SOP ("Claude skill for each property") | Draft guest message or caption, property | Rewritten in the property's voice, banned words flagged | 4 |
| **Screening summary** | Large-Group & Party-Risk Check | Reservation and message thread | Pre-filled escalation template with flags and recommendation for Kim to review | 2 |
| **Email pre-sort** | Email Management (Phase 2 of that SOP) | Unlabelled message metadata and snippet | Suggested folder, property tag and action label; auto-applied only for the obvious categories, never Baselane | 5 |
| **Friday top 3** | Email Management | Week's `11_Learning_Newsletters` | Three items with one-line summaries | 5 |
| **Inventory variance** | Inventory & Restock v2 | Monthly count vs reported and ordered | Items with unexplained gaps | 3 |
| **EOD digest draft** | Escalation SOP | Day's incidents, tickets, email actions | Digest in the SOP format for Kim to edit | 2 |
| **Review draft check** | Handling Guest Reviews | Hospitable AI review, incident log | Flag where the draft contradicts documented incidents | 4 |

- **Connection:** API from the Node server. Key held server-side.
- **Model:** default to the latest Claude model; cheaper models for high-volume parsing jobs.
- **Rule:** Claude drafts and flags. A person approves anything guest-facing or money-related.

### Viktor (Slack AI agent)
- **What it is:** The agent the team already relies on in Slack: urgent pings, 5 PM MST reminders, filed-without-action audit, newsletter promotion, turnover helper (tagging the maintenance team, nudging Macie).
- **Plan:** Viktor's jobs are re-implemented as PMS automations (module M26) so they run on PMS data and keep a log. Confirm what Viktor is built on so nothing is lost in the move.
- **Phase:** 5.

---

## 6. Platform

### Supabase
- Postgres with row-level security per role, Auth, Storage for inspection photos, receipts and content media (public URLs required by Meta publishing). Replaces the stub login in Phase 1.

### Node API server
- Fastify. Holds every secret, receives webhooks, runs scheduled syncs and Claude jobs, posts to Slack. Hosted on Railway, Render or Fly.io (open question 7).

### Vercel or Netlify
- Hosts the React app. Open question 7.

---

## 7. Setup checklist for Sean

Each unblocks a phase. Ordered by lead time.

- [ ] **Google Ads:** confirm a Manager (MCC) account is linked; apply for Developer Token Basic Access. Longest wait, start first.
- [ ] **Meta:** confirm ad account, Page, Instagram Business account in one Business Manager; create the Meta app.
- [ ] **TikTok:** confirm Business account; register a developer app.
- [ ] **Hospitable:** confirm API access on the plan; create a Personal Access Token; confirm whether it manages the Schlage codes.
- [ ] **Slack:** approve installing the PMS app; confirm channel names.
- [ ] **Gmail and Drive:** authorize the PMS with the business Google account.
- [ ] **Klaviyo:** create a Private API key with the scopes above.
- [ ] **PriceLabs:** create an API key; confirm available endpoints.
- [ ] **ClickUp:** create a token for the one-time imports.
- [ ] **Happy Guest, StayFi, YoLink, noise sensor:** confirm API availability and share logins.
- [ ] **Baselane:** decide CSV export vs external-only.
- [ ] **Hosting:** pick the API host and the app host.
- [ ] **Anthropic:** create an API key for the Claude jobs.

---

## 8. Not connected, on purpose

| Tool | Why |
|---|---|
| WhatsApp | Phone-first escalations stay human. |
| Otter | Notes already land in Gmail and Drive. |
| Airbnb and Vrbo directly | No host-level API; Hospitable covers it. |
| Ring | No official API; a bridge is not worth it for departure checks alone. Revisit if lock automation goes through a bridge anyway. |
