'use strict';

/* What closing a year took to nil, on paper: its income, its expenses, and the document that closed it. */
const money = require('../../shared/money');
const { signatures } = require('../../shared/organisation');
const { renderPdf, today, dayOf } = require('../../shared/printouts');
const { bracketed } = require('../reports/reports.rules');
const year = require('./periods.year');

const who = (p) => (p ? p.name || p.username : '');

async function printYear(fund, rawYear, generatedBy) {
  const y = await year.closedYear(fund, rawYear);
  const accounts = [{ label: 'Code', key: 'code', kind: 'code', w: '18%' }, { label: 'Account', key: 'name', kind: 'name' }];
  const group = (heading, rows, total) => ({ heading, columns: [...accounts, { label: 'Amount', key: 'amount', kind: 'num', nowrap: true, w: '22%' }],
    rows: rows.map((r) => ({ ...r, amount: bracketed(r.amount) })), totals: { name: `Total ${heading}`, amount: bracketed(total) }, empty: 'Nothing.' });
  const moved = money.parse(y.moved);
  const buffer = await renderPdf('surplus-deficit', {
    fund: fund.name, title: 'YEAR END: WHAT WAS CLOSED', ref: y.number || '', generatedBy, subtitle: `Printed ${today()}`,
    facts: [
      { label: 'Fund', value: fund.name }, { label: 'Year', value: y.year }, { label: 'Document No', value: y.number || 'None: nothing to post' },
      { label: 'Closed By', value: who(y.closedBy) }, { label: 'Approved By', value: who(y.approvedBy) }, { label: 'Closed On', value: dayOf(y.closedAt) },
    ],
    groups: y.number ? [
      group('Income', y.income, y.incomeTotal), group('Expenses', y.expenses, y.expensesTotal),
      {
        heading: `The Document, ${y.number}`, columns: [...accounts, ...['Debit', 'Credit'].map((label) => ({ label, key: label.toLowerCase(), kind: 'money', nowrap: true, w: '18%' }))],
        rows: y.lines, totals: { name: 'Total', debit: y.total, credit: y.total },
      },
    ] : [],
    summary: [{ label: y.side ? `${y.side} of ${y.year}` : `Neither surplus nor deficit in ${y.year}`, value: money.format(moved < 0n ? -moved : moved) }, ...(y.account ? [{ label: 'Taken To', value: `${y.account.code} ${y.account.name}` }] : [])],
    notes: y.number ? [y.account && y.account.memo.includes('earlier years') ? 'The balances of earlier years that were not closed are in these figures.' : '', 'Income and expenses are at nil from the end of the year. The Surplus & Deficit Report of the year leaves this document out.'].filter(Boolean)
      : [`Nothing stood on the income and expense accounts at the end of ${y.year}, so the year closed with no document.`],
    signatures: signatures('statement', [who(y.closedBy), '', who(y.approvedBy)]),
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_year-closed_${y.year}.pdf` };
}

module.exports = { printYear };
