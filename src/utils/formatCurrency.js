/**
 * Format a number as currency.
 * @param {number} amount
 * @param {string} currency ISO 4217 code
 * @param {string} locale
 */
export function formatCurrency(amount, currency = 'USD', locale = 'en-US') {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Number of nights between two ISO date strings (yyyy-mm-dd).
 */
export function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  const ms = new Date(checkOut) - new Date(checkIn);
  return Math.max(0, Math.round(ms / 86_400_000));
}
