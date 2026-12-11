/**
 * "12 Days of Christmas" mini series for Altitude 22: twelve Instagram
 * carousels, one a day from Dec 13 to Dec 24 (2026), loaded into the shared
 * content calendar (Firestore `socialPosts`) and logged on the Christmas
 * campaign.
 *
 *   node --env-file=.env scripts/add-christmas-series.mjs [--dry]
 *
 * Every post carries a slide-by-slide plan for Canva, a ready caption and
 * hashtags, the Christmas campaign and a 4P pillar. Ids are deterministic
 * (s-a22-<yyyymmdd>-12days), so running this again refreshes the brief and
 * keeps whatever the app owns (status, caption edits, media, comments…), the
 * same rule the sheet import follows. Times are 3:00 pm Eastern, the
 * calendar's carousel slot (4:00 am the next morning in the Philippines).
 */
import { initializeApp } from 'firebase/app';
import { collection, doc, getDocsFromServer, getFirestore, setLogLevel, writeBatch } from 'firebase/firestore';
import { mergeImported } from '../src/data/calendarImport.js';
import { zonedDate, zoneOf } from '../src/utils/zones.js';

const dry = process.argv.includes('--dry');
const PROPERTY = 'a22';
const TZ = zoneOf(PROPERTY);
const SERIES = '12 Days of Christmas';
const CAMPAIGN = 'Christmas';
const [HOUR, MINUTE] = [15, 0];
const TAGS = '#altitude22 #sundayriver #bethelmaine #skihouse #groupgetaway #12daysofchristmas #mainecabin #nirvanastays';
const SIGN_OFF = 'Together has never been this fun.';

/**
 * Series template (same on every day so the grid reads as one set):
 *  · Slide 1 is the hook. "12 Days of Christmas · Day N" badge top left in
 *    Higed, hook line in Higed, Day N/12 progress dots along the bottom.
 *  · Body slides: one idea per slide, Antic for body copy, a brand photo or
 *    one of the people illustrations (public/brand/a22) per slide.
 *  · Last slide is always the CTA plus the small Altitude 22 wordmark, the
 *    tagline "Nineteen beds. One mountain." and "Day N of 12".
 */
