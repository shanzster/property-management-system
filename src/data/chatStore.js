/**
 * Team chat: four channels, Slack-style presence, typing and unread counts.
 *
 *   chatMessages  one doc per message { id, channel, text, authorId, author, role, at, kind }
 *   presence      one doc per person  { id, name, role, status, lastSeen, channel, typingIn, typingAt }
 *
 * Both go through store.js, so they are shared live through Firestore when it
 * is configured and fall back to localStorage (synced across tabs) otherwise.
 * Presence is a heartbeat every 30 s while the PMS is open; a person is "active"
 * when their tab is visible and the heartbeat is fresh, "away" when the tab is
 * hidden, "offline" once the heartbeat is older than 90 s.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createStore, newId } from './store';
import { TEAM, MEMBER } from './team';

export const CHANNELS = [
  { id: 'marketing', label: 'Marketing', icon: 'megaphone', tone: 'pink', about: 'Posts, campaigns, the website and email. Approvals land here too.' },
  { id: 'operations', label: 'Operations', icon: 'broom', tone: 'yellow', about: 'Turnovers, arrivals, incidents and the cleaners.' },
  { id: 'general', label: 'General', icon: 'message', tone: 'blue', about: 'Anything for everyone.' },
  { id: 'announcements', label: 'Announcements', icon: 'bell', tone: 'green', about: 'From Yash and Khush. Everyone reads, CEOs post.', postBy: 'ceo' },
];
export const CHANNEL = Object.fromEntries(CHANNELS.map((c) => [c.id, c]));

export function canPost(channelId, member) {
  const c = CHANNEL[channelId];
  if (!c) return false;
  return !c.postBy || member?.role === c.postBy;
}

/* ---------- Messages ---------- */

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const byAt = (a, b) => a.at.getTime() - b.at.getTime();

export const messages = createStore({
  col: 'chatMessages',
  key: 'nirvana:chat-messages',
  version: 1,
  hydrate: (m) => ({ ...m, at: new Date(m.at), kind: m.kind ?? 'message' }),
  serialize: (m) => ({ ...m, at: toISO(m.at) }),
  sort: byAt,
  order: { field: 'at', dir: 'desc' },
  max: 600,
});

export const useMessages = messages.use;
export const useChatSync = messages.useSync;

export function sendMessage({ channel, text, member }) {
  const body = text.trim();
  if (!body || !member) return null;
  return messages.set({ id: newId('m'), channel, text: body.slice(0, 4000), authorId: member.id, author: member.name, role: member.role, at: new Date(), kind: 'message' });
}

/**
 * An automatic line in a channel ("Yash approved …").
 * `kind` can be 'system' (plain), 'approval' (highlighted card, meta: { postId, status, title, platform })
 * or 'summary' (Claude's daily digest, meta: { date, summary }).
 */
export function postSystem(channel, text, member = null, { kind = 'system', meta = null, id = null } = {}) {
  return messages.set({ id: id ?? newId('m'), channel, text, authorId: member?.id ?? 'system', author: member?.name ?? 'Command center', role: member?.role ?? 'system', at: new Date(), kind, meta: meta ?? undefined });
}

export const deleteMessage = messages.remove;

/** Hook: the messages of one channel, oldest first. */
export function useChannelMessages(channelId) {
  const all = useMessages();
  return useMemo(() => all.filter((m) => m.channel === channelId), [all, channelId]);
}

/* ---------- Mentions ---------- */

const ALIASES = { sean: 'sean', kim: 'kim', kimberly: 'kim', yash: 'yash', khush: 'khush' };

/** Does this message call out `memberId` (by name, @everyone, @channel or @here)? */
export function mentions(text, memberId) {
  const t = text.toLowerCase();
  if (/@(everyone|channel|here)\b/.test(t)) return true;
  return [...t.matchAll(/@([a-z]+)/g)].some((m) => ALIASES[m[1]] === memberId);
}

/** Resolve "@kimberly" to a team member, or null. */
export function mentionedMember(token) {
  return MEMBER[ALIASES[token.replace('@', '').toLowerCase()]] ?? null;
}

/* ---------- Read state (per person, per browser) ---------- */

const READ_KEY = 'nirvana:chat-read';
const readKey = (meId) => `${READ_KEY}:${meId ?? 'guest'}`;
const readCache = {};
const readListeners = new Set();
const subscribeRead = (l) => { readListeners.add(l); return () => readListeners.delete(l); };

function readStateFor(meId) {
  const k = readKey(meId);
  if (!readCache[k]) {
    try { readCache[k] = JSON.parse(window.localStorage.getItem(k) || '{}'); } catch { readCache[k] = {}; }
  }
  return readCache[k];
}

export function markRead(channelId, meId) {
  const k = readKey(meId);
  readCache[k] = { ...readStateFor(meId), [channelId]: new Date().toISOString() };
  try { window.localStorage.setItem(k, JSON.stringify(readCache[k])); } catch { /* ignore */ }
  readListeners.forEach((l) => l());
}

export function useReadState(meId) {
  return useSyncExternalStore(subscribeRead, () => readStateFor(meId), () => readStateFor(meId));
}

