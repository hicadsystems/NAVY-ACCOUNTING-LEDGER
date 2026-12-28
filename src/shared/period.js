'use strict';

/*
 * Accounting periods (CONVENTIONS.md, "Money"): a month written YYYYMM, as text ('202612'), everywhere.
 *
 *   parse('202612')      { year: 2026, month: 12, code: '202612' }; anything else is refused
 *   next('202612')       '202701'
 *   previous('202601')   '202512'
 *   compare(a, b)        -1, 0 or 1
 *   label('202612')      'December 2026'
 *   firstDay('202612')   '2026-12-01'
 *   lastDay('202612')    '2026-12-31'
 */
const CODE = /^([1-9]\d{3})(0[1-9]|1[0-2])$/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

class PeriodError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PeriodError';
  }
}

function parse(value) {
  const m = typeof value === 'string' ? CODE.exec(value) : null;
  if (!m) throw new PeriodError(`"${value}" is not a period: write it YYYYMM, for example 202601.`);
  return { year: Number.parseInt(m[1], 10), month: Number.parseInt(m[2], 10), code: value };
}

/** The period `months` after (or, negative, before) the given one. */
function shift(value, months) {
  const { year, month } = parse(value);
  const at = year * 12 + (month - 1) + months;
  return parse(`${Math.floor(at / 12)}${String((at % 12) + 1).padStart(2, '0')}`).code;
}

const next = (value) => shift(value, 1);
const previous = (value) => shift(value, -1);

function compare(a, b) {
  const x = parse(a).code;
  const y = parse(b).code;
  if (x === y) return 0;
  return x < y ? -1 : 1;
}

function label(value) {
  const { year, month } = parse(value);
  return `${MONTHS[month - 1]} ${year}`;
}

function firstDay(value) {
  const { code } = parse(value);
  return `${code.slice(0, 4)}-${code.slice(4)}-01`;
}

function lastDay(value) {
  const { year, month } = parse(value);
  // day 0 of the next month
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

module.exports = { PeriodError, parse, next, previous, compare, label, firstDay, lastDay };