const DAYS = [
  {
    day: 13, pillar: 'PLACE', hookType: 'Pattern interrupt', objective: 'Awareness', slides: 6,
    title: 'Day 1 of 12: three hundred Santas just skied past our front door',
    cta: 'Save this for next year\'s Santa Sunday',
    concept: 'Day 1 lands on Santa Sunday at Sunday River. Open the series on the mountain, then bring it home to the lodge.',
    plan: [
      'Slide 1 · Hook: "Day 1 of 12 · Three hundred Santas just skied past our front door." Photo: Santa Sunday crowd at South Ridge (shoot this morning or use last year\'s frame).',
      'Slide 2 · "Every year, 300+ registered Santas ski down Broadway at Sunday River. Spectators welcome at South Ridge by 11."',
      'Slide 3 · "Eight minutes later you are back at the lodge." Photo: exterior-day.jpg.',
      'Slide 4 · "Hot tub seats six. The sauna takes the rest." Photo: sauna.jpg.',
      'Slide 5 · "This is Day 1. Twelve days, twelve things the lodge does for a Christmas crew. Follow along."',
      'Slide 6 · CTA: "Save this for next year\'s Santa Sunday." Wordmark + tagline + Day 1 of 12.',
      'Design: series template, red-and-white only on this one as a nod to the Santas. Film 15s of the Santas for a Reel cut later.',
    ],
    caption: `Day 1 of 12. Three hundred Santas just skied down Broadway at Sunday River, and we had the best seat in Bethel for it: eight minutes away, with a hot tub waiting.\n\nFor the next twelve days we are posting one thing a day that Altitude 22 does for a Christmas crew. Nineteen beds, seven bedrooms, one mountain. Day 1 is the mountain itself.\n\nSave this one for next year\'s Santa Sunday.\n\n${SIGN_OFF}`,
    extraTags: '#santasunday #decemberinmaine',
  },
  {
    day: 14, pillar: 'PLACE', hookType: 'Demonstration', objective: 'Consideration', slides: 6,
    title: 'Day 2 of 12: six cars, one plowed driveway, nobody circling for parking',
    cta: 'Send this to whoever is driving',
    concept: 'Arrival day. The unglamorous logistics that make a 19-person Christmas work: parking, plowing, ski storage, who sleeps where.',
    plan: [
      'Slide 1 · Hook: "Day 2 of 12 · Six cars. One plowed driveway. Nobody circling for parking." Photo: exterior-twilight.jpg with cars in the drive if we have it.',
      'Slide 2 · "The driveway fits six cars and is plowed before you arrive." Overpacker illustration.',
      'Slide 3 · "Skis and boots go in the ski storage by the door, not in the living room."',
      'Slide 4 · "Three floors, seven bedrooms. The sleeping plan is sorted before anyone unpacks." Floor plan graphic (the three floors stacked).',
      'Slide 5 · "First one in lights the wood stove." Photo: living.jpg.',
      'Slide 6 · CTA: "Send this to whoever is driving." Wordmark + Day 2 of 12.',
    ],
    caption: `Day 2 of 12. Arrival day for a nineteen-person Christmas is where most group trips fall apart: three cars circling for parking, skis in the hallway, and a two-hour argument about who sleeps where.\n\nAt Altitude 22 the driveway fits six cars and is plowed before you pull in. Ski storage is by the door. Three floors and seven bedrooms mean the sleeping plan is sorted before anyone unpacks.\n\nSend this to whoever is driving.\n\n${SIGN_OFF}`,
    extraTags: '#skitrip #familychristmas',
  },
  {
    day: 15, pillar: 'PERSON', hookType: 'Identity-based', objective: 'Engagement', slides: 7,
    title: 'Day 3 of 12: to the person who planned everyone\'s Christmas trip',
    cta: 'Tag your Ringleader',
    concept: 'The Ringleader: the unpaid travel coordinator. Make them feel seen, then show how one house with one booking makes their job easier.',
    plan: [
      'Slide 1 · Hook: "Day 3 of 12 · To the person who planned everyone\'s Christmas trip." Ringleader illustration, large.',
      'Slide 2 · "You made the group chat. You chased the deposits. You know who is vegetarian."',
      'Slide 3 · "You have three Airbnb tabs open and none of them sleep more than eight."',
      'Slide 4 · "One house. One booking. Nineteen beds." Photo: exterior-day.jpg.',
      'Slide 5 · "Seven bedrooms and a bunk room that sleeps eight, so the sleeping chart writes itself." Photo: bunkroom.jpg.',
      'Slide 6 · "Eight minutes to Sunday River. One less thing to coordinate."',
      'Slide 7 · CTA: "Tag your Ringleader. They deserve the primary bedroom." Wordmark + Day 3 of 12.',
    ],
    caption: `Day 3 of 12 is for the Ringleader. The one who made the group chat in August, chased the deposits, and knows who is vegetarian.\n\nThey have three Airbnb tabs open and none of them sleep more than eight. We built Altitude 22 for them: one house, one booking, nineteen beds across seven bedrooms and a bunk room, eight minutes from Sunday River.\n\nTag your Ringleader. They deserve the primary bedroom.\n\n${SIGN_OFF}`,
    extraTags: '#grouptrip #tripplanner',
  },
  {
    day: 16, pillar: 'PLACE', hookType: 'Storytelling', objective: 'Engagement', slides: 6,
    title: 'Day 4 of 12: the room the cousins fight to sleep in',
    cta: 'Save for the cousins',
    concept: 'The bunk room, the signature shot. Not "here is the bunk room" but what happens in it at 11pm on Christmas Eve.',
    plan: [
      'Slide 1 · Hook: "Day 4 of 12 · The room the cousins fight to sleep in." Photo: bunkroom.jpg, full bleed.',
      'Slide 2 · "Eight bunks. One room. Zero cousins on the couch."',
      'Slide 3 · "11pm: the parents are upstairs, the bunk room is still awake." Headliner or Card Shark illustration.',
      'Slide 4 · "It sits on the ground floor next to the rec room, so the noise stays down there." Floor 1 of the floor plan.',
      'Slide 5 · "7am: the Trailblazer is already up for first tracks." Trailblazer illustration.',
      'Slide 6 · CTA: "Save this for the cousins." Wordmark + Day 4 of 12.',
    ],
    caption: `Day 4 of 12. Every family Christmas has the cousins who want to stay up and the parents who want them to stop. Altitude 22 solves it with a floor.\n\nThe bunk room sleeps eight and sits on the ground floor next to the rec room, so the 11pm card game stays downstairs and the grown-ups upstairs get to sleep. In the morning the Trailblazer is first out the door for Sunday River.\n\nSave this one for the cousins.\n\n${SIGN_OFF}`,
    extraTags: '#bunkroom #cousins',
  },
  {
    day: 17, pillar: 'PHILOSOPHY', hookType: 'Contrarian', objective: 'Awareness', slides: 7,
    title: 'Day 5 of 12: why we built one house for 19 instead of three for 6',
    cta: 'Share with the family group chat',
    concept: 'The why. Three rentals is three group chats and three kitchens; one roof is one Christmas. Talking-head energy, text led, few photos.',
    plan: [
      'Slide 1 · Hook: "Day 5 of 12 · Why we built one house for 19 instead of three for 6." Plain type on the deep brand colour, no photo.',
      'Slide 2 · "Three rentals means three kitchens, three thermostats and three group chats about who is driving to whose place."',
      'Slide 3 · "Christmas is the people in the next room, not across town."',
      'Slide 4 · "So: three floors under one roof. Grandparents on the main floor, bedroom and full bath, no stairs after dinner." Floor 2 of the floor plan.',
      'Slide 5 · "Parents upstairs, kids in the bunk room. Everyone meets at the big table." Photo: dining.jpg.',
      'Slide 6 · "Eight minutes to Sunday River for the skiers. A wood stove for everyone else." Photo: living.jpg.',
      'Slide 7 · CTA: "Share this with the family group chat." Wordmark + Day 5 of 12.',
    ],
    caption: `Day 5 of 12 is the why. Most families end up splitting Christmas across three rentals because nothing sleeps nineteen. That is three kitchens, three thermostats and three group chats about who is driving to whose place.\n\nWe built Altitude 22 as one roof instead. Grandparents on the main floor with a bedroom and full bath, no stairs after dinner. Parents upstairs. Kids in the bunk room. Everyone meets at the big table, and the skiers are eight minutes from Sunday River.\n\nShare this with the family group chat.\n\n${SIGN_OFF}`,
    extraTags: '#multigenerational #familyreunion',
  },
  {
    day: 18, pillar: 'PLACE', hookType: 'Benefit-driven', objective: 'Conversion', slides: 6,
    title: 'Day 6 of 12: six in the hot tub, the rest in the sauna',
    cta: 'Save for après',
    concept: 'After the slopes. Hot tub seats six, barrel sauna, wood stove, deck. The reward after a December day at Sunday River.',
    plan: [
      'Slide 1 · Hook: "Day 6 of 12 · Six in the hot tub. The rest in the sauna." Photo: sauna.jpg at blue hour, steam if possible.',
      'Slide 2 · "Last run at Sunday River: 4pm. Hot tub: 4:08pm."',
      'Slide 3 · "The hot tub seats six." Soaker illustration.',
      'Slide 4 · "The barrel sauna takes the next shift." Photo: sauna.jpg detail.',
      'Slide 5 · "Wood stove inside for the Napper." Napper illustration + living.jpg.',
      'Slide 6 · CTA: "Save this for après." Wordmark + Day 6 of 12.',
    ],
    caption: `Day 6 of 12. Last run at Sunday River is around 4pm. The hot tub at Altitude 22 is eight minutes away, so call it 4:08.\n\nThe hot tub seats six. The barrel sauna takes the next shift. The wood stove inside is for whoever skipped the slopes and has no regrets.\n\nSave this for après.\n\n${SIGN_OFF}`,
    extraTags: '#apresski #hottub',
  },
  {
    day: 19, pillar: 'PARTICIPATION', hookType: 'Question', objective: 'Engagement', slides: 7,
    title: 'Day 7 of 12: Winterfest is today. Drone show or supper club?',
    cta: 'Vote in the comments, then send it to the crew',
    concept: 'Winterfest Weekend at Sunday River (ugly sweater party, drone show, supper club) and the start of Christmas Week. A this-or-that carousel the group can argue about.',
    plan: [
      'Slide 1 · Hook: "Day 7 of 12 · Winterfest is today. Drone show or supper club?" Photo: night sky over the mountain or deck.jpg at dusk.',
      'Slide 2 · "Sunday River\'s Winterfest Weekend: ugly sweater party, drone show, supper club. All on one Saturday."',
      'Slide 3 · This or that: "Ugly sweater party / early night in the hot tub."',
      'Slide 4 · This or that: "Drone show from the mountain / cards at the big table." Card Shark illustration.',
      'Slide 5 · This or that: "Supper club / the Chef cooks for nineteen." Chef illustration + kitchen.jpg.',
      'Slide 6 · "Christmas Week at Sunday River runs Dec 19 to Jan 3. The lodge is eight minutes from all of it." Sean: add any open nights here if the calendar has them.',
      'Slide 7 · CTA: "Vote in the comments, then send it to the crew." Wordmark + Day 7 of 12.',
    ],
    caption: `Day 7 of 12, and it is Winterfest Weekend at Sunday River: an ugly sweater party, a drone show and a supper club, all on one Saturday. Christmas Week starts today and runs through Jan 3.\n\nSo, your group: drone show or supper club? Ugly sweaters or an early hot tub? Cards at the big table or the Chef cooking for nineteen?\n\nVote in the comments, then send it to the crew. The lodge is eight minutes from all of it.\n\n${SIGN_OFF}`,
    extraTags: '#winterfest #thisorthat',
  },
  {
    day: 20, pillar: 'PERSON', hookType: 'Listicle', objective: 'Engagement', slides: 10,
    title: 'Day 8 of 12: every Christmas ski trip has these 8 people',
    cta: 'Tag the Sleepyhead',
    concept: 'The cast. Eight of the brand\'s people illustrations, one per slide, each with the one line everyone recognises. Highest share potential in the series.',
    plan: [
      'Slide 1 · Hook: "Day 8 of 12 · Every Christmas ski trip has these 8 people." Four illustrations peeking in from the edges.',
      'Slide 2 · The Trailblazer: "Up at 6 for first tracks. Texts the group chat a photo of the empty lift line."',
      'Slide 3 · The Sleepyhead: "Has not seen a first track in their life. Owns the bunk room top bunk."',
      'Slide 4 · The Chef: "Took over the kitchen built for twenty on night one. Will not be stopped."',
      'Slide 5 · The Soaker: "Hot tub at 4:08pm. Still there at 7."',
      'Slide 6 · The Card Shark: "Runs the big table after dinner. Takes everyone\'s cash."',
      'Slide 7 · The Headliner: "Found the rec room speaker. There is now a playlist."',
      'Slide 8 · The Overpacker: "Brought three coats for a four-day trip. Needed all of them."',
      'Slide 9 · The Sentimental: "Took the group photo on the deck. Cried a little."',
      'Slide 10 · CTA: "Tag the Sleepyhead." Wordmark + tagline + Day 8 of 12.',
      'Design: each illustration on its brand colour, name in Higed, one line in Antic. Use the SVGs in public/brand/a22/illustrations/people.',
    ],
    caption: `Day 8 of 12. Every Christmas ski trip has the same eight people, whichever family it is.\n\nThe Trailblazer, up at 6 for first tracks. The Sleepyhead, who owns the top bunk. The Chef, who took over the kitchen built for twenty on night one. The Soaker, in the hot tub from 4:08 until dinner. The Card Shark running the big table. The Headliner with the rec room playlist. The Overpacker with three coats. The Sentimental, taking the group photo on the deck.\n\nNineteen beds means all eight fit under one roof. Tag the Sleepyhead.\n\n${SIGN_OFF}`,
    extraTags: '#skisquad #tagyourfriends',
  },
  {
    day: 21, pillar: 'PARTICIPATION', hookType: 'Question', objective: 'Engagement', slides: 7,
    title: 'Day 9 of 12: the longest night of the year. Would your group survive it under one roof?',
    cta: 'Send this to the group chat and find out',
    concept: 'Winter solstice. A "would your group survive" quiz across the lodge: one question per slide, the last slide scores it.',
    plan: [
      'Slide 1 · Hook: "Day 9 of 12 · Tonight is the longest night of the year. Would your group survive it under one roof?" Photo: exterior-twilight.jpg.',
      'Slide 2 · "Q1: Nineteen of you, one kitchen built for twenty. Who cooks?"',
      'Slide 3 · "Q2: Hot tub seats six. Who gets bumped?"',
      'Slide 4 · "Q3: The Card Shark wants one more hand at the big table. It is 1am. Who folds?"',
      'Slide 5 · "Q4: The Trailblazer sets a 6am alarm for Sunday River. Who actually gets up?"',
      'Slide 6 · "Q5: The wood stove goes out at 3am. Who notices?"',
      'Slide 7 · Score + CTA: "Answered all five without a fight? You would survive. Send this to the group chat and find out." Wordmark + Day 9 of 12.',
    ],
    caption: `Day 9 of 12, and tonight is the longest night of the year. Fifteen hours of dark, nineteen people, one roof. Would your group make it?\n\nFive questions in the slides: who cooks in a kitchen built for twenty, who gets bumped from a six-seat hot tub, who folds at 1am, who actually gets up for first tracks, and who notices when the wood stove goes out.\n\nSend this to the group chat and find out.\n\n${SIGN_OFF}`,
    extraTags: '#wintersolstice #groupchat',
  },
  {
    day: 22, pillar: 'PERSON', hookType: 'Benefit-driven', objective: 'Conversion', slides: 6,
    title: 'Day 10 of 12: to whoever is cooking Christmas dinner for 19',
    cta: 'Tag your Chef',
    concept: 'The Chef and the kitchen built for twenty. The big table with no kids\' table. Practical: counter space, oven, seating.',
    plan: [
      'Slide 1 · Hook: "Day 10 of 12 · To whoever is cooking Christmas dinner for nineteen." Chef illustration over kitchen.jpg.',
      'Slide 2 · "The kitchen was built for twenty. Not a galley with a hot plate."',
      'Slide 3 · "Counter space for three people prepping at once, and a fridge that takes the whole shop." Photo: kitchen.jpg detail.',
      'Slide 4 · "One table. Everybody. No kids\' table in the hallway." Photo: dining.jpg.',
      'Slide 5 · "The deck is right there for the cook who needs air." Photo: deck.jpg.',
      'Slide 6 · CTA: "Tag your Chef." Wordmark + Day 10 of 12.',
    ],
    caption: `Day 10 of 12 is for the Chef. The one who said "I will just do the turkey" and is now feeding nineteen.\n\nThe kitchen at Altitude 22 was built for twenty: room for three people prepping at once and a fridge that takes the whole shop. The big table seats everyone, so there is no kids' table in the hallway. And the deck is right outside when the cook needs air.\n\nTag your Chef. Then help them with the dishes.\n\n${SIGN_OFF}`,
    extraTags: '#christmasdinner #bigtable',
  },
  {
    day: 23, pillar: 'PHILOSOPHY', hookType: 'Storytelling', objective: 'Awareness', slides: 6,
    title: 'Day 11 of 12: the whole point of nineteen beds',
    cta: 'Save this for next Christmas',
    concept: 'Christmas Eve Eve. The emotional case, told quietly: nobody drives back to a hotel, the morning after, the deck fits everyone. Mostly photos, short lines.',
    plan: [
      'Slide 1 · Hook: "Day 11 of 12 · The whole point of nineteen beds." Photo: exterior-twilight.jpg, lights on in every window.',
      'Slide 2 · "Nobody drives back to a hotel at the end of the night." Photo: living.jpg.',
      'Slide 3 · "The last conversation happens on the stairs, not in a parking lot."',
      'Slide 4 · "The morning after: everyone at the big table, same kitchen, same coffee." Photo: dining.jpg.',
      'Slide 5 · "The deck fits everyone for the one photo you will keep." Photo: deck.jpg + Sentimental illustration.',
      'Slide 6 · CTA: "Save this for next Christmas." Wordmark + tagline + Day 11 of 12.',
    ],
    caption: `Day 11 of 12. The whole point of nineteen beds is not the number. It is that nobody drives back to a hotel at the end of the night.\n\nThe last conversation happens on the stairs, not in a parking lot. The morning after, everyone is at the same big table with the same coffee. And the deck fits all of you for the one photo you will keep.\n\nSave this for next Christmas.\n\n${SIGN_OFF}`,
    extraTags: '#familychristmas #onemountain',
  },
  {
    day: 24, pillar: 'PLACE', hookType: 'Social proof', objective: 'Conversion', slides: 8,
    title: 'Day 12 of 12: Merry Christmas from Altitude 22',
    cta: 'Link in bio for New Year\'s and 2027 dates',
    concept: 'Christmas Eve sign-off. Recap the twelve days on one grid slide, thank the followers, point to New Year\'s Eve at South Ridge (Dec 31), Christmas Week through Jan 3, and next year\'s Christmas.',
    plan: [
      'Slide 1 · Hook: "Day 12 of 12 · Merry Christmas from Altitude 22." Photo: exterior-twilight.jpg with snow, warm grade.',
      'Slide 2 · Recap grid: the twelve slide-1 covers in a 3x4 grid, "Twelve days, one lodge".',
      'Slide 3 · "Thank you for following along. Nineteen beds, seven bedrooms, one mountain."',
      'Slide 4 · "If you read this from a three-Airbnb Christmas: next year, one roof."',
      'Slide 5 · "Christmas Week at Sunday River runs through Jan 3." Photo: deck.jpg.',
      'Slide 6 · "New Year\'s Eve at South Ridge is Dec 31. Eight minutes from the lodge."',
      'Slide 7 · "Christmas 2027 dates open now." Sean: confirm the booking link and whether 2027 Christmas week is actually open before publishing.',
      'Slide 8 · CTA: "Link in bio for New Year\'s and 2027 dates." Wordmark + tagline + Day 12 of 12.',
    ],
    caption: `Day 12 of 12. Merry Christmas from Altitude 22 and from all of us at Nirvana Stays.\n\nTwelve days, one lodge: three hundred Santas, a plowed driveway, the Ringleader, the bunk room, one roof instead of three, the hot tub at 4:08, Winterfest, the eight people on every trip, the longest night, the Chef, and the whole point of nineteen beds.\n\nIf you read this from a three-Airbnb Christmas: next year, one roof. Christmas Week at Sunday River runs through Jan 3 and New Year's Eve at South Ridge is Dec 31. Link in bio for New Year's and 2027 dates.\n\n${SIGN_OFF}`,
    extraTags: '#merrychristmas #christmaseve #newyearseve',
  },
];

