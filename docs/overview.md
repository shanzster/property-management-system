# Nirvana Stays PMS: Project Overview

| | |
|---|---|
| **Project** | Nirvana Stays Property Management System (internal) |
| **Owner** | Sean, CEO |
| **Operations lead** | Kim (Kimberly), Operations Manager |
| **Status** | Planning complete, Phase 1 in progress (login shipped 2026-11-21) |
| **Source material** | `03 SOPs & Policies` Drive folder (73 docs: 16 policies, 40 SOPs, 16 references), exported 2026-11-19 |
| **Related docs** | [ceo.md](ceo.md) · [operations.md](operations.md) · [socials.md](socials.md) · [modules.md](modules.md) · [tools.md](tools.md) · [marketing-dashboard-plan.md](marketing-dashboard-plan.md) |

---

## 1. What this is

An internal web app that runs the day-to-day of Nirvana Stays, a short-term rental management company. It replaces the current spread of ClickUp boards, Slack threads, Google Drive docs and spreadsheets with one system where every team member logs in, sees only what their role needs, and works from live data pulled from the tools the company already uses.

It is **not** a guest-facing booking site. Guests keep booking through Airbnb, Vrbo and the direct websites. The PMS is where the team manages those bookings.

Two things make it different from buying an off-the-shelf PMS:

1. **It encodes the SOPs.** Every workflow in the system (screening a booking, releasing an access code, approving a vendor spend, escalating a guest issue) follows the written SOP step for step, with the approval gates built in. The SOP library is the spec.
2. **It is integration-first.** Reservations come from Hospitable. Prices come from PriceLabs. Money comes from Baselane. Ad numbers come from Google and Meta. Email data comes from Klaviyo. Nothing is typed in twice.

---

## 2. The business today

**Properties under management**

| Short name | Tag | Location | Capacity | Entity | Notes |
|---|---|---|---|---|---|
| Altitude 22 | A22 | Bethel, Maine (Sunday River) | 19 guests, 6 bedrooms | KYDD Holdings | Luxury mountain lodge. Heated pool (Memorial Day to Labor Day), hot tub, sauna, theater, karaoke. Strict HOA: no parties, no events. Direct site altitude22maine.com. The reference property: every SOP was written for A22 first. |
| Samaya | SAM | Sedona, Arizona | 12 guests | Nirvanastay LLC (moving to a new LLC) | Second property. Documentation set being adapted from A22. |
| Asheville | — | Asheville, NC | — | — | Mentioned in the Amazon card SOP as a future property. Not yet operating. |

**Channels:** Airbnb, Vrbo, direct booking websites (10 percent direct-booking discount code). All channels unified in Hospitable.

**People**

| Person | Role in the SOPs | In the PMS |
|---|---|---|
| Sean | CEO. Owns marketing, final approver on money, pricing, exceptions, policy. | `ceo` role. The SOPs refer to this role as "the Owner" or "Yash"; confirm whether these are the same person or two accounts (see open questions). |
| Kim (Kimberly) | Operations Manager / VA. Guest messaging, cleaner coordination, vendor management, email triage, escalation decisions within SOP limits. | `ops_manager` role. |
| Khushali | Backup owner contact for A22 and Samaya emergencies. | Emergency contact record, possibly a read-only `owner` role later. |
| Macie | A22 turnover inspector and light maintenance. On the maintenance Slack channel. | `inspector` role (mobile-friendly inspection checklist). |
| Cleaners (Maria and team) | Turnover cleaning. Report LOW/OUT inventory and damage in Slack after every clean. | `cleaner` role (schedule view, turnover report form) or Slack-only, decided in Phase 2. |
| Viktor | Slack AI agent. Pings the owner on urgent items, 5 PM MST reminder, "Filed Without Action" audit, email pre-sorting, turnover helper. | Becomes a set of PMS automations. See [tools.md](tools.md). |
| Claude | Automation layer named in the SOPs: inventory report parsing, monthly performance report, brand-tone rewriting. | Claude API jobs inside the Node server. See [tools.md](tools.md). |
| Revenue Management Team | Third-party revenue manager who leads pricing strategy. Weekly meeting. | External. Receives the pricing anomaly flags and weekly data pack. |
| Weber Co | Brand guidelines agency. Guidelines live in Drive. | Reference. Brand rules feed the tone checker. |

---

## 3. Roles and what each one sees

**Account holders (2026-11-25):** Yash and Khush are the CEOs. Kimberly is the Ops Manager. Sean holds a **Marketing** account that sees only the marketing modules (content calendar, social inbox, ads, CRM). Every week Sean and Kimberly get a scorecard against their targets, and the CEOs leave comments on it; CEOs have no scorecard. The role navigation and route gate live in `src/data/roles.js`; the scorecard in `src/data/scorecards.js`.

