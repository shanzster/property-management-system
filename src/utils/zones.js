/**
 * Time zones for the content calendar.
 *
 * A post is scheduled on the home's own clock, because that is when its
 * audience sees it: Altitude 22 runs on Eastern time, Samaya on Arizona time
 * (MST all year, no daylight saving). The team works from the Philippines, so
 * every post time is shown with its Philippine equivalent beside it.
 */
export const PH_ZONE = 'Asia/Manila';

export const ZONE_OF = {
  a22: 'America/New_York',
  samaya: 'America/Phoenix',
  brand: 'America/New_York',
};

/** Where each home's clock is read: shown next to its time so nobody has to remember which zone is which. */
export const PLACE_OF = {
  a22: 'Bethel',
  samaya: 'Sedona',
  brand: 'Bethel',
};
export const placeOf = (property) => PLACE_OF[typeof property === 'string' ? property : property?.id] ?? PLACE_OF.brand;

export const ZONE_LABEL = {
  'America/New_York': 'ET',
  'America/Phoenix': 'MST',
  'Asia/Manila': 'PH',
  'America/Los_Angeles': 'PT',
  'Asia/Kolkata': 'IST',
};

export const ZONE_NAME = {
  'America/New_York': 'Eastern time',
  'America/Phoenix': 'Arizona time (MST, no daylight saving)',
  'Asia/Manila': 'Philippine time',
  'America/Los_Angeles': 'Pacific time',
  'Asia/Kolkata': 'India time',
};

/** The zone a property posts in. Accepts the id or the PROPS record. */
export const zoneOf = (property) => ZONE_OF[typeof property === 'string' ? property : property?.id] ?? ZONE_OF.brand;
export const zoneLabel = (tz) => ZONE_LABEL[tz] ?? tz;
export const zoneName = (tz) => ZONE_NAME[tz] ?? tz;

const formatters = new Map();
function partsFormatter(tz) {
  if (!formatters.has(tz)) {
    formatters.set(tz, new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', weekday: 'short',
    }));
  }
  return formatters.get(tz);
}

/** The wall clock in `tz` at the instant `date`: { y, m, d, h, min, weekday }. */
export function partsIn(date, tz) {
  const o = {};
  partsFormatter(tz).formatToParts(date).forEach((p) => { if (p.type !== 'literal') o[p.type] = p.value; });
  return { y: Number(o.year), m: Number(o.month), d: Number(o.day), h: Number(o.hour) % 24, min: Number(o.minute), weekday: o.weekday };
}

/** The instant at which the wall clock in `tz` reads y-m-d h:min (m is 1-based). */
export function zonedDate(y, m, d, h, min, tz) {
  const want = Date.UTC(y, m - 1, d, h, min);
  let guess = want;
  for (let i = 0; i < 3; i++) {
    const p = partsIn(new Date(guess), tz);
    const got = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    if (got === want) break;
    guess += want - got;
  }
  return new Date(guess);
}

const pad = (n) => String(n).padStart(2, '0');
export const dateStrIn = (date, tz) => { const p = partsIn(date, tz); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };
export const hhmmIn = (date, tz) => { const p = partsIn(date, tz); return `${pad(p.h)}:${pad(p.min)}`; };
export const fmtTimeIn = (date, tz) => date.toLocaleTimeString([], { timeZone: tz, hour: 'numeric', minute: '2-digit' });
export const fmtDateIn = (date, tz, opts = { weekday: 'short', month: 'short', day: 'numeric' }) => date.toLocaleDateString([], { timeZone: tz, ...opts });

/** "9:00 AM ET · 10:00 PM PH". When the Philippines is already on the next day, its weekday is added. */
export function fmtTimePair(date, tz) {
  const sameDay = dateStrIn(date, tz) === dateStrIn(date, PH_ZONE);
  const ph = sameDay ? fmtTimeIn(date, PH_ZONE) : `${fmtDateIn(date, PH_ZONE, { weekday: 'short' })} ${fmtTimeIn(date, PH_ZONE)}`;
  return `${fmtTimeIn(date, tz)} ${zoneLabel(tz)} · ${ph} PH`;
}

/** "Fri, Nov 27 · 9:00 AM ET · 10:00 PM PH" */
export const fmtWhenPair = (date, tz) => `${fmtDateIn(date, tz)} · ${fmtTimePair(date, tz)}`;

export const postZone = (post) => zoneOf(post.property);
export const fmtPostTime = (post, date = post.start) => fmtTimePair(date, postZone(post));
export const fmtPostWhen = (post, date = post.start) => fmtWhenPair(date, postZone(post));

/**
 * A Date whose *local* getters (getHours, getDate…) read the wall clock of
 * `tz` at the instant `date`. Lets a grid that thinks in local time show a
 * home's day instead of the browser's. Round-trip with fromWallClock.
 */
export function wallClock(date, tz) {
  const p = partsIn(date, tz);
  return new Date(p.y, p.m - 1, p.d, p.h, p.min, date.getSeconds());
}

/** The instant at which `tz` reads what `wall` reads on the local clock. Inverse of wallClock. */
export const fromWallClock = (wall, tz) => zonedDate(wall.getFullYear(), wall.getMonth() + 1, wall.getDate(), wall.getHours(), wall.getMinutes(), tz);