const now = new Date().toISOString();
const posts = DAYS.map((d, i) => ({
  id: `s-${PROPERTY}-202612${d.day}-12days`,
  platform: 'instagram',
  format: 'carousel',
  title: d.title,
  status: 'draft',
  start: zonedDate(2026, 12, d.day, HOUR, MINUTE, TZ).toISOString(),
  duration: 60,
  caption: d.caption,
  plan: [`${SERIES} · Day ${i + 1} of 12 · ${d.slides} slides.`, d.concept, '', ...d.plan].join('\n'),
  hashtags: `${TAGS} ${d.extraTags}`.trim(),
  campaign: CAMPAIGN,
  pillar: d.pillar,
  owner: 'Sean',
  ugc: false,
  assets: d.slides,
  checks: {},
  media: [],
  links: [],
  comments: [],
  approval: null,
  publishedAt: null,
  permalink: null,
  property: PROPERTY,
  series: SERIES,
  brief: {
    slot: 'Carousel', hookId: `XMAS-${String(i + 1).padStart(2, '0')}`, hookType: d.hookType, fourP: d.pillar, objective: d.objective,
    broll: null, concept: `${d.concept} (${d.slides} slides)`, goal: CAMPAIGN, cta: d.cta,
    source: `${SERIES} series · scripts/add-christmas-series.mjs`, importedAt: now,
  },
}));

