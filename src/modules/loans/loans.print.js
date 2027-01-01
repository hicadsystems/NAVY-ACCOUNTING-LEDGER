'use strict';

/* Loans on paper and in Excel: the lists and reports by the filters of their page, and the papers of one loan. */
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { ALL_FUNDS } = require('../../shared/organisation');
const { renderPdf, today } = require('../../shared/printouts');
const { buildExportWorkbook } = require('../../shared/excel');
const { conflict } = require('../../shared/errors');
const { printVoucher } = require('../documents/documents.print');
const rules = require('./loans.rules');
const repo = require('./loans.repo');
const setup = require('./loans.setup');
const service = require('./loans.service');
const reports = require('./loans.reports');
const months = require('./loans.months');

const MOST = 5000; // on paper, about 200 pages. Excel takes them all
const ALL = 1000000;
const PAPER = { money: 'money', number: 'num', date: 'date' };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const fileOf = (what, code, ext) => `NAVY-LEDGER_${code}_${what}_${clock.today()}.${ext}`;
const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const signed = (role, by) => ({ role, name: by ? by.name : '' });
const fact = (label, value, kind) => ({ label, value: value === null || value === undefined ? '' : value, ...(kind ? { kind } : {}) });

/** A table worked out once, on paper. t: { title, scope: { name, code }, columns, rows, totals, facts, landscape, dense, template, ref, signed }. */
async function onPaper(t, user) {
  if (t.rows.length > MOST) throw conflict(`This is ${t.rows.length} rows, too many for paper. Choose a loan type or a batch, or take the Excel file.`, 'TOO_MANY');
  const first = t.columns.find((c) => c.name) || t.columns[0];
  const buffer = await renderPdf(t.template || 'static-table-list', {
    fund: t.scope.name, title: t.title.toUpperCase(), generatedBy: user.fullName, subtitle: `${plural(t.rows.length, 'row')}  |  Printed ${today()}`, orientation: t.landscape ? 'landscape' : 'portrait', ...(t.ref ? { ref: t.ref } : {}),
    facts: t.facts.map(([label, value]) => fact(label, value)),
    table: {
      dense: !!t.dense,
      columns: [{ label: 'S/No', kind: 'index', w: '4%' }, ...t.columns.map((c) => ({ label: c.paper || c.label, key: c.key, kind: c.name ? 'name' : c.code ? 'code' : c.right ? 'num' : PAPER[c.kind], nowrap: c.kind === 'money' || c.right, w: c.w }))],
      rows: t.rows, totals: t.rows.length && t.totals ? { [first.key]: 'Total', ...t.totals } : null, empty: t.empty || 'Nothing to show.',
    },
    ...(t.signed ? { signatures: t.signed.map((role) => ({ role, name: '' })) } : {}),
  });
  return { buffer, fileName: fileOf(slug(t.title), t.scope.code, 'pdf') };
}

async function inExcel(t, user) {
  // a balance written with its side is a number there, debit above zero and credit below
  const columns = t.columns.map((c) => ({ key: c.amount || c.key, header: c.kind === 'money' || c.amount ? `${c.label} (NGN)` : c.label, width: c.name ? 34 : 18, ...(c.kind || c.amount ? { kind: c.amount ? 'money' : c.kind } : { text: true }) }));
  const dates = t.columns.filter((c) => c.kind === 'date').map((c) => c.key);
  const buffer = await buildExportWorkbook(t.title, {
    title: t.title, by: user.fullName, about: [['Fund', t.scope.name], ...t.facts.filter(([, v]) => v)], columns,
    rows: t.rows.map((r) => ({ ...r, ...Object.fromEntries(dates.map((k) => [k, r[k] ? rules.dmy(r[k]) : ''])) })), totals: t.rows.length && t.totals ? { [columns[0].key]: 'Total', ...t.totals } : null, notes: t.rows.length ? [] : ['Nothing to show.'],
  });
  return { buffer, fileName: fileOf(slug(t.title), t.scope.code, 'xlsx') };
}