| Area | CEO | Ops Manager | Inspector | Cleaner |
|---|---|---|---|---|
| Overview dashboard | Full company view, approvals queue, marketing KPIs | Today board: arrivals, departures, turnovers, open issues | Today's inspections | Today's cleans |
| Reservations and guests | Read and write | Read and write | Read (name, dates, guest count) | Read (dates, guest count, notes) |
| Screening and verification | Approve exceptions | Run the checklist, escalate | — | — |
| Turnovers and inspections | Read | Schedule, monitor, resolve | Complete checklist, photos, sign-off | Mark clean started/finished, file turnover report |
| Maintenance tickets | Read, approve spend | Create, assign, close | Create, resolve small items | Create (with photo) |
| Inventory | Set targets and reorder points | Order, receive | — | Report LOW/OUT |
| Access codes | Master credentials, authorize staff access | Guest codes, staff codes | — | Own code only |
| Finance | Everything, Baselane, approvals over $200 | Spend under $200, receipt filing, bills to pay | — | — |
| Pricing (PriceLabs) | Approve all setting changes | Propose, implement after approval, log | — | — |
| Marketing (ads, content, CRM, Klaviyo) | Full (read) | — | — | — |
| Marketing account (Sean) | — | Content calendar, social inbox, ads, CRM, own tasks, own scorecard | — | — |
| Weekly scorecard | Reads both, comments | Own card, replies | — | — |
| Tasks | All tasks, assign to anyone | Own tasks and tasks assigned to Kim, assign to inspector/cleaners | Own tasks | Own tasks |
| Email triage (Gmail labels) | Clears `_1_`, `_2_`, `_3_` labels | Applies labels, clears `_4_Kim`, `_5_Waiting` | — | — |
| Settings, users, integrations | Full | Read | — | — |

Roles are enforced in the database with row-level security and mirrored in the UI. The ops manager's queries physically cannot return ad spend or Baselane balances.

---

## 4. Modules at a glance

Full detail in [modules.md](modules.md).

```
Nirvana Stays PMS
├── Home (per role)
├── Approvals            everything waiting on the CEO, one queue
├── Reservations         Hospitable sync, screening, verification, check-in/out
├── Turnovers            cleaning schedule, cleaner reports, inspections, guest-ready sign-off
├── Maintenance          tickets, vendors, before/after photos, spend authority
├── Inventory            par levels, LOW/OUT reports, restock orders
├── Access & Keys        code register, staff access, incidents
├── Guest Issues         escalation matrix, incidents, EOD digest, lost & found, damage claims
├── Pricing              PriceLabs view, change requests, change log, anomaly flags
├── Finance              Baselane view, bills to pay, receipts, Amazon card rules
├── Email Triage         Gmail label workflow, tripwires, Viktor's audits
├── Marketing            Ads (Google + Meta), Content Calendar, CRM & Email (Klaviyo), Social analytics
├── Reports              monthly performance report, revenue meeting pack, vendor quarterly review
├── Tasks                in-app tasks, create from anywhere
├── SOP Library          links to the Drive docs, policy vs SOP, per-property status
├── Properties           profiles, emergency sheets, seasonal checklists, launch tracker
└── Settings             integrations, users, targets, attribution rules
```

---

## 5. Architecture

Decided in the marketing plan and unchanged:

```
React app (Vite, Router)  ──►  Node API server (Fastify)  ──►  Postgres (Supabase)
                                      │                          auth, RLS, storage
          ┌───────────┬───────────┬───┴──────┬───────────┬───────────┬──────────┐
       Hospitable  PriceLabs   ClickUp    Slack      Gmail     Klaviyo    Google/Meta
       (webhooks)  (API)       (API)      (bot)      (API)     (API)      Ads, IG, FB
```

- **Front end:** the existing Vite + React 18 + React Router 6 app in this repo. Public marketing pages stay at `/`. The PMS lives under `/pms`.
- **API server:** Node (Fastify). Holds every secret, receives webhooks, runs scheduled syncs, runs Claude jobs, posts to Slack.
- **Database:** Supabase Postgres. Supabase Auth for users and roles. Row-level security per role. Supabase Storage for inspection photos, receipts, content media.
- **Hosting:** React on Vercel or Netlify. API on Railway, Render or Fly.io (open question 6 in the marketing plan). Hospitable webhooks need a stable URL.

Why not front-end only: every integration needs server-held secrets, webhooks need a listener, syncs need to run when nobody has a browser open.

---

## 6. Build phases

Reordered from the marketing plan to put operations first, since the SOP library makes the ops modules fully specified today while the ad platforms still need API approvals.

