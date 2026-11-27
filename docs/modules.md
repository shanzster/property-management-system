# Project Modules

| | |
|---|---|
| **Purpose** | The complete module catalog for the Nirvana Stays PMS: what each module does, who uses it, what data it holds, what it connects to, and which phase builds it. |
| **Related** | [overview.md](overview.md) for phases and roles · [operations.md](operations.md) and [ceo.md](ceo.md) for the role views · [tools.md](tools.md) for every integration · [marketing-dashboard-plan.md](marketing-dashboard-plan.md) for the marketing data model |

Roles: **CEO**, **Ops** (Operations Manager), **Insp** (Inspector), **Clean** (Cleaner).

---

## Platform

### M01 Auth and Users
- **Does:** Login, session, roles, user lifecycle. Deactivating a user triggers the access-removal checklist in M13.
- **Users:** Everyone. CEO manages.
- **Data:** `users` (id, name, email, role, active, phone, slack_id), `audit_log`.
- **Connects:** Supabase Auth. Stub credentials today (`sean` / `password123`).
- **Phase:** 1. Login shipped 2026-11-21.

### M02 Home dashboards
- **Does:** Role-specific landing pages. CEO: needs-you, money, bookings, marketing, attention list, yesterday's digest. Ops: Today board. Inspector: today's inspections. Cleaner: today's cleans.
- **Users:** All.
- **Data:** Reads from every module.
- **Phase:** 1 shell, filled as modules land.

### M03 Approvals
- **Does:** One queue for every decision the SOPs reserve for the Owner. Request, decision, reason, reference, timestamps. Age colouring at 24h and 72h. Feeds the 5 PM reminder.
- **Users:** CEO decides. Ops, Insp request.
- **Data:** `approvals` (type, property_id, requester_id, linked_type, linked_id, amount, current_value, proposed_value, reason, attachments, status, decided_by, decided_at, decision_note).
- **Connects:** Slack ping on new ASAP items.
- **Phase:** 1.

### M04 Tasks
- **Does:** In-app tasks with assignee, due date, priority, status, linked object. Create from any row or card. Views: mine, assigned to Kim, all, overdue.
- **Users:** All.
- **Data:** `tasks`.
- **Phase:** 1.

### M05 SOP and Policy Library
- **Does:** Links to every Drive doc with tag (ALL, A22, SAM), type (Policy, SOP, Reference), status, version, approval date. Search. Per-property completeness view for the launch tracker. Never stores a copy.
- **Users:** All read. CEO approves status changes.
- **Data:** `documents` (title, type, tag, drive_url, version, approved_by, approved_at, status).
- **Connects:** Google Drive (metadata only).
- **Phase:** 1.

### M06 Properties
- **Does:** Property profiles: capacity, bedrooms, check-in and check-out times, entity, address, channels and listing IDs, direct site, amenities and seasons, house rules summary, emergency contact order, utility shutoffs, lock system, Wi-Fi, parking. Emergency and lockout reference sheet per property. Launch tracker for new properties.
- **Users:** CEO edits. Ops reads and fills launch tracker. Insp, Clean read what they need.
- **Data:** `properties`, `property_contacts`, `property_launch_items`.
- **Connects:** Hospitable (property list).
- **Phase:** 2 profiles, 5 launch tracker.

### M07 Settings and Integrations
- **Does:** Integration cards (connected, account, last sync, last error, reconnect). Targets. Spend limits and pricing authority. Attribution rules. Coverage hours. Posting cadence targets. Inventory defaults.
- **Users:** CEO.
- **Data:** `integrations`, `targets`, `settings`, `sync_runs`.
- **Phase:** 1 shell, grows with each integration.

---

## Reservations and guests

### M08 Reservations
- **Does:** Reservation table and detail from Hospitable: guest, channel, property, dates, nights, guest count, status, gross, fees, net, booked at, messages link. PMS fields: screening status, verification status, code status, incidents, notes. Today board rows. Pace and occupancy for reports. Calendar blocks for cleaning days.
- **Users:** CEO, Ops full. Insp, Clean limited.
- **Data:** `reservations`, `guests`, `properties`.
- **Connects:** Hospitable webhooks (created, changed, cancelled) and nightly full sync. Pushes guests to Klaviyo (M24).
- **Phase:** 2.

### M09 Screening and Verification
- **Does:** Screening checklist with computed flags, templated questions, recorded answers, mandatory escalation rules. Direct-booking four-check gate (ID and age 25+, agreement, Happy Guest portal). Blocks code release until complete.
- **Users:** Ops runs. CEO approves exceptions.
- **Data:** `screenings` (reservation_id, flags, questions_sent, answers, decision, escalation_id), `verifications` (reservation_id, id_verified, age_ok, agreement_signed, portal_complete, verified_by, at).
- **Connects:** Hospitable messaging. Happy Guest status (manual or API, to confirm).
- **Phase:** 2.