// ---- the lists ----

const TAB_NAMES = { approve: 'Approve Loan', progressing: 'Loan Register Progressing', repaid: 'Repaid', closed: 'Rejected or Reversed', all: 'Loan Enquiry' };
async function register(fund, query) {
  const { scope, f } = await service.readFilter(fund, query);
  const rows = (await repo.list({ ...f, byFund: true }, ALL, 0)).map((l) => { const s = service.shape(l); return { ...s, months: String(s.months), status: `${s.standing.label}, ${rules.dmy(s.statusDate)}`, owed: s.owed || '' }; });
  const type = f.typeId && rows.length ? rows[0].type : '';
  const sum = (key) => money.toDecimal(rows.reduce((t, r) => money.add(t, money.parse(r[key] || '0.00')), 0n));
  return {
    title: 'Loan Register', scope, landscape: true, facts: [['Shows', TAB_NAMES[f.tab]], ...(type ? [['Loan Type', type]] : []), ...(f.q ? [['Search', f.q]] : [])], rows, totals: { amount: sum('amount'), owed: sum('owed') }, empty: 'No loan.',
    columns: [{ key: 'serviceNumber', label: 'Service Number', paper: 'Service No', code: true, w: '8%' }, { key: 'name', label: 'Full Name', name: true }, { key: 'type', label: 'Loan Type', w: '12%' }, { key: 'batch', label: 'Batch', w: '8%' }, { key: 'months', label: 'Tenure (Months)', paper: 'Tenure', kind: 'number', w: '6%' },
      { key: 'amount', label: 'Amount', kind: 'money', w: '10%' }, { key: 'remarks', label: 'Remarks', w: '11%' }, { key: 'status', label: 'Status and Date', w: '13%' }, { key: 'monthly', label: 'Monthly', kind: 'money', w: '9%' }, { key: 'owed', label: 'Balance', kind: 'money', w: '10%' }],
  };
}
async function month(fund, query) {
  const { scope, period, rows, tab, q } = await service.monthRows(fund, query);
  const sum = (key) => money.toDecimal(rows.reduce((t, r) => t + r.kobo[key], 0n));
  return {
    title: 'Loan Repayment', scope, facts: [['Month', periods.label(period)], ['Shows', tab === 'all' ? 'All' : tab === 'discrepancy' ? 'Loan Discrepancy' : months.STATES[tab]], ...(q ? [['Search', q]] : [])], rows: rows.map(({ kobo, ...r }) => ({ ...r, status: months.STATES[r.state] })), totals: { due: sum('due'), came: sum('came') }, empty: 'No loan has this status for the month.',
    columns: [{ key: 'serviceNumber', label: 'Service Number', paper: 'Service No', code: true, w: '13%' }, { key: 'name', label: 'Full Name', name: true }, { key: 'type', label: 'Loan Type', w: '16%' }, { key: 'from', label: 'Comes From', w: '11%' }, { key: 'due', label: 'Due', kind: 'money', w: '14%' }, { key: 'came', label: 'Received', kind: 'money', w: '14%' }, { key: 'status', label: 'Status', w: '11%' }],
  };
}

/** The members with money in credit, by the search of the page. */
async function inCredit(fund, query) {
  const { scope, q, totals, rows } = await service.creditRows(fund, query);
  return {
    title: 'Loan Money in Credit', scope, landscape: true, facts: [['Members', String(totals.n)], ...(q ? [['Search', q]] : [])], totals: { credit: totals.amount, waiting: totals.waiting }, empty: 'No member has loan money in credit.',
    rows: (await rows()).map((r) => ({ ...r, remarks: r.loan ? r.loan.says : '' })),
    columns: [{ key: 'serviceNumber', label: 'Service Number', paper: 'Service No', code: true, w: '11%' }, { key: 'name', label: 'Full Name', name: true }, ...(scope.all ? [{ key: 'fund', label: 'Fund', w: '14%' }] : []), { key: 'credit', label: 'In Credit', kind: 'money', w: '12%' }, { key: 'since', label: 'Since', kind: 'date', w: '9%' },
      { key: 'waiting', label: 'Waiting to Be Refunded', kind: 'money', w: '12%' }, { key: 'remarks', label: 'Remarks', w: '24%' }],
  };
}
/** The payment voucher of a refund, as the other loan payments have it. */
const refundVoucher = async (fund, id, user) => printVoucher(fund, await service.refundDocument(fund, id), user.fullName);

