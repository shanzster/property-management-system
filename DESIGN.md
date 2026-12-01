# Nirvana Stays PMS: Design Direction

| | |
|---|---|
| **Scope** | Everything under `/pms` (the command center). The public booking site keeps its own look. |
| **Reference** | Three dashboard screenshots supplied 2026-11-25: a cream "intelly" clinic dashboard (home), its week schedule (calendar grid), and a lavender "TimeFrame" calendar (sidebar + week grid layout). |
| **Font** | Poppins, loaded from Google Fonts. Weights 400, 500, 600, 700. |
| **Tokens** | `src/pages/pms/pms-theme.css`. Every page uses the tokens; no page defines its own colors. |

---

## 1. The feel in one paragraph

A short-term-rental command center. Graphite surfaces, warm off-white type, one yellow accent, and the pastels demoted to status colours: a green LED means a home is occupied, a yellow one means a turnover is running, blue means a guest is arriving. The live strip at the top (clock, date, one pill per home) is on every page, so the console always says what the three houses are doing right now. Panels are quiet, numbers are tabular and dense, colour is never decoration. Everything is rounded, nothing has a hard shadow. Poppins throughout.

The earlier cream look survives as a skin (`data-skin="cream"`, toggled from the dev switcher). Every component is written against the tokens below, so a page never knows which skin it is on.

## 2. Palette

Tokens live in `src/pages/pms/pms-theme.css`. The console skin is the default; the cream column is what the same token becomes under `[data-skin="cream"]`.

| Token | Console | Cream | Used for |
|---|---|---|---|
| `--cc-bg` | `#0E1013` | `#F7F1E6` | Page canvas |
| `--cc-paper` | `#161920` | `#FFFFFF` | Panels, tables, pills |
| `--cc-beige` / `--cc-beige-2` | `#1C2027` / `#252A33` | `#EFE9DD` / `#E6DFD1` | List rows, secondary surfaces, hover |
| `--cc-raise` | `#2A303A` | `#FFFFFF` | A lighter block inside a panel (used through `color-mix`) |
| `--cc-line` | `#272C35` | `#E3DCCF` | Hairlines |
| `--cc-text` / `--cc-text-2` / `--cc-muted` | `#ECEBE6` / `#A9A79F` / `#73726C` | `#141414` / `#55524C` / `#8B867D` | Body, secondary, meta |
| `--cc-ink` / `--cc-on-ink` | `#ECEBE6` / `#0E1013` | `#141414` / `#FFFFFF` | The strong fill: primary buttons, active segment, selected day, "today" |
| `--cc-side*` | `#121419`, hairline `#22262E` | `#141414` | The sidebar surface and its text; active link is yellow-on-yellow-tint (console) or cream pill (cream) |
| `--cc-yellow` | `#F2D34F` | same | The accent: create button, lettermark, active nav icon, "needs you" |
| `--cc-pink` / `--cc-green` / `--cc-blue` / `--cc-coral` / `--cc-lilac` | `#F3B9D2` / `#B5BF6A` / `#B9CBF2` / `#F5B7A5` / `#D5CCEF` | `#F7C5DB` / `#AEB864` / … | Status colours on chips, dots, LEDs, icon tiles, calendar pills. Text on them is always `--cc-on-pastel` (`#141414`). |
| `--cc-*-soft` | paper with 9–10% of the colour mixed in | light tints | Panel fills for `tone="yellow"` etc. In the console skin a tinted panel also gets a 1px ring in its colour. |
| `--cc-red-text`, `--cc-*-deep` | coral / the pastels | `#B4432A`, `#D6679B`, `#7F9BE0`, `#D9826A` | Coloured text and small dots on surfaces |

**Rules.** Text on a strong pastel is `--cc-on-pastel`; text everywhere else is `--cc-text`. Overlays are `color-mix(in srgb, var(--cc-text) N%, transparent)` for "ink at N%" and `color-mix(in srgb, var(--cc-raise) N%, transparent)` for "a lighter block", never raw rgba. The sidebar is the one place that uses literal white overlays, because it is dark in both skins.

