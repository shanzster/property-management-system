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

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
  if (!match || match.password !== password) {
    throw new Error('Incorrect username or password.');
  }

  // Never hand the password back to the UI.
  // eslint-disable-next-line no-unused-vars
  const { password: _omit, ...profile } = match;
  return profile;
}

export async function signOut() {
  await delay(100);
}
