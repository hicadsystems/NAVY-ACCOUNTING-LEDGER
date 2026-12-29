'use strict';

/* A member's statement on paper: one account, whatever fund, between two months. */
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { renderPdf } = require('../../shared/printouts');
const { notFound } = require('../../shared/errors');
const service = require('./members.service');

const NOT_SENT = 'Not sent by payroll';
const TITLES = { contribution: 'STATEMENT OF CONTRIBUTIONS', loan: 'STATEMENT OF LOAN ACCOUNT', other: 'STATEMENT OF ACCOUNT' };
const blank = (amount) => (amount === '0.00' ? '' : amount);
const sided = (decimal) => money.sided(money.parse(decimal));
const range = (from, to) => (from === to ? periods.label(from) : `${periods.label(from)} to ${periods.label(to)}`);

async function printStatement(rawId, query, user) {
  const m = await service.get(rawId, user);
  const { rows, meta } = await service.statement(m.id, query, user.fund, true);
  const a = meta.account;
  if (!a) throw notFound('This member has no account yet, so there is nothing to state.');
  const buffer = await renderPdf('member-statement', {
    title: TITLES[a.type], ref: m.serviceNumber, generatedBy: user.fullName, subtitle: `${a.fund}  |  ${range(meta.from, meta.to)}`,
    facts: [
      { label: 'Name', value: m.name }, { label: 'Service Number', value: m.serviceNumber }, { label: 'Rank', value: m.rank }, { label: 'Class', value: m.class },
      { label: 'Account', value: a.code }, { label: 'Paid Through', value: m.notSent.includes('paidThrough') ? NOT_SENT : '' },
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

module.exports = { printStatement };
