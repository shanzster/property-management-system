/**
 * Brand-voice checks for captions: the house banned list plus each home's own
 * "never" words from src/data/brand.js.
 */
import { BRANDS } from '../data/brand';

/** Words the whole company avoids (see docs/overview.md hard rules). */
export const HOUSE_BANNED = ['luxury', 'luxurious', 'party house', 'home away from home'];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function bannedWordsFor(propertyId) {
  const own = propertyId && BRANDS[propertyId] ? BRANDS[propertyId].voice.dont : Object.values(BRANDS).flatMap((b) => b.voice.dont);
  return [...new Set([...HOUSE_BANNED, ...own.map((w) => w.toLowerCase())])];
}

/** Banned words present in `text`, in the order they appear. */
export function findBanned(text, propertyId) {
  if (!text) return [];
  const lower = text.toLowerCase();
  return bannedWordsFor(propertyId)
    .map((w) => ({ w, i: lower.search(new RegExp(`\\b${escapeRe(w)}\\b`)) }))
    .filter((x) => x.i >= 0)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.w);
}

/** Voice brief for a home, for the rewrite API. */
export function voiceFor(propertyId) {
  const b = BRANDS[propertyId];
  if (!b) {
    return {
      name: 'Nirvana Stays',
      descriptor: 'Owner-operated short-term rentals: Altitude 22 in Bethel, Maine and Samaya in Sedona, Arizona.',
      rules: ['Warm, knowledgeable, concise, owner-operated.', 'Plain and specific. No hype.'],
      do: ['the whole crew', 'named host', 'book direct'],
      dont: HOUSE_BANNED,
      hashtags: ['#nirvanastays'],
    };
  }
  return { name: b.mark.text, descriptor: b.descriptor, rules: b.voice.rules, do: b.voice.do, dont: [...HOUSE_BANNED, ...b.voice.dont], hashtags: b.hashtags };
}
