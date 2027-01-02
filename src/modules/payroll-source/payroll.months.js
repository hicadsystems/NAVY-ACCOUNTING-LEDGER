'use strict';

/*
 * Reads a payroll month of one class, both of payroll's tables of it: the navy's own lines and the IPPIS lines. Payroll is only read, by
 * the columns of payroll.columns.js, and only a month payroll has published, with no package being applied (docs/legacy/payroll.md 12.3).
 *
 *   look(period)       what stands ready for a month, class by class:
 *                      { classes: [{ code, name }], published: [periods], codes: [{ code, name, byIppis, active }],
 *                        rows (codes: one amount of a code for a person, see ownCodes; met: every code there is a line of): [{ classCode, className, state, reason, publication, navy, ippis: { lines, total }, codes: [{ code, source, lines, amount }], flags, active }] }
 *                      state 'ready', 'none' (published, with no line), 'not-ready' (with the reason) or 'not-published'.
 *                      The amount of a code is without the lines of people payroll paid nothing. flags: Map(code -> whether it comes from IPPIS), or
 *                      null when the class's list cannot be read. active: Map(code -> whether it is in use now, null when payroll's Status of the
 *                      codes may not be read); of a code, whether it is in one of the lists read
 *   take({ classCode, period })
 *                      { from, publication, mark, lines: [{ source, number, code, amount, unpaid }], flags, active, net, staff, people }
 *                      every line that is not zero, free pay apart, each with the table it was found in ('navy' or 'ippis'). flags and
 *                      active: what the class's own list of pay codes says of IPPIS and of use, read at the same moment. No line is left out here (which of two counts is payroll/payroll.choices.js's), nor for
 *                      its code's status: that is of now, and payroll works a code that is not in use out to nought. `unpaid` is one of the navy's lines, of somebody
 *                      payroll paid nothing that month: it keeps the last deductions of people who left. An IPPIS line is never `unpaid`: payroll
 *                      says nothing of net pay there. net and staff are payroll's own net pay lines, for comparing; people: Map(number key -> name)
 *                      of payroll's list, to name whoever is not a member. With `source`, one table alone, for a month of before 30/12/2026
 *   compare(months)    each { ..., state: 'same' | 'other' | 'withdrawn' | 'unknown', reason, publication }:
 *                      whether a month is still what its `mark` says it was. 'other': read it again. `source` as for take
 *   elsewhere({ classCode, source, period, numbers })
 *                      the lines of these people in the other classes: [{ source, number, code, amount, byIppis }]. When payroll moves a person
 *                      to another class, every month they ever had goes with them
 *
 * `mark` is a short sum over the lines, worked out by payroll's server, and over whether their codes come from IPPIS: it changes when any
 * of them does, and not when a code goes in or out of use.
 *
 * NotReady says why a month cannot be taken yet, in words for the screen. A table or a column that is missing is a
 * reason too: it is never read as nothing.
 */
const crypto = require('crypto');
const periods = require('../../shared/period');
const { keyOf } = require('../../shared/service-number');
const { TABLES, isLeftOut } = require('./payroll.columns');
const { withPayroll, isSetUp, PayrollFault } = require('./payroll.db');
const { name, isDatabase, tableOf, listOf, whatIsThere, noPackageNow } = require('./payroll.there');
const { SOURCES, PACKAGES, whereIs, historyColumn, decimal, isYes, isActive, total: totalOf } = require('./payroll.rules');

// in use in one list is in use; not known in one is not known
const inUse = (a, b) => (a === true || b === true ? true : a === null || b === null ? null : false);
const codeOf = (v) => String(v ?? '').trim().toUpperCase();
const OF_CLASS = Object.keys(TABLES).filter((k) => TABLES[k].of);

/** A month that cannot be taken in now. */
class NotReady extends PayrollFault {
  constructor(message) { super(message); this.name = 'NotReady'; }
}