/** The loan types, and the limits of every rank. */
async function types(user) {
  const { types: all } = await setup.all(user);
  const code = (a) => (a ? a.code : '');
  return {
    title: 'Loan Type', scope: { name: ALL_FUNDS, code: 'ALL' }, landscape: true, facts: [['Loan Types', String(all.length)]], totals: null, empty: 'No loan type.',
    rows: all.map((t) => ({ code: t.code, name: t.name, months: String(t.months), fund: t.fund, rate: t.rate === null ? 'None' : `${t.rate}%`, loan: code(t.loanAccount), interest: code(t.interestAccount), payCodes: t.payCodes, status: t.active ? 'In Use' : 'Not Used' })),
    columns: [{ key: 'code', label: 'Code', code: true, w: '7%' }, { key: 'name', label: 'Description', name: true }, { key: 'months', label: 'Tenure (Months)', paper: 'Tenure', kind: 'number', w: '7%' }, { key: 'fund', label: 'Fund Type', w: '17%' }, { key: 'rate', label: 'Interest', right: true, w: '8%' }, { key: 'loan', label: 'Loan Account', code: true, w: '10%' }, { key: 'interest', label: 'Interest Account', code: true, w: '11%' }, { key: 'payCodes', label: 'Pay Codes', w: '14%' }, { key: 'status', label: 'Status', w: '8%' }],
  };
}
async function limits(user) {
  const { types: all, ranks, limits: set } = await setup.all(user);
  return {
    title: 'Loan Per Rank', scope: { name: ALL_FUNDS, code: 'ALL' }, landscape: all.length > 4, facts: [['Shows', 'The most each rank may borrow']], totals: null, empty: 'No rank.',
    rows: ranks.map((r) => ({ rank: r.name, ...Object.fromEntries(all.map((t) => [`t${t.id}`, (set[t.id] || {})[r.id] || ''])) })), columns: [{ key: 'rank', label: 'Rank', name: true }, ...all.map((t) => ({ key: `t${t.id}`, label: t.name, kind: 'money', w: `${Math.floor(70 / Math.max(all.length, 1))}%` }))],
  };
}

const report = (fund, query) => reports.of(fund, query);

// ---- a payment ----

