/**
 * What a guest message is about, from its words. No AI: instant, the same on every device, and good
 * enough to sort a list. A thank-you with no question is flagged so it does not count as "needs reply".
 */
export const TOPICS = {
  access: { label: 'Door code', tone: 'yellow' },
  timing: { label: 'Check-in time', tone: 'yellow' },
  pool: { label: 'Pool / hot tub', tone: 'blue' },
  pet: { label: 'Pet', tone: 'lilac' },
  problem: { label: 'Problem', tone: 'coral' },
  directions: { label: 'Directions', tone: 'blue' },
  booking: { label: 'Booking', tone: 'white' },
  thanks: { label: 'Thank-you', tone: 'green' },
  question: { label: 'Question', tone: 'white' },
};

const RULES = [
  ['problem', /\b(broken|not working|doesn'?t work|isn'?t working|no (hot )?water|no heat|leak|smell|dirty|bugs?|mice|mouse|noise complaint|locked out|can'?t get in|stuck|outage|wifi (is )?(down|out)|refund|complain)/i],
  ['access', /\b(door ?code|lock ?code|key ?pad|keypad|access code|entry code|code for the door|how do (we|i) get in|smart ?lock|lockbox|gate code|wi-?fi password|wifi code)\b/i],
  ['timing', /\b(early check[- ]?in|late check[- ]?out|check[- ]?in (time|at|early)|check[- ]?out (time|at|late)|arrive (early|before)|drop (off )?(our )?bags|luggage)\b/i],
  ['pool', /\b(pool|hot ?tub|jacuzzi|spa|sauna)\b/i],
  ['pet', /\b(dog|dogs|pet|pets|puppy|cat)\b/i],
  ['directions', /\b(directions|address|parking|park|how (do we|to) get (there|to)|driveway|plow|road|gps|maps?\b)/i],
  ['booking', /\b(extend|extra night|another night|one more night|more nights?|additional night|add (a )?guest|more guests|cancel|change (the )?dates|invoice|receipt|deposit|payment)\b/i],
];
const THANKS = /\b(thank(s| you)|thx|ty|appreciate|great stay|loved (it|the)|wonderful|amazing stay|will recommend|see you next)\b/i;

/** The topic id for one message. */
export function topicOf(text = '') {
  const t = String(text);
  for (const [id, re] of RULES) if (re.test(t)) return id;
  if (THANKS.test(t) && !/\?/.test(t) && t.length < 400) return 'thanks';
  return 'question';
}

/** The topic of the last guest message in a conversation, or null when the guest has not written. */
export function conversationTopic(c) {
  const lastGuest = [...(c.messages ?? [])].reverse().find((m) => m.from === 'guest');
  return lastGuest ? topicOf(lastGuest.body) : null;
}

/** Waiting for a reply, and the last message is more than a thank-you. */
export const needsReply = (c) => Boolean(c.unanswered) && conversationTopic(c) !== 'thanks';

export const LATE_HOURS = 12;
export const isLate = (c, now = Date.now()) => needsReply(c) && c.waitingSince && (now - new Date(c.waitingSince)) > LATE_HOURS * 3600000;