const need = (at, key, columns = []) => {
  if (!at[key].table) throw new NotReady(`Payroll’s table “${TABLES[key].label}” is not there, or this system may not read all it needs of it.`);
  const gone = columns.find((c) => !at[key].columns[c]);
  if (gone) throw new NotReady(`“${TABLES[key].columns[gone][1]}” of payroll’s table “${TABLES[key].label}” is not there, or this system may not read it.`);
};
const col = (at, key) => name(at.columns[key]);

/** Payroll's own list of classes, each with its database, and what is there centrally. Refuses during a package. */
async function open(select) {
  const central = await whatIsThere(select, ['classes', 'runs', 'publications', 'codes', 'people']);
  need(central, 'classes', ['database']);
  need(central, 'publications');
  need(central, 'runs');
  const run = await noPackageNow(select, central.runs);
  const classes = (await select(`SELECT ${listOf(central.classes)} FROM ${tableOf(central.classes)}`))
    .map((c) => ({ code: String(c.code ?? '').trim(), name: String(c.name ?? '').trim(), database: String(c.database ?? '').trim() })).filter((c) => c.code && !isLeftOut(c.code));
  return { central, run, classes };
}

/** The class with the tables of its database. */
async function classAt(select, at, classCode) {
  const c = at.classes.find((x) => x.code === classCode);
  if (!c) throw new NotReady('Payroll has no such class.');
  if (!c.database) throw new NotReady('Payroll does not say which database this class is in.');
  if (!isDatabase(c.database)) throw new NotReady('The name of this class’s database is not one that can be used.');
  if (!PACKAGES[c.code]) throw new NotReady(`Nobody has said under which name payroll publishes class ${c.code}.`);
  return { ...c, there: await whatIsThere(select, OF_CLASS, c.database) };
}

/** Refuses a month whose new package is prepared and not live yet: payroll names that package already, with its staff and net pay. */
async function mustBeLive(select, at, publication) {
  const { runs } = at.central;
  if (!publication.runId || !runs.columns.liveAt) return;
  const [run] = await select(`SELECT ${col(runs, 'liveAt')} AS liveAt FROM ${tableOf(runs)} WHERE ${col(runs, 'id')} = ?`, [publication.runId]);
  if (run && !run.liveAt) throw new NotReady('Payroll has a new package of this month that is not live yet. Try again when payroll has published it.');
}

/** What payroll says of a month of a class, whatever its status, or null. */
async function publicationOf(select, at, classCode, period) {
  const p = at.central.publications;
  const [row] = await select(`SELECT ${listOf(p)} FROM ${tableOf(p)} WHERE ${col(p, 'key')} = ? AND ${col(p, 'period')} = ?`, [PACKAGES[classCode], period]);
  return row ? { status: row.status, packageId: row.packageId, runId: row.runId ?? null, publishedAt: row.publishedAt, staff: row.staff ?? null, net: row.net === undefined || row.net === null ? null : decimal(row.net) } : null;
}
const isPublished = (p) => !!p && p.status === 'published';
const UNPUBLISHED = 'Payroll has not published this month.';
const samePublication = (a, b) => isPublished(a) && isPublished(b) && a.packageId === b.packageId && a.runId === b.runId && a.publishedAt === b.publishedAt;

// PY rows are net pay, tax and rounding, not pay codes: they are compared with, never taken. FP rows are free pay, a figure of the tax
// and no deduction: the month being worked on has them, and month-end leaves them out of history
const beginsWith = (code, letters) => `UPPER(TRIM(COALESCE(${code}, ''))) LIKE '${letters}%'`;

/**
 * Where the lines are: { from, sql, params } with sql a SELECT of number, code, amount (as payroll writes it) and
 * unpaid (1 or 0), the net pay lines among them. Throws NotReady.
 */
