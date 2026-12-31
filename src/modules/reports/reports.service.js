'use strict';

/*
 * The balance sheet and the surplus and deficit, on the screen; reports.print.js puts the same answers on paper and in
 * Excel. They only read. Each statement is read in one transaction, so that every figure of it is of one moment, and its
 * figures come from the ledger's movements, added up in exact decimals by the database and in kobo here.
 *
 * A cell is { amount, words }: an amount as decimal text, on the side its section is read on, and words when there is
 * something to say instead ("Nothing"; "Not started" for a time before the books begin, when there is no amount at all; "Closed").
 *
 * A closed year (periods.year.js). Its closing entry took income and expenses to the Surplus Account. The surplus and deficit leaves
 * that entry out, so a year reads the same before and after. The balance sheet has it in, as in every balance: at the end of a closed
 * December the surplus is in the fund, and the line it had until then says so instead of counting it again.
 */
const db = require('../../db');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { forbidden, notFound, validationError } = require('../../shared/errors');
const { toId, pageNumber, readMonth, paging } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const repo = require('./reports.repo');
const rules = require('./reports.rules');

const atOneMoment = (work) => db.transaction((tx) => work(tx.connection));
const NOTHING = 'Nothing';
const NOT_STARTED = 'Not started';
const CLOSED = 'Closed';
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

// ---- which funds, which months ----

/** What the request is for: the session's fund, or every fund in use for a person who may work in all of them. */
async function readScope(fund, query, conn) {
  const every = await repo.funds(conn);
  const all = query.funds === 'all';
  if (query.funds && !all) throw validationError('Choose the fund from the list.', { funds: 'Choose the fund from the list.' });
  const inUse = every.filter((f) => f.is_active);
  const mayAll = await rules.mayWorkInEvery(inUse.map((f) => f.id));
  const funds = all ? inUse : every.filter((f) => f.id === fund.id);
  if (all && !mayAll) throw forbidden('All funds together is for a person who may work in every fund.', 'NOT_EVERY_FUND');
  const begun = funds.filter((f) => f.first);
  const first = begun.reduce((least, f) => (!least || f.first < least ? f.first : least), null);
  const last = begun.reduce((most, f) => (!most || f.last > most ? f.last : most), null);
  const months = [];
  if (first) for (let p = last; periods.compare(p, first) >= 0; p = periods.previous(p)) months.push({ code: p, label: periods.label(p) });
  return { all, mayAll, name: all ? rules.ALL_FUNDS : fund.name, code: all ? 'ALL' : fund.code, funds, months, left: all ? every.filter((f) => !f.is_active && f.first) : [] };
}

function readUpTo(scope, query) {
  if (!scope.months.length) return null;
  const upTo = readMonth(query.upTo, scope.months[0].code, 'upTo');
  if (!scope.months.some((m) => m.code === upTo)) throw validationError(`Choose a month from ${scope.months[scope.months.length - 1].label} to ${scope.months[0].label}.`, { upTo: 'Choose the month from the list.' });
  return upTo;
}

/** The month asked for and the same one a year before, each with the range it covers; `range` is null before any books. */
function columnsOf(scope, upTo, from, label) {
  return [upTo, rules.yearBefore(upTo)].map((p) => {
    const started = scope.funds.some((f) => f.first && f.first <= p);
    return { period: p, label: label(p), started, range: started ? { from: from(p), to: p } : null };
  });
}

/** For each column, the funds whose year was closed in that month: the December itself, not the months after it. */
const closedIn = (columns, closed) => columns.map((c) => closed.filter((y) => y.period === c.period));

/** What a closed year did with its surplus, in words. */
function closedNotes(scope, columns, shut) {
  const names = new Map(scope.funds.map((f) => [f.id, f.name]));
  const went = (y) => { const k = kobo(y.moved); return k === 0n ? 'nothing' : `${k > 0n ? 'a surplus' : 'a deficit'} of ${money.format(k > 0n ? k : -k)}`; };
  return columns.map((c, i) => {
    if (!shut[i].length) return null;
    const year = c.period.slice(0, 4);
    if (scope.all) return `${year} is closed, so its surplus is in the Surplus Account and not on a line of its own: ${list(shut[i].map((y) => `${names.get(y.fund_id)} (${went(y)})`))}.`;
    const [y] = shut[i];
    return y.number ? `${year} is closed: ${y.number} took ${went(y)} to the Surplus Account, so it is counted there and not on a line of its own.` : `${year} is closed: there was no income and no expense to take to the Surplus Account.`;
  }).filter(Boolean).map((text) => ({ kind: 'info', text }));
}