### M10 Check-In and Check-Out
- **Does:** Per-arrival and per-departure workflow: readiness gate, verification gate, pre-arrival message, code release, arrival check, access-issue path; checkout reminder, late-checkout handling against policy and cleaner schedule, departure confirmation, cleaner notification. Message templates. Response-time measurement.
- **Users:** Ops.
- **Data:** `reservation_events` (type, at, by, payload), templates.
- **Connects:** Hospitable messaging. Access register (M13). Turnovers (M11).
- **Phase:** 2.

---

## Property care

### M11 Turnovers and Cleaning
- **Does:** Turnover pipeline per departure through to Passed, Guest Ready. Cleaner schedule with request-and-confirm changes. Monday calendar to Slack. Change notifications from Hospitable events. Cleaner turnover reports from Slack attached to the record. Backup cleaner path. Early check-in offered only after pass.
- **Users:** Ops manages. Clean sees schedule, marks start and finish, files report. Insp sees queue.
- **Data:** `turnovers` (reservation_id, property_id, status, scheduled_at, cleaner_id, started_at, finished_at, inspection_id), `cleaners`, `schedule_change_requests`.
- **Connects:** Slack (calendar post, report ingest, photos), Hospitable (dates and blocks), Schlage and Ring (arrival confirmation, where available).
- **Phase:** 2.

### M12 Inspections
- **Does:** Mobile checklist in the SOP's seven sections, required photo set, failed items to corrective tasks with deadlines, reinspection, hard block on check-in-stopping issues, sign-off. Inspection history per property.
- **Users:** Insp completes. Ops monitors. CEO waives minor items.
- **Data:** `inspections` (turnover_id, inspector_id, started_at, items jsonb, photos, failed_items, status, signed_off_at), `inspection_photos` in Storage.
- **Phase:** 2.

### M13 Access and Keys
- **Does:** Encrypted credential register for guest, staff, vendor and master access with active windows and audit log. Guest code per reservation. Staff onboarding and departure checklists. Lockbox and key custody. Security incidents. Per-property lockout runbook. Battery status.
- **Users:** Ops guest and staff codes. CEO master and authorizations. Clean sees own.
- **Data:** `access_credentials` (encrypted), `access_events`, `keys`.
- **Connects:** Schlage via Hospitable or a bridge (open question), YoLink.
- **Phase:** 2 register, 3 automation.

### M14 Maintenance and Vendors
- **Does:** Tickets with before and after photos, vendor, estimate, spend-authority gate at $200, statuses, receipt link. Vendor directory with scope, limits, season check. Property tech runbooks. Quarterly vendor summary. Noise and leak sensor events open tickets.
- **Users:** Ops, Insp create and resolve. Clean create. CEO approves.
- **Data:** `tickets`, `vendors`, `vendor_contacts`.
- **Connects:** Slack (cleaner and inspector reports), YoLink, noise sensor, Approvals.
- **Phase:** 3.

### M15 Inventory and Restock
- **Does:** Per-property item records with par levels. Claude parses Slack LOW/OUT reports. Restock Needed by vendor. 48-hour urgent alert. Order form with correct Amazon card and $200 gate. Receiving. Monthly count and variance.
- **Users:** Ops orders and counts. Clean reports. CEO sets targets.
- **Data:** `inventory_items`, `inventory_events`, `orders`.
- **Connects:** Slack, Claude API, ClickUp import, Receipt filing (M19).
- **Phase:** 3.

### M16 Seasonal Open and Close
- **Does:** Per-property checklists generated Oct 1 and May 1 with assignees, dates, statuses, photos, verification. Pool status drives guest-facing amenity text.
- **Users:** Ops, vendors via tasks. CEO approves expenses.
- **Data:** `seasonal_cycles`, `seasonal_tasks`.
- **Phase:** 3.

---

## Guest issues

### M17 Incidents and Escalation
- **Does:** Incident records with the interactive escalation matrix, allowed actions and scripts per type, recovery offers within the approved list, 911 banner, emergency contact order, Slack ping for ASAP items. Review handling notes. EOD digest assembly.
- **Users:** Ops creates and resolves. CEO decides escalations.
- **Data:** `incidents`, `digests`.
- **Connects:** Slack, Hospitable (reservation and messages), Approvals.
- **Phase:** 2.

### M18 Cancellations, Refunds, Damage Claims, Lost and Found
- **Does:** Cancellation handler with refund-tier calculator per channel and exception routing. Happy Guest claim tracker with per-reservation deadline reminders. Lost and found board with photo, storage, guest contact, resolution.
- **Users:** Ops. CEO approves exceptions and special handling.
- **Data:** `cancellations`, `damage_claims`, `lost_found_items`.
- **Connects:** Hospitable, Happy Guest (manual).
- **Phase:** 3.

---

