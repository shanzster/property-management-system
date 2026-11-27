# CEO Account: Yash and Khush

> Updated 2026-11-25: the CEO accounts belong to **Yash and Khush**. Sean holds the **Marketing** account (section 7 is his whole dashboard, nothing else). The CEOs also read the weekly scorecards for Sean and Kimberly and leave comments there.

| | |
|---|---|
| **Role key** | `ceo` |
| **Holders** | Yash, Khush |
| **Access** | Full read and write everywhere. Only role that can approve, change pricing limits, manage users and integrations, or see ad spend and Baselane. |
| **Source SOPs** | Escalation, Vendor Management & Spend Authority, Pricing Changes, Email Management (Business Inbox), Revenue Meeting Prep, PriceLabs Reporting, Listing Management, Social Strategy, Klaviyo Flows, every policy with "requires Owner approval" |
| **Related** | [marketing-dashboard-plan.md](marketing-dashboard-plan.md) for the Marketing section in full |

---

## 1. The job the CEO account does

Reading every SOP, the Owner shows up in four ways:

1. **Approver.** Dozens of decisions stop and wait for the Owner. Today they arrive as Slack messages, Gmail labels, and ClickUp comments. The PMS puts them in one queue.
2. **Escalation target.** Guest safety, hostile guests, parties, negative reviews, Airbnb resolution requests, urgent email. The PMS routes these with the right urgency and keeps the record.
3. **Reader of digests.** The end-of-day digest, the 5 PM MST open-items reminder, the Friday newsletter top 3, the monthly performance report, the quarterly vendor and social reviews.
4. **Marketing owner.** Ads, content, CRM, Klaviyo, brand. This is Sean's own dashboard, planned in detail in the marketing plan.

Everything below is organised around those four.

---

## 2. Home screen

```
┌─ Needs you ───────────────────────────────┐ ┌─ Today ─────────────────────────┐
│ 3 approvals waiting (1 over 24h)          │ │ 2 arrivals · 1 departure         │
│ 1 urgent email (_1_Urgent_Today)          │ │ A22 turnover: Passed, guest ready│
│ 1 escalation: A22 guest threatens to leave│ │ SAM: cleaning in progress        │
└───────────────────────────────────────────┘ └─────────────────────────────────┘
┌─ Money ───────────────┐ ┌─ Bookings ──────────────┐ ┌─ Marketing ─────────────┐
│ Revenue MTD           │ │ Occupancy next 30 days  │ │ Ad spend MTD, blended   │
│ Payouts received (7d) │ │ Pace vs last year       │ │ ROAS, cost per booking  │
│ Bills to pay          │ │ New bookings this week  │ │ Email open rate (30d)   │
└───────────────────────┘ └─────────────────────────┘ └─────────────────────────┘
┌─ Attention ─────────────────────────────────────────────────────────────────┐
│ Pricing anomaly flagged at SAM · Klaviyo flow under 20% opens · Overdue task │
│ Inventory OUT at A22 with check-in in 48h · Review 3 stars awaiting reply   │
└─────────────────────────────────────────────────────────────────────────────┘
┌─ Yesterday's EOD digest ───────────────────────────────────────────────────┐
```

Global filters: date range and property. They persist across sections.

---

## 3. Approvals queue

One list. Every item has: type, property, requester, what is being asked, amount or change, reason, supporting data or photos, age, and three buttons: Approve, Decline, Ask a question. Decisions are timestamped and linked back to the record that raised them, so the audit trail the Pricing Changes SOP asks for ("approval reference: link or screenshot") is automatic.

