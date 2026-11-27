/**
 * Operations schedule sample data. Events are generated relative to the
 * current week so the demo always looks populated. Fictional until the
 * Hospitable and turnover modules feed this.
 */
import { addDays, at, startOfWeek } from '../utils/dates';

/** Event kinds and how they render (DESIGN.md: week schedule grid). */
export const KINDS = {
  arrival: { label: 'Arrival', icon: 'logIn', tone: 'beige' },
  departure: { label: 'Departure', icon: 'logOutDoor', tone: 'beige' },
  clean: { label: 'Turnover clean', icon: 'broom', tone: 'yellow' },
  inspection: { label: 'Inspection', icon: 'checkCircle', tone: 'beige' },
  vendor: { label: 'Vendor visit', icon: 'wrench', tone: 'blue' },
  meeting: { label: 'Team meeting', icon: 'users', tone: 'blue' },
  review: { label: 'Review', icon: 'star', tone: 'pink' },
  pricing: { label: 'Pricing', icon: 'trend', tone: 'beige' },
};

export const PEOPLE = {
  sean: { id: 'sean', name: 'Sean', initials: 'SE', tone: 'yellow' },
  kim: { id: 'kim', name: 'Kim', initials: 'KI', tone: 'pink' },
  macie: { id: 'macie', name: 'Macie', initials: 'MA', tone: 'green' },
  maria: { id: 'maria', name: 'Maria', initials: 'MR', tone: 'blue' },
  viktor: { id: 'viktor', name: 'Viktor', initials: 'VI', tone: 'beige' },
  yash: { id: 'yash', name: 'Yash', initials: 'YA', tone: 'beige' },
};

const PROPERTY = {
  a22: { id: 'a22', name: 'Altitude 22', short: 'A22' },
  samaya: { id: 'samaya', name: 'Samaya', short: 'SAM' },
};

function ev(id, dayOffset, [h1, m1], [h2, m2], kind, title, property, extra = {}) {
  const base = addDays(startOfWeek(new Date()), dayOffset);
  return {
    id,
    kind,
    title,
    property: PROPERTY[property],
    start: at(base, h1, m1),
    end: at(base, h2, m2),
    place: extra.place ?? PROPERTY[property].name,
    people: (extra.people ?? []).map((p) => PEOPLE[p]),
    status: extra.status,
    note: extra.note,
    mine: extra.mine ?? false,
    tone: extra.tone ?? KINDS[kind].tone,
  };
}

/** Every event in the current week, Monday to Sunday. */
export const WEEK_EVENTS = [
  // Monday
  ev('e1', 0, [10, 0], [10, 30], 'departure', 'Garcia checkout', 'a22', { note: '6 guests · confirmed 9:48', people: ['kim'] }),
  ev('e2', 0, [10, 30], [13, 30], 'clean', 'Turnover clean', 'a22', { people: ['maria'], status: 'Passed' }),
  ev('e3', 0, [13, 40], [14, 20], 'inspection', 'Inspection', 'a22', { people: ['macie'], status: 'Passed' }),
  ev('e4', 0, [16, 0], [16, 30], 'arrival', 'Smith arrival', 'a22', { note: '8 guests · code sent', people: ['kim'] }),
  // Tuesday
  ev('e5', 1, [9, 0], [9, 30], 'meeting', 'Revenue meeting', 'a22', { place: 'Google Meet', people: ['sean', 'kim', 'yash'], mine: true, tone: 'blue' }),
  ev('e6', 1, [11, 0], [12, 0], 'vendor', 'Hot tub strap, Bethel Spa', 'a22', { people: ['kim'], status: 'Vendor booked' }),
  ev('e7', 1, [15, 0], [15, 30], 'pricing', 'PriceLabs weekly check', 'samaya', { place: 'PriceLabs', people: ['kim'] }),
  // Wednesday
  ev('e8', 2, [10, 0], [10, 30], 'departure', 'Nguyen checkout', 'samaya', { note: '4 guests', people: ['kim'] }),
  ev('e9', 2, [11, 0], [14, 0], 'clean', 'Turnover clean', 'samaya', { people: ['maria'], status: 'In progress' }),
  ev('e10', 2, [15, 30], [16, 15], 'inspection', 'Inspection', 'samaya', { people: ['macie'], mine: true }),
  // Thursday
  ev('e13', 3, [16, 0], [16, 30], 'arrival', 'Patel arrival', 'samaya', { note: '10 guests · verification pending', people: ['kim'] }),
  // Friday
  ev('e17', 4, [14, 0], [14, 45], 'meeting', 'Monthly report walkthrough', 'a22', { place: 'Google Meet', people: ['sean', 'kim', 'viktor'], mine: true, tone: 'blue' }),
  // Saturday
  ev('e19', 5, [16, 0], [16, 30], 'arrival', 'Okafor arrival', 'a22', { note: '12 guests · visitors approved', people: ['kim'] }),
  // Sunday
  ev('e20', 6, [10, 0], [10, 30], 'departure', 'Smith checkout', 'a22', { note: '8 guests', people: ['kim'] }),
  ev('e21', 6, [10, 30], [13, 30], 'clean', 'Turnover clean', 'a22', { people: ['maria'] }),
];

export const HOURS = Array.from({ length: 12 }, (_, i) => 8 + i); // 08:00 .. 19:00

/** Day offsets (from Monday) that carry events, for the mini calendar dots. */
export function eventsOn(date) {
  return WEEK_EVENTS.filter((e) => e.start.toDateString() === date.toDateString());
}
