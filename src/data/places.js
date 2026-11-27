/**
 * Where the three homes are, what season each is in, and what happens nearby.
 * Coordinates and time zones are real. Seasons and event dates are a starting
 * set written by hand (confirm a date before building a campaign on it).
 * Weather is fetched live from Open-Meteo (src/hooks/useWeather.js); the
 * SAMPLE_WEATHER below is only the offline fallback.
 */

export const PLACES = {
  a22: {
    id: 'a22',
    short: 'A22',
    name: 'Altitude 22',
    town: 'Bethel, Maine',
    region: 'Sunday River · Western Maine mountains',
    lat: 44.404,
    lon: -70.791,
    tz: 'America/New_York',
    elevationFt: 730,
    tone: 'yellow',
    airport: 'Portland (PWM) · 1 h 20',
    drive: 'Boston 3 h · Portland 1 h 20',
    seasons: [
      { months: [12, 1, 2], label: 'Ski season', tone: 'blue', note: 'Sunday River is open, weekends sell out. The house is a 19-sleeper ski base.', ideas: ['Ski-in morning video from the deck', 'Group pricing post: 19 beds under one roof', 'Hot tub after the slopes'] },
      { months: [3], label: 'Spring skiing', tone: 'blue', note: 'Soft snow, sunny decks, cheaper lift tickets. Maine Maple Sunday brings families.', ideas: ['Spring skiing deals', 'Maple weekend itinerary'] },
      { months: [4, 5], label: 'Mud season', tone: 'muted', note: 'Lowest demand of the year. Good window for maintenance and owner stays. Push midweek corporate retreats.', ideas: ['Retreat offer for teams', 'Behind-the-scenes refresh content'] },
      { months: [6, 7, 8], label: 'Lake and hiking summer', tone: 'green', note: 'Family reunions, lake days at Songo Pond, Grafton Notch hikes. Mollyockett Day in July.', ideas: ['Family reunion packing list', 'Grafton Notch hike reel', 'Summer group rate'] },
      { months: [9, 10], label: 'Foliage peak', tone: 'coral', note: 'Leaf-peeping drives bookings from late September. Bethel Harvestfest in October.', ideas: ['Foliage drone shot of the valley', 'Harvestfest weekend guide'] },
      { months: [11], label: 'Pre-ski shoulder', tone: 'yellow', note: 'Quiet until Sunday River opens (usually the week before Thanksgiving). Book the holiday weeks now.', ideas: ['Opening-day countdown', 'Christmas week availability post', 'Snowmaking b-roll'] },
    ],
    events: [
      { name: 'Sunday River opening day', start: '2026-11-20', end: '2026-11-20', kind: 'Ski', where: 'Sunday River, Newry', miles: 8, demand: 'high', angle: 'Opening-day reel from the deck. Pin the ski-season rate card.' },
      { name: 'Thanksgiving week', start: '2026-11-23', end: '2026-11-29', kind: 'Holiday', where: 'Bethel', miles: 0, demand: 'high', angle: 'Big-table content: 19 seats, one kitchen. Last-minute direct offer for the Fri–Sun.' },
      { name: 'Christmas and New Year weeks', start: '2026-12-19', end: '2027-01-03', kind: 'Holiday', where: 'Sunday River', miles: 8, demand: 'high', angle: 'Sell out early. Post the tree and the fireplace by 1 Dec.' },
      { name: 'Sunday River Snow Bash', start: '2027-01-16', end: '2027-01-17', kind: 'Festival', where: 'Sunday River', miles: 8, demand: 'medium', angle: 'Live music weekend. Target 20-somethings groups on TikTok.' },
      { name: 'Presidents Day week', start: '2027-02-13', end: '2027-02-21', kind: 'Holiday', where: 'Sunday River', miles: 8, demand: 'high', angle: 'School vacation week for MA/NH. Family ski package email in early January.' },
      { name: 'Maine Maple Sunday', start: '2027-03-28', end: '2027-03-28', kind: 'Festival', where: 'Sugarhouses around Bethel', miles: 5, demand: 'medium', angle: 'Spring skiing + sugarhouse tour itinerary.' },
      { name: 'Mollyockett Day', start: '2027-07-17', end: '2027-07-17', kind: 'Festival', where: 'Bethel Common', miles: 1, demand: 'medium', angle: 'Parade and fireworks. Family reunion weekend hook.' },
      { name: 'Bethel Harvestfest', start: '2027-10-09', end: '2027-10-10', kind: 'Festival', where: 'Bethel', miles: 1, demand: 'high', angle: 'Foliage peak weekend. Book by August.' },
    ],
  },
  samaya: {
    id: 'samaya',
    short: 'SAM',
    name: 'Samaya',
    town: 'Sedona, Arizona',
    region: 'Red Rock Country · Verde Valley',
    lat: 34.870,
    lon: -111.761,
    tz: 'America/Phoenix',
    elevationFt: 4350,
    tone: 'pink',
    airport: 'Phoenix (PHX) · 2 h',
    drive: 'Phoenix 2 h · Flagstaff 45 min · Grand Canyon 2 h',
    seasons: [
      { months: [12, 1], label: 'Winter high desert', tone: 'blue', note: 'Cold nights, bright days, holiday demand strong. Light snow on the red rocks is the money shot.', ideas: ['Snow on red rock photo', 'Festival of Lights at Tlaquepaque', 'Fire pit evenings'] },
      { months: [2], label: 'Film festival and marathon', tone: 'pink', note: 'Sedona International Film Festival and the Sedona Marathon fill the town. Book-direct pricing holds.', ideas: ['Film festival stay package', 'Runner-friendly house post'] },
      { months: [3, 4, 5], label: 'Peak spring', tone: 'coral', note: 'Spring break and perfect hiking weather. Highest occupancy and rates of the year.', ideas: ['Cathedral Rock sunrise reel', 'Multi-family group post: sleeps 12', 'Spring break availability'] },
      { months: [6, 7, 8], label: 'Hot summer', tone: 'yellow', note: 'Hot afternoons, monsoon storms from July. Pool and shaded patio content. Rates dip.', ideas: ['Monsoon time-lapse', 'Pool day itinerary', 'Summer rate email to past guests'] },
      { months: [9, 10], label: 'Fall peak', tone: 'coral', note: 'Oak Creek foliage, Sedona Arts Festival. Second high season.', ideas: ['Oak Creek Canyon drive', 'Arts Festival weekend guide'] },
      { months: [11], label: 'Peak fall, cooling', tone: 'coral', note: 'Still a high-demand month: cool days, clear skies, Thanksgiving groups.', ideas: ['Thanksgiving table at Samaya', 'Stargazing (Dark Sky community) post', 'Holiday lights teaser'] },
    ],
    events: [
      { name: 'Thanksgiving week', start: '2026-11-23', end: '2026-11-29', kind: 'Holiday', where: 'Sedona', miles: 0, demand: 'high', angle: 'Two-family stays. Casita + main house content.' },
      { name: 'Festival of Lights, Tlaquepaque', start: '2026-12-12', end: '2026-12-12', kind: 'Festival', where: 'Tlaquepaque, Sedona', miles: 3, demand: 'medium', angle: 'Luminaria evening reel. Pair with a December direct offer.' },
      { name: 'Christmas and New Year weeks', start: '2026-12-19', end: '2027-01-03', kind: 'Holiday', where: 'Sedona', miles: 0, demand: 'high', angle: 'Sell the fire pit, the hot tub and the stars.' },
      { name: 'Sedona Marathon', start: '2027-02-06', end: '2027-02-06', kind: 'Sport', where: 'Sedona', miles: 4, demand: 'high', angle: 'Runner groups book houses. Email past guests in December.' },
      { name: 'Sedona International Film Festival', start: '2027-02-20', end: '2027-02-28', kind: 'Festival', where: 'Sedona', miles: 4, demand: 'high', angle: 'Nine days, town sells out. Minimum-stay change needs CEO approval.' },
      { name: 'Spring break season', start: '2027-03-06', end: '2027-04-04', kind: 'Holiday', where: 'Sedona', miles: 0, demand: 'high', angle: 'Multi-family content, hiking itineraries.' },
      { name: 'Sedona Arts Festival', start: '2027-10-09', end: '2027-10-10', kind: 'Festival', where: 'Sedona', miles: 3, demand: 'medium', angle: 'Fall peak weekend.' },
    ],
  },
};

