/**
 * Weekly scorecards for Sean (marketing) and Kimberly (operations).
 * CEOs (Yash, Khush) read them and leave comments; they have no card of their own.
 * Sample data: six weeks ending with the current week, generated so the
 * current week is live and partial.
 */
import { addDays, isoWeek, startOfWeek, fmtDate } from '../utils/dates';

/** Metric definitions per person. `better: 'high' | 'low'`. weight sums to 100. */
export const METRICS = {
  sean: [
    { id: 'posts', label: 'Posts published vs cadence', unit: 'posts', target: 15, better: 'high', weight: 25, source: 'Content calendar' },
    { id: 'sla', label: 'Inbox replies within 24h', unit: '%', target: 95, better: 'high', weight: 20, source: 'Social inbox' },
    { id: 'eng', label: 'Engagement rate, all accounts', unit: '%', target: 4.0, better: 'high', weight: 15, source: 'Meta, TikTok, Pinterest, Threads' },
    { id: 'cpb', label: 'Cost per direct booking', unit: '$', target: 95, better: 'low', weight: 20, source: 'Google Ads, Meta Ads' },
    { id: 'open', label: 'Email open rate', unit: '%', target: 20, better: 'high', weight: 10, source: 'Klaviyo' },
    { id: 'tasks', label: 'Tasks done on time', unit: '%', target: 100, better: 'high', weight: 10, source: 'Tasks' },
  ],
  kim: [
    { id: 'reply', label: 'Guest first reply, median', unit: 'min', target: 15, better: 'low', weight: 20, source: 'Hospitable' },
    { id: 'insp', label: 'Turnovers passed first inspection', unit: '%', target: 90, better: 'high', weight: 25, source: 'Turnovers' },
    { id: 'gate', label: 'Codes released only after the gate', unit: '%', target: 100, better: 'high', weight: 15, source: 'Reservations' },
    { id: 'inc', label: 'Incidents resolved same day', unit: '%', target: 80, better: 'high', weight: 15, source: 'Incidents' },
    { id: 'eod', label: 'EOD digest and triage done by 5 PM', unit: '/5', target: 5, better: 'high', weight: 15, source: 'Email triage' },
    { id: 'tasks', label: 'Tasks done on time', unit: '%', target: 100, better: 'high', weight: 10, source: 'Tasks' },
  ],
};

/** Raw values per person per week offset (0 = this week, 1 = last week …). */
const VALUES = {
  sean: [
    { posts: 11, sla: 91, eng: 4.7, cpb: 89, open: 23.7, tasks: 67 },
    { posts: 13, sla: 96, eng: 4.1, cpb: 102, open: 22.1, tasks: 100 },
    { posts: 15, sla: 98, eng: 4.4, cpb: 84, open: 24.0, tasks: 100 },
    { posts: 9, sla: 88, eng: 3.6, cpb: 118, open: 19.2, tasks: 75 },
    { posts: 12, sla: 93, eng: 3.9, cpb: 97, open: 21.5, tasks: 80 },
    { posts: 14, sla: 95, eng: 4.2, cpb: 91, open: 22.8, tasks: 100 },
  ],
  // Kim's numbers are not tracked in the PMS yet (reply times, inspections and the gate live in Hospitable and Slack), so her card stays empty until they are.
  kim: [],
};

export const WEEKS_BACK = 6;

export function weekKey(offset) {
  const monday = addDays(startOfWeek(new Date()), -7 * offset);
  return `${monday.getFullYear()}-W${String(isoWeek(monday)).padStart(2, '0')}`;
}

export function weekInfo(offset) {
  const monday = addDays(startOfWeek(new Date()), -7 * offset);
  const sunday = addDays(monday, 6);
  return {
    offset,
    key: weekKey(offset),
    monday,
    sunday,
    label: `W${isoWeek(monday)} · ${fmtDate(monday)} – ${fmtDate(sunday)}`,
    short: `W${isoWeek(monday)}`,
    isCurrent: offset === 0,
  };
}

/** 0..1 attainment for one metric. */
export function attainment(metric, value) {
  if (value == null) return 0;
  const ratio = metric.better === 'low' ? metric.target / value : value / metric.target;
  return Math.max(0, Math.min(1.1, ratio)); // allow a little over-delivery
}

export function metricScore(metric, value) {
  return Math.round(Math.min(1, attainment(metric, value)) * 100);
}

export function grade(score) {
  if (score >= 90) return { label: 'Excellent', tone: 'green' };
  if (score >= 75) return { label: 'On track', tone: 'yellow' };
  if (score >= 60) return { label: 'Needs attention', tone: 'coral' };
  return { label: 'Behind', tone: 'coral' };
}

/** Full scorecard for a person and week offset. */
export function scorecard(personId, offset = 0) {
  const defs = METRICS[personId];
  const raw = VALUES[personId]?.[offset] ?? {};
  const rows = defs.map((m) => {
    const value = raw[m.id];
    const score = metricScore(m, value);
    return { ...m, value, score, met: score >= 100, attainment: attainment(m, value) };
  });
  const total = Math.round(rows.reduce((s, r) => s + (r.score * r.weight) / 100, 0));
  const empty = rows.every((r) => r.value == null);
  return { personId, week: weekInfo(offset), rows, score: total, grade: grade(total), empty };
}

export function history(personId) {
  return Array.from({ length: WEEKS_BACK }, (_, i) => scorecard(personId, WEEKS_BACK - 1 - i));
}

/** CEO comments. Only Sean and Kim receive them. */
export const COMMENTS = [
  { id: 'c1', person: 'sean', week: weekKey(0), author: 'yash', at: 'Tue 9:12 AM', text: 'Thank you Sean for doing the Thanksgiving carousel so fast, the Okafor family already reshared it.' },
  { id: 'c2', person: 'sean', week: weekKey(0), author: 'khush', at: 'Wed 7:40 AM', text: 'Sean, you need to step up your game and post more frequently, okay? TikTok is at 2 of 3 again and Pinterest has nothing after Thursday.' },
  { id: 'c3', person: 'sean', week: weekKey(0), author: 'sean', at: 'Wed 8:05 AM', text: 'On it. Two TikToks are in draft for Thursday and Saturday, pins go up Friday.' },
  { id: 'c4', person: 'sean', week: weekKey(1), author: 'yash', at: 'Mon 8:30 AM', text: 'Good week. Cost per booking slipped over target because of the Sedona PMax, keep an eye on it.' },
  { id: 'c5', person: 'sean', week: weekKey(3), author: 'khush', at: 'Mon 9:00 AM', text: 'Nine posts is the lowest in two months. What happened?' },
  { id: 'c6', person: 'sean', week: weekKey(3), author: 'sean', at: 'Mon 11:20 AM', text: 'Photographer deliverables came in late. Library is restocked now.' },

];

export const AUTHORS = {
  yash: { id: 'yash', name: 'Yash', initials: 'YA', tone: 'blue', role: 'CEO' },
  khush: { id: 'khush', name: 'Khush', initials: 'KH', tone: 'green', role: 'CEO' },
  sean: { id: 'sean', name: 'Sean', initials: 'SE', tone: 'pink', role: 'Marketing' },
  kim: { id: 'kim', name: 'Kimberly', initials: 'KI', tone: 'yellow', role: 'Operations' },
};

/** Map a signed-in user to the scorecard person id (CEOs return null). */
export function personFor(user) {
  if (!user) return null;
  if (user.role === 'marketing') return 'sean';
  if (user.role === 'ops') return 'kim';
  return null;
}