async function paymentList(fund, id, user) {
  const p = await service.postedOne('payments', fund, id, user);
  const rows = p.items.length < p.itemCount ? (await service.paymentItems(fund, id)) : p.items;
  return {
    p, title: 'Loan Batch List', scope: { name: fund.name, code: fund.code }, template: 'loan-batch-list', ref: p.label, signed: ['Prepared By', 'Approved By'], totals: { amount: p.amount },
    facts: [['Payment', p.label], ['Cheque No', p.cheque], ['Cheque Date', rules.dmy(p.date)], ['Bank Account', p.bank], ['Loans', String(p.loans)], ['Status', p.standing.label]], rows: rows.map((r) => ({ ...r, months: String(r.months) })),
    columns: [{ key: 'rank', label: 'Rank', w: '15%' }, { key: 'serviceNumber', label: 'Service Number', paper: 'Service No', code: true, w: '14%' }, { key: 'name', label: 'Full Name', name: true }, { key: 'type', label: 'Loan Type', w: '18%' }, { key: 'months', label: 'Tenure', kind: 'number', w: '8%' }, { key: 'amount', label: 'Amount', kind: 'money', w: '17%' }],
  };
}
/** The file for the CPO, with the columns of the old one. Taking it changes nothing. */
async function cpoFile(fund, id, user) {
  const t = await paymentList(fund, id, user);
  const { fileName, buffer } = await inExcel({
    ...t, title: 'Loan Schedule', totals: { amount: t.p.amount, interest: money.toDecimal(t.rows.reduce((x, r) => money.add(x, money.parse(r.interest)), 0n)) }, rows: t.rows.map((r) => ({ ...r, status: t.p.standing.label, batch: t.p.label.replace(/^Batch /, '') })),
    columns: [{ key: 'rank', label: 'Rank' }, { key: 'serviceNumber', label: 'Service Number' }, { key: 'name', label: 'Full Name', name: true }, { key: 'type', label: 'Loan Type' }, { key: 'amount', label: 'Amount', kind: 'money' }, { key: 'interest', label: 'Interest', kind: 'money' }, { key: 'months', label: 'Tenure (Months)', kind: 'number' }, { key: 'status', label: 'Status' }, { key: 'batch', label: 'Batch' }],
  }, user);
  return { buffer, fileName: fileName.replace('loan-schedule', 'loan-schedule-cpo') };
}

// ---- one loan ----

const loanFacts = (l) => [
  fact('Name', l.name), fact('Service Number', l.serviceNumber), fact('Rank', l.rank), fact('Loan Type', l.type), fact('Fund', l.fund), fact('Batch', l.batch), fact('Amount Lent', l.amount, 'money'), fact('Rate', `${l.rate}%`), fact('Interest', l.interest, 'money'), fact('To Be Repaid', l.total, 'money'),
  fact('Months', String(l.months)), fact('Each Month', l.monthly, 'money'), fact('Entered On', l.appliedOn, 'date'), fact('Effective Date', l.effectiveOn, 'date'),
];
const head = (l, title, user) => ({ title, ref: l.number, generatedBy: user.fullName, subtitle: `Printed ${today()}` });
const RESULT = { true: 'Passes', false: 'Fails', note: 'Note' };