**Budget per screen.** Chrome carries the yellow accent (lettermark, create button, active nav) and nothing else. A page gets at most four tinted panels (the stat row) plus one in the rail; everything else is paper or beige. Status colour lives on small things.

### Property series

| Property | Color |
|---|---|
| Altitude 22 (A22) | `--cc-yellow` |
| Samaya (SAM) | `--cc-pink` |

### Social platform series

| Platform | Card color | Note |
|---|---|---|
| Instagram | `--cc-pink` | Publishes directly |
| Facebook | `--cc-blue` | Publishes directly |
| TikTok | `--cc-ink` (on-ink text) | Draft upload, VA finishes in app |
| Pinterest | `--cc-coral` | Manual pin with reminder task |
| Threads | `--cc-green` | Added 2026-11-25; publishing path to confirm |

In the console skin, calendar and kanban cards in a series colour render as a tinted card with a 3px edge in that colour instead of a solid fill, so a busy week does not turn into a colour grid.

### Content status chips

Idea (beige) → Draft (yellow) → Ready for review (pink) → Scheduled (blue) → Publishing (green) → Published (ink) · Failed (coral).

## 3. Type

- Family: Poppins everywhere in the PMS.
- Page greeting / title: 34px, weight 500, letter-spacing -0.02em (`Good morning, Sean`).
- Section titles inside cards: 18px, weight 600.
- Big numbers: 26px, weight 500 (`14 pers`). Their unit or label sits beneath in 11px uppercase muted, 0.06em tracking.
- Body: 14px / 1.5. Meta: 12px muted.
- Nav items: 13.5px weight 500. Active item gets a 3px yellow bar on its left edge and turns to full white.

## 4. Shape and depth

- No outer frame. The canvas is the page; the sidebar and the content sit directly on it.
- Sidebar: `--cc-side` column with a hairline, 232px wide, full viewport height with a 10px gap top, bottom and left (sticky, so it never scrolls with the page). 20px radius. Collapses to 68px of icons; a small circular chevron on its right edge toggles it. The Nirvana Stays arch mark (`public/nirvanastays-mark.svg`, 2026-12-01; it replaced the yellow "n" and is also the favicon and the app icon) with the wordmark and a tiny "Command center" caption, then a yellow 10px-radius button for the role's one-click create (New post / New reservation / New task). Groups carry small uppercase tracked labels. Links are 36px rows: a bare icon and label; the active link is yellow text on a yellow tint with a yellow icon tile (cream skin: a cream pill with ink text). Counts are quiet pills, tinted only when they mean "waiting on you". The foot is the signed-in person (avatar, name, role, this week's score for Sean and Kim) and a square log-out button.
- Radii: panels 16px, tiles 12px in the console skin (20 / 14 in cream). Pills stay 999px.
- Pastel panels: 20px radius, no border, no shadow.
- White panels: 20px radius, 1px `--cc-line` border.
- List rows and event cards: 14px radius on beige.
- Chips and buttons: pill (999px).
- Icon buttons: 36px circle, white with hairline everywhere, including the top bar.
- Shadows: none, except the floating "now" time chip on calendars (`--cc-shadow-float`). In the console skin every panel carries a 1px inset ring (`--cc-line`, or its colour for tinted panels) instead.

## 5. Layout

```
┌ frame ────────────────────────────────────────────────────────────┐
│ ┌ sidebar ┐  ┌ top bar: (pink search) [ input   In: chip chip ] ● ● ● ┐ │
│ │ wordmark│  │                                                       │ │
│ │ General │  │  Greeting (h1)                        ┌ right rail ┐  │ │
│ │  · Dash │  │  lede                                 │ mini month │  │ │
│ │  · ...  │  │  ┌ pastel ┐ ┌ pastel ┐                │ Add event  │  │ │
│ │ Market. │  │  └────────┘ └────────┘                │ timeline   │  │ │
│ │ Tools   │  │  ┌ list ──┐ ┌ detail (pink) ┐         └────────────┘  │ │
│ │ Log out │  └───────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────┘
```

