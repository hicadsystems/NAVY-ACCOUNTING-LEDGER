'use strict';

/*
 * Payroll's history (docs/runbooks/old-records.md; the files are made by payroll-history.sql), read row by row into a few numbers a row
 * and nothing more: two million rows take some fifty megabytes. Read once, before the load's transaction.
 *
 *   filesIn(folder)                the files there are: payroll-history*.xlsx, and every .csv
 *   read(folder, { say })          a History
 *
 *   history.rounded                loan deductions of a part of a kobo, taken to the nearest
 *   history.rows, files, bad       rows read; the files' names, in the order they were read; [{ file, sheet, row, why }] of rows not understood
 *   history.codes                  the codes met
 *   history.numbers                the service numbers met, by their key: [{ key, text }]
 *   history.months(source)         { first, last, absent: Set } in months (monthOf), or null when that source is not in the files
 *   history.has(source, month)     whether that source has anything in a month
 *   history.after(month)           how many rows are of a later month
 *   history.quiet(month)           the classes with nothing in a month, though they had something in the twelve before it
 *   history.people(idOf)           one after another { key, text, id, deductions, differ, both }: idOf(key) says which numbers are one
 *                                  person; `deductions` are those of sort() below
 *
 * A month is a number here, year x 12 + month - 1: monthOf('202701'), periodOf(24324).
 */
const path = require('path');
const { keyOf } = require('../../../src/shared/service-number');
const { Refusal } = require('../refusal');
const sheets = require('./sheets');

const COLUMNS = ['payroll', 'paid_by', 'service_number', 'year', 'month', 'code', 'amount', 'initial_loan'];
const NEEDED = COLUMNS.slice(0, 7); // an IPPIS file by itself may have no more
const SOURCES = ['payroll', 'ippis'];
const IPPIS = 1;
const LOAN = /^PL/; // payroll's codes of loans

const monthOf = (period) => Number.parseInt(period.slice(0, 4), 10) * 12 + Number.parseInt(period.slice(4), 10) - 1;
const periodOf = (month) => `${Math.floor(month / 12)}${String((month % 12) + 1).padStart(2, '0')}`;
const shown = (month) => `${String((month % 12) + 1).padStart(2, '0')}/${Math.floor(month / 12)}`;

const filesIn = (folder) => folder.list().filter((n) => /^[^.~].*\.csv$/i.test(n) || /^payroll-history.*\.xlsx$/i.test(n)).sort((a, b) => a.localeCompare(b));

const PLAIN = /^(-?)(\d+)(?:\.(\d+))?$/;
/**
 * An amount of the file in kobo, or null. Excel keeps a number in binary and may write 11666.67 as 11666.670000000001: what is beyond the
 * fifteen digits it is sure of is not part of the amount. A real third decimal is not rounded: null, or with `near` the nearest kobo.
 */
function koboOf(text, { near = false } = {}) {
  let t = text.trim().replace(/,(?=\d{3}(\D|$))/g, '');
  const e = /^(-?)(\d+)(?:\.(\d+))?[eE]([-+]?\d+)$/.exec(t);
  if (e) {
    const digits = e[2] + (e[3] || '');
    const at = e[2].length + Number.parseInt(e[4], 10);
    if (Math.abs(at) > 30) return null;
    t = `${e[1]}${at <= 0 ? `0.${'0'.repeat(-at)}${digits}` : digits.length > at ? `${digits.slice(0, at)}.${digits.slice(at)}` : digits.padEnd(at, '0')}`;
  }
  const m = PLAIN.exec(t);
  if (!m || m[2].length > 15) return null;
  const part = (m[3] || '').replace(/0+$/, '');
  let kobo = BigInt(m[2]) * 100n + BigInt(part.slice(0, 2).padEnd(2, '0') || '0');
  const beyond = part.slice(2);
  if (beyond) {
    const sure = Math.max(0, 15 - m[2].replace(/^0+/, '').length - 2); // the digits behind the kobo that Excel is sure of
    const said = beyond.slice(0, sure);
    if (/^9+$/.test(said) && said.length >= 4) kobo += 1n;
    else if (!/^0*$/.test(said) || said.length < Math.min(4, beyond.length)) { if (!near) return null; if (beyond[0] >= '5') kobo += 1n; }
  }
  return m[1] ? -kobo : kobo;
}

