'use strict';

/* Payroll Months and Pay Codes on paper: the two lists as their pages have them. One month's own printouts are payroll.print.js. */
const { ALL_FUNDS } = require('../../shared/organisation');
const { renderPdf, today } = require('../../shared/printouts');
const { total } = require('../payroll-source/payroll.rules');
const codes = require('./payroll.codes');
const months = require('./payroll.months');

const STANDS = {
  ready: 'Ready to Take In', 'not-ready': 'Not Ready', 'not-published': 'Not Published', none: 'No One in This Class', 'not-looked': 'Not Looked At',
  checking: 'Being Checked', waiting: 'Waiting for Approval', posted: 'Posted', reversed: 'Reversed',
};
const NOW = { changed: 'Changed by Payroll', withdrawn: 'Withdrawn by Payroll' };
const blank = (v) => (v === null || v === undefined ? '' : v);
// kind money refuses more than two decimals, which a line of payroll may have
const kindOf = (rows, key) => (rows.every((r) => r[key] === '' || /\.\d{2}$/.test(r[key])) ? 'money' : 'num');

/** Every class with where its month stands. */
async function printMonths(query, user) {
  const r = await months.overview(query);
  const rows = r.rows.map((c) => ({
    name: c.className, stands: [STANDS[c.state], c.state !== 'reversed' && NOW[c.payrollNow], c.reversalAsked && c.state === 'posted' && 'Reversal Waiting', c.noIppis && 'No IPPIS lines'].filter(Boolean).join(', '),
    published: c.publishedAt ? String(c.publishedAt).slice(0, 10) : '', lines: c.lines === null ? '' : String(c.lines), navy: blank(c.navy), ippis: blank(c.ippis), total: blank(c.total),
  }));
  const sum = (key) => total(rows.map((x) => x[key]).filter(Boolean));
  const known = rows.some((x) => x.total !== '');
  const amount = (label, key) => ({ label, key, kind: kindOf(rows, key), nowrap: true, w: '14%' });
  const buffer = await renderPdf('static-table-list', {
    fund: ALL_FUNDS, title: 'PAYROLL MONTHS', generatedBy: user.fullName, orientation: 'landscape', subtitle: `${r.label}  |  Printed ${today()}`,
    facts: [{ label: 'Month', value: r.label }, { label: 'Posted', value: `${r.counts.posted} of ${rows.length} ${rows.length === 1 ? 'class' : 'classes'}` }],
    table: {
      columns: [
        { label: 'Class', key: 'name', kind: 'name' }, { label: 'Status', key: 'stands', w: '19%' }, { label: 'Published', key: 'published', kind: 'date', nowrap: true, w: '10%' }, { label: 'Lines', key: 'lines', kind: 'num', w: '8%' },
        amount('From the Navy', 'navy'), amount('From IPPIS', 'ippis'), amount('For the Ledger', 'total'),
      ],
      rows, empty: 'No class is known yet.', ...(known ? { totals: { name: 'Total', navy: sum('navy'), ippis: sum('ippis'), total: sum('total') } } : {}),
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_payroll-months_${r.period}.pdf` };
}

const TABS = { unmatched: 'Not Matched', waiting: 'Waiting for Approval', contribution: 'Contributions', loan: 'Loan Repayments', none: 'Not for the Ledger' };
const word = (yes) => (yes ? 'Yes' : 'No');
const says = (m) => `${codes.GOES[m.goesTo]}${m.arrears ? ' (arrears)' : ''}${m.fund ? `, ${m.fund}` : ''}`;

/** The codes of the tab and search on the page, every one of them. */
async function printCodes(query, user) {
  const l = await codes.whole(query, user);
  const rows = l.rows.map((c) => ({
    code: c.code, description: `${c.description || 'N/A'}${c.active === false ? ' (inactive in payroll)' : ''}`, belongs: `${c.now ? says(c.now) : 'Not Matched'}${c.waiting ? `. Waiting for approval: ${says(c.waiting)}, from ${c.waiting.fromLabel}` : ''}`,
    from: c.now ? c.now.fromLabel : '', ippis: c.byClass ? c.byClass.map((x) => `${x.className}: ${word(x.says)}`).join(', ') : word(c.byIppis),
    lines: c.unmatched.lines ? String(c.unmatched.lines) : '', amount: c.unmatched.lines ? blank(c.unmatched.amount) : '',
  }));
  const buffer = await renderPdf('static-table-list', {
    fund: ALL_FUNDS, title: 'PAY CODES', generatedBy: user.fullName, orientation: 'landscape', subtitle: `${rows.length} ${rows.length === 1 ? 'pay code' : 'pay codes'}  |  Printed ${today()}`,
    facts: [{ label: 'Belongs To', value: TABS[l.state] || 'All' }, { label: 'Inactive Codes', value: l.inactive ? 'Shown' : 'Left out' }, ...(l.q ? [{ label: 'Search', value: l.q }] : [])],
    table: {
      columns: [
        { label: 'Code', key: 'code', kind: 'code', nowrap: true, w: '8%' }, { label: 'Description in Payroll', key: 'description', kind: 'name' }, { label: 'Belongs To', key: 'belongs', w: '24%' }, { label: 'From Month', key: 'from', w: '12%' },
        { label: 'From IPPIS', key: 'ippis', w: '13%' }, { label: 'Lines Not Matched', key: 'lines', kind: 'num', w: '8%' }, { label: 'Their Amount', key: 'amount', kind: kindOf(rows, 'amount'), nowrap: true, w: '12%' },
      ],
      rows, empty: 'No pay codes in this list.',
    },
  });
  return { buffer, fileName: 'NAVY-LEDGER_pay-codes.pdf' };
}

module.exports = { printMonths, printCodes };