/** What has to be said about the funds and months behind the figures. */
function notesOf(scope, columns, yearly) {
  const notes = [];
  const say = (kind, text) => notes.push({ kind, text });
  for (const c of columns) {
    const waiting = scope.funds.filter((f) => !f.first || f.first > c.period);
    if (!c.started) say('info', scope.all ? `No fund's books had started by ${periods.label(c.period)}.` : `The books of ${scope.name} start in ${periods.label(scope.funds[0].first)}: there is nothing to show for ${periods.label(c.period)}.`);
    else if (waiting.length) say('info', `Not started by ${periods.label(c.period)}, so not in that column: ${list(waiting.map((f) => f.name))}.`);
    if (!yearly || !c.started) continue;
    const partly = scope.funds.filter((f) => f.first && f.first <= c.period && f.first > rules.yearStart(c.period));
    if (partly.length) say('info', `${c.period.slice(0, 4)} is counted from the month the books start, with any income and expenses of the opening balances: ${list(partly.map((f) => `${f.name} from ${periods.label(f.first)}`))}.`);
  }
  const behind = scope.funds.filter((f) => f.last && f.last < columns[0].period);
  if (behind.length) say('warning', `Still in an earlier month, so shown as far as they go: ${list(behind.map((f) => `${f.name} (${periods.label(f.last)})`))}.`);
  if (scope.left.length) say('info', `Not in use any more, so not counted: ${list(scope.left.map((f) => f.name))}.`);
  return notes;
}

// ---- adding up ----

const kobo = (decimal) => money.parse(decimal);
const none = (columns) => columns.map((c) => (c.started ? 0n : null));
const plus = (a, b) => a.map((v, i) => (v === null ? null : money.add(v, b[i])));
const minus = (a, b) => a.map((v, i) => (v === null ? null : money.subtract(v, b[i])));
const signed = (nets, sign) => nets.map((v) => (v === null ? null : kobo(v) * sign));
/** Kobo as cells; `posted` (one per column) puts "Nothing" where nothing was ever posted. */
const cells = (amounts, posted = null) => amounts.map((v, i) => {
  if (v === null) return { amount: null, words: NOT_STARTED };
  return { amount: money.toDecimal(v), words: posted && !posted[i] ? NOTHING : null };
});

/** Main accounts and their movements added up: { amounts, posted }. */
function sumOf(mains, moved, columns, sign) {
  const rows = mains.map((m) => moved.get(m.id)).filter(Boolean);
  return {
    amounts: rows.reduce((t, r) => plus(t, signed(r.nets, sign)), none(columns)),
    posted: columns.map((_, i) => rows.some((r) => r.posted[i])),
  };
}

/** For each set of ranges (one range per column), the movements by main account: read together, in one question. */
async function movedOver(scope, sets, conn, { withoutClosings = false } = {}) {
  const rows = await ledger.movementsByMain({ fundIds: scope.funds.map((f) => f.id), ranges: sets.flat(), withoutClosings }, conn);
  let from = 0;
  return sets.map((set) => {
    const [a, b] = [from, from += set.length];
    return new Map(rows.map((r) => [r.mainId, { nets: r.nets.slice(a, b), posted: r.posted.slice(a, b) }]));
  });
}

const classIn = (classes) => (m) => classes.includes(m.code[0]);
const RESULT_CLASSES = rules.RESULTS.flatMap((r) => r.classes);
const plainLabel = (p) => periods.label(p);
const head = (scope, upTo, columns) => ({
  fund: scope.name, fundCode: scope.code, all: scope.all, mayAll: scope.mayAll, months: scope.months, upTo,
  columns: columns.map(({ period, label, started }) => ({ period, label, started })),
});
const empty = (scope) => ({ ...head(scope, null, []), empty: true, sections: [], notes: [{ kind: 'info', text: scope.all ? 'No fund has books yet.' : `${scope.name} has no books yet.` }] });