async function linesOf(select, c, source, period) {
  const { there } = c;
  const { year } = periods.parse(period);
  // `paid`: a SELECT of the numbers that have net pay in the month, or null when the source does not say
  const of = (at, amount, [where, params], paid = null) => ({
    sql: `SELECT l.number, l.code, l.amount, ${paid ? 'p.number IS NULL' : '0'} AS unpaid
            FROM (SELECT ${col(at, 'number')} AS number, ${col(at, 'code')} AS code, ${amount} AS amount FROM ${tableOf(at)}
                   WHERE ${where} AND ${amount} <> 0 AND NOT ${beginsWith(col(at, 'code'), 'FP')}) l ${paid ? `LEFT JOIN (${paid[0]}) p ON p.number = l.number` : ''}`,
    params: [...params, ...(paid ? paid[1] : [])],
  });
  if (source === 'ippis') {
    need(there, 'ippis');
    return { from: 'ippis', ...of(there.ippis, col(there.ippis, 'amount'), [`${col(there.ippis, 'period')} = ?`, [period]]) };
  }
  need(there, 'period');
  const at = there.period;
  const rows = await select(`SELECT ${listOf(at)} FROM ${tableOf(at)} WHERE ${col(at, 'type')} = 'BT05'`);
  const where = whereIs(rows.length === 1 ? rows[0] : null, period);
  if (where.problem) throw new NotReady(where.problem);
  if (where.from === 'history') {
    const month = historyColumn(period);
    need(there, 'history', [month]);
    const h = there.history;
    const ofYear = [`${col(h, 'year')} = ?`, [String(year)]];
    return { from: 'history', ...of(h, col(h, month), ofYear, [`SELECT DISTINCT ${col(h, 'number')} AS number FROM ${tableOf(h)} WHERE ${ofYear[0]} AND ${beginsWith(col(h, 'code'), 'PY01')} AND ${col(h, month)} <> 0`, ofYear[1]]) };
  }
  need(there, 'working');
  need(there, 'paid');
  const { paid } = there;
  return { from: 'working', ...of(there.working, col(there.working, 'amount'), ['TRUE', []], [`SELECT DISTINCT ${col(paid, 'number')} AS number FROM ${tableOf(paid)} WHERE ${col(paid, 'month')} = ? AND ${col(paid, 'net')} <> 0`, [String(periods.parse(period).month)]]) };
}

/** The lines of a table by code, and its mark: { mark, lines, total, codes: [{ code, lines, amount }] }; a code's amount is without unpaid lines. */
async function markOf(select, { sql, params }) {
  const rows = await select(`SELECT code, COUNT(*) AS n, SUM(amount) AS total, SUM(IF(unpaid, 0, amount)) AS paid, SUM(CRC32(CONCAT_WS('|', number, code, CAST(amount AS DECIMAL(19,4)), unpaid))) AS mark
    FROM (${sql}) x WHERE NOT ${beginsWith('code', 'PY')} GROUP BY code`, params);
  const lines = rows.reduce((n, r) => n + Number.parseInt(r.n, 10), 0);
  const total = totalOf(rows.map((r) => r.total));
  const codes = new Map();
  for (const r of rows) {
    const code = codeOf(r.code);
    const c = codes.get(code) || { code, lines: 0, amount: '0.00' };
    codes.set(code, { code, lines: c.lines + Number.parseInt(r.n, 10), amount: totalOf([c.amount, r.paid]) });
  }
  return { lines, total, codes: [...codes.values()], mark: `${lines}/${total ?? 'x'}/${rows.reduce((t, r) => t + BigInt(r.mark), 0n)}` };
}

/**
 * What the class's own list says of each of its pay codes: { flags: Map(code -> whether it comes from IPPIS), active: Map(code -> whether it is in
 * use now) }. Only Yes is IPPIS: whatever else is there, and a code that is not in the list, is the navy's. active is null when the Status may not be read.
 */
