'use strict';

/*
 * What every reading of payroll shares: which of the listed columns are there, how they are named in a query, and
 * whether a package is being applied.
 *
 * The columns that exist are asked of information_schema, which shows a login only what it may read: a column that is
 * there and not granted counts as not sent.
 */
const { TABLES } = require('./payroll.columns');
const { PayrollFault } = require('./payroll.db');

const name = (n) => {
  if (!/^[A-Za-z0-9_]+$/.test(n)) throw new Error(`"${n}" is not a name for a payroll table or column.`);
  return `\`${n}\``;
};

// a class database's name comes from a row of payroll's, so it is checked before it is ever part of a query
const DATABASE = /^[A-Za-z0-9_$-]{1,64}$/;
const NOT_PAYROLL = ['mysql', 'information_schema', 'performance_schema', 'sys'];
const isDatabase = (d) => DATABASE.test(String(d || '')) && !NOT_PAYROLL.includes(String(d).toLowerCase());
function databaseName(d) {
  if (!isDatabase(d)) throw new Error('That is not the name of a payroll database.');
  return `\`${d}\``;
}

/**
 * Which columns of these tables are there: { table key: { table, columns: { key: real column name } } }; `table` is null
 * when one the table needs is not. Names are matched whatever their case. Without `database`, the connection's own.
 */
async function whatIsThere(select, keys, database = null) {
  const names = keys.map((k) => TABLES[k].table.toLowerCase());
  const rows = await select(`SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ${database ? '?' : 'DATABASE()'} AND LOWER(TABLE_NAME) IN (?)`, database ? [database, names] : [names]);
  const real = new Map(rows.map((r) => [`${r.t}.${r.c}`.toLowerCase(), r]));
  const out = {};
  for (const key of keys) {
    const def = TABLES[key];
    const found = Object.entries(def.columns).filter(([, [column]]) => real.has(`${def.table}.${column}`.toLowerCase()));
    out[key] = {
      database,
      table: found.length ? real.get(`${def.table}.${found[0][1][0]}`.toLowerCase()).t : null,
      columns: Object.fromEntries(found.map(([k, [column]]) => [k, real.get(`${def.table}.${column}`.toLowerCase()).c])),
    };
    if (def.needs.some((k) => !out[key].columns[k])) out[key].table = null;
  }
  return out;
}

/** The table as a query names it, with its database when it is a class's. */
const tableOf = (at) => `${at.database ? `${databaseName(at.database)}.` : ''}${name(at.table)}`;
const listOf = (at) => Object.entries(at.columns).map(([key, column]) => `${name(column)} AS ${name(key)}`).join(', ');

/** Refuses while a package is being applied; answers which was the last to begin and to go live, to see that nothing happened meanwhile. */
async function noPackageNow(select, at) {
  if (!at.table) return null;
  const c = at.columns;
  const [open] = await select(`SELECT ${name(c.startedAt)} AS startedAt FROM ${name(at.table)} WHERE ${name(c.startedAt)} IS NOT NULL AND ${name(c.finishedAt)} IS NULL ORDER BY ${name(c.startedAt)} LIMIT 1`);
  if (open) throw new PayrollFault(`Payroll is applying a package (started ${String(open.startedAt).slice(0, 16)}). Try again when it has finished.`);
  const [last] = await select(`SELECT MAX(${name(c.id)}) AS id, ${c.liveAt ? `MAX(${name(c.liveAt)})` : 'NULL'} AS liveAt FROM ${name(at.table)}`);
  return last && last.id !== null ? `${last.id} ${last.liveAt ?? ''}` : null;
}

module.exports = { name, isDatabase, tableOf, listOf, whatIsThere, noPackageNow };