// ---- the balance sheet ----

/*
 * The figures of the sheet: which main accounts, over which months, on which side. A line's key names it in the request
 * for the accounts behind it.
 */
const LINE = /^(assets|liabilities|funds)-(\d{1,9}|none)$/;
const sheetColumns = (scope, upTo) => columnsOf(scope, upTo, () => null, plainLabel);
// the surplus lines leave out a fund whose year is closed in that very month: what it had on them is in its Surplus Account by then
const fundsOf = (years) => years.map((y) => y.fund_id);
const thisYear = (columns, shut) => columns.map((c, i) => (c.range ? { from: rules.yearStart(c.period), to: c.period, except: fundsOf(shut[i]) } : null));
const earlierYears = (columns, shut) => columns.map((c, i) => (c.range ? { from: null, to: periods.previous(rules.yearStart(c.period)), except: fundsOf(shut[i]) } : null));

async function readSheet(fund, query, conn) {
  const scope = await readScope(fund, query, conn);
  const upTo = readUpTo(scope, query);
  if (!upTo) return empty(scope);
  const columns = sheetColumns(scope, upTo);
  const chart = await repo.mains(conn);
  const shut = closedIn(columns, await ledger.yearsClosed(scope.funds.map((f) => f.id), conn));
  // closed for every fund of the column: there is no surplus left to show on the line
  const allShut = columns.map((c, i) => c.started && scope.funds.filter((f) => f.first && f.first <= c.period).length === shut[i].length);
  const [balances, results, earlier] = await movedOver(scope, [columns.map((c) => c.range), thisYear(columns, shut), earlierYears(columns, shut)], conn);
  const incomeAndExpenses = chart.filter(classIn(RESULT_CLASSES));
  const lineless = [];
  const sections = rules.SHEET.map((s) => {
    const groups = new Map();
    for (const m of chart.filter(classIn(s.classes))) {
      const key = `${s.key}-${m.line_id || 'none'}`;
      if (!groups.has(key)) groups.set(key, { key, code: m.line_code, name: m.line_name || 'No Balance Sheet Line', mains: [] });
      groups.get(key).mains.push(m);
      if (!m.line_id) lineless.push(m);
    }
    const lines = [...groups.values()].map(({ mains, ...line }) => ({ ...line, ...sumOf(mains, balances, columns, s.sign) }));
    if (s.surplus) {
      // income less expenses is a credit, as the funds are
      const before = sumOf(incomeAndExpenses, earlier, columns, s.sign);
      if (before.amounts.some((v) => v)) lines.push({ key: 'earlier', code: null, name: rules.EARLIER_LINE, ...before });
      lines.push({ key: 'surplus', code: null, name: rules.SURPLUS_LINE, ...sumOf(incomeAndExpenses, results, columns, s.sign) });
    }
    return { key: s.key, title: s.title, lines, total: lines.reduce((t, l) => plus(t, l.amounts), none(columns)) };
  });
  const assets = sections[0].total;
  const funded = sections.slice(1).reduce((t, s) => plus(t, s.total), none(columns));
  const difference = minus(assets, funded);
  const notes = [...notesOf(scope, columns, true), ...closedNotes(scope, columns, shut)];
  if (lineless.length) notes.push({ kind: 'warning', text: `No balance sheet line is set for ${list(lineless.map((m) => `${m.code} ${m.name}`))}: set one in Chart of Account.` });
  const bare = await repo.emptyLines(conn);
  if (bare.length) notes.push({ kind: 'info', text: `No main account is under ${list(bare.map((l) => `${l.code} ${l.name}`))}, so there is nothing to show for ${bare.length === 1 ? 'it' : 'them'}.` });
  return {
    ...head(scope, upTo, columns),
    sections: sections.map((s) => ({
      ...s, total: cells(s.total),
      lines: s.lines.map(({ amounts, posted, ...l }) => ({ ...l, cells: cells(amounts, posted).map((c, i) => (l.key === 'surplus' && allShut[i] ? { ...c, words: CLOSED } : c)), opens: posted.some(Boolean) })),
    })),
    funded: { name: rules.FUNDED, cells: cells(funded) },
    balances: difference.every((d) => d === null || d === 0n),
    difference: cells(difference),
    notes,
  };
}