/** Unread counts per channel for `me`, plus the total and how many mention me. */
export function useUnread(me) {
  const all = useMessages();
  const read = useReadState(me?.id);
  return useMemo(() => {
    const byChannel = {};
    const mentionsBy = {};
    let total = 0;
    let mine = 0;
    CHANNELS.forEach((c) => {
      const since = read[c.id] ? new Date(read[c.id]).getTime() : 0;
      const fresh = all.filter((m) => m.channel === c.id && m.at.getTime() > since && m.authorId !== me?.id);
      byChannel[c.id] = fresh.length;
      mentionsBy[c.id] = me ? fresh.filter((m) => mentions(m.text, me.id)).length : 0;
      total += fresh.length;
      mine += mentionsBy[c.id];
    });
    return { byChannel, mentionsBy, total, mentions: mine };
  }, [all, read, me]);
}

/* ---------- Presence ---------- */

const HEARTBEAT_MS = 30000;
const STALE_MS = 90000;
const TYPING_MS = 6000;
const STATUS_KEY = 'nirvana:chat-status';

export const presence = createStore({
  col: 'presence',
  key: 'nirvana:presence',
  version: 1,
  hydrate: (p) => ({ ...p, lastSeen: p.lastSeen ? new Date(p.lastSeen) : null, typingAt: p.typingAt ? new Date(p.typingAt) : null }),
  serialize: (p) => ({ ...p, lastSeen: toISO(p.lastSeen), typingAt: toISO(p.typingAt) }),
});

export const STATUS_OPTIONS = [
  { id: 'auto', label: 'Automatic', hint: 'Active while this tab is open' },
  { id: 'active', label: 'Active', hint: 'Shown as active even when the tab is hidden' },
  { id: 'away', label: 'Away', hint: 'Stepped out' },
  { id: 'dnd', label: 'Do not disturb', hint: 'Heads down, reply later' },
];

let me = null;
let myChannel = null;
let manual = (() => { try { return window.localStorage.getItem(STATUS_KEY) || 'auto'; } catch { return 'auto'; } })();
let timer = null;
let typingTimer = null;

function currentStatus() {
  if (manual !== 'auto') return manual;
  return typeof document !== 'undefined' && document.hidden ? 'away' : 'active';
}

function beat(extra = {}) {
  if (!me) return;
  const prev = presence.get().find((p) => p.id === me.id) ?? {};
  presence.set({ ...prev, id: me.id, name: me.name, role: me.role, status: currentStatus(), lastSeen: new Date(), channel: myChannel, typingIn: prev.typingIn ?? null, typingAt: prev.typingAt ?? null, ...extra });
}

function onVisibility() { beat(); }
function onLeave() { if (me) beat({ status: 'offline', typingIn: null }); }

/** Start the heartbeat for the signed-in person. Returns a stop function. */
export function startPresence(member) {
  stopPresence();
  if (!member) return () => {};
  me = member;
  beat();
  timer = setInterval(beat, HEARTBEAT_MS);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onLeave);
  return stopPresence;
}

export function stopPresence() {
  if (timer) clearInterval(timer);
  timer = null;
  document.removeEventListener('visibilitychange', onVisibility);
  window.removeEventListener('pagehide', onLeave);
  if (me) onLeave();
  me = null;
}

/** Which channel I am looking at (shown to others as "in #marketing"). */
export function setMyChannel(channelId) {
  myChannel = channelId;
  if (me) beat();
}

export function setMyStatus(mode) {
  manual = mode;
  try { window.localStorage.setItem(STATUS_KEY, mode); } catch { /* ignore */ }
  if (me) beat();
  statusListeners.forEach((l) => l());
}

const statusListeners = new Set();
export function useMyStatus() {
  return useSyncExternalStore((l) => { statusListeners.add(l); return () => statusListeners.delete(l); }, () => manual, () => manual);
}

/** Tell others I am typing in a channel (throttled); null clears it. */
export function setTyping(channelId) {
  if (!me) return;
  const prev = presence.get().find((p) => p.id === me.id);
  const recent = prev?.typingIn === channelId && prev?.typingAt && Date.now() - prev.typingAt.getTime() < 2500;
  if (channelId && recent) return;
  beat({ typingIn: channelId, typingAt: channelId ? new Date() : null });
  if (typingTimer) clearTimeout(typingTimer);
  if (channelId) typingTimer = setTimeout(() => setTyping(null), TYPING_MS);
}

/** 'active' | 'away' | 'dnd' | 'offline' for a presence doc at time `now`. */
export function presenceState(p, now = Date.now()) {
  if (!p?.lastSeen || p.status === 'offline') return 'offline';
  if (now - p.lastSeen.getTime() > STALE_MS) return 'offline';
  return p.status ?? 'active';
}

export const PRESENCE_TONE = { active: 'green', away: 'yellow', dnd: 'coral', offline: '' };
export const PRESENCE_LABEL = { active: 'Active', away: 'Away', dnd: 'Do not disturb', offline: 'Offline' };

/** Hook: every team member with their live presence, re-evaluated every 15 s. */
export function useTeamPresence() {
  const docs = presence.use();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  return useMemo(() => TEAM.map((m) => {
    const p = docs.find((d) => d.id === m.id);
    const state = presenceState(p, now);
    const typing = p?.typingIn && p.typingAt && now - p.typingAt.getTime() < TYPING_MS ? p.typingIn : null;
    return { ...m, state, channel: state === 'offline' ? null : p?.channel ?? null, lastSeen: p?.lastSeen ?? null, typing };
  }), [docs, now]);
}

export function onlineCount(team) {
  return team.filter((m) => m.state !== 'offline').length;
}