| Phase | Weeks | Delivers | Unblocks |
|---|---|---|---|
| **1. Foundation** | 1 | Supabase project and schema. Node server with auth, token vault, job runner, webhook receiver. App shell: login (done), sidebar, role routing. **Tasks** module. **Approvals** queue. **SOP Library** links. Apply for Google Ads Developer Token; create Meta and TikTok apps. | Everything |
| **2. Reservations and turnovers** | 2–3 | **Hospitable** sync and webhooks. Reservations table, today board. **Screening and verification** checklists. **Check-in/check-out** workflow with message templates. **Turnovers**: cleaner schedule, Slack turnover reports, inspection checklist with photos, guest-ready gate. **Access codes** register. **Guest issues** with escalation matrix and EOD digest. | Kim's daily work moves into the PMS |
| **3. Money and property care** | 4 | **Maintenance** tickets and vendors with spend authority. **Inventory** with Claude parsing of Slack reports. **Finance**: Baselane view, bills, receipt filing. **Pricing** change requests and log. **Email triage** labels via Gmail API. Lost and found. Damage claims tracker. Seasonal checklists. | Replaces the ClickUp boards |
| **4. Marketing** | 5–6 | **Klaviyo** CRM and flows. **Meta Ads**, then **Google Ads** when the token is approved. **Content calendar** with Instagram and Facebook publishing, TikTok drafts. Social analytics. **Monthly performance report** generated by Claude. | Sean's marketing dashboard per [marketing-dashboard-plan.md](marketing-dashboard-plan.md) |
| **5. Polish and automation** | 7+ | Viktor's jobs re-homed into the PMS (urgent pings, 5 PM reminder, filed-without-action audit). Brand-tone message checker. GA4 attribution. Property launch tracker for Samaya and future homes. Weekly Monday digest. Ad write actions. | Fewer manual steps, new properties onboard faster |

---

## 7. Conventions

- **Docs** live in `docs/` as Markdown. One file per topic. Each starts with a header table.
- **Property tags** follow the SOP library: `ALL`, `A22`, `SAM`.
- **Policies vs SOPs** follow the Nov 2026 cleanup rule. A policy is a rule guests are told about. An SOP is the team's how-to. The PMS stores links to the Drive docs, never its own copy (the same rule the team applies to ClickUp).
- **Approvals** are first-class records. Anything the SOPs say the Owner approves becomes an approval request with requester, amount or change, reason, decision, timestamp, and reference. No approval happens in a Slack DM that the PMS cannot see.
- **Nothing gets deleted.** Email, records, inspection photos: archive, never delete, matching the email SOP.
- **Code** keeps the existing structure: `components/`, `pages/pms/`, `hooks/`, `context/`, `services/`. One folder per component with its CSS beside it.

---

## 8. What exists today (2026-11-25)

- Vite + React app with public marketing pages (placeholder theme).
- PMS login at `/pms/login` with a stub credential check (`sean` / `password123`), auth context, protected route.
- The full command center **front end** under `/pms`, per role. Marketing (Sean): Dashboard (with a "Your homes" overview strip), Homes (one page per property: brand kit, facts, photo library, copy, and the interactive 3D floor plan served from `public/floorplans/`), Content calendar (editable: add, edit, drag to move, duplicate, delete, attach media; posts live in Firestore when Firebase is configured, localStorage otherwise, and the dashboard reads the same store), Social inbox, Globe (the three homes on a planet with season, live weather and local events), Website (Webflow), Email marketing (Klaviyo), Ads, CRM & leads, Newsletter (Claude digests of STR marketing articles). Operations (Kimberly): Dashboard, Schedule, Reservations, Turnovers, Incidents, Properties, Email triage. CEO (Yash, Khush): all of it plus Approvals, Finance, Scorecards, the team's Tasks, Settings. Every page runs on sample data from `src/data/`; nothing is wired to an integration yet except the newsletter summarizer and the caption rewrite (`server/summarize.mjs`, `POST /api/summarize` and `POST /api/rewrite`) and the Globe's weather, which comes live from Open-Meteo (free, no key; `src/hooks/useWeather.js`).
- Design direction in `DESIGN.md` at the repo root (dark command-center console by default, cream skin kept, Poppins, live status strip).
- This docs folder.

**Backend (2026-11-26):** Firebase project `str-database-187cf` (web config in `.env` as `VITE_FIREBASE_*`, client in `src/services/firebase.js`). Firestore holds the content calendar (`socialPosts`; it starts empty, the sample posts are a dev-only loader); the Firestore database still has to be created in the Firebase console, until then the store falls back to localStorage and says so. Cloudinary is the media library (`server/media.mjs` lists folders and signs uploads with `CLOUDINARY_*` from `.env`; the browser uploads straight to Cloudinary; client in `src/services/media.js`). The Node server (`npm run api`, reads `.env`) serves the newsletter summarizer, the caption rewrite, the media routes and the auto-poster. Supabase is no longer planned; Firebase takes that role.

