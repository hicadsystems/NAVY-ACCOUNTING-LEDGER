'use strict';

/*
 * Reads payroll for the member register, the columns of payroll.columns.js and nothing else.
 *
 *   read()   { people, children, kin, spouses, classes, missing }
 *            each a list of { our key: text or null }, or null when the table was not sent; a key of a column payroll
 *            does not have is left out of `sent[table]`
 *            A status, an exit type, a command and a relationship come as what payroll's own lists say their codes stand for,
 *            or as the code when the list does not have it
 *            A person's branch is the description of their unit, found by their location code
 *            titles    Map(rank code -> its description), for a rank the Rank table has by that name alone
 *            sent      { table: Set of our keys that were read }
 *            leftOut   Set of the number keys of people in a class that is not for the ledger; they and their family are not in the lists
 *            missing   [{ key, table, keys, columns }]: our keys and the labels; keys empty when it is the whole table
 *
 * Throws PayrollFault, with words for the screen, when payroll cannot be reached, answers with nobody, or is applying
 * a package (asked before the reading and again after it).
 */
const { TABLES, isLeftOut } = require('./payroll.columns');
const { keyOf } = require('../../shared/service-number');
const { withPayroll, isSetUp, PayrollFault } = require('./payroll.db');
const { name, listOf, whatIsThere, noPackageNow } = require('./payroll.there');

/** What the member register is read from. */
const KEYS = ['people', 'children', 'kin', 'spouses', 'classes', 'runs', 'titles', 'statuses', 'exitTypes', 'commands', 'locations', 'relationships'];
const STANDS_FOR = { people: { payrollStatus: 'statuses', exitType: 'exitTypes', command: 'commands' }, kin: { relationship: 'relationships' } };
const codeOf = (v) => String(v ?? '').trim().toUpperCase();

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
    const listed = async (key) => {
      const rows = there[key].table ? await select(`SELECT ${listOf(there[key])} FROM ${name(there[key].table)}`) : [];
      // these lists have no unique key: of a code that is there twice, the first text in the alphabet is taken, so that every reading takes the same
      const texts = rows.map((r) => [codeOf(r.code), String(r.name ?? '').trim()]).filter(([code, text]) => code && text);
      return new Map(texts.sort(([, a], [, b]) => (a < b ? 1 : a > b ? -1 : 0)));
    };
    out.titles = await listed('titles');
    for (const [key, fields] of Object.entries(STANDS_FOR)) {
      for (const [field, list] of Object.entries(fields)) {
        if (!out[key] || !out.sent[key].has(field)) continue;
        const known = await listed(list);
        for (const row of out[key]) row[field] = known.get(codeOf(row[field])) || row[field];
      }
    }
    if (out.sent.people.has('location') && there.locations.table) {
      const units = await listed('locations');
      for (const row of out.people) row.branch = units.get(codeOf(row.location)) || null;
      out.sent.people.add('branch');
    }
    return { result: out, runs: there.runs, last: before };
  });
  const out = result.people.filter((p) => isLeftOut(p.classCode));
  result.people = result.people.filter((p) => !isLeftOut(p.classCode));
  const stays = new Set(result.people.map((p) => keyOf(p.number)));
  result.leftOut = new Set(out.map((p) => keyOf(p.number)).filter((k) => k && !stays.has(k)));
  for (const key of ['children', 'kin', 'spouses']) if (result[key]) result[key] = result[key].filter((r) => !result.leftOut.has(keyOf(r.number)));
  if (result.classes) result.classes = result.classes.filter((c) => !isLeftOut(c.code));
  if (!result.people.length) throw new PayrollFault('Payroll answered with nobody in it.');
  // a new look, outside the moment that was read: a package that began meanwhile may have been half applied to it
  const after = await withPayroll((select) => noPackageNow(select, runs));
  if (after !== last) throw new PayrollFault('Payroll applied a package while it was being read. Try again.');
  return result;
}

module.exports = { read, isSetUp, PayrollFault };
