/**
 * Content calendar sample data (M23). Posts are generated relative to the
 * current week. Fictional until the Meta, TikTok, Pinterest and Threads
 * integrations land.
 */
import { addDays, at, startOfWeek } from '../utils/dates';

export const PLATFORMS = [
  { id: 'instagram', label: 'Instagram', icon: 'instagram', tone: 'pink', publish: 'Publishes directly' },
  { id: 'facebook', label: 'Facebook', icon: 'facebook', tone: 'blue', publish: 'Publishes directly' },
  { id: 'tiktok', label: 'TikTok', icon: 'tiktok', tone: 'ink', publish: 'Draft to app' },
  { id: 'pinterest', label: 'Pinterest', icon: 'pinterest', tone: 'coral', publish: 'Manual pin' },
  { id: 'threads', label: 'Threads', icon: 'threads', tone: 'green', publish: 'Publishes directly' },
];

export const PLATFORM = Object.fromEntries(PLATFORMS.map((p) => [p.id, p]));

export const STATUSES = [
  { id: 'idea', label: 'Idea', tone: '' },
  { id: 'draft', label: 'Draft', tone: 'yellow' },
  { id: 'review', label: 'Ready for review', tone: 'pink' },
  { id: 'declined', label: 'Declined', tone: 'lilac' },
  { id: 'scheduled', label: 'Scheduled', tone: 'blue' },
  { id: 'publishing', label: 'Publishing', tone: 'green' },
  { id: 'published', label: 'Published', tone: 'ink' },
  { id: 'failed', label: 'Failed', tone: 'coral' },
];

export const STATUS = Object.fromEntries(STATUSES.map((s) => [s.id, s]));

export const FORMATS = {
  reel: { label: 'Reel', icon: 'video' },
  carousel: { label: 'Carousel', icon: 'image' },
  photo: { label: 'Photo', icon: 'camera' },
  video: { label: 'Video', icon: 'video' },
  pin: { label: 'Pin', icon: 'pin' },
  text: { label: 'Text', icon: 'message' },
  story: { label: 'Story', icon: 'sparkle' },
  link: { label: 'Link', icon: 'link' },
};

/** Formats each platform accepts; the first is the default. */
export const PLATFORM_FORMATS = {
  instagram: ['reel', 'carousel', 'photo', 'story'],
  facebook: ['photo', 'video', 'link', 'carousel'],
  tiktok: ['video'],
  pinterest: ['pin'],
  threads: ['text', 'photo'],
};

/** Account handles shown in the post mockups. Edit here when a handle changes. */
export const HANDLES = {
  a22: { instagram: 'altitude22maine', facebook: 'Altitude 22', tiktok: 'altitude22maine', threads: 'altitude22maine', pinterest: 'Altitude 22 Maine' },
  samaya: { instagram: 'samayasedona', facebook: 'Samaya Sedona', tiktok: 'samayasedona', threads: 'samayasedona', pinterest: 'Samaya Sedona' },
  brand: { instagram: 'nirvanastays', facebook: 'Nirvana Stays', tiktok: 'nirvanastays', threads: 'nirvanastays', pinterest: 'Nirvana Stays' },
};

export const PROPS = {
  a22: { id: 'a22', short: 'A22', name: 'Altitude 22' },
  samaya: { id: 'samaya', short: 'SAM', name: 'Samaya' },
  brand: { id: 'brand', short: 'Brand', name: 'Nirvana Stays' },
};

function post(id, dayOffset, [h, m], platform, format, title, property, status, extra = {}) {
  const day = addDays(startOfWeek(new Date()), dayOffset);
  return {
    id,
    platform,
    format,
    title,
    property: PROPS[property],
    status,
    start: at(day, h, m),
    duration: extra.duration ?? 60,
    caption: extra.caption ?? '',
    campaign: extra.campaign,
    owner: extra.owner ?? 'Kim',
    ugc: extra.ugc ?? false,
    error: extra.error,
    assets: extra.assets ?? 1,
    checks: status === 'draft' || status === 'idea' ? {} : { logo: true, voice: true, tag: true, ugc: true },
  };
}