**Marketing backend (2026-11-27):** everything Sean works in day to day is now a shared record, not sample data. `src/data/store.js` is the one pattern (Firestore collection when Firebase is configured, localStorage otherwise, live across tabs; writes land locally first). Collections: `socialPosts` (calendar, with comments, file links, approval records, publish records), `tasks`, `leads`, `checklists` (the CRM hygiene doc), `chatMessages` and `presence` (team chat). The approval workflow: Sean sends a post for review, Yash or Khush approve or decline with a note (from the post drawer or their Approvals queue, which now lists content posts next to the operations items), approved posts are Scheduled, Sean posts them by hand and marks them published with the live link, or the Node API scheduler posts them at their time when a platform has tokens (`server/scheduler.mjs` + `server/publishers.mjs`: Threads via the Threads API, Instagram and Facebook via the Graph API; one-time Threads login with `npm run threads:token`; keys documented in `.env.example`, all blank by default so nothing auto-posts until Sean fills them). Every review request, decision and publish also lands as a system line in the #marketing chat channel. **Team chat** (`/pms/chat`): four channels (Marketing, Operations, General, Announcements; CEOs only post in Announcements), Slack-style presence from a 30-second heartbeat (active / away / do not disturb / offline, "in #channel", typing), @mentions, unread counts in the sidebar and a TEAM pill in the status strip. **Hospitable (2026-11-27):** connected with a personal access token (`HOSPITABLE_TOKEN` in `.env`, server side). `server/hospitable.mjs` reads the Public API v2 (properties, reservations with guest and financials, 45 days back to 120 days ahead), normalises them, works out each home's live state (occupied / arriving / departing / turnover / vacant, in the property's own time zone), occupancy for the next 30 days, revenue month to date and the next arrival, and serves it as `GET /api/hospitable/snapshot` cached for two minutes. The browser reads it through `src/services/hospitable.js` (`useHospitable`, `useHomesLive`, `useHomeLive`; refreshed every five minutes). It feeds the status strip, the Marketing home tiles, the Homes page, the Globe and the Reservations page (a "Live from Hospitable" table with in-stay, upcoming, past and cancelled bookings, plus the Sync button). Marketing gets a read-only **Bookings** page (`/pms/bookings`, in the Marketing nav for Sean and the CEOs): in-house / arriving / next-30-days / open-nights stats, one card per home, the live Hospitable table (no revenue column) and the open-dates list; the table itself is the shared `src/components/pms/LiveBookings` used by the Operations Reservations page too. Open nights are computed from the same snapshot (`openGaps` / `useOpenDates` in the service) and shown to Marketing as "Open dates to market" on the home page and as per-day marks plus an "Open dates" panel in the content calendar, so posts get planned around unsold dates. Only Altitude 22 is listed in Hospitable; Samaya shows "No listing" instead of fake numbers until they are added. Guest emails and phone numbers stay on the server. Still sample: contacts (Klaviyo), ads, website, email marketing, social inbox, screening and the rest of operations.

---

## 9. Open questions for Sean

1. **Owner identity.** The SOPs name "Yash" (Y. Bhatt) as the Owner who approves everything. The CEO account is Sean. Same person under two names, or two accounts? If two, who approves what?
3. **Noise sensor brand.** The SOPs mention a noise and occupancy sensor at A22 but not the product. Minut and NoiseAware both have APIs. Which one?
4. **Smart locks.** A22 uses Schlage. Does Hospitable already manage the guest codes, or are they set by hand in the Schlage app? This decides whether the Access module creates codes or only records them.
5. **Cleaners in the PMS or Slack only?** The inventory SOP assumes Slack reports. The PMS can read those from Slack, or give cleaners a two-tap form. Slack-first is the default.
6. **Coverage hours.** The Guest Messaging Response Times policy says targets are "proposed, require management confirmation." The PMS needs the confirmed hours to measure response times.
7. **Hosting.** Railway, Render or Fly.io for the API; Vercel or Netlify for the app.
8. **Baselane access.** Baselane has no public API we know of. Is a CSV export or a read-only login acceptable for the Finance module, or does Finance stay Baselane-only?

**Sylvia removed (2026-11-27):** Sean confirmed there is no such property. Nirvana Stays runs two homes, Altitude 22 and Samaya; every Sylvia sample record, tag and tone map is gone.
