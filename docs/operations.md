# Operations Account: Kim

| | |
|---|---|
| **Role key** | `ops_manager` |
| **Holder** | Kim (Kimberly), Operations Manager |
| **Access** | Reservations, guests, turnovers, inspections, maintenance, inventory, access codes, guest issues, pricing requests, finance under $200, email triage, tasks, content calendar execution. No ad spend, no Baselane, no owner CRM, no user management. |
| **Source SOPs** | The full `02_SOP LIBRARY` and `01_POLICY LIBRARY`. Each section below names its source. |
| **Supporting roles** | `inspector` (Macie), `cleaner` (Maria and team), external vendors |

---

## 1. Kim's day, as the SOPs describe it

**Start of shift**
1. Open the business inbox. Triage top to bottom, oldest first, until Inbox = 0. Every email gets an action label, a filing folder, and a property tag. (Email Management SOP)
2. Review today's arrivals: guest, property, guest count, verification status, special arrangements, property readiness. (Check-In Day SOP)
3. Review today's departures: checkout time, approved late checkouts, cleaner schedule, same-day arrivals. (Check-Out Day SOP)
4. Check the turnover board and the Restock Needed list. (Inventory SOP)

**Through the day**
- Guest messages in Hospitable within the response-time targets. Scripts from the Guest Requests & Complaints SOP and the A22 Inquiry Handling SOP.
- Screening questions on new booking requests. Escalate to the Owner where the SOP says so.
- Release access codes only after verification and readiness are confirmed.
- Monitor the cleaning Slack channel, review photos and videos, log maintenance and inventory issues, notify Macie for inspection, confirm guest-ready.
- Vendor calls and spend under $200 with the virtual card. Receipts filed the same day.
- Mid-day inbox sweep.

**End of shift**
- Final inbox sweep. Clear finished `_4_Kim` items. Follow up on `_5_Waiting_On_Others` older than 3 business days.
- Post the EOD digest. Hand off anything unresolved (unchecked-in guests, pending codes, properties not ready, late checkouts, cleaning delays).

**Weekly:** Monday cleaning calendar to cleaners. Weekly revenue meeting with the data pack. Weekly listing rank screenshot.
**Monthly (1st):** Full inventory count. Monthly performance report inputs. Klaviyo flow review and list hygiene. Superhost and Premier Host metrics check.
**Seasonal (Oct 1, May 1):** Open/close checklists per property.

The Operations dashboard is built so that this day happens inside the PMS, in that order.

---

## 2. Home: the Today board

```
┌─ Arrivals today ──────────────────────────────────────────────────────────┐
│ A22 · Smith · 8 guests · Airbnb · Verified ✓ · Property: PASSED guest-ready│
│     [Send pre-arrival] [Send code]  code sent 2:10 PM                      │
│ SAM · Lee · 4 guests · Direct · ID ✓ Agreement ✗ Portal ✗ · Cleaning       │
│     [Remind: agreement]  code locked until all four checks pass            │
├─ Departures today ────────────────────────────────────────────────────────┤
│ A22 · Garcia · checkout 10:00 · late checkout to 12:00 approved · Cleaner  │
│     Maria 12:30 · Inspector Macie ~3:30                                    │
├─ Turnovers ───────────────────────────────────────────────────────────────┤
│ A22  Checked out 9:48 → Cleaners notified 9:50 → Cleaning (photos: 14) →   │
│      Inspection pending                                                    │
├─ Open issues ─────────────────────────────────────────────────────────────┤
│ A22 hot tub cover strap (ticket #112, Macie) · SAM creamer OUT, check-in   │
│ tomorrow (URGENT) · Lost & found: sunglasses, guest contacted              │
├─ Inbox ───────────────────────────────────────────────────────────────────┤
│ 4 unlabelled · 2 _4_Kim open · 1 _5_Waiting older than 3 days             │
└───────────────────────────────────────────────────────────────────────────┘
```

Every row links to the full record. Every action button runs the SOP's gate before it fires.

---

## 3. Reservations: screening and verification

**Source:** Guest Screening & Booking Approval policy, Airbnb Booking Request Screening & Approval SOP, Large-Group & Party-Risk Check SOP, Direct Booking Guest Verification SOP.

**Reservation record** (from Hospitable): guest, channel, property, dates, nights, guest count, price, booking date, status, messages link. Plus PMS fields: screening status, verification status, access code status, incident links, notes.

**Screening checklist** appears on every new request or inquiry. It walks Kim through the SOP:

