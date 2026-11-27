# Socials: Strategy, Responsibilities and the Content System

| | |
|---|---|
| **Owner** | Sean (direction, budget, quarterly approval) |
| **Executes** | VA / Ops Manager (daily posting, engagement, reporting, liaison with any hired creative team) |
| **Platforms** | Instagram, Facebook, TikTok, Pinterest, Threads (added 2026-11-25; publishing path to confirm, the Meta app that serves Instagram can likely post to Threads) |
| **Source docs** | REFERENCE - ALL - Social Strategy · Content Calendar SOP (ClickUp, to be migrated) · Outreach to Magazines/Letters · Outreach letter to influencers (ClickUp) · Marketing/Reaching Out to Locals (ClickUp) · Brand Story · Weber Co brand guidelines (Drive) |
| **PMS modules** | Content Calendar, Asset Library, Social Inbox, Social Analytics, Approvals (paid social, quarterly direction) |

---

## 1. How social works today (from the Social Strategy reference)

> The VA manages social media execution daily and serves as the bridge between ownership and any creative or social team hired in the future. All content must follow brand guidelines before posting. The Owner does not manage day-to-day social but approves campaign direction quarterly.

**Daily and ongoing**
- Post to Instagram, Facebook, TikTok and Pinterest per the content calendar on a consistent schedule.
- Engage with comments and DMs on all platforms every day. Respond within 24 hours. Escalate negative feedback to the Owner.
- Monitor mentions, tags and user-generated content daily. Reshare approved UGC, always with permission first.
- Research trending audio, formats and short-term-rental content trends every two weeks, especially TikTok and Reels.
- Pinterest boards by property or theme: travel inspiration, interior design, local area.
- Correct brand assets on every post: primary logo for main posts, submark for stories and icons.

**Paid social and reporting**
- Paid campaigns: VA sets up, Owner approves budget and targeting before launch.
- Monthly analytics report: followers, reach, engagement rate, DMs per platform.
- Quarterly strategy review: VA presents data, Owner sets next quarter's direction.
- Monthly coordination with any hired social or creative team: VA briefs, reviews output, approves on-brand work.

**Brand voice** (Brand Story and Escalation SOP): warm, knowledgeable, concise, never generic. Owner-operated framing: a named host, not a company. Local insider knowledge, not a TripAdvisor list. Natural upsell or rebooking moments without being pushy. A22 tone words: warm, playful, confident, clever. Avoid "luxury," "party house," "home away from home."

**Adjacent outreach** (references): letters to magazines, outreach to influencers, reaching out to locals. These are PR and partnership plays that feed the content calendar and the owner lead CRM.

---

## 2. What the PMS adds

The Social Strategy reference lists responsibilities. The marketing plan (section 4.4) specifies a content calendar that actually publishes. This document joins the two.

### 2.1 Content Calendar

Month and week views. Each item: title, caption, first comment (Instagram hashtags), platforms, media from the asset library, property featured, scheduled date and time, status, link, campaign tag, approval state.

Status flow: **Idea → Draft → Ready for review → Scheduled → Publishing → Published** or **Failed** with the error shown.

| Platform | At the scheduled time | Notes |
|---|---|---|
| Instagram (business or creator) | Publishes directly: single image, carousel, Reel | Media must sit at a public URL at publish time. Uploaded to Supabase Storage first. |
| Facebook Page | Publishes directly: photo, video, link post | Same Meta app and token as Instagram. |
| TikTok | Uploads to the account's inbox as a **draft**. The VA finishes in the TikTok app. | Direct post needs a TikTok app audit. Draft mode works without it. |
| Pinterest | Marked **manual** with a reminder task. Pin created by hand. | Pinterest API publishing can be added in Phase 5 if volume justifies it. |

Posting cadence targets live in Settings so the calendar can show gaps: for example, "no Reel scheduled this week" or "Pinterest untouched for 14 days."

### 2.2 Brand check before publishing

Every item passes a checklist before it can move to Scheduled:
- Correct logo variant (primary for feed posts, submark for stories).
- Caption checked against the brand voice. A Claude job rewrites a draft in the property's tone on request (the Escalation SOP already plans "a Claude skill for each property to re-write message in brand tone"). It flags the banned words.
- Property tagged and location correct.
- UGC: permission recorded (who, when, how) before the item can be scheduled. The field is required when the source is marked UGC.

### 2.3 Asset library

