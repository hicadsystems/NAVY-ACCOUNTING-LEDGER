'use strict';

/*
 * Payroll's history as the load needs it: the files read, and the first day of the books. Done before any transaction.
 *
 *   take(folder, { begins, unnamed, lost, say })
 *     null                                         no file of payroll's history is in the folder
 *     { waits }                                    there is one, and the first day of the books was not given: nothing was read
 *     { ...read.js's History, begins, last, unnamedOf, lost }   `begins`, `last` (the month before it) and `lost` are months as read.js counts them;
 *                                                  `unnamedOf`: Map(fund code → account code)
 *
 * Refused: a day that is not the first of a month, and a history in which the month before the books begin is not there for a source that
 * was still deducting in the year before. Which months are missing is said.
 */
const { parseTypedDate } = require('../../../src/shared/dates');
const { Refusal } = require('../refusal');
const reader = require('./read');

const SOURCES = { payroll: 'the Navy’s payroll', ippis: 'IPPIS' };
const YEAR = 12;
const FIRST = 'Say the first day of the new books: --begins dd/mm/yyyy, the first day of a month.';

function beginsOf(text) {
  const day = parseTypedDate(text);
  if (!day.valid || !day.value || !/-01$/.test(day.value)) throw new Refusal(FIRST);
  return reader.monthOf(day.value.slice(0, 4) + day.value.slice(5, 7));
}
function accountsOf(text) {
  const out = new Map();
  for (const one of text.split(',').map((t) => t.trim()).filter(Boolean)) {
    const m = /^([A-Za-z0-9]{1,10})\s*=\s*(\S+)$/.exec(one);
    if (!m) throw new Refusal('Write --unnamed as the fund’s code, = and the account, with commas between funds: --unnamed ABC=3010-0009,DEF=3020-0009');
    out.set(m[1].toUpperCase(), m[2].toUpperCase());
  }
  return out;
}

/** The months up to the last one before the books that a source should have and does not: what has to come first. */
function missing(history, last) {
  const out = [];
  for (const source of Object.keys(SOURCES)) {
    const m = history.months(source);
    if (!m || m.first > last) continue;
    let at = last;
    while (at >= m.first && !history.has(source, at)) at -= 1;
    if (at === last || at < last - YEAR) continue; // there, or it has deducted nothing for more than a year: it has ended
    const months = [];
    for (let x = at + 1; x <= last; x += 1) months.push(reader.shown(x));
    out.push(`${months.join(', ')} of ${SOURCES[source]}`);
  }
  return out;
}

/** Months that IPPIS has nothing of, or too little, and that nobody can give any more. */
function lostOf(text) {
  return text.split(',').map((t) => t.trim()).filter(Boolean).map((t) => {
    const m = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(t);
    if (!m) throw new Refusal('Write --lost as months with commas between them: --lost 07/2024,10/2024');
    return reader.monthOf(m[2] + m[1]);
  });
}

async function take(folder, { begins = '', unnamed = '', lost = '', say = () => {} }) {
  const files = reader.filesIn(folder);
  if (!files.length) {
    if (begins || unnamed || lost) throw new Refusal('No file of payroll’s history is in that folder: payroll-history.xlsx, or .csv files.');
    return null;
  }
  if (!begins) {
    say(`Payroll’s history is in the folder and was not read. ${FIRST}`);
    return { waits: FIRST };
  }
  const from = beginsOf(begins);
  const unnamedOf = accountsOf(unnamed);
  const lostMonths = lostOf(lost);
  const history = await reader.read(folder, { say });
  const last = from - 1;
  if (!history.has('payroll', last) && !history.has('ippis', last)) {
    const ends = Object.keys(SOURCES).map((s) => history.months(s)).filter(Boolean).map((m) => m.last).filter((m) => m < last);
    throw new Refusal(`The books begin in ${reader.shown(from)}, and ${reader.shown(last)} is not in payroll’s history${ends.length ? `, which ends in ${reader.shown(Math.max(...ends))}` : ''}. Add the months that are missing, as one more file, and run it again.`);
  }
  const gone = missing(history, last);
  if (gone.length) throw new Refusal(`Months are missing in payroll’s history before the books begin: ${gone.join('; ')}. Add them, as one more file, and run it again.`);
  return Object.assign(history, { begins: from, last, unnamedOf, lost: lostMonths });
}

module.exports = { take, SOURCES };