console.log(`${posts.length} ${SERIES} carousels for ${PROPERTY}, ${posts[0].start} to ${posts.at(-1).start}`);
posts.forEach((p) => console.log(` ${p.id}  ${p.start}  ${p.assets} slides  ${p.pillar.padEnd(13)} ${p.title}`));
if (dry) { console.log('dry run, nothing written'); process.exit(0); }

const fb = process.env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }
  : null;
if (!fb) { console.error('VITE_FIREBASE_* missing: run with node --env-file=.env'); process.exit(1); }

setLogLevel('silent');
const db = getFirestore(initializeApp(fb, 'series'));
const col = collection(db, 'socialPosts');
const giveUp = setTimeout(() => { console.error(`Firestore ${fb.projectId} did not answer in 30s.`); process.exit(1); }, 30000);

const existing = new Map((await getDocsFromServer(col)).docs.map((d) => [d.id, d.data()]));
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
let created = 0;
let updated = 0;
const batch = writeBatch(db);
for (const p of posts) {
  const was = existing.get(p.id);
  if (was) updated += 1; else created += 1;
  batch.set(doc(col, p.id), clean(mergeImported(p, was)));
}

// Log the series on the Christmas campaign once, so Yash sees it in the campaign drawer.
const campaigns = await getDocsFromServer(collection(db, 'campaigns'));
const xmas = campaigns.docs.find((c) => c.data().name === CAMPAIGN && (c.data().property ?? 'a22') === PROPERTY);
const logLine = `${SERIES}: 12 Instagram carousels in the calendar, one a day Dec 13 to Dec 24, 3pm Eastern. Each post has the slide plan, caption and hashtags; design in Canva, then send for review.`;
if (xmas && !(xmas.data().updates ?? []).some((u) => u.text === logLine)) {
  const entry = { id: `up-${Date.now().toString(36)}`, date: '2026-12-12', text: logLine, by: 'Sean', at: now };
  batch.set(xmas.ref, { updates: [entry, ...(xmas.data().updates ?? [])] }, { merge: true });
  console.log(`logged on campaign "${CAMPAIGN}" (${xmas.id})`);
} else if (!xmas) console.log(`no "${CAMPAIGN}" campaign found for ${PROPERTY}; posts still carry campaign "${CAMPAIGN}"`);

await batch.commit();
clearTimeout(giveUp);
console.log(`done: ${created} created, ${updated} updated (brief refreshed, app edits kept)`);
process.exit(0);