async function listOfCodes(select, c) {
  need(c.there, 'codes', ['byIppis']);
  const at = c.there.codes;
  const flags = new Map();
  const active = new Map();
  for (const r of await select(`SELECT ${listOf(at)} FROM ${tableOf(at)}`)) {
    const code = codeOf(r.code);
    if (!code) continue;
    flags.set(code, isYes(r.byIppis) && flags.get(code) !== false); // listed twice and not the same: not Yes
    active.set(code, at.columns.status ? isActive(r.status) || active.get(code) === true : null);
  }
  return { flags, active };
}

/**
 * Where a month's lines are, and what they come to: { from, tables: [{ source, sql, params, lines, total, codes }], flags, active, mark }.
 * With `source` one table alone and nothing of the codes, with the mark a month of before 30/12/2026 kept.
 */
async function monthOf(select, c, period, source = null) {
  const tables = [];
  for (const s of source ? [source] : Object.keys(SOURCES)) {
    const where = await linesOf(select, c, s, period);
    tables.push({ source: s, ...where, ...await markOf(select, where) });
  }
  if (source) return { from: tables[0].from, tables, flags: null, active: null, mark: tables[0].mark };
  const { flags, active } = await listOfCodes(select, c);
  const says = [...new Set(tables.flatMap((t) => t.codes.map((x) => x.code)))].sort().map((code) => `${code}=${flags.get(code) === true}`);
  return { from: tables[0].from, tables, flags, active, mark: crypto.createHash('sha256').update([...tables.map((t) => t.mark), ...says].join('|')).digest('hex') };
}

/**
 * What each code comes to by the rule of payroll/payroll.choices.js (ownLines), added up by payroll's server: [{ code, source, lines, amount }]. A code
 * of IPPIS has its IPPIS lines and the navy's of whoever has none there; any other code has the navy's alone.
 */
async function ownCodes(select, { tables, flags }) {
  const [navy, ippis] = ['navy', 'ippis'].map((s) => tables.find((t) => t.source === s));
  const fromIppis = (c) => flags.get(c.code) === true;
  const own = [...navy.codes.filter((c) => !fromIppis(c)).map((c) => ({ ...c, source: 'navy' })), ...ippis.codes.filter(fromIppis).map((c) => ({ ...c, source: 'ippis' }))];
  const both = navy.codes.filter(fromIppis);
  const inIppis = new Set(ippis.codes.map((c) => c.code));
  own.push(...both.filter((c) => !inIppis.has(c.code)).map((c) => ({ ...c, source: 'navy' })));
  const some = both.filter((c) => inIppis.has(c.code)).map((c) => c.code);
  if (!some.length) return own;
  // the two tables may not be written in one alphabet, nor a number with the same strokes and spaces
  const plain = (column) => `CONVERT(${column} USING utf8mb4) COLLATE utf8mb4_general_ci`;
  const of = ({ sql }, more) => `SELECT ${plain("REPLACE(REPLACE(number, '/', ''), ' ', '')")} AS number, ${plain('UPPER(TRIM(code))')} AS code${more} FROM (${sql}) x WHERE UPPER(TRIM(code)) IN (?)`;
  const rows = await select(`SELECT n.code, COUNT(*) AS n, SUM(IF(n.unpaid, 0, n.amount)) AS paid FROM (${of(navy, ', amount, unpaid')}) n
    LEFT JOIN (SELECT DISTINCT number, code FROM (${of(ippis, '')}) y) i ON i.number = n.number AND i.code = n.code WHERE i.number IS NULL GROUP BY n.code`, [...navy.params, some, ...ippis.params, some]);
  return [...own, ...rows.map((r) => ({ code: codeOf(r.code), source: 'navy', lines: Number.parseInt(r.n, 10), amount: totalOf([r.paid]) }))];
}

