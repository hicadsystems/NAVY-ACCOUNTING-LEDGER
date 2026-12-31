'use strict';

/*
 * What is known of payroll and stated in this one place (docs/legacy/payroll.md, sections 2, 3 and 5).
 *
 *   SOURCES           payroll's two tables of a month: the navy's own lines and the IPPIS lines. A class has one month, with both in it
 *   PACKAGES          a class's code to the name its months are published under (sync_publications.database_name)
 *   whereIs(row, m)   where the month m of a class's own payroll is to be read now, by its row BT05:
 *                       { from: 'history' }   the month is closed
 *                       { from: 'working' }   it is the month being worked on, and it is calculated
 *                       { problem }           neither can be said for certain
 *   decimal(text)     payroll's amount as text: two decimals, or up to four when it has them; null when it is no amount
 *   isYes(text)       whether payroll says Yes (or 1), however it is spaced or cased. Nothing else is Yes: not No, not 0, not an empty one
 *   isActive(text)    whether a pay code's Status says it is in use: Active, Yes or 1
 *   total(texts)      such amounts added up, exactly; null when one of them is no amount
 */
const periods = require('../../shared/period');

const SOURCES = Object.freeze({ navy: 'Navy Payroll', ippis: 'IPPIS' });

// ratingsA is Rate B and ratingsB is Rate C: these are payroll's names, not a slip
const PACKAGES = Object.freeze({ 1: 'officers', 2: 'wofficers', 3: 'ratings', 4: 'ratingsA', 5: 'ratingsB', 6: 'juniorTrainee' });

const CALCULATED = 999;

const whole = (v) => { const m = /^(\d{1,6})(?:\.0+)?$/.exec(String(v ?? '').trim()); return m ? Number.parseInt(m[1], 10) : null; };

/*
 * Month-end moves BT05 to the next month, so a month before BT05's is closed. December is different: month-end leaves
 * the year and the month and sets only the previous month to 12, and year-end moves on later. So December is closed
 * with 12 and 12, still worked on with 12 and 11, and with anything else nobody can say.
 */
function whereIs(row, period) {
  const { year, month } = periods.parse(period);
  const [y, m, before, stage] = [whole(row && row.year), whole(row && row.month), whole(row && row.previous), whole(row && row.stage)];
  if (!y || y < 1900 || !m || m > 12 || before === null || before > 12 || stage === null) return { problem: 'Payroll’s own month for this class cannot be read.' };
  const at = `${y}${String(m).padStart(2, '0')}`;
  const wanted = periods.compare(at, period);
  if (wanted > 0) return { from: 'history' };
  if (wanted < 0) return { problem: `Payroll is still on ${periods.label(at)} for this class.` };
  const closed = month === 12 && before === 12;
  if (closed) return { from: 'history' };
  if (month === 12 ? before !== 11 : before === month) return { problem: `Payroll does not say for certain whether ${periods.label(period)} is closed for this class.` };
  if (stage !== CALCULATED) return { problem: `Payroll has not finished calculating ${periods.label(period)} for this class.` };
  return { from: 'working', year };
}

/** The key of a month's column in payroll.columns.js: from a checked month, never from what somebody typed. */
const historyColumn = (period) => `month${periods.parse(period).month}`;

function decimal(text) {
  const m = /^(-)?(\d{1,17})(?:\.(\d+))?$/.exec(String(text ?? '').trim());
  if (!m) return null;
  const [, sign, digits, part = ''] = m;
  const kept = part.replace(/0+$/, '');
  if (kept.length > 4) return null;
  const value = `${digits.replace(/^0+(?=\d)/, '')}.${kept.padEnd(2, '0')}`;
  return `${sign && /[1-9]/.test(value) ? '-' : ''}${value}`;
}

const says = (...words) => (text) => words.includes(String(text ?? '').trim().toLowerCase());
const isYes = says('yes', '1');
const isActive = says('active', 'yes', '1');

/** The four decimals payroll may keep, as a whole number of ten-thousandths. */
function total(texts) {
  let sum = 0n;
  for (const t of texts) {
    const d = decimal(t);
    if (d === null) return null;
    const [, sign, digits, part] = /^(-)?(\d+)\.(\d+)$/.exec(d);
    const units = BigInt(digits) * 10000n + BigInt(part.padEnd(4, '0'));
    sum += sign ? -units : units;
  }
  const a = sum < 0n ? -sum : sum;
  return decimal(`${sum < 0n ? '-' : ''}${a / 10000n}.${String(a % 10000n).padStart(4, '0')}`);
}

module.exports = { SOURCES, PACKAGES, whereIs, historyColumn, decimal, isYes, isActive, total };
