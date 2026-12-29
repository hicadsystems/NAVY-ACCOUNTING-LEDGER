'use strict';

/*
 * Reads payroll for the member register, the columns of payroll.columns.js and nothing else.
 *
 *   read()   { people, children, kin, spouses, classes, missing }
 *            each a list of { our key: text or null }, or null when the table was not sent; a key of a column payroll
 *            does not have is left out of `sent[table]`
 *            sent      { table: Set of our keys that were read }
 *            missing   [{ key, table, keys, columns }]: our keys and the labels; keys empty when it is the whole table
 *
 * Throws PayrollFault, with words for the screen, when payroll cannot be reached, answers with nobody, or is applying
 * a package (asked before the reading and again after it).
 */
const { TABLES } = require('./payroll.columns');
const { withPayroll, isSetUp, PayrollFault } = require('./payroll.db');
const { name, listOf, whatIsThere, noPackageNow } = require('./payroll.there');

/** What the member register is read from. */
const KEYS = ['people', 'children', 'kin', 'spouses', 'classes', 'runs'];

function missingFrom(there) {
  const out = [];
  for (const key of KEYS) {
    const def = TABLES[key];
    const gone = there[key].table ? Object.entries(def.columns).filter(([k]) => !there[key].columns[k]) : [];
    if (!there[key].table || gone.length) out.push({ key, table: def.label, keys: gone.map(([k]) => k), columns: gone.map(([, [, label]]) => label) });
  }
  return out;
}

async function read() {
  const { result, runs, last } = await withPayroll(async (select) => {
    const there = await whatIsThere(select, KEYS);
    if (!there.people.table) throw new PayrollFault('Payroll’s list of people is not there, or this system may not read it.');
    const before = await noPackageNow(select, there.runs);
    const out = { sent: {}, missing: missingFrom(there) };
    for (const key of ['people', 'children', 'kin', 'spouses', 'classes']) {
      const at = there[key];
      out.sent[key] = new Set(at.table ? Object.keys(at.columns) : []);
      out[key] = at.table ? await select(`SELECT ${listOf(at)} FROM ${name(at.table)}`) : null;
    }
    return { result: out, runs: there.runs, last: before };
  });
  if (!result.people.length) throw new PayrollFault('Payroll answered with nobody in it.');
  // a new look, outside the moment that was read: a package that began meanwhile may have been half applied to it
  const after = await withPayroll((select) => noPackageNow(select, runs));
  if (after !== last) throw new PayrollFault('Payroll applied a package while it was being read. Try again.');
  return result;
}

module.exports = { read, isSetUp, PayrollFault };
