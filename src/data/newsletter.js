/**
 * Newsletter sample data: STR marketing articles digested to a 30-second read.
 * Real digests come from server/summarize.mjs (Claude). Articles arrive from
 * the 11_Learning_Newsletters Gmail label or a pasted link.
 * Sources and articles below are fictional placeholders.
 */
import { addDays, startOfWeek } from '../utils/dates';

export const TOPICS = {
  instagram: { label: 'Instagram', tone: 'pink' },
  tiktok: { label: 'TikTok', tone: 'ink' },
  pinterest: { label: 'Pinterest', tone: 'coral' },
  threads: { label: 'Threads', tone: 'green' },
  facebook: { label: 'Facebook', tone: 'blue' },
  seo: { label: 'SEO', tone: 'yellow' },
  direct: { label: 'Direct bookings', tone: 'yellow' },
  email: { label: 'Email', tone: 'blue' },
  ads: { label: 'Paid ads', tone: 'green' },
  pricing: { label: 'Pricing', tone: '' },
  brand: { label: 'Brand', tone: 'pink' },
  ugc: { label: 'UGC', tone: 'lilac' },
  other: { label: 'Other', tone: '' },
};

const monday = startOfWeek(new Date());
const day = (offset) => addDays(monday, offset);

export const DIGESTS = [
  {
    id: 'n1',
    receivedAt: day(2),
    source: 'Rental Scale-Up',
    title: 'Instagram is quietly favouring carousels again',
    url: 'https://example.com/rental-scale-up/carousels',
    topics: ['instagram', 'ugc'],
    gist: 'Carousel posts are getting more reach than single images this quarter, especially when the first slide is a guest photo.',
    points: [
      'Carousels averaged 1.6x the reach of single photos across 40 STR accounts in October.',
      'Guest-shot first slides outperformed professional ones for saves and shares.',
      'Reels still win for new followers; carousels win for people who already follow you.',
    ],
    forNirvana: 'Turn the Okafor Thanksgiving photos into a 5-slide carousel for A22 with the guest shot first.',
    readSeconds: 30,
    read: false,
    saved: true,
    via: 'label',
  },
  {
    id: 'n2',
    receivedAt: day(2),
    source: 'Skift Short-Term Rental',
    title: 'Direct booking share crossed 30% for owner-operated portfolios',
    url: 'https://example.com/skift/direct-30',
    topics: ['direct', 'email'],
    gist: 'Small owner-operated portfolios now take almost a third of bookings direct, driven by post-stay email and a named host.',
    points: [
      'Repeat guests book direct 3x more often when the first post-stay email comes from a person, not a brand.',
      'A simple "book direct and save the fee" line in the welcome book moved share by 4 points.',
      'Direct share stalls without a working calendar and instant quote on the site.',
    ],
    forNirvana: 'Check the A22 post-stay Klaviyo flow sends from Sean by name, and add the book-direct line to the welcome books.',
    readSeconds: 30,
    read: true,
    saved: false,
    via: 'label',
  },
  {
    id: 'n3',
    receivedAt: day(1),
    source: 'Later Blog',
    title: 'TikTok search is the new Google for weekend trips',
    url: 'https://example.com/later/tiktok-search',
    topics: ['tiktok', 'seo'],
    gist: 'Travellers under 35 search TikTok before Google for "weekend cabin near X", so captions need the place name and the trip type.',
    points: [
      'Videos with the destination in the first three words of the caption ranked for 2x more searches.',
      'On-screen text is indexed; voiceover alone is not.',
      'Three posts per week on one theme beat ten scattered posts for search ranking.',
    ],
    forNirvana: 'Lead TikTok captions with "Bethel Maine lodge" and "Sedona group house", and put the place name on screen.',
    readSeconds: 25,
    read: false,
    saved: false,
    via: 'label',
  },
  {
    id: 'n4',
    receivedAt: day(0),
    source: 'AirDNA Insights',
    title: 'Why shoulder-season ads should sell the place, not the price',
    url: 'https://example.com/airdna/shoulder-ads',
    topics: ['ads', 'pricing'],
    gist: 'Discount-led ads in shoulder season bring price shoppers who cancel; place-led ads bring smaller numbers who stay.',
    points: [
      'Place-led Meta ads had a 38% lower cancellation rate than discount-led ones.',
      'Cost per booking looked worse on place-led ads until cancellations were counted.',
      'The best creative was a 12-second clip of the arrival moment, no text overlay.',
    ],
    forNirvana: 'Re-cut the Samaya PMax creative around arrival at the casita and judge it on net bookings, not cost per click.',
    readSeconds: 30,
    read: false,
    saved: false,
    via: 'label',
  },
  {
    id: 'n5',
    receivedAt: day(-3),
    source: 'Pinterest Business',
    title: 'Pins keep working for 6 months; here is the format that lasts',
    url: 'https://example.com/pinterest/idea-pins',
    topics: ['pinterest'],
    gist: 'Pinterest traffic compounds, and the pins that keep sending clicks are tall, text-light interior shots with a plain title.',
    points: [
      '2:3 vertical images with one room per pin kept 70% of their clicks after 6 months.',
      'Titles that name the room and the style ("mid-century Phoenix living room") outperform clever ones.',
      'Boards per property beat boards per theme for saves.',
    ],
    forNirvana: 'Pin one room per property per week with plain titles; move the Sedona board to a per-property board.',
    readSeconds: 25,
    read: true,
    saved: true,
    via: 'link',
  },
  {
    id: 'n6',
    receivedAt: day(-4),
    source: 'Threads Creator Notes',
    title: 'Host confession posts are the format that travels on Threads',
    url: 'https://example.com/threads/host-confessions',
    topics: ['threads', 'brand'],
    gist: 'Short, honest posts about the unglamorous side of hosting get reposted far more than listing-style posts.',
    points: [
      'Posts starting with "Nobody tells you" or "Turnover day:" earned 4x the reposts.',
      'Replying to every comment in the first hour doubled reach.',
      'Linking to the listing in the post killed reach; put it in a reply instead.',
    ],
    forNirvana: 'Keep the turnover-day honesty series, reply within the hour, and move listing links into the first reply.',
    readSeconds: 20,
    read: true,
    saved: false,
    via: 'label',
  },
  {
    id: 'n7',
    receivedAt: day(-6),
    source: 'Hospitable Blog',
    title: 'Klaviyo for STRs: the three flows that matter',
    url: 'https://example.com/hospitable/klaviyo-flows',
    topics: ['email', 'direct'],
    gist: 'Welcome, post-stay and win-back are the only three flows most STR operators need; the rest dilutes opens.',
    points: [
      'Operators running more than five flows had a 6-point lower open rate on the ones that matter.',
      'The post-stay email should ask for one thing: a review or a rebooking, never both.',
      'Win-back at 9 months with a seasonal hook beat 6 months with a discount.',
    ],
    forNirvana: 'Audit the past-guest rebooking flow at 18% opens; split review-ask and rebooking into separate emails.',
    readSeconds: 30,
    read: true,
    saved: false,
    via: 'label',
  },
  {
    id: 'n8',
    receivedAt: day(-8),
    source: 'Search Engine Journal',
    title: 'Google now shows vacation rentals in local packs',
    url: 'https://example.com/sej/local-packs',
    topics: ['seo', 'direct'],
    gist: 'A verified Business Profile with photos and a booking link can put a rental in the local map pack for "cabin in Bethel".',
    points: [
      'Profiles with 20+ photos and weekly posts showed up in the pack 3x more.',
      'Category must be "Vacation home rental agency" or "Holiday home", not "Lodging".',
      'Reviews on the profile count separately from Airbnb reviews.',
    ],
    forNirvana: 'Create or fix the Business Profile for each home with the booking link to the direct site and 20 photos.',
    readSeconds: 30,
    read: true,
    saved: true,
    via: 'link',
  },
];

/** Fallback digest used when the summarizer API is offline. */
export function sampleDigest(input) {
  const url = input.url ?? '';
  const host = url ? url.replace(/^https?:\/\//, '').split('/')[0] : (input.source || 'Pasted text');
  return {
    title: input.title || (url ? `Article from ${host}` : 'Pasted article'),
    source: host,
    topics: ['other'],
    gist: 'Sample digest. Start the API with `npm run api` and Claude will write the real 30-second version.',
    points: [
      'The summarizer server is not running, so this is placeholder text.',
      'Real digests fetch the article, keep three points, and add one action for Nirvana.',
      'Nothing here comes from the article you added.',
    ],
    forNirvana: 'Run `npm run api` with ANTHROPIC_API_KEY set, then add the link again.',
    readSeconds: 20,
    url: url || null,
    model: null,
  };
}