1. Review: dates, guest count vs capacity (A22 19, Samaya 12), length, price, profile and history, mentions of birthday, party, event, visitors, special requests, booker age 25 or over.
2. Flags computed automatically from the message text and reservation: new to platform, celebration language, party or event words (birthday party, graduation, wedding, bachelor, bachelorette, reunion, corporate, after-party), visitor requests, parking beyond 6 to 8 cars at A22, last-minute with unclear info, decorations or equipment requests. Flags are prompts to ask questions, never automatic rejections. The screen says so.
3. One-click screening message. Templates: standard five questions, birthday or celebration follow-up, visitors follow-up, unclear plans follow-up. Sent through Hospitable so the record stays on-platform.
4. Record the answers: overnight count, travelling from, purpose, house rules reviewed, visitors expected.
5. Decision: Proceed, Ask more, or **Escalate to Owner**. Escalation is mandatory (button forces it) when: party or event confirmed, unregistered visitors, count over max, exception requested, unresolved inconsistency, HOA or parking concern, rules refused. The escalation form is the SOP's template, pre-filled.
6. After approval: accept in the platform, confirm the reservation synced, send the confirmation message.

Rules the UI enforces: never decline for being new to Airbnb or for celebrating a birthday. Never approve over capacity. Never move an OTA booking off-platform. Screening questions and answers are logged on the reservation for the handoff.

**Direct booking verification** is a four-item gate on every direct reservation:

| Check | Source | Done by |
|---|---|---|
| Government ID verified, name matches | Happy Guest portal | Kim confirms, records status |
| Booker 25 or older | ID | Kim |
| Rental agreement signed and saved | eSignature | Kim |
| Happy Guest portal check-in complete | Happy Guest | Kim |

The **Send access code** button is disabled until all four are green. Reminder templates (initial request, missing agreement, incomplete portal, verification completed) are one click. Unresponsive or refusing guests escalate to the Owner; Kim cannot cancel or promise a refund from this screen.

---

## 4. Check-in day and check-out day

**Source:** Check-In Day & Check-Out Day SOP, Access Codes & Keys SOP, Early Check-In and Late Check-Out SOPs and policies, Guest Messaging Response Times policy.

**Check-in flow per arrival**

1. Readiness gate: turnover status must be **Passed, Guest Ready**. If not, the guest-facing status is "we'll confirm shortly" and the code stays locked.
2. Verification gate: screening done, direct-booking four checks (if direct), platform requirements met.
3. Pre-arrival message (template in the SOP) with check-in time, address or portal link, parking, Wi-Fi.
4. Access code: pulled from the access register for this reservation, dates verified, active period checked. Sent via Hospitable. "Code sent" timestamp recorded. Never copied from an old reservation; the UI only offers the code assigned to this reservation.
5. Arrival check after check-in time. Follow-up template if no confirmation.
6. Access issue path: confirm right property and keypad, verify code and activation, contact maintenance or access contact, escalate immediately if the guest cannot get in. Replacement code only from the register.

**Check-out flow per departure**

1. Checkout reminder the evening before (template).
2. Late checkout requests: calendar check, same-day arrival check, policy (free until 11 AM, $50 to 12 PM, max 2 PM, otherwise book the night), cleaner availability, Owner approval if the policy needs it. Approved time written back to the reservation and pushed to the cleaner schedule.
3. Departure confirmation after checkout time, via message, then Ring camera and Schlage lock history as the Turnover Process SOP describes. Follow-up template if silent. Never send cleaners in while guests are inside.
4. Confirmed departure flips the turnover to **Checked out** and notifies the assigned cleaner with any late-checkout or damage notes.

**Early check-in:** only offered after cleaning and inspection are complete, per the Turnover Process SOP. The button does not exist before that.

**Response times** (policy, pending confirmation): general and reservation changes within 1 hour in coverage hours; check-in, check-out, cleaning and maintenance within 15 minutes during active support; urgent safety, security and access immediately. The PMS measures first-response time per conversation from Hospitable timestamps and shows it on the Today board.

---

## 5. Turnovers, cleaning and inspection

**Source:** Cleaner Scheduling and Schedule Changes SOP, Sending Cleaning Schedule to Cleaners SOP, Cleaning Turnover Process SOP, Cleaning Checklist (A22), Turnover Inspection & Sign-Off SOP.

**Turnover pipeline** per departing reservation:

```
Scheduled → Checked out → Cleaners notified → Cleaning in progress → Cleaning done
   → Pending inspection → In progress → Failed, corrections required → Reinspection required
   → PASSED, GUEST READY
```

Only **Passed, Guest Ready** unlocks the next guest's access code. "The cleaner's completion message does not automatically mean the property has passed inspection."

