/**
 * Authentication service for the Property Management System.
 *
 * DEV STUB: credentials are hard-coded here until Supabase Auth is wired up
 * (see docs/marketing-dashboard-plan.md, section 6). Swap `signIn` for a real
 * call and nothing else in the app needs to change.
 *
 * Roles (see src/data/roles.js):
 *   marketing  Sean. Social, Webflow website, Klaviyo email, ads, CRM and leads, newsletter. Weekly scorecard.
 *   ops        Kimberly. Reservations, turnovers, incidents, properties, email triage. Weekly scorecard.
 *   ceo        Yash and Khush. Everything, plus finance, approvals, settings, the team's tasks
 *              and the scorecards with comments. No scorecard of their own.
 */

import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Changed passwords live in Firestore `accounts/<username>` as plain text (no
 * Firebase Auth: this is an internal tool for four people). A user with no
 * document there still signs in with the starting password below. The starting
 * passwords are listed in docs/accounts.md (kept out of git).
 */
const COL = 'accounts';

async function storedPassword(username) {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, COL, username));
    return snap.exists() ? snap.data().password ?? null : null;
  } catch {
    return null; // rules or network: fall back to the starting password
  }
}

const profileOf = (match) => {
  // Never hand the password back to the UI.
  // eslint-disable-next-line no-unused-vars
  const { password: _omit, ...profile } = match;
  return profile;
};

export const DEV_ACCOUNTS = [
  { username: 'sean', password: 'password123', name: 'Sean', role: 'marketing', roleLabel: 'Marketing' },
  { username: 'kim', password: 'password123', name: 'Kimberly', role: 'ops', roleLabel: 'Operations' },
  { username: 'yash', password: 'password123', name: 'Yash', role: 'ceo', roleLabel: 'CEO' },
  { username: 'khush', password: 'password123', name: 'Khush', role: 'ceo', roleLabel: 'CEO' },
];

/**
 * @param {string} username
 * @param {string} password
 * @returns {Promise<{ username: string, name: string, role: string, roleLabel: string }>}
 */
export async function signIn(username, password) {
  await delay(400);

  const match = DEV_ACCOUNTS.find((u) => u.username === username.trim().toLowerCase());
  if (!match) throw new Error('Incorrect username or password.');
  const current = (await storedPassword(match.username)) ?? match.password;
  if (current !== password) throw new Error('Incorrect username or password.');
  return profileOf(match);
}

/** Dev switcher and the dev buttons on the login page: no password check, dev builds only. */
export async function signInAs(username) {
  if (!import.meta.env.DEV) throw new Error('Not available.');
  const match = DEV_ACCOUNTS.find((u) => u.username === username);
  if (!match) throw new Error('Unknown account.');
  return profileOf(match);
}

/** Change a password: checks the current one, saves the new one for every device. */
export async function changePassword(username, currentPassword, nextPassword) {
  const match = DEV_ACCOUNTS.find((u) => u.username === username);
  if (!match) throw new Error('Unknown account.');
  const current = (await storedPassword(username)) ?? match.password;
  if (current !== currentPassword) throw new Error('The current password is wrong.');
  const next = (nextPassword ?? '').trim();
  if (next.length < 6) throw new Error('Use at least 6 characters.');
  if (next === current) throw new Error('That is already the password.');
  if (!db) throw new Error('Firebase is not configured, so a new password has nowhere to live. It stays as it is.');
  await setDoc(doc(db, COL, username), { username, name: match.name, role: match.role, password: next, changedAt: new Date().toISOString() }, { merge: true });
}

export async function signOut() {
  await delay(100);
}