| Approval type | Triggered by | SOP rule |
|---|---|---|
| **Spend over $200** | Maintenance ticket, inventory order, vendor estimate | Under $200 routine: Kim pays with the virtual card. Over $200 or non-routine: Owner approves first. Disputed invoice: never pay until reviewed. |
| **Pricing setting change** | Pricing change request | Min price, max price, min and max stay, seasonal restrictions, gap-night rules, overrides. Written approval before anything changes in PriceLabs. |
| **Booking exception** | Screening checklist | Party or event language, unregistered visitors, guest count over max, exception to house rules, inconsistent information, first-time guest with concerns. Recommendation included: proceed, clarify, hold, decline. |
| **Occupancy over capacity** | Guest request | Slightly over: case by case. More than 4 over: auto-declined by the ops manager, no approval needed. |
| **Cancellation exception** | Cancellation request outside the refund tiers | Full refund outside window, partial beyond terms, credit, personal circumstances. Decision communicated to guest only after approval. |
| **Guest recovery offer** | Incident | Cleaning fee refund, late checkout, percentage off for a missing amenity, free mid-stay clean, local gift card. Kim may offer within the approved list; anything else needs approval. |
| **Returning guest rate** | Guest inquiry | Returning-guest rates always need the Owner's OK. |
| **Pool exception** | Guest inquiry | Opening or closing outside Memorial Day to Labor Day, heating outside standard terms. |
| **Undisclosed pet fine** | Incident | Document, then Owner approves before any fine is communicated. |
| **Access authorization** | Staff or vendor onboarding | New staff code, master credential reset, shared code change after departure. |
| **Policy or SOP publication** | SOP Library | Property launch documents move to Approved only here. |
| **Customer-facing listing change** | Listing management | Photos, copy, seasonal updates. VA drafts, Owner approves, developer publishes. |
| **Paid social launch** | Content calendar | Budget and targeting approved before any campaign runs. |
| **Klaviyo campaign send** | CRM | VA prepares the summary, Owner approves next sends. |
| **Quarterly direction** | Social and Klaviyo reviews | Owner sets next quarter's direction after the VA presents data. |

Age thresholds: anything over 24 hours turns amber, over 72 hours red. The 5 PM MST reminder lists everything still open.

---

## 4. Escalations and urgent items

Mirrors the Escalation SOP's matrix. Each escalation record carries property, reservation, guest, issue type, what Kim already did, and what she needs.

| Urgency | Examples | Channel |
|---|---|---|
| **Call immediately** | Accident, injury, fire, gas, CO, serious safety concern | Phone. The PMS logs the incident after the fact and sends a Slack ping as a backup. |
| **ASAP** | Guest threatens to leave or leaves early, hostile guest, unauthorized party, Airbnb policy or resolution request, unresolved vendor issue, urgent email, de-escalation needed | Slack ping to Sean (the job Viktor does today) plus red badge in the PMS. |
| **Within 24 hours** | 1 to 4 star review, booking approval request, cancellation exception | Approvals queue, amber at 24 hours. |
| **EOD digest** | Everything Kim resolved on her own | Digest, no ping. |

Rules the PMS enforces:
- Kim never replies on Airbnb to policy or resolution emails. The record is forwarded, and the reply button is disabled for the ops role on those items.
- Negative reviews: Kim does not respond. Screenshot goes to Sean, who replies.
- Guest threatens to leave: no refund offered. The record shows "flagged to property manager" as the only allowed guest-facing status until Sean decides.

---

## 5. Digests and reports