**Cleaner scheduling**
- Standard checkout: clean the same day. Paid late checkout: clean the next day and block the calendar in Hospitable. No next-day check-in: still clean the same day.
- Schedule changes are requests, not edits. A cleaner proposes original time, new time and reason; Kim confirms; only then does the schedule change. Kim coordinates the inspector and blocks dates in Hospitable to stop a last-minute booking landing on an uncleaned house.
- Monday calendar: every Monday the PMS generates the month's cleaning calendar per property (property, date, checkout and check-in, notes) and posts it to the cleaners' Slack channel. Changes during the week (new booking, cancellation, date change, same-day turnover, special request) post as updates automatically from Hospitable events.
- Cleaner cancels within 24 hours of checkout: the record shows the backup cleaner contact, then the local Facebook group step, then escalate to the Owner.

**Monitoring the clean** (A22 today: Slack photos and videos, Ring, Schlage history)
- Cleaner arrival confirmed from lock history where available.
- Photos and videos from the Slack channel attach to the turnover record. Kim or an automation reviews them; anything that stands out becomes a maintenance ticket or inventory flag with one tap.
- Cleaner turnover report (inventory SOP format: LOW, OUT, LINENS, DAMAGE) is parsed by Claude. Items update the inventory; damage lines open maintenance tickets. No report within 2 hours of the scheduled clean end raises an alert.