// ---- the surplus and deficit ----

const readMode = (query) => {
  const mode = query.mode ? String(query.mode) : 'year';
  if (!Object.hasOwn(rules.MODES, mode)) throw validationError('Choose what the report shows.', { mode: 'Choose from the list.' });
  return mode;
};
const surplusColumns = (scope, upTo, mode) => columnsOf(scope, upTo, mode === 'month' ? (p) => p : rules.yearStart, mode === 'month' ? plainLabel : (p) => `To ${periods.label(p)}`);
const sideOf = (v) => (v > 0n ? 'Surplus' : v < 0n ? 'Deficit' : 'Neither surplus nor deficit');

async function readSurplus(fund, query, conn) {
  const scope = await readScope(fund, query, conn);
  const mode = readMode(query);
  const upTo = readUpTo(scope, query);
  if (!upTo) return { ...empty(scope), mode };
  const columns = surplusColumns(scope, upTo, mode);
  const chart = (await repo.mains(conn)).sort((a, b) => (a.code < b.code ? -1 : 1));
  const [moved] = await movedOver(scope, [columns.map((c) => c.range)], conn, { withoutClosings: true });
  const quiet = [];
  const sections = rules.RESULTS.map((s) => {
    const mains = chart.filter(classIn(s.classes));
    quiet.push(...mains.filter((m) => !moved.has(m.id) || !moved.get(m.id).posted.some(Boolean)));
    const lines = mains.filter((m) => !quiet.includes(m)).map((m) => ({ key: String(m.id), code: m.code, name: m.name, ...sumOf([m], moved, columns, s.sign) }));
    return { key: s.key, title: s.title, lines, total: lines.reduce((t, l) => plus(t, l.amounts), none(columns)) };
  });
  const surplus = minus(sections[0].total, sections[1].total);
  const notes = notesOf(scope, columns, mode === 'year');
  if (quiet.length) notes.push({ kind: 'info', text: `Nothing was posted to ${list(quiet.map((m) => `${m.code} ${m.name}`))}.` });
  return {
    ...head(scope, upTo, columns),
    mode, modeName: rules.MODES[mode],
    sections: sections.map((s) => ({
      ...s, total: cells(s.total),
      lines: s.lines.map(({ amounts, posted, ...l }) => ({ ...l, cells: cells(amounts, posted), opens: true })),
    })),
    surplus: { name: 'Surplus / (Deficit)', cells: cells(surplus), words: surplus.map((v) => (v === null ? NOT_STARTED : sideOf(v))) },
    notes,
  };
}

// ---- the accounts behind a figure ----

const noSuchLine = () => notFound('That figure is not on the statement any more. Load the page again.');

/** Which main accounts a line of the sheet is made of, over which months, and on which side it is read. */
async function behindSheet(key, columns, conn, shut) {
  const chart = await repo.mains(conn);
  if (key === 'surplus' || key === 'earlier') {
    return {
      name: key === 'surplus' ? rules.SURPLUS_LINE : rules.EARLIER_LINE, sign: rules.SHEET.find((s) => s.surplus).sign,
      mains: chart.filter(classIn(RESULT_CLASSES)), ranges: key === 'surplus' ? thisYear(columns, shut) : earlierYears(columns, shut),
    };
  }
  const [, section, line] = LINE.exec(key) || [];
  const s = rules.SHEET.find((x) => x.key === section);
  const mains = s ? chart.filter(classIn(s.classes)).filter((m) => String(m.line_id || 'none') === line) : [];
  if (!mains.length) throw noSuchLine();
  return { name: mains[0].line_name || 'No Balance Sheet Line', sign: s.sign, mains, ranges: columns.map((c) => c.range) };
}