const PAPERS = {
  async application(l, user) {
    return renderPdf('loan-application', {
      fund: l.fund, ...head(l, 'LOAN APPLICATION', user), facts: loanFacts(l),
      table: { heading: 'Tests', columns: [{ label: 'Test', key: 'title', kind: 'name', w: '32%' }, { label: 'What Was Found', key: 'detail' }, { label: 'Result', key: 'result', w: '10%' }], rows: l.tests.map((t) => ({ title: t.title, detail: t.detail, result: RESULT[t.ok] })), empty: 'This loan was brought in with the old books.' },
      signatures: [{ role: 'Applicant', name: '' }, signed('Entered By', l.enteredBy), signed('Approved By', l.status === 'waiting' ? null : l.decidedBy)],
    });
  },
  async approval(l, user) {
    if (['waiting', 'rejected'].includes(l.status)) throw conflict('This loan is not approved.', 'STATUS_CHANGED');
    const naira = (v) => money.format(money.parse(v));
    return renderPdf('loan-approval', {
      fund: l.fund, ...head(l, 'LOAN APPROVAL', user), facts: [...loanFacts(l), fact('Approved On', l.decidedAt ? clock.today(new Date(l.decidedAt)) : '', 'date'), fact('Paid Out', l.paidOn || '', 'date')],
      text: `${/^[AEIOU]/.test(l.type) ? 'An' : 'A'} ${l.type} of ${naira(l.amount)} to ${l.name}, ${l.serviceNumber}, is approved. ${naira(l.total)} is to be repaid in ${plural(l.months, 'month')} of ${naira(l.monthly)}${l.last !== l.monthly ? `, the last of ${naira(l.last)}` : ''}, taken from pay from the month after the loan is paid.${l.failed.length || l.reason ? ` It was approved although it did not pass every test: ${l.reason || ''}` : ''}`,
      signatures: [signed('Entered By', l.enteredBy), signed('Approved By', l.decidedBy), { role: 'Received By', name: '' }],
    });
  },
  async schedule(l, user) {
    const amounts = [['before', 'Owed Before'], ['principal', 'Principal'], ['interest', 'Interest'], ['deducted', 'Deducted'], ['after', 'Owed After']];
    return renderPdf('loan-schedule', {
      fund: l.fund, ...head(l, 'REPAYMENT SCHEDULE', user), facts: loanFacts(l).slice(0, 12),
      table: { columns: [{ label: 'Month', key: 'month', w: '18%' }, ...amounts.map(([key, label]) => ({ key, label, kind: 'money', nowrap: true }))], rows: l.schedule, totals: { month: 'Total', principal: l.amount, interest: l.interest, deducted: l.total } },
      note: l.last === l.monthly ? '' : `The last month takes ${money.format(money.parse(l.last))}, so that the loan ends at exactly nothing.`,
    });
  },
  async card(l, user) {
    let owed = money.parse(l.broughtOwed || l.total);
    const rows = l.received.map((r) => { owed -= money.parse(r.amount); return { date: r.date, month: r.month, document: r.document ? r.document.number : '', from: r.from, amount: r.amount, after: money.toDecimal(owed) }; });
    return renderPdf('static-table-list', {
      fund: l.fund, ...head(l, 'REPAYMENT CARD', user), orientation: 'portrait', facts: [...loanFacts(l).slice(0, 4), fact('To Be Repaid', l.total, 'money'), ...(l.broughtOwed ? [fact('Owed When Brought In', l.broughtOwed, 'money')] : []), fact('Still Owed', l.owed || '0.00', 'money')],
      table: { columns: [{ label: 'Date', key: 'date', kind: 'date', w: '13%' }, { label: 'Month', key: 'month', w: '18%' }, { label: 'Comes From', key: 'from', w: '14%' }, { label: 'Document', key: 'document', kind: 'code' }, { label: 'Received', key: 'amount', kind: 'money', nowrap: true, w: '18%' }, { label: 'Owed After', key: 'after', kind: 'money', nowrap: true, w: '18%' }], rows, empty: 'No payment has been made.', totals: rows.length ? { month: 'Total', amount: money.toDecimal(l.received.reduce((t, r) => money.add(t, money.parse(r.amount)), 0n)) } : null },
    });
  },
};
/** One paper of a loan: application, approval, schedule or card. */
async function paper(fund, id, what, user) {
  const l = await service.get(fund, id, user);
  return { buffer: await PAPERS[what](l, user), fileName: `NAVY-LEDGER_loan-${what}_${l.number}.pdf` };
}
async function scheduleExcel(fund, id, user) {
  const l = await service.get(fund, id, user);
  const naira = (key, label) => ({ key, label, kind: 'money' });
  const r = await inExcel({
    title: 'Repayment Schedule', scope: { name: l.fund, code: fund.code }, facts: [['Loan', l.number], ['Name', `${l.name}, ${l.serviceNumber}`], ['Loan Type', l.type]], rows: l.schedule, totals: { principal: l.amount, interest: l.interest, deducted: l.total },
    columns: [{ key: 'month', label: 'Month' }, naira('before', 'Owed Before'), naira('principal', 'Principal'), naira('interest', 'Interest'), naira('deducted', 'Deducted'), naira('after', 'Owed After')],
  }, user);
  return { ...r, fileName: `NAVY-LEDGER_loan-schedule_${l.number}.xlsx` };
}

module.exports = { PAPERS: Object.keys(PAPERS), onPaper, inExcel, register, month, inCredit, refundVoucher, types, limits, report, paymentList, cpoFile, paper, scheduleExcel };