## Money and pricing

### M19 Finance and Receipts
- **Does:** Bills to pay (from Gmail label), receipt upload with generated filename and Drive filing, Baselane matching status, Amazon card rules, spend log. CEO-only Baselane panel.
- **Users:** Ops under $200. CEO everything.
- **Data:** `receipts`, `bills`, `spend_log`.
- **Connects:** Google Drive, Gmail labels, Baselane (CSV or manual, open question).
- **Phase:** 3.

### M20 Pricing
- **Does:** PriceLabs read view, change requests to Approvals, implementation confirmation and log, anomaly flags to the revenue team, weekly data pack.
- **Users:** Ops proposes. CEO approves.
- **Data:** `pricing_changes`, `pricing_snapshots`.
- **Connects:** PriceLabs API (to confirm scope), Hospitable.
- **Phase:** 3.

### M21 Email Triage
- **Does:** Gmail label workflow in the PMS: unlabelled queue, decision tree, tripwire highlighting, `_4_Kim` and `_5_Waiting` tracking, 3-business-day follow-up prompt, filed-without-action audit, newsletter promotion, Friday top 3, urgent Slack ping, 5 PM reminder. Claude pre-sort in a later phase. No delete.
- **Users:** Ops labels. CEO clears owner labels.
- **Data:** `email_index` (message id, labels, property tag, action label, applied_by, at), no bodies stored beyond what triage needs.
- **Connects:** Gmail API, Slack, Claude API.
- **Phase:** 3 labels, 5 automations.

---

## Marketing

### M22 Ads
- **Does:** Google Ads and Meta Ads in one table, daily sync, what's working and what's not against targets, creative gallery, search terms, attribution to direct bookings. Write actions later.
- **Users:** CEO only.
- **Data:** `ad_accounts`, `ad_campaigns`, `ad_groups`, `ads`, `ad_daily_stats`, `search_terms`.
- **Connects:** Google Ads API (Developer Token needed), Meta Marketing API.
- **Phase:** 4.

### M23 Content Calendar and Social
- **Does:** Calendar, brand check, asset library, publishing (Instagram, Facebook direct; TikTok draft; Pinterest manual), social inbox with 24h SLA, UGC permissions, trend log, account and post analytics, monthly and quarterly reports. Detail in [socials.md](socials.md).
- **Users:** Ops executes. CEO approves paid and direction.
- **Data:** `content_items`, `media_assets`, `social_accounts`, `post_insights`, `social_messages`, `ugc_permissions`, `trend_log`.
- **Connects:** Meta Graph API, TikTok API, Pinterest API, Supabase Storage, Claude API.
- **Phase:** 4.

### M24 CRM and Email (Klaviyo)
- **Does:** Contacts with per-person open and click status, event timeline, owner lead Kanban, campaign and flow performance, list hygiene checklist, Hospitable guests pushed as profiles, StayFi captures reconciled.
- **Users:** CEO full. Ops: list hygiene, manual adds, monthly summary.
- **Data:** `contacts`, `contact_events`, `owner_leads`, `email_campaigns`.
- **Connects:** Klaviyo API, Hospitable, StayFi.
- **Phase:** 4.

---

## Reporting and automation

### M25 Reports
- **Does:** Monthly performance report (14-line template, Claude-written narrative), weekly revenue data pack, monthly social and Klaviyo summaries, quarterly vendor and social packs, inventory variance. Saved to Drive Monthly Reports folder as well.
- **Users:** CEO reads. Ops adds notes.
- **Data:** `reports` (type, period, data jsonb, narrative, drive_url).
- **Connects:** Hospitable, PriceLabs, StayFi, Meta, Klaviyo, Claude API, Google Drive.
- **Phase:** 4.

### M26 Automations (Viktor's jobs)
- **Does:** Urgent Slack pings, 5 PM MST open-items reminder, EOD digest post, Monday cleaning calendar, missing turnover report alert, 48-hour OUT alert, Friday top 3, filed-without-action audit, Claude email pre-sort, brand-tone rewrite, inventory parse, monthly report. Each job has a run log and an on/off switch in Settings.
- **Users:** CEO configures.
- **Data:** `jobs`, `job_runs`.
- **Connects:** Slack, Gmail, Claude API, everything else.
- **Phase:** Pieces land with their modules; consolidated in 5.

---

## Module to phase map

| Phase | Modules |
|---|---|
| 1 Foundation | M01, M02 shell, M03, M04, M05, M07 shell |
| 2 Reservations and turnovers | M06 profiles, M08, M09, M10, M11, M12, M13 register, M17 |
| 3 Money and property care | M13 automation, M14, M15, M16, M18, M19, M20, M21 labels |
| 4 Marketing | M22, M23, M24, M25 |
| 5 Polish and automation | M06 launch tracker, M21 automations, M26 consolidated, GA4, ad write actions |
