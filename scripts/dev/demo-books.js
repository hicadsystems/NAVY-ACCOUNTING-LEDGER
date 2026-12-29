#!/usr/bin/env node
'use strict';

/*
 * npm run demo:books: made-up books for a development database, from July to December 2026. Everything goes the way
 * it does for people: the opening balances by file, each document entered by the accountant and approved by the
 * approver, each month closed by the two of them. So the figures are the engine's own, and nothing is written past it.
 *
 * Needs the demo seeds. Refused outside development and when a demo fund already has postings (migrate:fresh first).
 */
const ExcelJS = require('exceljs');
const db = require('../../src/db');
const config = require('../../src/config');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const opening = require('../../src/modules/opening/opening.service');
const periods = require('../../src/modules/periods/periods.service');

const MONTHS = ['202607', '202608', '202609', '202610', '202611'];
const dr = (account, amount, memo = '') => ({ account, debit: amount, credit: '', memo });
const cr = (account, amount, memo = '') => ({ account, debit: '', credit: amount, memo });
const day = (period, d) => `${period.slice(0, 4)}-${period.slice(4)}-${String(d).padStart(2, '0')}`;

// account, debit, credit: each side adds up to 11,050,000.00, 5,250,000.00 and 3,150,000.00
const OPENING = {
  NVP: [['1010-0001', '4250000.00', ''], ['1020-0001', '1800000.00', ''], ['1210-0001', '5000000.00', ''], ['2210-0001', '', '15000.00'], ['3010-0001', '', '11035000.00']],
  DPF: [['1010-0002', '1650000.00', ''], ['1020-0002', '600000.00', ''], ['1210-0001', '3000000.00', ''], ['3010-0001', '', '5250000.00']],
  WLF: [['1010-0003', '2400000.00', ''], ['1020-0003', '750000.00', ''], ['3010-0001', '', '3150000.00']],
};

/** An opening balances file as a person fills it in: the template's headings and the rows under them. */
async function openingFile(rows) {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet('Opening Balances').addRows([['Account Number', 'Debit', 'Credit'], ...rows]);
  return wb.xlsx.writeBuffer();
}