Photos and videos tagged by property, room, season, and type (professional shoot, UGC, phone). Commissioned deliverables from photographers and videographers land here (the email SOP routes "finished deliverables" to the owner; the PMS stores them). Reusable across posts and across the ad creative gallery.

### 2.4 Social inbox and engagement

- Comments and DMs from Instagram and Facebook pulled through the Meta API into one list with a 24-hour SLA timer. TikTok comments where the API allows; otherwise a daily reminder task.
- Negative feedback gets an **Escalate to Owner** button that opens an incident, same as a guest complaint.
- Mentions, tags and UGC candidates in a separate feed. "Request permission" creates a templated reply and a pending UGC record.

### 2.5 Trend research log

A lightweight list the VA fills every two weeks: trend, platform, example link, how we could use it, property. Ideas can be promoted straight into the calendar as Idea items. The log shows when the last research entry was made so the cadence is visible.

### 2.6 Paid social

Lives in the Ads section of the marketing dashboard (Meta Ads). The social-specific rule from the reference: no campaign launches without an approval record holding budget and targeting. The approval is in the CEO queue. Once approved, campaign performance appears in Ads alongside Google.

### 2.7 Analytics and reporting

**Daily snapshot per account**: followers, following, posts, engagement rate. From Meta Graph API for Instagram and Facebook, TikTok API for TikTok, Pinterest API for Pinterest (read is simpler than publish).

**Per post after publishing**: likes, comments, saves, shares, reach, impressions, video views. Pulled every 6 hours for posts under 30 days old.

**Monthly social report** (replaces the manual pull): followers, reach, engagement rate, DMs per platform, top posts, posting cadence vs target, response-time SLA hit rate. Feeds the Instagram lines of the monthly performance report (follower count, top post reach).

**Quarterly review pack**: three months of the above plus the trend log and the paid social results. The Owner's direction for next quarter is recorded as a decision in the PMS so the VA has it in writing.

### 2.8 Creative team liaison

When a social or creative team is hired: briefs, deliverable due dates and review status tracked as tasks linked to calendar items. Approved work moves to the asset library. The monthly coordination touchpoint is a recurring task.

---

## 3. Roles

| Action | VA / Ops Manager | CEO |
|---|---|---|
| Create and draft calendar items | Yes | Yes |
| Schedule organic posts | Yes, after the brand check | Yes |
| Publish UGC | Only with permission recorded | Yes |
| Launch paid campaign | Request only | Approves budget and targeting |
| Reply to comments and DMs | Yes, within 24h | Yes |
| Handle negative feedback | Escalate | Decides |
| Monthly report | Prepares | Reads |
| Quarterly direction | Presents data | Sets direction |
| Brief external creative team | Yes | Reviews when asked |

---

## 4. Metrics that matter

| Metric | Why | Target source |
|---|---|---|
| Posting cadence per platform vs plan | The reference asks for consistency | Settings |
| Comment and DM first-response time | 24-hour SLA | Policy |
| Followers and engagement rate per account | Monthly report line | Trend |
| Reach of top post | Monthly performance report line | Trend |
| UGC reshared with permission | Reference requires permission | 100 percent |
| Paid: cost per result, ROAS | Shared with Ads section | Settings targets |
| Direct bookings attributed to social | Ties social to revenue | Attribution rules |

---

## 5. Integrations needed

| Platform | Needs | Setup |
|---|---|---|
| Instagram and Facebook | Meta app in the Nirvana Stays Business Manager, Facebook Login once, long-lived token, Page and Instagram tokens derived | Sean admins the Business Manager with the ad account, Page and Instagram Business account in one place |
| TikTok | TikTok developer app with Login Kit, Content Posting API (draft mode) | TikTok account must be a Business account |
| Pinterest | Pinterest developer app, read scopes first | Business account |
| Supabase Storage | Public media URLs for publishing | Part of Phase 1 |
| Claude API | Brand-tone rewrite and banned-word check | Part of the Node server |

---

## 6. Build order

Phase 4 in the overview. Within it: asset library → calendar UI → Instagram and Facebook publishing → TikTok draft upload → social inbox and SLA → analytics → monthly report → Pinterest read → (Phase 5) Pinterest publish, creative-team workflow.

---

## 7. Open questions

1. Which Instagram and TikTok accounts: one brand account, or one per property? A22 has its own direct site, which suggests per-property handles may already exist.
2. Who is the "named host" voice on social: Sean, or per-property hosts?
3. Is there a hired creative team today, or is that future?
4. Where do the Weber Co brand guidelines live exactly, so the brand check can link to them?