- Sidebar 232px expanded, 68px collapsed, 10px off the viewport edge. Content area has a 24px gutter on the left and 28px on the right. Right rail 300px, present on Dashboard; other pages use the full width.
- Grid gap 16px between panels. Panels in a row share height.
- Under 1100px the right rail drops below the content. Under 1180px a left rail (filters, mini month) drops *below* the main content.
- **Phones (860px and under, 2026-12-01).** The sidebar is gone. A fixed bottom bar on the sidebar's dark surface carries the role's four main pages (`TABS_BY_ROLE` in `src/data/roles.js`: Home, Calendar, Campaigns, Chat for Marketing; Home, Schedule, Stays, Chat for Operations; Home, Approvals, Calendar, Chat for CEOs) plus **More**, which lifts the full navigation up as a sheet of icon tiles (three per row, group labels, the quick-create button, the signed-in person and log out). The active tab is yellow on a yellow tint, counts sit as badges on the icon. The top bar keeps a yellow brand mark, the search pill and the account / bell / settings circles; the live status strip moves to a second row that scrolls sideways (PH clock, Bethel, Sedona, the home LEDs, TEAM) so the home clocks are always one glance away. Detail drawers rise from the bottom as sheets with rounded top corners; the post editor is full screen; toasts and the dev switcher sit above the bar. Everything fixed to a screen edge adds the phone's safe-area insets, inputs are 16px so iOS never zooms, and the content calendar opens on the day list (the week scrolls sideways, the month shows dots). Side gutters are 16px.
- **Installable (PWA, 2026-12-01).** `public/manifest.webmanifest` (name Nirvana, start at `/pms`, standalone, dark theme colour, the Nirvana Stays arch mark (`public/nirvanastays-mark.svg`, dark green tile, bone arch, yellow door) rasterised into `public/icons`, shortcuts to the calendar, chat and campaigns) and `public/sw.js` (caches the shell and hashed assets; `/api`, Firestore and other origins are never cached; navigations are network-first so deploys show up). `src/services/install.js` registers the worker in production builds and exposes `useInstall()`: an **Install app** row above the sidebar foot (and in the phone's More sheet) opens Chrome's or Edge's native prompt, or on iPhone Safari shows the Share → Add to Home Screen steps. The row disappears once the PMS runs standalone.

## 6. Components

**Top bar.** A compact search pill (magnifier inside, scope chips at its right end, active one is ink), then the **live status strip**: a clock pill with a pulsing green LED, the time to the second and the date, and one pill per home (`A22 ● Occupied · 8 guests`, `SAM ● Turnover · cleaning · arrival 4:00 PM`). The LED is green for occupied, yellow for a turnover or departure, blue for an arrival, grey for vacant. State comes from `stateFor()` in `src/components/pms/StatusStrip`. Right: hairline circles (account initials, bell with a coral dot, settings for CEOs). Under 1360px the pill details drop, under 1100px only the codes and LEDs stay, under 860px the strip hides.

**Stat panel.** Soft-tint panel with a title ("Occupancy:"), a row of up to three big numbers with uppercase sub-labels, and a mini chart under them (bar sparkline on yellow, line chart on pink, segmented bar on green, stacked blocks on blue). One faint mark in the top-right, in the panel's strong pastel.

**List row.** Beige row: 36px white circle icon, title (600) with meta beneath, pastel time/status chip on the right. Selected row turns pink (reference "Patient's list").

**Detail pane.** Pink panel: title link, meta line, reference chip, facts as a label/value list, chips row for tags.

**Mini month calendar.** Month name in a pink pill between arrows, weekday row MO–SU, numbers in a 7-column grid, selected day is an ink circle, days with events carry a dot, ISO week numbers on the right in small beige chips.

**Timeline.** Time rail on the left (07:00, 07:30…), dashed line at "now" with an ink time chip, beige event cards to the right, the current one on yellow.

**Week schedule grid** (reference image 2). Day tiles as headers (beige, 14px radius, today is ink with white text, weekend tiles lighter with pink text when empty), time rail on the left, dashed "now" line across all columns with a pink time chip on the rail, event cards stacked in each column: beige by default, yellow for the item the user is involved in, blue for group events, pink chip for an in-progress state, ink "Join" / "Open" button at the bottom of an active card. Cards show a 24px circle icon, title (600), place line, time range, and an avatar row for participants.

**Social calendar** (reference image 3, recolored to this palette). Left rail: mini month calendar, a "Platforms" checklist (Instagram, Facebook, TikTok, Pinterest, Threads toggle visibility), a "Pipeline" checklist (status counts). Header: title, lede, two headline stats (posts this week, gaps vs cadence), ink "Add post" button, Daily / Weekly / Monthly segmented control. Grid: white panel, day columns with number + weekday, hour rows, post cards colored by platform, each showing platform icon, title, time, property chip, and status chip. Month view: 6×7 grid with up to three platform-colored pills per cell. **Editing** (localhost, 2026-11-26): posts live in `src/data/socialStore.js`: the Firestore collection `socialPosts` when Firebase is configured (shared by the team, live updates), otherwise localStorage; the calendar starts empty; the marketing dashboard reads the same store. A dot under the Pipeline panel shows the sync state (green live, yellow connecting, coral error with the reason, grey local). Click an empty slot in the week grid to add a post at that time (snapped to 30 min), drag a card to another day or time (15-min snap, a dashed yellow ghost shows the drop time), drag a month pill to another day. The post drawer saves the caption on blur, keeps the brand checklist per post, flags banned words from the home's never-list, and rewrites the caption in the home's voice through `POST /api/rewrite` when the Node API is up (a hint says how to start it otherwise); Edit opens the full form (title, platform, format per platform, home, date, time, status, owner, campaign, assets, UGC, caption), Duplicate copies the post to another platform as a draft, Delete arms for four seconds then deletes. A **Media** block in the drawer attaches frames from the home's Cloudinary folder ("Pick from library" grid, click to toggle, hover a thumbnail to remove). Every change shows a toast at the bottom; moves, deletes and "Clear all" carry an Undo. Under the Pipeline panel: "Clear all" (when there are posts) and, in dev builds only, "Load sample posts". **Approval flow** (2026-11-27): Sean sends a post for review ("Send for review"; status Ready for review, pink ring on the card); Yash or Khush approve it (status Scheduled, green "Approved by" panel in the drawer) or decline it (status Declined, lilac chip, dashed card, coral "Declined by" panel with their note and a "Revise as draft" button) from the drawer or from the CEO Approvals queue; only CEOs can set Scheduled or Declined, the other status chips stay enabled. Each post carries a **Files** list (Drive, Canva, Dropbox links with a label), a **Comments** thread (avatars, approval notes are tinted green or coral) and an approval record; review requests, decisions and publishes also post a system line in the #marketing chat channel. **Open dates** (2026-11-27): when Hospitable is connected the week headers carry a small mark per day (green dot "Guests in", hollow yellow "Open") and month cells a dot next to the number, so Sean plans posts around unsold nights; an "Open dates" rail panel lists the next gaps of two nights or more (home chip, date range, nights, weekend, a coral "Soon" within 14 days) and jumps the month view to them; the Marketing home has the same list as an "Open dates to market" panel whose rows deep-link to `/pms/social?date=YYYY-MM-DD&view=monthly`. An **Approvals** panel in the rail lists what is waiting (click opens the post) and which platforms auto-post. Approved posts either auto-post at their time through the Node API scheduler (a green "Auto-posts" chip under Publishing path when the platform has tokens in `.env`, plus a "Publish now" button) or Sean posts them by hand and clicks "Mark as published", pasting the live link; published posts show a beige panel with the time and an "Open live post" link.

**Team chat** (`/pms/chat/:channel`, every role). Slack-shaped: a 250px paper column with the workspace name and an "N online" chip, the four channels (#marketing, #operations, #general, #announcements; the active one is an ink pill, unread counts are yellow pills and turn coral with an "@n" when you are mentioned, a bell marks the CEO-only channel) and the People list (avatar with a presence dot: green active, yellow away, coral do-not-disturb, hollow grey offline; "Active · in #marketing", "typing in #general…", "last seen 4:12 PM"). The foot is you with a status picker (Automatic / Active / Away / Do not disturb) and the sync dot. The conversation panel: "# channel" title with the channel's purpose, the avatars of who else is looking at it, day dividers, messages grouped by author within five minutes (hover shows the time and a delete × on your own), @mentions as blue chips (yellow when they are you, and the whole message gets a yellow edge), links underlined, system lines (approvals, publishes) in small muted text with a sparkle, a "N new messages" pill when you are scrolled up, a typing line, and a composer (Enter sends, Shift+Enter breaks the line). #announcements shows a locked note instead of the composer for non-CEOs. Presence is a 30-second heartbeat while the PMS is open (`src/data/chatStore.js`); the top bar's status strip carries a TEAM pill with the active count and the faces of who is on, linking to the chat, and the sidebar's Team chat item carries the unread total.

**Bookings** (`/pms/bookings`, Marketing and CEO). Read-only: four stat panels (guests in the house now, arrivals in 7 days, bookings and revenue in the next 30 days, open nights in 90 days), a tinted card per home with its live state, 30-day booked share, revenue MTD and next arrival, then the "Live from Hospitable" table (guest, channel, home, dates, nights, guests, status; past and cancelled behind toggles) beside the "Open dates to market" list. Screening and door codes stay on the Operations Reservations page.

**Tasks and leads.** Tasks (`src/data/taskStore.js`, Firestore `tasks`) and owner leads (`src/data/leadStore.js`, Firestore `leads`) use the same shared-store pattern as the calendar (`src/data/store.js`: Firestore when configured, localStorage otherwise, live across tabs). Tasks: add drawer with assignee, due date, priority, home and linked object; a delete button per row; the Done panel lists closed tasks with a reopen tick and the sync line ("Clear all", dev-only "Load sample tasks"); toasts with Undo. Leads: kanban cards are draggable between stages (the columns show a dashed ring while dragging), clicking a card opens a drawer with the stage select, editable fields and a notes thread; "Add lead" drawer in the page head; the hygiene checklist is one shared doc so the VA's ticks show for everyone. Contacts stay sample until Klaviyo is connected.

**Role homes.** The dashboard route renders a different home per role, same components: CEO (Yash, Khush) gets the command center with the team scorecard strip; Marketing (Sean) opens on a "Your homes" strip (one tinted tile per property: live state LED, local time and weather, occupancy 30d, revenue MTD, posts this week, open inbox items, the season chip and the next arrival; each tile opens the Globe on that home) followed by posting, inbox, ads and email panels with today's posts and replies due; Operations (Kimberly) gets the Today board with turnovers and incidents. Sean and Kimberly see a "Your week so far" panel in their own tone (pink, yellow) with the latest CEO comment.

**Globe** (`/pms/globe`, Marketing and CEO). Left: a paper panel with an orthographic planet drawn with d3-geo (graticule, land in `--cc-globe-land`, a day-night terminator computed from the clock, dashed yellow arcs between the homes, a faint yellow halo). Pins are dots in the property colour with a pulsing ring on the selected one and a code label; drag to spin, scroll to zoom like a map (the point under the cursor stays put, 1× to 40×), double-click to zoom in, − / + / reset buttons, slow idle spin after 8 s. Land is the 50 m world-atlas set so coastlines stay crisp zoomed in. Under the planet, one button per home with its LED state, local time and temperature. Right rail: the selected home's card in its tone (region, coordinates, elevation, occupancy, revenue, next arrival, airport and drive times), then white panels for Season (chip, note, "post this month" ideas), Weather (now, 5-day strip, sunrise/sunset, local time; live from Open-Meteo, sample when offline, the chip in the page head says which) and What's on nearby (days until, dates, demand chip, distance, the marketing angle).

**Homes** (`/pms/homes/:id`, Marketing and CEO). One page per property, A22 / SAM tabs at the top, listing links and a Globe button on the right. Hero: cover photo with the tagline pill in the home's own canvas colour, next to a tinted panel with live state, weather, local time, season, occupancy, revenue, next arrival, check-in, parking, travel, the short rules and amenity chips. **Brand kit**: for Altitude 22 the real kit (copied from `01_Altitude22/01_BRAND_ASSET` into `public/brand/a22`, 2026-11-27): a **Logo suite** panel with the six lockups (Primary, Secondary, Submark, Wordmark, Mountain, Ski 22) in any of the seven brand colours on a Bone / Ink / White background, each with SVG and PNG downloads; **Type** with the real Higed (heading) and Antic (body) files rendered through `@font-face` (`src/pages/pms/brand-fonts.css`) and downloadable; **Palette** from the Quick Brand Guide (Ink #141814, Maroon #3C1518, Olive #444529, Copper #9D642D, Slate #5C757B, Bone #E4DFD6); **Illustrations** (the ten "types of people", the seven objects in any colour, the five add-on icons, click to download); links to the Quick Brand Guide PNG and the Brand Guidelines PDF in the section head. The photo library's sample frames are ten real photos from `02_GALLERY/Andrew_Gallery`, resized to 1600px. Homes without a kit on disk (Samaya) keep the drawn Wordmark (three SVG variants from the brand font and palette), Type samples, Palette swatches and Voice (rules, say / never chips). Then Photo library (the home's Cloudinary folder `<CLOUDINARY_FOLDER>/<id>` with an Upload button and a copy-URL per frame; the sample frames when the API or keys are missing, with a line saying why) and Copy (listing title, description, caption starters, hashtags, all with copy buttons). **The house**: the interactive 3D floor plan in an iframe (`public/floorplans/<id>.html`, themed to the skin through `?theme=` and a postMessage) beside a floor-by-floor room list. Brand content lives in `src/data/brand.js`; A22's `assets` block points at the files under `public/brand/a22`.

**Scorecard.** Big score panel in the person's tone (score out of 100, grade chip, delta vs last week, six-week sparkline), green "Hit this week" and coral "Short of target" panels, a white metric list (mark, label, target and source, value, points, attainment bar), and a beige comments thread in the right rail. CEO comments show the CEO avatar; the person's replies sit on a lighter card. CEOs see a two-card team strip at the top to switch person. No scorecard exists for a CEO.

**Sign-in** (`/pms/login`, 2026-12-01). Split page: the left half is Altitude 22 in a photo chosen by Bethel's hour (`exterior-day` 7am to 4pm, `exterior-twilight` otherwise) with a slow drift, the arch mark and wordmark top-left, and at the foot a greeting for Bethel's time of day, one line with the time there, and the Bethel, Sedona and PH clocks as glass pills. The right half is the form: yellow eyebrow "Staff sign in", "Welcome back", 50px inputs with a yellow focus ring, a yellow Sign in button, the error as a coral panel. Under 900px the photo is a band above the form.

**Segmented control.** Pill group on beige; active segment is ink with white text. Used for Today / Week / Month and Daily / Weekly / Monthly.

**Buttons.** Primary: ink pill, white text, 600. Secondary: white pill with hairline. Ghost: text only. Icon: circle.

**Chips.** 11px, 600, pill. Variants: beige (default), yellow, pink, green, blue, coral, ink.

**Tables.** White panel, 12px uppercase muted header row, 48px rows, hairline between rows, first column 600, status chips in the last column, hover row turns cream.

## 7. Motion

Hover on rows and tiles: background shift only, 120ms. Sidebar collapse: 180ms width. No entrance animations. The dashed "now" line moves with real time.

## 8. Accessibility

- Every pastel passes 4.5:1 with ink text (lightest is blue at 10.9:1).
- Color is never the only signal: chips carry words, platform cards carry the platform icon, event cards carry a type icon.
- All icon buttons have `aria-label`. Calendar grids use `role="grid"` and buttons for days.
- Focus ring: 2px ink outline at 2px offset.

## 9. What is sample data

Every number on every page is fictional until the integrations in `docs/tools.md` land. Pages that read live data later keep the same components; only the data files in `src/data/` change.