**Inspection** (Macie at A22, `inspector` role, mobile)
- Checklist sections from the SOP: General, Bedrooms, Bathrooms, Kitchen and Dining, Living and Amenities, Safety and Access, Exterior. Every item pass or fail with optional note.
- Required photos: each bedroom, each bathroom, kitchen and dining, living areas, entry and exterior, key amenities, any defect close-up. The form will not submit without them.
- Failed items create corrective tasks assigned to cleaner, maintenance or Macie herself, with a deadline derived from the next check-in. Reinspection required before pass.
- **What stops a check-in** (the SOP's list: locks, access, safety hazards, unclean sleeping or bathroom areas, pests, odors, no usable beds, major plumbing or electrical, incomplete clean, missing photos) is a hard block. Minor items can be escalated for a management waiver; the inspector cannot waive on her own.
- Sign-off records inspector, time, photos, corrections verified.

---

## 6. Maintenance and vendors

**Source:** Escalation SOP, Vendor Management & Spend Authority SOP, Maintenance Log SOP (ClickUp, to be migrated), Water Leak Sensor SOP, Wi-Fi Troubleshooting SOP, Bugs Gnats & Flies SOP.

**Ticket**: property, area, issue, reported by (guest, cleaner, inspector, sensor), photos before, vendor, estimate, approval status, work done, photos after, cost, receipt, status. Statuses: Open, Vendor contacted, Scheduled, Awaiting approval, In progress, Done, Verified.

- Guest-reported issues always ask for a photo first (script in the Guest Requests SOP). Kim does not promise a repair time before the vendor confirms, and never admits fault.
- Macie first: if she can fix it during inspection, assign to her. Otherwise vendor.
- **Spend authority**: estimate under $200 and routine: Kim authorizes. Over $200 or non-routine: Awaiting approval, goes to the CEO queue. Disputed invoice: cannot be marked paid.
- Before and after photos required to close, matching the Escalation SOP's ClickUp rule.
- Vendor directory: name, scope, spend limit, contacts, properties, season check (verify active at the start of each season). Quarterly performance summary is built from tickets.
- Property tech runbooks (YoLink leak sensor reset, Wi-Fi troubleshooting, pest treatment schedule) link from the ticket type.

---

## 7. Inventory and restock

**Source:** Inventory & Restock SOP v2 (draft, 2026-11-16), Amazon Business Card SOP, Receipt Filing SOP.

- One item record per product per property: category, current qty, target qty, reorder at (default 50 percent of target until set), restock flag, auto-order flag, frequency, vendor, cost, link, notes. Imported from the ClickUp Product Inventory & Restock List.
- Cleaners post the LOW/OUT template in the property's Slack channel. Claude matches short names (TP, PT, DW pods, AA) to items, sets Restock = Yes, updates qty when a number is given, and flags anything it cannot match for a human. It never guesses.
- **Restock Needed** list grouped by vendor so one order covers all properties. Check the owner's closet first.
- OUT plus a check-in within 48 hours: urgent alert to Kim.
- Auto-order items flagged only if OUT twice in 30 days.
- Order form shows the correct Amazon card (3266 Maine, 4473 general, per-property cards as created), enforces the $200 limit, records cost and expected delivery, status Ordered then Received. Receipt filed and linked.
- Monthly full count on the 1st. Claude compares count to reported and ordered quantities and flags big gaps.

---

## 8. Access codes and keys

**Source:** Access Codes & Keys SOP, Emergency & Lockout SOP, Smart Lock Low-Battery SOP (ClickUp).

**Access register**: property, lock, credential reference (never the full code in plain view; stored encrypted, revealed on click with an audit log), type (guest, staff, vendor, master), holder, active from, active to, assigned by, status.

- Guest codes: created or recorded per reservation after verification, expire at checkout or approved late checkout. Extension only with an approved reservation change.
- Staff and vendor codes: individual, property-scoped, time-boxed, CEO-authorized.
- **Departure checklist** when a staff member or vendor leaves: list every credential they held, revoke, collect keys, change shared codes they knew, reset exposed masters, update register. Triggered automatically when a user is deactivated.
- Lockbox and backup key custody log.
- Incidents: lost key, exposed code, suspected unauthorized access. Treated as security incidents with an escalation to the CEO.
- Lockout runbook per property: troubleshooting steps, backup access, after-hours contact. Never send master codes to guests.
- Battery status from the lock system where available; otherwise the seasonal checklist prompts the swap.

---

## 9. Guest issues, escalation and the EOD digest

**Source:** Escalation SOP, Guest Requests & Complaints SOP, A22 Inquiry Handling SOP, Guest Recovery policy, Handling Guest Reviews SOP.

**Incident record**: property, reservation, type, reported at, channel, summary, photos, what Kim did, guest-facing status, escalation (to whom, when, decision), recovery offered, resolution, follow-up, in EOD digest yes/no.

**Escalation matrix in the UI** (the SOP table, made interactive). Picking an incident type shows Kim's allowed actions, the approved script, and whether escalation is required:

| Type | Kim does | Escalates when |
|---|---|---|
| Maintenance | Script, vendor, ticket with photos | No fix found or vendor unavailable; otherwise EOD digest |
| Cleanliness | Photo first, review, send cleaners or partial cleaning-fee refund | Highly upset, unresolvable, compensation requested, recurring |
| Noise sensor alert | Approved noise message | Unresolved, hostile, threatens to leave |
| Guest threatens to leave | No refund. "Flagged to the property manager." | Always, ASAP |
| Accident or injury | Call, express concern, no admission of fault | Always, immediate call |
| Party | No-party script | Always |
| Extra guests, not a party | Within capacity and disclosed: add to reservation, no charge | Looks like undisclosed party guests |
| Airbnb policy or resolution | Do not respond on Airbnb. Forward. | Always, ASAP |
| Cleaner no-show within 24h | Backup cleaner, then Facebook group | No backup found |
| Direct booking asked during OTA stay | Decline politely, stay on platform, log it | Repeated |
| 1 to 4 star review | Do not respond. Screenshot. | Always, within 24h |
| PriceLabs anomaly | Screenshot and note | Revenue team, CC CEO |
| Negative or rude message | Do not respond emotionally. Copy to CEO. Holding script if CEO unavailable. | Always |
| Discount request | Direct: 10 percent code. OTA: smart-pricing script, no manual rate change. | Returning-guest rate |

**Guest recovery**: Kim may offer cleaning-fee refund, late checkout, percentage off for a missing amenity, free mid-stay clean, or a local gift card (Gemini Café at A22). Anything else is an approval request.

**911 banner** on every incident screen: fire, health emergency, gas leak, carbon monoxide, serious safety issue. Call emergency services first. Then call the owner. Emergency contact order per property: A22 Owner → Khushali → business partners; Samaya Owner → Khushali; any property, if unreachable: house manager or head cleaner.

**Reviews**: Hospitable's AI review and reply are the default. No issues: edit and publish. Guest with significant issues: write factual review from the incident log, use delay, escalate if unsure.

**EOD digest**: assembled from today's incidents marked "digest", the maintenance and inventory activity, and the email action summary. Format per property: issue, action, resolution, follow-up. Kim edits and sends to Slack.

---

## 10. Cancellations, refunds and damage claims

**Source:** Cancellation and Refund Handling SOP, Cancellation & Refunds policy, Filing a Happy Guest Damage Protection Claim SOP, Damage Breakage & Deposits policy.

**Cancellation**: identify channel, compute refund tier (Airbnb: 100 percent 30+ days, 50 percent at 7 days, none inside 7; Direct: 100 percent within 24 hours of acceptance, 50 percent until 7 days before), apply if standard, document. Any exception request is an approval. Kim cannot tell a guest an exception will be approved.

**Damage claim tracker**: reservation, damage, photos (before repair), replacement quote, Happy Guest deadline for that reservation (varies), claim submitted date, status, outcome. Reminder before the deadline. Labor is not claimable; the form says so. Up to $5,000 per stay.

---

## 11. Lost and found

**Source:** Lost & Found Handling SOP and policy.

Record: property, item, photo, date found, found by, reservation, storage location, guest contacted, response, status, resolution (shipped, collected, donated, disposed with authorization). Guest message template. Shipping cost confirmed before dispatch. Special handling list (perishable, hazardous, medication) routes to the CEO. Never discard without authorization.

---

## 12. Pricing

**Source:** PriceLabs Reporting SOP, Pricing Changes SOP, Revenue Meeting Prep SOP.

- Read-only PriceLabs view per property: current min and max, stay rules, recommended vs actual rate, occupancy.
- **Change request**: property, setting, current value, proposed value, dates, reason, expected impact. Goes to the CEO queue. After approval Kim implements in PriceLabs, confirms saved and synced, and the log entry completes itself with the approval reference. "Do not assume that access to PriceLabs means permission to modify pricing."
- Anomaly flag: screenshot and note, sent to the revenue team with the CEO copied.
- Weekly data pack generated for the revenue meeting.

---

## 13. Finance within Kim's authority

**Source:** Vendor Management SOP, Receipt Filing SOP, Amazon Business Card SOP, Email Management money rules.

- Pay under $200 routine with the virtual card. Log the receipt at time of receipt.
- Bills to pay list from the Gmail label, with property tag. Never urgent, never "paid" while unpaid.
- Receipt upload: the PMS names the file (`YYYY-MM-DD_Property_Vendor_ExpenseType_Amount.pdf`), files it in Drive, and marks it for Baselane matching (done by the CEO or bookkeeper).
- Baselane itself is not visible to the ops role.

---

## 14. Email triage

**Source:** Email Management SOP (Business Inbox) v1.5.

The Gmail label system, surfaced in the PMS through the Gmail API:

- **Action labels**: `_1_Urgent_Today`, `_2_Yash_Reply`, `_3_Yash_Read`, `_4_Kim`, `_5_Waiting_On_Others`. Kim applies all five, clears only `_4_` and `_5_` (and `_2_` after the owner has replied).
- **Filing folders** 00 to 12 plus 99_Legacy, and property tags `00_Properties/Altitude22 | Samaya` on every property email.
- **Tripwires** that always go to the owner: Khushali, Baselane, eSignature requests, attorneys and lenders, words like termination, denied, past due, final notice, claim, lawsuit, legal, any bill over $200, 1 to 4 star reviews and platform resolution emails, unrecognized security alerts. The PMS highlights these in the triage view.
- Decision tree as a guided flow for unlabelled mail.
- Daily: unlabelled count, open `_4_Kim`, `_5_Waiting` older than 3 business days.
- Viktor's automations (urgent ping, 5 PM reminder, filed-without-action audit, newsletter promotion, Friday top 3) move into the PMS in Phase 5. Phase 2 of the email SOP (Viktor pre-sorts the obvious, never Baselane) becomes a Claude job with Kim spot-checking.
- Nothing gets deleted. The PMS has no delete button for mail.

---

## 15. Seasonal open and close

**Source:** Seasonal Open/Close SOP, Winter Preparation SOP (A22), Seasonal Amenities policy.

Per-property checklist generated on **October 1** (exterior and winter protection, plumbing, heating, seasonal amenities, access and lock batteries) and **May 1** (exterior and grounds, plumbing, HVAC, pool and outdoor amenities, access). Each task: assignee or vendor, target date, status (Not started, Scheduled, In progress, Waiting on vendor, Needs approval, Completed, Blocked), photos, verification. A22 pool: closed Labor Day, opened Memorial Day, never advertised until confirmed safe. Guest-facing amenity info updated when availability changes.

---

## 16. Property launch tracker

**Source:** New Property Launch SOP.

For Samaya, then any future house: the list of required policies, SOPs and reference docs, each with status (Not started, In progress, Pending information, Pending owner approval, Approved, Published), owner, last updated, Drive link. Property information checklist (occupancy, times, parking, pets, smoking, quiet hours, amenities and seasons, emergency contacts and shutoffs, locks and backup keys, cleaning and inventory needs, pricing and cancellation terms). Launch readiness check at the end.

---

## 17. What Kim's dashboard does not show

Ad spend and ad performance. Baselane balances and payouts. The owner lead CRM. Other users' tasks unless assigned to her. Master credentials. User management. Integration secrets.
