'use strict';

/*
 * What the accounts office has to say before the opening balances are approved: who was paid out already, and which loan is owed no more.
 * Payroll's history cannot tell, and the old books hold no claim that does. The load writes settled.xlsx into the folder; the office
 * writes Yes beside what is settled; the next load leaves that out, and writes the file again with everything that was said in it.
 *
 *   contributions   of a person from whom payroll deducted nothing at all in the last twelve months, member here or not
 *   a loan          that is brought in though its deductions stopped, or never began
 *
 *   read(folder)                       → Map(key → { ...row, settled, remarks })
 *   apply(figures, names, said, last)  changes history/figures.js's answer, and gives { rows, settled, wrong: [{ row, why }] }; `names` is Map(fund id → name)
 *   write(folder, rows, by)
 *
 * A row is known by its fund, number, what it is and the last month deducted: when payroll deducted again since, what was said no longer
 * holds, so it is refused, in words, and kept in the file.
 */
const excel = require('../../../src/shared/excel');
const money = require('../../../src/shared/money');
const { keyOf } = require('../../../src/shared/service-number');
const { Refusal } = require('../refusal');
const tidy = require('../tidy');
const { shown } = require('./read');

const FILE = 'settled.xlsx';
const QUIET = 12; // months without any deduction after which a person may have left
const CONTRIBUTIONS = 'Contributions';
const COLUMNS = [
  { key: 'fund', header: 'Fund', width: 26, text: true, required: true },
  { key: 'number', header: 'Service Number', width: 18, text: true, required: true },
  { key: 'name', header: 'Name', width: 34, text: true },
  { key: 'what', header: 'What', width: 34, text: true, required: true },
  { key: 'last', header: 'Last Deduction', width: 16, text: true, required: true },
  { key: 'amount', header: 'Amount', width: 20, kind: 'money' },
  { key: 'settled', header: 'Settled', width: 12, text: true, required: true },
  { key: 'remarks', header: 'Remarks', width: 40, text: true },
];
const ABOUT = [
  ['Contributions', 'Write Yes under Settled when this person was paid out already. The amount then does not come into the books'],
  ['Loans', 'Write Yes under Settled when nothing is owed on it any more. The loan then does not come into the books'],
  ['Left empty', 'Contributions are still held for the person, and a loan is still owed'],
  ['Leave as they are', 'The other columns, except Remarks'],
];

const keyFor = (r) => [tidy.key(r.fund), keyOf(r.number), tidy.key(r.what), tidy.text(r.last)].join('|');
const answer = (r) => { const t = tidy.key(r.settled); return t === 'YES' || t === 'Y' ? 'yes' : !t || t === 'NO' || t === 'N' ? 'no' : 'unclear'; };
const dmy = (iso) => iso.split('-').reverse().join('/');

async function read(folder) {
  const said = new Map();
  if (!folder.has(FILE)) return said;
  let sheet;
  try { sheet = await excel.readUpload(folder.read(FILE), COLUMNS); } catch (_) { throw new Refusal(`${FILE} could not be read. Save it as .xlsx, without a password, and close it.`); }
  if (sheet.headerErrors.length) throw new Refusal(`${FILE} has lost its heading row. Put it back, or take the file out of the folder for a new one.`);
  for (const { data, rowNumber } of sheet.rows) {
    const key = keyFor(data);
    if (said.has(key) && answer(said.get(key)) !== answer(data)) throw new Refusal(`${FILE} says two different things of one row: see row ${rowNumber}. Leave one of them.`);
    said.set(key, data);
  }
  return said;
}

function apply(figures, names, said, last) {
  const [rows, wrong, used] = [[], [], new Set()];
  let settled = 0;
  /** Lists one row with what was said of it, and answers whether it is settled. */
  const ask = (row) => {
    const key = keyFor(row);
    const was = said.get(key);
    used.add(key);
    const full = { ...row, settled: was ? was.settled : '', remarks: was ? was.remarks : '' };
    rows.push(full);
    const a = answer(full);
    if (a === 'unclear') wrong.push({ row: full, why: 'Settled takes Yes, or nothing. It is taken as not settled.' });
    if (a === 'yes') settled += 1;
    return a === 'yes';
  };
  const quiet = (x) => x.latest !== null && x.latest <= last - QUIET;
  for (const [id, f] of figures.funds) {
    const fund = names.get(id);
    for (const c of f.contributions) {
      if (c.balance > 0n && quiet(c) && ask({ fund, number: c.who.number, name: c.who.name, what: CONTRIBUTIONS, last: shown(c.last), amount: c.balance })) { c.settled = c.balance; c.balance = 0n; }
    }
    for (const s of f.strangers) {
      if (!s.contributed || s.kobo <= 0n || !quiet(s)) continue;
      if (ask({ fund, number: s.number, name: '', what: CONTRIBUTIONS, last: shown(s.last), amount: s.kobo })) { f.unnamed -= s.kobo; f.numbers -= 1; s.kobo = 0n; s.why = 'The accounts office says it was paid. Not in the sum of the fund.'; }
    }
    f.loans = f.loans.filter((l) => {
      if (!l.stopped) return true;
      const row = { fund, number: l.who.number, name: l.who.name, what: `${l.type.name} of ${dmy(l.effectiveOn)}`, last: l.until === null ? 'None' : shown(l.until), amount: l.owed };
      if (!ask(row)) return true;
      Object.assign(l.told, { brought: false, why: 'The accounts office says it is settled. Not brought in.' });
      return false;
    });
  }
  for (const [key, row] of said) {
    if (used.has(key)) continue;
    if (answer(row) === 'no' && !tidy.text(row.remarks)) continue; // nothing was said of it
    rows.push(row);
    if (answer(row) !== 'no') wrong.push({ row, why: 'No such row comes out of payroll’s history now: payroll deducted again since, or the row was changed. Look at it again. Nothing is left out for it.' });
  }
  return { rows, settled, wrong };
}

async function write(folder, rows, by) {
  const sorted = [...rows].sort((a, b) => a.fund.localeCompare(b.fund) || a.what.localeCompare(b.what) || a.number.localeCompare(b.number, 'en', { numeric: true }));
  const shownAs = sorted.map((r) => ({ ...r, amount: typeof r.amount === 'bigint' ? money.toDecimal(r.amount) : r.amount }));
  folder.write(FILE, Buffer.from(await excel.buildExportWorkbook('Settled', { title: 'Paid Already, or Owed No More', about: ABOUT, by, columns: COLUMNS, rows: shownAs })));
}

module.exports = { FILE, CONTRIBUTIONS, read, apply, write };
