/**
 * Content calendar reference data: platforms, statuses, formats, handles and
 * properties. Posts themselves live in socialStore (Firestore / localStorage).
 */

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

export function postsOn(date, posts) {
  return posts.filter((p) => p.start.toDateString() === date.toDateString());
}