/** Payroll's own net pay and number of staff of the month, from where its lines are. */
async function netOf(select, c, period, from, lines) {
  if (from === 'ippis') return { net: null, staff: null };
  if (from === 'history') {
    const own = lines.filter((l) => String(l.code ?? '').trim().toUpperCase() === 'PY01');
    return { net: own.map((l) => l.amount), staff: own.length };
  }
  const { paid } = c.there;
  const rows = await select(`SELECT ${col(paid, 'net')} AS net FROM ${tableOf(paid)} WHERE ${col(paid, 'month')} = ?`, [String(periods.parse(period).month)]);
  return { net: rows.map((r) => r.net), staff: rows.length };
}

async function peopleOf(select, at) {
  const { people } = at.central;
  if (!people.table) return new Map();
  const keys = ['number', 'surname', 'otherNames'].filter((k) => people.columns[k]);
  const rows = await select(`SELECT ${keys.map((k) => `${col(people, k)} AS ${name(k)}`).join(', ')} FROM ${tableOf(people)}`);
  return new Map(rows.map((r) => [keyOf(r.number), [r.surname, r.otherNames].map((v) => String(v ?? '').trim()).filter(Boolean).join(' ')]));
}

async function take({ classCode, period, source = null }) {
  if (source && !SOURCES[source]) throw new Error('A table of payroll’s months is the navy’s own or IPPIS.');
  const read = await withPayroll(async (select) => {
    const at = await open(select);
    const c = await classAt(select, at, classCode);
    const publication = await publicationOf(select, at, classCode, period);
    if (!isPublished(publication)) throw new NotReady(UNPUBLISHED);
    await mustBeLive(select, at, publication);
    const month = await monthOf(select, c, period, source);
    const rows = [];
    for (const t of month.tables) rows.push({ source: t.source, rows: await select(t.sql, t.params) });
    return { at, publication, ...month, rows, own: await netOf(select, c, period, month.from, rows[0].rows), people: await peopleOf(select, at) };
  });
  // a new look, outside the moment that was read: the month may have been published again, or a package begun
  await withPayroll(async (select) => {
    const run = await noPackageNow(select, read.at.central.runs);
    if (run !== read.at.run || !samePublication(read.publication, await publicationOf(select, read.at, classCode, period))) {
      throw new NotReady('Payroll changed while it was being read. Try again.');
    }
  });
  const lines = [];
  for (const { source: found, rows } of read.rows) {
    for (const r of rows) {
      const code = codeOf(r.code);
      if (code.startsWith('PY')) continue;
      const amount = decimal(r.amount);
      const number = String(r.number ?? '').trim();
      if (amount === null || code.length > 40 || number.length > 50) throw new NotReady('A line of this month has an amount, a pay code or a number that cannot be read.');
      lines.push({ source: found, number, code, amount, unpaid: String(r.unpaid) === '1' });
    }
  }
  if (!lines.length) throw new NotReady('Payroll has published this month, and it has no line for this class.');
  return { from: read.from, publication: read.publication, mark: read.mark, lines, flags: read.flags, active: read.active, net: read.own.net, staff: read.own.staff, people: read.people };
}