/** A list of numbers that grows. */
function growing(Kind) {
  let a = new Kind(1 << 20); // eslint-disable-line no-bitwise
  let n = 0;
  return { push(v) { if (n === a.length) { const b = new Kind(n * 2); b.set(a); a = b; } a[n] = v; n += 1; }, done: () => a.subarray(0, n) };
}
const indexer = () => { const of = new Map(); const list = []; return { list, at: (v) => { let i = of.get(v); if (i === undefined) { i = list.length; of.set(v, i); list.push(v); } return i; } }; };

function columnsOf(cells) {
  const names = cells.map((c) => c.trim().replace(/^#\s*/, '').toLowerCase());
  const at = Object.fromEntries(COLUMNS.map((c) => [c, names.indexOf(c)]));
  return NEEDED.every((c) => at[c] >= 0) ? at : null;
}

async function read(folder, { say = () => {} } = {}) {
  const files = filesIn(folder);
  const [numbers, classes, codes] = [indexer(), indexer(), indexer()];
  const [number, month, kobo, code, cls, source, file, lent] = [growing(Int32Array), growing(Int16Array), growing(BigInt64Array), growing(Uint8Array), growing(Uint8Array), growing(Uint8Array), growing(Uint8Array), growing(Uint8Array)];
  const bad = [];
  let rounded = 0;
  const perMonth = [new Map(), new Map()]; // by source: month → classes
  let rows = 0;
  for (const [f, name] of files.entries()) {
    let sheet = null;
    let at = null;
    let inFile = 0;
    for await (const { sheet: s, rowNumber, cells } of sheets.rowsOf(path.join(folder.dir, name))) {
      if (s !== sheet) { sheet = s; at = null; }
      if (!at) {
        if (!cells.some(Boolean)) continue;
        at = columnsOf(cells);
        if (!at) throw new Refusal(`${name}${s ? `, sheet ${s}` : ''}: the first row must have the headings ${NEEDED.join(', ')}.`);
        continue;
      }
      const [who, by] = [cells[at.service_number] || '', (cells[at.paid_by] || '').trim().toLowerCase()];
      if (!who && !by && !cells[at.amount]) continue; // an empty row
      if (by === 'paid_by') continue; // files put behind one another
      inFile += 1;
      const c = (cells[at.code] || '').trim().toUpperCase();
      let amount = koboOf(cells[at.amount] || '');
      if (amount === 0n) continue;
      // payroll once divided loans beyond the kobo: 2,666.6666 is that month's instalment, and a loan is counted by its months
      if (amount === null && LOAN.test(c)) { amount = koboOf(cells[at.amount] || '', { near: true }); if (amount === 0n) continue; if (amount !== null) rounded += 1; }
      const [y, m] = [Number.parseInt(cells[at.year], 10), Number.parseInt(cells[at.month], 10)];
      const from = SOURCES.indexOf(by);
      const why = !keyOf(who) ? 'It has no service number.' : from < 0 ? 'paid_by is neither payroll nor ippis.' : !(y >= 1990 && y <= 2100) || !(m >= 1 && m <= 12) ? 'It has no month.' : !c ? 'It has no code.' : amount === null ? 'The amount is not one to the kobo, and nothing is rounded.' : '';
      if (why) { bad.push({ file: name, sheet: s, row: rowNumber, number: who, why }); continue; }
      const when = y * 12 + m - 1;
      const k = classes.at((cells[at.payroll] || '').trim().toLowerCase());
      number.push(numbers.at(who.trim())); month.push(when); kobo.push(amount); code.push(codes.at(c)); cls.push(k); source.push(from); file.push(f);
      lent.push(at.initial_loan >= 0 && /[1-9]/.test(cells[at.initial_loan] || '') ? 1 : 0);
      const seen = perMonth[from];
      if (!seen.has(when)) seen.set(when, new Set());
      seen.get(when).add(k);
    }
    rows += inFile;
    say(`${name}: ${inFile} row${inFile === 1 ? '' : 's'} read`);
  }
  if (codes.list.length > 250 || classes.list.length > 250) throw new Refusal('These files have hundreds of codes or classes, so they are not payroll’s history as payroll-history.sql makes it.');
  return open({ rows, files, bad, rounded, numbers: numbers.list, classes: classes.list, codes: codes.list, perMonth, number: number.done(), month: month.done(), kobo: kobo.done(), code: code.done(), cls: cls.done(), source: source.done(), file: file.done(), lent: lent.done() });
}

function open(h) {
  const keys = h.numbers.map(keyOf);

  function months(source) {
    const seen = h.perMonth[SOURCES.indexOf(source)];
    if (!seen.size) return null;
    const all = [...seen.keys()];
    const [first, last] = [all.reduce((a, b) => Math.min(a, b)), all.reduce((a, b) => Math.max(a, b))];
    const absent = new Set();
    for (let m = first; m < last; m += 1) if (!seen.has(m)) absent.add(m);
    return { first, last, absent };
  }
  const has = (source, month) => h.perMonth[SOURCES.indexOf(source)].has(month);
  const after = (month) => h.month.reduce((n, m) => (m > month ? n + 1 : n), 0);
  function quiet(at) {
    const out = [];
    h.perMonth.forEach((seen, s) => {
      const now = seen.get(at) || new Set();
      if (!now.size) return;
      const before = new Set();
      for (let m = at - 12; m < at; m += 1) (seen.get(m) || []).forEach((c) => before.add(c));
      [...before].filter((c) => !now.has(c)).forEach((c) => out.push({ source: SOURCES[s], payroll: h.classes[c] }));
    });
    return out;
  }

  function* people(idOf) {
    // who each written number is, then the rows of each person together
    const of = new Map();
    const person = new Int32Array(h.numbers.length);
    const list = [];
    keys.forEach((key, i) => {
      const id = idOf(key);
      const known = id === undefined || id === null ? `n:${key}` : `m:${id}`;
      if (!of.has(known)) { of.set(known, list.length); list.push({ key, text: h.numbers[i], id: id ?? null }); }
      person[i] = of.get(known);
    });
    const start = new Int32Array(list.length + 1);
    for (let i = 0; i < h.number.length; i += 1) start[person[h.number[i]] + 1] += 1;
    for (let p = 0; p < list.length; p += 1) start[p + 1] += start[p];
    const [at, order] = [start.slice(), new Int32Array(h.number.length)];
    for (let i = 0; i < h.number.length; i += 1) { const p = person[h.number[i]]; order[at[p]] = i; at[p] += 1; }
    for (let p = 0; p < list.length; p += 1) {
      const rows = [];
      for (let j = start[p]; j < start[p + 1]; j += 1) { const i = order[j]; rows.push({ code: h.codes[h.code[i]], month: h.month[i], kobo: h.kobo[i], cls: h.cls[i], source: h.source[i], file: h.file[i], lent: h.lent[i] === 1 }); }
      yield { ...list[p], ...settle(rows, h.classes) };
    }
  }
  return { rows: h.rows, files: h.files, bad: h.bad, rounded: h.rounded, codes: h.codes, numbers: h.numbers.map((text, i) => ({ key: keys[i], text })), months, has, after, quiet, people };
}

/**
 * One person's rows as deductions, one for a code and month however often it is there:
 *   { deductions: [{ code, month, kobo, source, lent }] in the order of the months, differ: [{ code, month, taken, other, from, by }], both }
 * IPPIS's counts before payroll's own (`both`: [{ code, month }] where the two differ). Of the same one in several classes, that of the class the
 * person was in last counts: the class whose rows go on longest; of two that end together, the one that begins later, and then the later
 * file's. Where copies differ they are in `differ`.
 */
function settle(rows, classes) {
  const ends = new Map();
  for (const r of rows) {
    const e = ends.get(r.cls) || { first: r.month, last: r.month };
    ends.set(r.cls, { first: Math.min(e.first, r.month), last: Math.max(e.last, r.month) });
  }
  const rank = new Map([...ends].sort(([a, x], [b, y]) => y.last - x.last || y.first - x.first || a - b).map(([c], i) => [c, i]));
  const groups = new Map();
  for (const r of rows) { const k = `${r.month} ${r.code}`; if (groups.has(k)) groups.get(k).push(r); else groups.set(k, [r]); }
  const [deductions, differ] = [[], []];
  const both = [];
  for (const g of groups.values()) {
    let best = null;
    if (g.length > 1) {
      g.sort((a, b) => b.source - a.source || rank.get(a.cls) - rank.get(b.cls) || b.file - a.file);
      [best] = g;
      const other = g.find((r) => r.source === best.source && r.kobo !== best.kobo);
      if (other) differ.push({ code: best.code, month: best.month, taken: best.kobo, other: other.kobo, from: classes[best.cls], by: classes[other.cls] });
      if (best.source === IPPIS) { const own = g.find((r) => r.source !== IPPIS); if (own && own.kobo !== best.kobo) both.push({ code: best.code, month: best.month }); }
    } else [best] = g;
    deductions.push({ code: best.code, month: best.month, kobo: best.kobo, source: SOURCES[best.source], lent: g.some((r) => r.lent) });
  }
  deductions.sort((a, b) => a.month - b.month || (a.code < b.code ? -1 : 1));
  return { deductions, differ, both };
}

module.exports = { filesIn, read, settle, koboOf, monthOf, periodOf, shown };
