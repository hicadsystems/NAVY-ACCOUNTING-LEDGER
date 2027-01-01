'use strict';

/*
 * The sheets the list of the load gets from payroll's history: contributions, loans, loans to look at, and numbers that are no member's.
 * of(figures, names, { begins, files }) answers them as excel.js buildExportSheets takes them; `names` is Map(fund id → name).
 */
const money = require('../../../src/shared/money');
const periods = require('../../../src/shared/period');
const { shown } = require('./read');

const date = (iso) => iso.split('-').reverse().join('/');
const text = (key, header, width) => ({ key, header, width, text: true });
const amount = (key, header) => ({ key, header, width: 20, kind: 'money' });
const count = (key, header) => ({ key, header, width: 12, kind: 'number' });
const FUND = text('fund', 'Fund', 26);
const WHO = [text('number', 'Service Number', 18), text('name', 'Name', 34)];
const spell = (x) => ({ times: x.times, first: x.first === null ? '' : shown(x.first), last: x.last === null ? '' : shown(x.last) });
const SPELL = [count('times', 'Deductions'), text('first', 'First', 12), text('last', 'Last', 12)];

const SHEETS = [
  {
    sheetName: 'Contributions', title: 'Members’ Contributions from Payroll’s History', key: 'contributions',
    columns: [FUND, ...WHO, ...SPELL, amount('deducted', 'Deducted'), amount('claimed', 'Paid by Old Claims'), amount('balance', 'Balance'), text('note', 'Note', 50)],
    sums: ['deducted', 'claimed', 'balance'],
    row: (c) => ({ number: c.who.number, name: c.who.name, ...spell(c), deducted: c.deducted, claimed: c.claimed, balance: c.balance, note: c.settled ? `The accounts office says it was paid: ${money.format(c.settled)} is left out` : c.short ? `Old claims paid ${money.format(c.short)} more than was deducted` : '' }),
  },
  {
    sheetName: 'Loans', title: 'Loans Still Owed', key: 'loans',
    columns: [FUND, text('type', 'Loan Type', 24), ...WHO, text('loan', 'Application Number', 24), text('from', 'Known From', 18), text('on', 'Lent On', 12), amount('amount', 'Amount'), text('rate', 'Rate', 10), count('months', 'Months'), amount('monthly', 'Monthly Amount'), count('taken', 'Months Deducted'), amount('owed', 'Owed')],
    sums: ['amount', 'owed'],
    row: (l) => ({ type: l.type.name, number: l.who.number, name: l.who.name, loan: l.number || 'Given when approved', from: l.from === 'register' ? 'Old register' : 'Payroll alone', on: date(l.effectiveOn), amount: l.amount, rate: `${l.rate.replace(/\.?0+$/, '')}%`, months: l.months, monthly: l.monthly, taken: l.taken, owed: l.owed }),
  },
  {
    sheetName: 'Loans to Look At', title: 'Loans to Look At', key: 'look',
    columns: [FUND, text('type', 'Loan Type', 24), ...WHO, text('what', 'What', 34), count('times', 'Deductions'), text('first', 'First', 12), text('last', 'Last', 12), amount('amount', 'Amount'), text('brought', 'Brought In', 12), text('why', 'Why', 90)],
    sums: [],
    row: (l) => ({ type: l.type.name, number: l.who.number, name: l.who.name, what: l.what, times: l.months, first: l.from, last: l.to, amount: l.amount, brought: l.brought ? 'Yes' : 'No', why: l.why }),
    notes: ['Amount is what is owed for a loan that is brought in or stopped, what is deducted each month for deductions no loan was made of, and the amount lent for a loan of the register whose months are not known.'],
  },
  {
    sheetName: 'No Member', title: 'Numbers That Are No Member’s', key: 'strangers',
    columns: [FUND, text('number', 'Service Number', 18), text('what', 'What', 30), ...SPELL, amount('amount', 'Amount'), text('why', 'Why', 70)],
    sums: [],
    row: (s) => ({ number: s.number, what: s.what, ...spell(s), amount: s.kobo, why: s.why }),
  },
];

function of(figures, names, { begins, files }) {
  return SHEETS.map(({ sheetName, title, key, columns, sums, row, notes }) => {
    const sum = Object.fromEntries(sums.map((s) => [s, 0n]));
    const rows = [...figures.funds].flatMap(([id, f]) => f[key].map((x) => ({ fund: names.get(id), ...row(x) })));
    rows.sort((a, b) => a.fund.localeCompare(b.fund) || String(a.number).localeCompare(String(b.number), 'en', { numeric: true }));
    rows.forEach((r) => sums.forEach((s) => { sum[s] += r[s]; }));
    const shownAs = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'bigint' ? money.toDecimal(v) : v]));
    return { sheetName, title, about: [['The books begin in', periods.label(begins)], ['From', files.join(', ')], ['Rows', String(rows.length)]], columns, rows: rows.map(shownAs), totals: sums.length && rows.length ? { fund: 'Total', ...shownAs(sum) } : null, notes };
  });
}

module.exports = { of };
