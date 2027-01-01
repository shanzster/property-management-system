/**
 * Read a Happy Guest export (.csv, .xlsx or .xls) into contact rows.
 *
 * Happy Guest lets you export guests and reservations as a spreadsheet; the
 * column names vary by report, so columns are found by what their header
 * says (email, guest name, phone, property, check-in…), not by position.
 * Anything it cannot place is ignored. Dates come back as Date objects.
 */

const HEADERS = {
  email: [/^e-?mail/i, /email address/i, /guest e-?mail/i],
  name: [/^(guest|full|contact)?\s*name$/i, /^guest$/i, /^primary guest/i],
  first: [/^first\s*name/i, /^given/i],
  last: [/^last\s*name/i, /^surname/i, /^family/i],
  phone: [/phone/i, /mobile/i, /^tel/i, /cell/i],
  property: [/property/i, /listing/i, /^home$/i, /^unit/i, /rental/i],
  checkIn: [/check.?in/i, /arriv/i, /start date/i],
  checkOut: [/check.?out/i, /depart/i, /end date/i],
  booking: [/booking|reservation|confirmation/i],
};

function pick(headers, key) {
  const tests = HEADERS[key];
  const i = headers.findIndex((h) => tests.some((t) => t.test(String(h ?? '').trim())));
  return i === -1 ? null : i;
}

const text = (v) => (v == null ? '' : String(v).trim());
function date(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Turn a header row plus data rows into contact rows. Exported for tests and for pasted data. */
export function rowsToContacts(rows) {
  const headerAt = rows.findIndex((r) => (r ?? []).some((c) => /e-?mail/i.test(String(c ?? ''))));
  if (headerAt === -1) return { columns: {}, contacts: [], reason: 'No column called Email in this file.' };
  const headers = rows[headerAt].map((h) => text(h));
  const col = Object.fromEntries(Object.keys(HEADERS).map((k) => [k, pick(headers, k)]));
  const contacts = rows.slice(headerAt + 1).filter((r) => r && r.some((c) => c != null && c !== '')).map((r) => {
    const cell = (k) => (col[k] == null ? null : r[col[k]]);
    const name = text(cell('name')) || [text(cell('first')), text(cell('last'))].filter(Boolean).join(' ');
    return {
      name,
      email: text(cell('email')),
      phone: text(cell('phone')),
      property: text(cell('property')),
      checkIn: date(cell('checkIn')),
      checkOut: date(cell('checkOut')),
      booking: text(cell('booking')),
    };
  });
  return { columns: Object.fromEntries(Object.entries(col).filter(([, i]) => i != null).map(([k, i]) => [k, headers[i]])), contacts };
}

/** Read a file (ArrayBuffer) and return its first sheet's contacts. */
export async function contactsFromFile(data) {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(data, { type: 'array', cellDates: true, raw: true });
  const name = wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null });
  return { sheet: name, ...rowsToContacts(rows) };
}
