'use strict';

/* Personnel, the list as the page has it; and a member's statement: one account, whatever fund, between two months. */
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { ALL_FUNDS } = require('../../shared/organisation');
const { renderPdf, today } = require('../../shared/printouts');
const { notFound } = require('../../shared/errors');
const service = require('./members.service');

const TITLES = { contribution: 'STATEMENT OF CONTRIBUTIONS', loan: 'STATEMENT OF LOAN ACCOUNT', other: 'STATEMENT OF ACCOUNT' };
const blank = (amount) => (amount === '0.00' ? '' : amount);
const sided = (decimal) => money.sided(money.parse(decimal));
const range = (from, to) => (from === to ? periods.label(from) : `${periods.label(from)} to ${periods.label(to)}`);

const LISTS = { active: 'ACTIVE PERSONNEL', left: 'IN-ACTIVE PERSONNEL', all: 'ALL PERSONNEL' };

/** The list of the tab, class and search on the page, every row of it, in the page's columns. */
async function printList(query, user) {
  const l = await service.whole(query);
  const buffer = await renderPdf('static-table-list', {
    fund: ALL_FUNDS, title: LISTS[l.tab], generatedBy: user.fullName, orientation: 'landscape', subtitle: `${l.rows.length} ${l.rows.length === 1 ? 'person' : 'personnel'}  |  Printed ${today()}`,
    facts: [{ label: 'Class', value: l.className || 'All Classes' }, ...(l.q ? [{ label: 'Search', value: l.q }] : [])],
    table: {
      columns: [
        { label: 'S/N', kind: 'index', w: '5%' }, { label: 'Service Number', key: 'serviceNumber', kind: 'code', nowrap: true, w: '13%' }, { label: 'Full Name', key: 'name', kind: 'name' }, { label: 'Rank', key: 'rank', w: '17%' },
        { label: 'Gender', key: 'gender', w: '8%' }, { label: 'Account Number', key: 'accountNumber', kind: 'code', nowrap: true, w: '13%' }, { label: 'Class', key: 'class', w: '14%' }, { label: 'Status', key: 'state', w: '9%' },
      ],
      rows: l.rows.map((m) => ({ ...m, state: m.status === 'left' ? 'Left' : 'Active' })), empty: 'No personnel in this list.',
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_personnel_${l.tab}.pdf` };
}

async function printStatement(rawId, query, user) {
  const m = await service.get(rawId, user);
  const { rows, meta } = await service.statement(m.id, query, user.fund, true);
  const a = meta.account;
  if (!a) throw notFound('This member has no account yet, so there is nothing to state.');
  const buffer = await renderPdf('member-statement', {
    fund: a.fund, title: TITLES[a.type], ref: m.serviceNumber, generatedBy: user.fullName, subtitle: range(meta.from, meta.to),
    facts: [
      { label: 'Name', value: m.name }, { label: 'Service Number', value: m.serviceNumber }, { label: 'Rank', value: m.rank }, { label: 'Class', value: m.class },
      { label: 'Account', value: a.code },
    ],
    summary: [
      { label: 'Brought Forward', value: sided(meta.opening) }, { label: 'Debit', value: money.format(money.parse(meta.debit)) }, { label: 'Credit', value: money.format(money.parse(meta.credit)) },
      { label: a.type === 'loan' ? 'Balance Owed' : 'Balance Held', value: sided(meta.closing) },
    ],
    table: {
      columns: [
        { label: 'Date', key: 'date', kind: 'date', w: '11%' }, { label: 'Document No', key: 'number', kind: 'code', w: '12%' }, { label: 'Remark', key: 'narration' },
        { label: 'Debit', key: 'debit', kind: 'money', nowrap: true, w: '16%' }, { label: 'Credit', key: 'credit', kind: 'money', nowrap: true, w: '16%' },
        { label: 'Balance', key: 'balance', kind: 'num', w: '18%', nowrap: true },
      ],
      rows: rows.map((r) => ({ ...r, debit: blank(r.debit), credit: blank(r.credit), balance: sided(r.balance) })),
      totals: { narration: 'Total', debit: meta.debit, credit: meta.credit, balance: sided(meta.closing) },
      empty: 'Nothing was posted in these months.',
    },
    note: 'Cr is money held for the member; Dr is money the member owes.',
  });
  return { buffer, fileName: `NAVY-LEDGER_${m.serviceNumber.replace(/[^A-Za-z0-9]+/g, '-')}_statement.pdf` };
}

module.exports = { printList, printStatement };