export const PLACE_LIST = Object.values(PLACES);

/** The season block that covers a month (1–12) for a place. */
export function seasonFor(place, month = new Date().getMonth() + 1) {
  return place.seasons.find((s) => s.months.includes(month)) ?? place.seasons[0];
}

/** Events that have not finished yet, soonest first. */
export function upcomingEvents(place, from = new Date(), limit = 6) {
  const day = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  return place.events
    .filter((e) => new Date(e.end + 'T23:59:59') >= day)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, limit)
    .map((e) => ({ ...e, daysUntil: Math.round((new Date(e.start + 'T00:00:00') - day) / 864e5) }));
}

/** Offline fallback, same shape as useWeather() returns per place. */
export const SAMPLE_WEATHER = {
  a22: { temp: 31, code: 71, wind: 9, humidity: 78, days: [{ date: '2026-11-25', code: 71, max: 34, min: 21, rain: 70, sunrise: '06:50', sunset: '16:03' }, { date: '2026-11-26', code: 3, max: 36, min: 19, rain: 20, sunrise: '06:51', sunset: '16:02' }, { date: '2026-11-27', code: 1, max: 38, min: 22, rain: 10, sunrise: '06:52', sunset: '16:02' }, { date: '2026-11-28', code: 73, max: 30, min: 18, rain: 80, sunrise: '06:54', sunset: '16:01' }, { date: '2026-11-29', code: 0, max: 33, min: 14, rain: 0, sunrise: '06:55', sunset: '16:01' }] },
  samaya: { temp: 58, code: 0, wind: 6, humidity: 30, days: [{ date: '2026-11-25', code: 0, max: 62, min: 38, rain: 0, sunrise: '07:09', sunset: '17:19' }, { date: '2026-11-26', code: 1, max: 61, min: 37, rain: 0, sunrise: '07:10', sunset: '17:19' }, { date: '2026-11-27', code: 2, max: 59, min: 36, rain: 10, sunrise: '07:11', sunset: '17:18' }, { date: '2026-11-28', code: 0, max: 63, min: 39, rain: 0, sunrise: '07:12', sunset: '17:18' }, { date: '2026-11-29', code: 0, max: 64, min: 40, rain: 0, sunrise: '07:13', sunset: '17:18' }] },
};
