/** Formatting helpers for PMS tables and chips. */

export function pct(v, digits = 1) {
  return `${(v * 100).toFixed(digits)}%`;
}

export function num(v) {
  return new Intl.NumberFormat('en-US').format(v);
}

export function money(v, digits = 0) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);
}

/** "3h", "2d", "just now" from a Date. */
export function ago(d) {
  if (!d) return '—';
  const h = (Date.now() - d.getTime()) / 3600000;
  if (h < 1) return 'just now';
  if (h < 48) return `${Math.round(h)}h`;
  return `${Math.round(h / 24)}d`;
}

/** Hours elapsed since a Date. */
export function hoursSince(d) {
  return (Date.now() - d.getTime()) / 3600000;
}

export function fmtShort(d) {
  return d ? d.toLocaleDateString([], { month: 'short', day: 'numeric' }) : '—';
}