async function main() {
  if (!config.isDevelopment) throw new Error('This is for a development database only (NODE_ENV=development).');
  const who = Object.fromEntries((await db.query("SELECT id, username FROM users WHERE username IN ('accountant', 'approver', 'admin')")).map((u) => [u.username, { id: u.id, userId: u.id, username: u.username, ip: '127.0.0.1', userAgent: 'demo:books' }]));
  const accounts = new Map((await db.query('SELECT id, code FROM accounts WHERE code IS NOT NULL')).map((a) => [a.code, a.id]));
  const funds = Object.fromEntries((await db.query("SELECT f.id, f.code, f.name, p.period FROM funds f JOIN fund_periods p ON p.fund_id = f.id AND p.status = 'open' WHERE f.code IN ('NVP', 'DPF', 'WLF')")).map((f) => [f.code, f]));
  if (Object.keys(who).length < 3 || Object.keys(funds).length < 3) throw new Error('The demo accounts and funds are missing: run npm run seed first.');
  for (const f of Object.values(funds)) if (await ledger.hasEntries(f.id)) throw new Error(`${f.name} has postings already. npm run migrate:fresh empties a development database.`);

  let made = 0;
  /** Entered by one person; approved, rejected, left waiting or left a draft. Returns the document. */
  async function add(fund, kind, date, reference, narration, lines, { by = 'accountant', status = 'posted', reason } = {}) {
    const f = funds[fund];
    const { id } = await documents.create(f, { kind, date, reference, narration, send: status !== 'draft', lines: lines.map((l) => ({ accountId: accounts.get(l.account), debit: l.debit, credit: l.credit, memo: l.memo })) }, who[by]);
    made += 1;
    const d = await documents.get(f, id, who[by]);
    const version = { version: d.version };
    if (status === 'posted') await documents.approve(f, d.id, version, who.approver, who.approver);
    if (status === 'rejected') await documents.reject(f, d.id, { ...version, reason }, who.approver);
    return d;
  }
  async function reverse(fund, d, date, reason, approve) {
    const f = funds[fund];
    const now = await documents.get(f, d.id, who.accountant);
    const { id } = await documents.reverse(f, d.id, { version: now.version, date, reason }, who.accountant);
    made += 1;
    const r = await documents.get(f, id, who.accountant);
    if (approve) await documents.approve(f, r.id, { version: r.version }, who.approver, who.approver);
  }

  for (const [code, rows] of Object.entries(OPENING)) {
    await opening.send(funds[code], { originalname: `${code}-opening-balances.xlsx`, buffer: await openingFile(rows) }, who.accountant);
    await opening.approve(funds[code], who.approver, who.approver);
  }

  const interest = { NVP: ['98450.75', '101200.00', '99875.50', '104310.25', '102640.00'], DPF: ['21480.00', '21912.40', '21630.15', '22015.00', '21877.90'] };
  const everyMonth = async (p, nvp, dpf) => {
    const m = p.slice(4);
    await add('NVP', 'receipt', day(p, 6), `BA-NVP-${m}`, 'Interest on money market deposit', [dr('1010-0001', nvp), cr('4010-0001', nvp)]);
    await add('NVP', 'payment', day(p, 8), `DMB-CHG-${m}`, 'Bank charges for the month', [dr('5010-0001', '2625.50'), cr('1010-0001', '2625.50')]);
    await add('DPF', 'receipt', day(p, 7), `BA-DPF-${m}`, 'Interest on deposit', [dr('1010-0002', dpf), cr('4010-0001', dpf)]);
    await add('WLF', 'payment', day(p, 8), `DMB-CHG-${m}`, 'Bank charges for the month', [dr('5010-0001', '1312.75'), cr('1010-0003', '1312.75')]);
  };
  const extra = {
    202608: () => add('NVP', 'journal', '2026-08-14', 'TR-0814', 'Transfer from the NHQ trustee account', [dr('1010-0001', '500000.00'), cr('1020-0001', '500000.00')]),
    202610: async () => {
      const wrong = await add('NVP', 'payment', '2026-10-15', 'VCH-1015', 'Stationery, charged to the wrong expense', [dr('5020-0002', '48500.00'), cr('1010-0001', '48500.00')]);
      await reverse('NVP', wrong, '2026-10-19', 'Charged to Office Supplies; it was stationery.', true);
      await add('NVP', 'payment', '2026-10-20', 'VCH-1020', 'Stationery and printing', [dr('5020-0001', '48500.00', 'Ledger paper and toner'), cr('1010-0001', '48500.00')]);
      await add('DPF', 'payment', '2026-10-22', 'CLM-0007', 'Dependant Fund claim paid', [dr('5030-0001', '150000.00'), cr('1010-0002', '150000.00')]);
    },
    202611: () => add('NVP', 'journal', '2026-11-05', 'MM-1105', 'Money market placement, 90 days', [dr('1210-0001', '1000000.00'), cr('1010-0001', '1000000.00')]),
  };
  for (const [n, p] of MONTHS.entries()) {
    await everyMonth(p, interest.NVP[n], interest.DPF[n]);
    if (extra[p]) await extra[p]();
    for (const f of Object.values(funds)) {
      await periods.send(f, who.accountant);
      await periods.approve(f, who.approver);
      [{ period: f.period }] = await db.query("SELECT period FROM fund_periods WHERE fund_id = ? AND status = 'open'", [f.id]);
    }
  }

  // December, the open month: one of every status
  await everyMonth('202612', '106225.75', '22140.00');
  const supplies = await add('NVP', 'payment', '2026-12-11', 'VCH-1211', 'Office supplies', [dr('5020-0002', '36750.00'), cr('1010-0001', '36750.00')]);
  await add('NVP', 'receipt', '2026-12-14', 'DIV-1214', 'Dividend received', [dr('1010-0001', '84000.00'), cr('4010-0002', '84000.00')], { status: 'rejected', reason: 'The amount does not agree with the bank advice. Please check and send it again.' });
  await add('NVP', 'payment', '2026-12-17', 'VCH-1217', 'Printing of members\' statements', [dr('5020-0001', '62400.00', 'Printing'), dr('5020-0002', '7850.50', 'Envelopes'), cr('1010-0001', '70250.50')], { status: 'waiting' });
  await add('NVP', 'journal', '2026-12-18', 'JV-ADJ-12', 'Move a sundry receipt to other income', [dr('2210-0001', '15000.00'), cr('4090-0001', '15000.00')], { status: 'waiting', by: 'admin' });
  await add('NVP', 'journal', '2026-12-21', 'TR-1221', 'Transfer from the NHQ trustee account', [dr('1010-0001', '250000.00'), cr('1020-0001', '200000.00')], { status: 'draft' });
  await reverse('NVP', supplies, '2026-12-22', 'The same invoice was already paid from the cash float.', false);
  console.log(`demo:books: opening balances of 3 funds, ${made} documents, ${MONTHS.length} months closed. December 2026 is open.`);
}

main()
  .catch((err) => { console.error(`demo:books: ${err.message}`); process.exitCode = 1; })
  .finally(() => db.close());