/** Posts in the current week and the surrounding weeks. */
export const POSTS = [
  // Last week (published history)
  post('p-1', -7, [9, 0], 'instagram', 'reel', 'Sunrise over Bethel from the deck', 'a22', 'published', { caption: 'First light at 22 degrees. Coffee is on.', campaign: 'Winter weekends' }),
  post('p-2', -6, [12, 0], 'facebook', 'photo', 'Hot tub, snow, silence', 'a22', 'published', { campaign: 'Winter weekends' }),
  post('p-3', -5, [15, 0], 'pinterest', 'pin', 'Red rock interiors: our Sedona living room', 'samaya', 'published'),
  post('p-4', -4, [10, 0], 'tiktok', 'video', 'POV: you booked the whole lodge', 'a22', 'published'),
  post('p-5', -3, [18, 0], 'threads', 'text', 'What a named host actually does on turnover day', 'brand', 'published'),
  post('p-6', -2, [11, 0], 'instagram', 'carousel', 'Three trails within 20 minutes of Samaya', 'samaya', 'failed', { error: 'Media URL returned 403 at publish time', campaign: 'Local insider' }),

  // This week
  post('p1', 0, [9, 0], 'instagram', 'reel', 'Turnover day at Altitude 22', 'a22', 'published', { caption: 'Maria has the lodge guest-ready by 2. Here is how.', campaign: 'Behind the host' }),
  post('p2', 0, [12, 0], 'threads', 'text', 'Why we cap A22 at 19 guests', 'a22', 'published', { campaign: 'Behind the host' }),
  post('p3', 0, [17, 0], 'pinterest', 'pin', 'Bunk room ideas for big groups', 'a22', 'scheduled'),
  post('p4', 1, [10, 0], 'facebook', 'photo', 'Sedona in late November light', 'samaya', 'scheduled', { campaign: 'Local insider' }),
  post('p6', 2, [9, 0], 'instagram', 'carousel', 'Guest photos: Thanksgiving at the lodge', 'a22', 'review', { ugc: true, caption: 'Shared with permission from the Okafor family.' }),
  post('p7', 2, [13, 0], 'threads', 'text', 'Our take on the "luxury" word', 'brand', 'draft'),
  post('p8', 2, [18, 0], 'facebook', 'video', 'Walkthrough: Samaya casita', 'samaya', 'scheduled'),
  post('p9', 3, [9, 30], 'instagram', 'story', 'Thanksgiving morning at A22', 'a22', 'scheduled', { campaign: 'Winter weekends' }),
  post('p10', 3, [11, 0], 'pinterest', 'pin', 'Desert table setting, Thanksgiving edition', 'samaya', 'draft'),
  post('p11', 3, [16, 0], 'tiktok', 'video', 'Hot tub after the hike', 'a22', 'draft', { campaign: 'Winter weekends' }),
  post('p12', 4, [10, 0], 'instagram', 'reel', 'Black Friday: direct booking perks', 'brand', 'scheduled', { campaign: 'Direct booking push' }),
  post('p13', 4, [10, 0], 'facebook', 'link', 'Black Friday: direct booking perks', 'brand', 'scheduled', { campaign: 'Direct booking push' }),
  post('p14', 4, [15, 0], 'threads', 'text', 'Three questions to ask before booking a group house', 'brand', 'idea'),
  post('p17', 6, [10, 0], 'facebook', 'photo', 'Sunday checkout view', 'a22', 'idea'),
  post('p18', 6, [17, 0], 'tiktok', 'video', 'Trend: "nobody tells you" lodge edition', 'a22', 'idea'),

  // Next week
  post('p+1', 7, [9, 0], 'instagram', 'reel', 'December at the lodge: what to pack', 'a22', 'draft', { campaign: 'Winter weekends' }),
  post('p+2', 8, [12, 0], 'threads', 'text', 'Sedona in December is the secret season', 'samaya', 'idea'),
  post('p+4', 11, [15, 0], 'pinterest', 'pin', 'Holiday table at Altitude 22', 'a22', 'idea'),
];

/** Posting cadence targets per platform per week (lives in Settings later). */
export const CADENCE = {
  instagram: 4,
  facebook: 3,
  tiktok: 3,
  pinterest: 2,
  threads: 3,
};

export const SOCIAL_HOURS = Array.from({ length: 11 }, (_, i) => 8 + i); // 08 .. 18

export const CHECKLIST_BRAND = [
  { id: 'logo', label: 'Correct logo variant (primary feed, submark stories)' },
  { id: 'voice', label: 'Caption passes brand voice, no banned words' },
  { id: 'tag', label: 'Property tagged, location correct' },
  { id: 'ugc', label: 'UGC permission recorded (who, when, how)' },
];

export const TRENDS = [
  { id: 'tr1', date: '2026-11-18', platform: 'tiktok', trend: '"Nobody tells you" voiceover format', use: 'Lodge edition for A22, bunk room reveal', property: 'A22' },
  { id: 'tr2', date: '2026-11-18', platform: 'instagram', trend: 'Slow-pan interior Reels with ambient audio', use: 'Samaya living room at golden hour', property: 'SAM' },
  { id: 'tr3', date: '2026-11-04', platform: 'threads', trend: 'Host confession threads', use: 'Turnover-day honesty posts', property: 'Brand' },
];

export const ACCOUNT_STATS = [
  { platform: 'instagram', handle: '@nirvanastays', followers: 4820, delta: 0.031, engagement: 0.047, reach7d: 18400 },
  { platform: 'facebook', handle: 'Nirvana Stays', followers: 2110, delta: 0.008, engagement: 0.021, reach7d: 6200 },
  { platform: 'tiktok', handle: '@nirvanastays', followers: 1930, delta: 0.092, engagement: 0.083, reach7d: 27100 },
  { platform: 'pinterest', handle: 'nirvanastays', followers: 640, delta: 0.012, engagement: 0.014, reach7d: 9900 },
  { platform: 'threads', handle: '@nirvanastays', followers: 870, delta: 0.054, engagement: 0.039, reach7d: 3100 },
];

export function postsOn(date, posts = POSTS) {
  return posts.filter((p) => p.start.toDateString() === date.toDateString());
}