| Report | Cadence | Content | Today | In the PMS |
|---|---|---|---|---|
| **End-of-day digest** | Daily | Per property: issue, action, resolution, follow-up. Plus the email action summary. | Kim writes it in Slack; Viktor appends email actions. | Generated from the day's incidents, approvals and email labels. Kim reviews, adds a line, sends. |
| **5 PM MST open items** | Daily | Every `_1_Urgent_Today` and every approval still open. | Viktor Slack reminder. | Same, posted by the PMS. |
| **Friday top 3 reads** | Weekly | Best 3 items from `11_Learning_Newsletters`. | Viktor. | Claude summary job over the Gmail label. |
| **Weekly data pack for the revenue meeting** | Weekly | One page: PriceLabs occupancy and rate report, comp set notes, open action items. "Never show up without data." | Kim prepares by hand. | Auto-built from PriceLabs and Hospitable, Kim adds notes. |
| **Monthly performance report** | 1st of month | The 14-line template from the Revenue Meeting Prep SOP: revenue, occupancy, ADR, nights booked, reviews and average score, upsells sold and revenue, direct inquiries, new guest emails (StayFi), Instagram followers and top post, PriceLabs recommended vs actual, maintenance, complaints, competitor notes, recommendations. | Manual. The SOP says "we will be building this out in Claude." | Claude job assembles the numbers from Hospitable, PriceLabs, StayFi, Meta and the incident log; writes the narrative; Sean reads it in the PMS and in Drive. |
| **Monthly social analytics** | Monthly | Followers, reach, engagement rate, DMs per platform. | VA pulls by hand. | Meta and TikTok APIs. |
| **Monthly Klaviyo summary** | Monthly | Flow and campaign open and click rates, underperformers flagged, list hygiene done. | VA. | Klaviyo API. |
| **Quarterly vendor review** | Quarterly | Vendor performance, costs, recurring issues. Owner negotiates rates. | VA summary. | Built from maintenance tickets and receipts. |
| **Quarterly social review** | Quarterly | Data presented, direction set. | Meeting. | Report plus a recorded decision. |
| **Monthly inventory variance** | 1st of month | Full count vs reported usage and orders. Big gaps flagged. | Not yet running. | Claude comparison job. |

---

## 6. Money

- **Baselane** is the bookkeeping system and the virtual card. All Baselane email goes to Sean only; Kim never files or archives it. The PMS shows a Baselane panel only to the CEO role: payouts received, bills to pay (from the `04_Finance/Bills_To_Pay` label), receipts filed vs unmatched. Access method is open question 8 in the overview.
- **Spend authority** is a hard limit in the Maintenance and Inventory modules: an order or ticket over $200 cannot move to Ordered or Approved without a CEO decision.
- **Amazon cards**: card ending 3266 for Maine, 4473 for general business, one card per future property. The inventory order form shows the right card for the property.
- **Receipts** follow `Receipts > [Property | General Business] > Year > Type > Vendor`, named `YYYY-MM-DD_Property_Vendor_ExpenseType_Amount.pdf`. The PMS generates the filename and uploads to Drive.

---

## 7. Marketing

Sean's own dashboard. Fully specified in [marketing-dashboard-plan.md](marketing-dashboard-plan.md). Summary:

- **Ads**: Google Ads and Meta Ads side by side, same columns, winners and losers scored against targets.
- **Content Calendar**: plan, schedule, publish directly to Instagram and Facebook, draft to TikTok, manual reminder for Pinterest. Asset library tagged by property.
- **CRM & Email**: Klaviyo contacts with per-person open and click status, owner lead Kanban, campaign and flow performance. Hospitable guests pushed into Klaviyo.
- **Social**: account stats and post performance. The VA's responsibilities from the Social Strategy reference are in [socials.md](socials.md).

---

## 8. Settings only the CEO can touch

- **Users and roles.** Add Kim, Macie, cleaners, future VAs. Deactivate on departure, which also triggers the Access module's "remove access after staff changes" checklist.
- **Integrations.** Connect, reconnect, see last sync and last error for every tool in [tools.md](tools.md).
- **Targets.** Monthly revenue and occupancy per property, target cost per booking per ad platform, minimum email open rate, inventory reorder points and target quantities.
- **Spend limits and pricing authority.** The $200 limit and, once Sean confirms the team's authority, which PriceLabs settings Kim may change without approval.
- **Attribution rules.** How direct bookings match to campaigns.
- **Property records.** Capacity, check-in and check-out times, seasonal dates, emergency contact order, entity.

---

## 9. What the CEO never has to do in the PMS

- Type in a number that an integration already has.
- Hunt for an approval in Slack, Gmail or ClickUp. They are all in one queue.
- Ask "did this get handled?" The EOD digest and the open-items list answer it.
