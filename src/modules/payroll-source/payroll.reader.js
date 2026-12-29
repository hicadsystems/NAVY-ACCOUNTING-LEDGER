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
 *
 * The columns that exist are asked of information_schema, which shows a login only what it may read: a column that is
 * there and not granted counts as not sent.
 */
const { TABLES } = require('./payroll.columns');
const { withPayroll, isSetUp, PayrollFault } = require('./payroll.db');

const name = (n) => {
  if (!/^[A-Za-z0-9_]+$/.test(n)) throw new Error(`"${n}" is not a name for a payroll table or column.`);
  return `\`${n}\``;
};

/** Which listed columns are there: { table key: { key: real column name } }. Names are matched whatever their case. */
async function whatIsThere(select) {
  const names = Object.values(TABLES).map((t) => t.table);
  const rows = await select('SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) IN (?)', [names.map((n) => n.toLowerCase())]);
  const real = new Map(rows.map((r) => [`${r.t}.${r.c}`.toLowerCase(), r]));
  const out = {};
  for (const [key, def] of Object.entries(TABLES)) {
    const found = Object.entries(def.columns).filter(([, [column]]) => real.has(`${def.table}.${column}`.toLowerCase()));
    out[key] = {
      table: found.length ? real.get(`${def.table}.${found[0][1][0]}`.toLowerCase()).t : null,
      columns: Object.fromEntries(found.map(([k, [column]]) => [k, real.get(`${def.table}.${column}`.toLowerCase()).c])),
    };
    if (def.needs.some((k) => !out[key].columns[k])) out[key].table = null;
  }
  return out;
}

const listOf = (at) => Object.entries(at.columns).map(([key, column]) => `${name(column)} AS ${name(key)}`).join(', ');

/** Refuses while a package is being applied; answers the last package's id, to see that none began meanwhile. */
async function noPackageNow(select, at) {
  if (!at.table) return null;
  const c = at.columns;
  const [open] = await select(`SELECT ${name(c.startedAt)} AS startedAt FROM ${name(at.table)} WHERE ${name(c.startedAt)} IS NOT NULL AND ${name(c.finishedAt)} IS NULL ORDER BY ${name(c.startedAt)} LIMIT 1`);
  if (open) throw new PayrollFault(`Payroll is applying a package (started ${String(open.startedAt).slice(0, 16)}). Try again when it has finished.`);
  const [last] = await select(`SELECT MAX(${name(c.id)}) AS id FROM ${name(at.table)}`);
  return last ? last.id : null;
}

function missingFrom(there) {
  const out = [];
  for (const [key, def] of Object.entries(TABLES)) {
    const gone = there[key].table ? Object.entries(def.columns).filter(([k]) => !there[key].columns[k]) : [];
    if (!there[key].table || gone.length) out.push({ key, table: def.label, keys: gone.map(([k]) => k), columns: gone.map(([, [, label]]) => label) });
  }
  return out;
}

async function read() {
  const { result, runs, last } = await withPayroll(async (select) => {
    const there = await whatIsThere(select);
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
