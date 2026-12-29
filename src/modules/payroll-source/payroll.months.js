'use strict';

/*
 * Reads a payroll month of one class: the navy's own payroll or IPPIS. Payroll is only read, by the columns of
 * payroll.columns.js, and only a month payroll has published, with no package being applied (docs/legacy/payroll.md 12.3).
 *
 *   look(period)       what stands ready for a month, every class and source:
 *                      { classes: [{ code, name }], published: [periods], codes: [{ code, name, byIppis }],
 *                        rows: [{ classCode, source, state, reason, publication, lines, total }] }
 *                      state 'ready', 'none' (published, with no line), 'not-ready' (with the reason) or 'not-published'
 *   take({ classCode, source, period })
 *                      { from, publication, mark, lines: [{ number, code, amount, unpaid }], net, staff, people }
 *                      every line that is not zero, free pay apart; `unpaid` is a line of somebody payroll paid nothing that month:
 *                      it keeps the last deductions of people who left. net and staff are payroll's own net pay lines, for comparing;
 *                      people: Map(number key -> name) of payroll's list, to name whoever is not a member
 *   compare(months)    each { ..., state: 'same' | 'other' | 'withdrawn' | 'unknown', reason, publication }:
 *                      whether a month is still what `packageId`, `publishedAt` and `mark` say it was. 'other': read it again
 *   elsewhere({ classCode, source, period, numbers })
 *                      the lines of these people in the other classes: [{ number, code, amount }]. When payroll moves a person to
 *                      another class, every month they ever had goes with them
 *
 * `mark` is a short sum over the lines, worked out by payroll's server, that changes when any of them does.
 *
 * NotReady says why a month cannot be taken yet, in words for the screen. A table or a column that is missing is a
 * reason too: it is never read as nothing.
 */
const periods = require('../../shared/period');
const { keyOf } = require('../../shared/service-number');
const { TABLES } = require('./payroll.columns');
const { withPayroll, isSetUp, PayrollFault } = require('./payroll.db');
const { name, isDatabase, tableOf, listOf, whatIsThere, noPackageNow } = require('./payroll.there');
const { SOURCES, PACKAGES, whereIs, historyColumn, decimal, yesNo } = require('./payroll.rules');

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
    .map((c) => ({ code: String(c.code ?? '').trim(), name: String(c.name ?? '').trim(), database: String(c.database ?? '').trim() })).filter((c) => c.code);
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
 * Where the lines are: { from, sql, params } with sql a SELECT of number, code, amount (with four decimals, wherever it is
 * read) and unpaid (1 or 0), the net pay lines among them. Throws NotReady.
 */
async function linesOf(select, c, source, period) {
  const { there } = c;
  const { year } = periods.parse(period);
  // `paid`: a SELECT of the numbers that have net pay in the month, or null when the source does not say
  const of = (at, amount, [where, params], paid = null) => ({
    sql: `SELECT l.number, l.code, CAST(l.amount AS DECIMAL(19,4)) AS amount, ${paid ? 'p.number IS NULL' : '0'} AS unpaid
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

async function markOf(select, { sql, params }) {
  const [r] = await select(`SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total, COALESCE(SUM(CRC32(CONCAT_WS('|', number, code, amount, unpaid))), 0) AS mark FROM (${sql}) x WHERE NOT ${beginsWith('code', 'PY')}`, params);
  const total = decimal(r.total);
  return { lines: Number.parseInt(r.n, 10), total, mark: `${r.n}/${total ?? r.total}/${r.mark}` };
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

async function take({ classCode, source, period }) {
  if (!SOURCES[source]) throw new Error('A payroll month is of the navy’s payroll or of IPPIS.');
  const read = await withPayroll(async (select) => {
    const at = await open(select);
    const c = await classAt(select, at, classCode);
    const publication = await publicationOf(select, at, classCode, period);
    if (!isPublished(publication)) throw new NotReady(UNPUBLISHED);
    await mustBeLive(select, at, publication);
    const where = await linesOf(select, c, source, period);
    const { mark } = await markOf(select, where);
    const rows = await select(where.sql, where.params);
    return { at, publication, from: where.from, mark, rows, own: await netOf(select, c, period, where.from, rows), people: await peopleOf(select, at) };
  });
  // a new look, outside the moment that was read: the month may have been published again, or a package begun
  await withPayroll(async (select) => {
    const run = await noPackageNow(select, read.at.central.runs);
    if (run !== read.at.run || !samePublication(read.publication, await publicationOf(select, read.at, classCode, period))) {
      throw new NotReady('Payroll changed while it was being read. Try again.');
    }
  });
  const lines = [];
  for (const r of read.rows) {
    const code = String(r.code ?? '').trim().toUpperCase();
    if (code.startsWith('PY')) continue;
    const amount = decimal(r.amount);
    const number = String(r.number ?? '').trim();
    if (amount === null || code.length > 40 || number.length > 50) throw new NotReady('A line of this month has an amount, a pay code or a number that cannot be read.');
    lines.push({ number, code, amount, unpaid: Number(r.unpaid) === 1 });
  }
  if (!lines.length) throw new NotReady('Payroll has published this month, and it has no line for this class.');
  return { from: read.from, publication: read.publication, mark: read.mark, lines, net: read.own.net, staff: read.own.staff, people: read.people };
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
        const code = String(r.code ?? '').trim().toUpperCase();
        const byIppis = yesNo(r.byIppis);
        codes.set(code, { name: String(r.name ?? '').trim(), byIppis: byIppis === null && codes.has(code) ? codes.get(code).byIppis : byIppis });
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
      for (const source of Object.keys(SOURCES)) {
        const row = { classCode, className, source, state: 'not-ready', reason: problem, publication, lines: null, total: null };
        rows.push(row);
        if (problem) continue;
        if (!isPublished(publication)) { Object.assign(row, { state: 'not-published', reason: UNPUBLISHED }); continue; }
        try {
          await mustBeLive(select, at, publication);
          const found = await markOf(select, await linesOf(select, c, source, period));
          Object.assign(row, { state: found.lines ? 'ready' : 'none', reason: found.lines ? '' : 'Payroll has no line for this class in this month.', lines: found.lines, total: found.total });
        } catch (err) {
          if (!(err instanceof NotReady)) throw err;
          row.reason = err.message;
        }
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
        const { mark } = await markOf(select, await linesOf(select, classes.get(m.classCode), m.source, m.period));
        r.state = mark === m.mark ? 'same' : 'other';
      } catch (err) {
        if (!(err instanceof NotReady)) throw err;
        r.reason = err.message;
      }
    }
    return out;
  });
}

async function elsewhere({ classCode, source, period, numbers }) {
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
        const { sql, params } = await linesOf(select, c, source, period);
        for (const r of await select(`SELECT number, code, amount FROM (${sql}) x WHERE unpaid = 0 AND number IN (?)`, [...params, numbers])) out.push({ number: r.number, code: String(r.code ?? '').trim().toUpperCase(), amount: decimal(r.amount) });
      } catch (err) {
        if (!(err instanceof NotReady)) throw err; // a class that cannot be read explains nothing: the difference stands
      }
    }
    return out;
  });
}

module.exports = { look, take, compare, elsewhere, isSetUp, NotReady, PayrollFault };
