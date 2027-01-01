'use strict';

/*
 * What the old books hold, tidied the way the uploads tidy a file. Everything arrives as text (old.repo.js).
 *
 *   text('  Ada   Eze ')        'Ada Eze'
 *   key('Lt/Cdr')               'LTCDR': two names or codes that are the same one, however they were typed
 *   filled('N/A')               '' : what was typed only because the box had to be filled
 *   date('0001-01-01')          null: a date nobody gave
 *   amount('1250.0000')         125000n, in kobo; null for nothing; throws for a third decimal, which is never rounded
 */
const money = require('../../src/shared/money');
const { parseIsoDate } = require('../../src/shared/dates');

const text = (v) => String(v ?? '').replace(/[\u200b-\u200d\ufeff]/g, '').trim().replace(/\s+/g, ' ');
const key = (v) => text(v).normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '').toUpperCase();
/** A number or a code: no spaces, in capitals. */
const code = (v) => text(v).replace(/\s+/g, '').toUpperCase();

const NOTHING = new Set(['', 'NA', 'NIL', 'NILL', 'NONE', 'NULL', 'NOTAVAILABLE', 'NOTAPPLICABLE', 'UNKNOWN']);
const filled = (v) => (NOTHING.has(key(v)) || /^0+$/.test(text(v)) ? '' : text(v));

/** SQL Server's first days (0001-01-01, 1900-01-01) stand for a box left empty. */
function date(v) {
  const day = text(v).slice(0, 10);
  const read = parseIsoDate(day);
  return day && read.valid ? read.value : null;
}
const shownDate = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

function amount(v) {
  const t = text(v);
  if (!t) return null;
  const m = /^(-?\d+)(?:\.(\d+))?$/.exec(t);
  if (!m || /[1-9]/.test((m[2] || '').slice(2))) throw new Error('not to the kobo');
  return money.parse(`${m[1]}.${(m[2] || '').slice(0, 2).padEnd(2, '0')}`);
}
/** The amount, or `wrong` when it cannot be taken as it is. */
function tryAmount(v) {
  try { return { kobo: amount(v) }; } catch (_) { return { wrong: 'The amount has more than two decimals, and nothing is rounded.' }; }
}

/** The words of a name that two spellings of it share. */
const nameWords = (v) => new Set(text(v).toUpperCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1));
const shareAWord = (a, b) => { const of = nameWords(b); return [...nameWords(a)].some((w) => of.has(w)); };

module.exports = { text, key, code, filled, date, shownDate, amount, tryAmount, shareAWord };