async function look(period) {
  periods.parse(period);
  return withPayroll(async (select) => {
    const at = await open(select);
    const p = at.central.publications;
    const published = (await select(`SELECT DISTINCT ${col(p, 'period')} AS period FROM ${tableOf(p)} WHERE ${col(p, 'status')} = 'published'`)).map((r) => r.period).filter((m) => /^[1-9]\d{3}(0[1-9]|1[0-2])$/.test(m)).sort();
    const rows = [];
    const codes = new Map();
    const learn = async (t) => {
      if (!t.table) return;
      for (const r of await select(`SELECT ${listOf(t)} FROM ${tableOf(t)}`)) {
        const code = codeOf(r.code);
        const known = codes.get(code) || { byIppis: null, active: false };
        codes.set(code, {
          name: String(r.name ?? '').trim(), byIppis: t.columns.byIppis ? isYes(r.byIppis) : known.byIppis,
          active: inUse(known.active, t.columns.status ? isActive(r.status) : null),
        });
      }
    };
    for (const { code: classCode, name: className } of at.classes) {
      let c = null;
      let publication = null;
      let problem = '';
      try {
        c = await classAt(select, at, classCode);
        publication = await publicationOf(select, at, classCode, period);
        await learn(c.there.codes);
      } catch (err) {
        if (!(err instanceof NotReady)) throw err;
        problem = err.message;
      }
      const row = { classCode, className, state: 'not-ready', reason: problem, publication, navy: { lines: null, total: null }, ippis: { lines: null, total: null }, codes: [], met: [], flags: null, active: null };
      rows.push(row);
      if (problem) continue;
      try {
        if (!isPublished(publication)) Object.assign(row, { state: 'not-published', reason: UNPUBLISHED });
        Object.assign(row, await listOfCodes(select, c));
        if (!isPublished(publication)) continue;
        await mustBeLive(select, at, publication);
        const month = await monthOf(select, c, period);
        row.codes = await ownCodes(select, month);
        row.met = [...new Set(month.tables.flatMap((t) => t.codes.map((x) => x.code)))];
        for (const t of month.tables) row[t.source] = { lines: row.codes.filter((x) => x.source === t.source).reduce((n, x) => n + x.lines, 0), total: t.total };
        const none = !row.navy.lines && !row.ippis.lines;
        Object.assign(row, { state: none ? 'none' : 'ready', reason: none ? 'Payroll has no line for this class in this month.' : '' });
      } catch (err) {
        if (!(err instanceof NotReady)) throw err;
        if (row.state === 'not-ready') row.reason = err.message;
      }
    }
    await learn(at.central.codes); // the central list has the last word
    codes.delete('');
    return { classes: at.classes.map(({ code, name: n }) => ({ code, name: n })), published, rows, codes: [...codes].filter(([k]) => !k.startsWith('PY')).map(([code, c]) => ({ code, ...c })) };
  });
}

async function compare(months) {
  if (!months.length) return [];
  return withPayroll(async (select) => {
    const at = await open(select);
    const classes = new Map();
    const out = [];
    for (const m of months) {
      const r = { ...m, state: 'unknown', reason: '', publication: null };
      out.push(r);
      try {
        if (!classes.has(m.classCode)) classes.set(m.classCode, await classAt(select, at, m.classCode));
        r.publication = await publicationOf(select, at, m.classCode, m.period);
        if (!isPublished(r.publication)) { r.state = 'withdrawn'; continue; }
        await mustBeLive(select, at, r.publication);
        const { mark } = await monthOf(select, classes.get(m.classCode), m.period, m.source || null);
        r.state = mark === m.mark ? 'same' : 'other';
      } catch (err) {
        if (!(err instanceof NotReady)) throw err;
        r.reason = err.message;
      }
    }
    return out;
  });
}

async function elsewhere({ classCode, source = null, period, numbers }) {
  if (!numbers.length) return [];
  return withPayroll(async (select) => {
    const at = await open(select);
    const out = [];
    for (const { code: other } of at.classes) {
      if (other === classCode) continue;
      try {
        const c = await classAt(select, at, other);
        const publication = await publicationOf(select, at, other, period);
        if (!isPublished(publication)) continue;
        await mustBeLive(select, at, publication);
        const flags = source ? new Map() : (await listOfCodes(select, c)).flags;
        for (const s of source ? [source] : Object.keys(SOURCES)) {
          const { sql, params } = await linesOf(select, c, s, period);
          for (const r of await select(`SELECT number, code, amount FROM (${sql}) x WHERE unpaid = 0 AND number IN (?)`, [...params, numbers])) out.push({ source: s, number: r.number, code: codeOf(r.code), amount: decimal(r.amount), byIppis: flags.get(codeOf(r.code)) === true });
        }
      } catch (err) {
        if (!(err instanceof NotReady)) throw err; // a class that cannot be read explains nothing: the difference stands
      }
    }
    return out;
  });
}

module.exports = { look, take, compare, elsewhere, isSetUp, NotReady, PayrollFault };
