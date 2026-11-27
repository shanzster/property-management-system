/**
 * The four people who sign in. Shared by chat presence, task assignment,
 * approvals and comments. Ids match the dev usernames in services/auth.js.
 */
export const TEAM = [
  { id: 'sean', name: 'Sean', role: 'marketing', roleLabel: 'Marketing', initials: 'SE', tone: 'pink' },
  { id: 'kim', name: 'Kimberly', role: 'ops', roleLabel: 'Operations', initials: 'KI', tone: 'yellow' },
  { id: 'yash', name: 'Yash', role: 'ceo', roleLabel: 'CEO', initials: 'YA', tone: 'blue' },
  { id: 'khush', name: 'Khush', role: 'ceo', roleLabel: 'CEO', initials: 'KH', tone: 'green' },
];

export const MEMBER = Object.fromEntries(TEAM.map((m) => [m.id, m]));

/** The team record for a signed-in user (falls back to a beige guest). */
export function memberFor(user) {
  if (!user) return null;
  return MEMBER[user.username] ?? { id: user.username, name: user.name, role: user.role, roleLabel: user.roleLabel, initials: (user.name ?? '?').slice(0, 2).toUpperCase(), tone: 'beige' };
}

export const CEO_IDS = TEAM.filter((m) => m.role === 'ceo').map((m) => m.id);
