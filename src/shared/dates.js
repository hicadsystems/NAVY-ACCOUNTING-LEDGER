'use strict';

/**
 * Validate and normalise a date input to strict 'YYYY-MM-DD' or null.
 * Rejects legacy '.NET DateTime.MinValue' ('0001-01-01'), '0000-00-00',
 * and impossible calendar dates like '2026-02-30'.
 *
 * Returns { valid: true, value: 'YYYY-MM-DD' | null } or { valid: false, error: string }.
 */
function parseIsoDate(input) {
  if (input === undefined || input === null) {
    return { valid: true, value: null };
  }

  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      return { valid: false, error: 'Invalid date value.' };
    }
    const y = input.getUTCFullYear();
    if (y <= 1900 || y > 2100) {
      return { valid: false, error: `Year ${y} is outside valid range (1901–2100).` };
    }
    const m = String(input.getUTCMonth() + 1).padStart(2, '0');
    const d = String(input.getUTCDate()).padStart(2, '0');
    return { valid: true, value: `${y}-${m}-${d}` };
  }

  const raw = String(input).trim();
  if (!raw) {
    return { valid: true, value: null };
  }

  if (raw === '0001-01-01' || raw === '0000-00-00') {
    return { valid: false, error: 'Placeholder date is not allowed; leave blank when unknown.' };
  }

  // Accept YYYY-MM-DD (or YYYY/MM/DD in spreadsheet imports)
  const match = /^(\d{4})[-/](\d{2})[-/](\d{2})$/.exec(raw);
  if (!match) {
    return { valid: false, error: 'Use YYYY-MM-DD format (e.g. 1992-04-18).' };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1901 || year > 2100) {
    return { valid: false, error: `Year ${year} is outside valid range (1901–2100).` };
  }
  if (month < 1 || month > 12) {
    return { valid: false, error: `Month ${month} is invalid.` };
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year
    || probe.getUTCMonth() + 1 !== month
    || probe.getUTCDate() !== day
  ) {
    return { valid: false, error: `${raw} is not a real calendar date.` };
  }

  const normalised = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { valid: true, value: normalised };
}

/** A date in an uploaded file: dd/mm/yyyy as a person types it, or yyyy-mm-dd when Excel had made it a date. The same answer. */
function parseTypedDate(input) {
  const typed = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(input ?? '').trim());
  const read = parseIsoDate(typed ? `${typed[3]}-${typed[2].padStart(2, '0')}-${typed[1].padStart(2, '0')}` : input);
  if (read.valid) return read;
  return { valid: false, error: `"${String(input).trim()}" is not a date. Write it as dd/mm/yyyy, for example 05/03/2027.` };
}

module.exports = {
  parseIsoDate,
  parseTypedDate,
};