async function behindSurplus(key, columns, conn) {
  const main = (await repo.mains(conn)).find((m) => String(m.id) === key);
  const s = main && rules.RESULTS.find((x) => classIn(x.classes)(main));
  if (!s) throw noSuchLine();
  return { name: main.name, sign: s.sign, mains: [main], ranges: columns.map((c) => c.range), withoutClosings: true };
}

/** What a history opened from a figure covers: the months of the later column, from the start of the books at the earliest. */
const historyRange = (scope, columns, ranges) => {
  const first = scope.months[scope.months.length - 1].code;
  const from = ranges[0] && ranges[0].from;
  return { from: from && from > first ? from : first, to: columns[0].period };
};

/*
 * ?line= the accounts behind a figure; with &members=<main account>, the members behind the row that adds them up. Each
 * row carries its fund, because the history of an account is one fund's.
 */
async function accounts(fund, query, statement) {
  return atOneMoment(async (conn) => {
    const scope = await readScope(fund, query, conn);
    const upTo = readUpTo(scope, query);
    const key = String(query.line ?? '');
    if (!upTo) throw noSuchLine();
    const columns = statement === 'sheet' ? sheetColumns(scope, upTo) : surplusColumns(scope, upTo, readMode(query));
    const fundIds = scope.funds.map((f) => f.id);
    const shut = closedIn(columns, await ledger.yearsClosed(fundIds, conn));
    const line = await (statement === 'sheet' ? behindSheet : behindSurplus)(key, columns, conn, shut);
    const { withoutClosings = false } = line;
    const fundName = new Map(scope.funds.map((f) => [f.id, f.name]));
    const inCells = (nets, posted = null) => cells(signed(nets, line.sign), posted);
    const meta = { line: key, name: line.name, fund: scope.name, all: scope.all, columns: columns.map((c) => c.label), history: historyRange(scope, columns, line.ranges),
      // an account's history is of everything posted to it, so it shows what this figure leaves out
      closing: withoutClosings && shut[0].some((y) => y.number) ? `The figure leaves out what closed the year (${list(shut[0].filter((y) => y.number).map((y) => y.number))}). The history of an account shows it.` : null };

    if (query.members) {
      const main = line.mains.find((m) => m.id === toId(query.members));
      if (!main) throw noSuchLine();
      const r = await ledger.movementsByMember({ fundIds, mainId: main.id, ranges: line.ranges, withoutClosings, page: pageNumber(query.page) }, conn);
      const { rows, nets, nil, ...page } = r;
      return {
        ...page,
        rows: rows.map((a) => ({ accountId: a.accountId, code: a.code, name: a.name, fundId: a.fundId, fund: fundName.get(a.fundId), cells: inCells(a.nets) })),
        meta: { ...meta, main: { id: main.id, code: main.code, name: main.name }, totals: inCells(nets), nil },
      };
    }

    const every = await ledger.movementsByAccount({ fundIds, mainIds: line.mains.map((m) => m.id), ranges: line.ranges, withoutClosings }, conn);
    const shown = every.filter((a) => a.live > 0);
    const at = paging(shown.length, query.page);
    return {
      page: at.page, pageSize: at.pageSize, total: at.total, totalPages: at.totalPages,
      rows: shown.slice(at.offset, at.offset + at.pageSize).map((a) => (a.accountId
        ? { accountId: a.accountId, code: a.code, name: a.name, fundId: a.fundId, fund: fundName.get(a.fundId), cells: inCells(a.nets, a.posted) }
        : { membersOf: a.mainId, code: a.mainCode, name: a.mainName, members: a.live, cells: inCells(a.nets, a.posted) })),
      meta: { ...meta, totals: cells(every.reduce((t, a) => plus(t, signed(a.nets, line.sign)), none(columns))), nil: every.filter((a) => !a.live).reduce((n, a) => n + a.accounts, 0) },
    };
  });
}

const balanceSheet = (fund, query) => atOneMoment((conn) => readSheet(fund, query, conn));
const surplusDeficit = (fund, query) => atOneMoment((conn) => readSurplus(fund, query, conn));

module.exports = {
  balanceSheet, surplusDeficit,
  sheetAccounts: (fund, query) => accounts(fund, query, 'sheet'), surplusAccounts: (fund, query) => accounts(fund, query, 'surplus'),
};
