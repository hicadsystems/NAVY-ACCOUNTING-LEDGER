'use strict';

/*
 * The six loan reports, as the page, the paper and the Excel file show them. Each is worked out here once:
 *
 *   of(fund, query)   { key, title, scope, columns: [{ key, label, paper, kind, w }], rows, totals, facts, link }
 *
 * Months paid are the whole instalments the money received covers, never a count kept beside it. What is expected to date is an
 * instalment for each month up to the one before the open month, less the months a loan was stopped.
 */
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { toId, searchText } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const rules = require('./loans.rules');
const repo = require('./loans.repo');
const setup = require('./loans.setup.repo');
const months = require('./loans.months');
const service = require('./loans.service');

const ALL = 1000000;
const TITLES = Object.freeze({ receivables: 'Receivable List', summary: 'Loan Summary', behind: 'Behind', position: 'Loan Position', register: 'Loan Register', batch: 'Batch List' });
const dec = (kobo) => money.toDecimal(kobo);
const text = (key, label, more = {}) => ({ key, label, ...more });
const naira = (key, label, more = {}) => ({ key, label, kind: 'money', ...more });
const number = (key, label, more = {}) => ({ key, label, kind: 'number', ...more });
const date = (key, label, more = {}) => ({ key, label, kind: 'date', ...more });
const add = (rows, key) => dec(rows.reduce((t, r) => money.add(t, money.parse(r[key] || '0.00')), 0n));
const sums = (rows, keys) => Object.fromEntries(keys.map((k) => [k, add(rows, k)]));

/** The month whose deductions are all due: the one before the fund's open month. */
async function throughOf(fundIds) {
  const out = new Map();
  for (const id of fundIds) { const open = await ledger.openPeriod(id); out.set(id, periods.previous(open || rules.periodOf(clock.today()))); }
  return out;
}

/** The loans lent, with how they stand in months: [{ ...loan, figures, paid, due }]. */
async function standing(f) {
  const loans = await repo.list({ ...f, tab: 'all', lent: true, order: 'name' }, ALL, 0);
  const [paused, through] = [await months.pausesOf(loans.map((l) => l.id)), await throughOf(f.fundIds)];
  return loans.map((l) => {
    const figures = { ...rules.figures(l), months: l.months, owed: money.parse(l.owed) };
    return { ...l, figures, paid: rules.monthsPaid(figures), due: rules.monthsDue({ firstPeriod: l.first_period, paused: paused.get(l.id) || [], months: l.months }, through.get(l.fund_id)) };
  });
}

const who = { serviceNumber: text('serviceNumber', 'Service Number', { paper: 'Service No', code: true, w: '9%' }), name: text('name', 'Full Name', { name: true }), type: text('type', 'Loan Type', { w: '13%' }) };
const person = (l) => ({ id: l.id, serviceNumber: l.service_number, name: l.full_name, rank: l.rank_code || l.rank_name, type: l.type_name, batch: l.batch });

async function receivables(f, query) {
  const rows = (await standing({ ...f, outstanding: query.only === 'yes' })).map((l) => ({
    ...person(l), principal: l.amount, interest: l.interest, total: l.total, months: String(l.months), monthly: l.monthly, paid: String(l.paid), repaid: dec(l.figures.total - l.figures.owed), left: String(l.months - l.paid), owed: l.owed,
  }));
  return {
    link: 'loan', landscape: true, dense: true, facts: [['Batch', f.batch || 'All'], ['Shows', query.only === 'yes' ? 'Only Outstanding' : 'All Loans']], template: 'loan-receivables',
    columns: [text('rank', 'Rank', { w: '5%' }), who.name, { ...who.serviceNumber, w: '8%' }, naira('principal', 'Principal', { w: '9%' }), naira('interest', 'Interest', { w: '8%' }), naira('total', 'Total Loan Amount', { w: '9%' }), number('months', 'Tenure', { w: '5%' }), naira('monthly', 'Monthly Deduction', { w: '8%' }),
      number('paid', 'No of Months Paid', { paper: 'No of Month Paid', w: '5%' }), naira('repaid', 'Total Loan Repayment', { w: '9%' }), number('left', 'No of Months Outstanding', { paper: 'No of Month Outstanding', w: '7%' }), naira('owed', 'Outstanding Repayment', { w: '9%' })],
    rows, totals: sums(rows, ['principal', 'interest', 'total', 'repaid', 'owed']),
  };
}

async function summary(f, query) {
  const now = clock.today().slice(0, 4);
  const year = /^20\d{2}$/.test(String(query.year || '')) ? query.year : now;
  const loans = (await standing(f)).filter((l) => l.effective_on <= `${year}-12-31`);
  const inYear = new Map((await repo.inYear(f.fundIds, year)).map((r) => [r.loan_id, money.parse(r.amount)]));
  const groups = new Map();
  for (const l of loans) { const key = `${l.fund_id}|${l.type_id}|${l.batch}`; groups.set(key, [...(groups.get(key) || []), l]); }
  const rows = [...groups.values()].map((own) => {
    const first = own.reduce((a, b) => (a.effective_on <= b.effective_on ? a : b));
    const [total, paid, expected] = [own.reduce((t, l) => t + l.figures.total, 0n), own.reduce((t, l) => t + l.figures.total - l.figures.owed, 0n), own.reduce((t, l) => t + rules.expected(l.figures, l.due), 0n)];
    return {
      id: first.batch || null, batch: first.batch || 'No batch', type: first.type_name, typeId: first.type_id, effective: first.effective_on, months: String(first.months), count: String(Math.max(...own.map((l) => l.due))), people: String(new Set(own.map((l) => l.member_id)).size), total: dec(total), expected: dec(expected),
      year: dec(own.reduce((t, l) => t + (inYear.get(l.id) || 0n), 0n)), paid: dec(paid), difference: dec(expected - paid),
    };
  }).sort((a, b) => a.effective.localeCompare(b.effective) || a.batch.localeCompare(b.batch));
  return {
    link: 'batch', landscape: true, facts: [['Year', year]], year,
    columns: [text('batch', 'Batch No', { code: true, w: '10%' }), text('type', 'Loan Type'), date('effective', 'Effective Date', { w: '9%' }), number('months', 'Tenure', { w: '6%' }), number('count', 'Current Count', { w: '7%' }), number('people', 'No of People', { w: '7%' }), naira('total', 'Total Loan', { w: '10%' }),
      naira('expected', 'Expected Payment to Date', { w: '11%' }), naira('year', 'Current Year Payment', { w: '10%' }), naira('paid', 'Cumulative Payment to Date', { w: '11%' }), naira('difference', 'Discrepancy', { w: '10%' })],
    rows, totals: { ...sums(rows, ['total', 'expected', 'year', 'paid', 'difference']), people: String(rows.reduce((n, r) => n + Number.parseInt(r.people, 10), 0)) },
  };
}

async function behind(f) {
  const rows = (await standing({ ...f, outstanding: true })).filter((l) => l.paid < l.due).map((l) => ({ ...person(l), months: String(l.months), amount: l.amount, paid: String(l.paid), effective: l.effective_on, due: String(l.due), owed: l.owed }));
  return {
    link: 'loan', landscape: true, facts: [], columns: [who.serviceNumber, who.name, who.type, number('months', 'Tenure (Months)', { w: '7%' }), naira('amount', 'Amount', { w: '11%' }), number('paid', 'Count', { w: '7%' }), date('effective', 'Effective Date', { w: '9%' }), number('due', 'Months Due', { w: '7%' }), naira('owed', 'Owed', { w: '11%' })],
    rows, totals: sums(rows, ['amount', 'owed']),
  };
}

/** The balance on each member's loan account as the ledger has it, with its side; accounts at nothing are left out. */
async function position(f) {
  const accounts = await repo.accounts(f.fundIds);
  const rows = [];
  for (const fundId of f.fundIds) {
    const own = accounts.filter((a) => a.fund_id === fundId);
    const held = await ledger.balances(fundId, own.map((a) => a.account_id));
    for (const a of own) {
      const kobo = money.parse(held.get(a.account_id) || '0.00');
      if (kobo === 0n || (f.q && ![a.service_number, a.full_name].some((v) => v.toLowerCase().includes(f.q.toLowerCase())))) continue;
      rows.push({ id: a.account_id, memberId: a.member_id, code: `${a.main_code}-${a.service_number}`, name: a.full_name, fund: a.fund_name, balance: dec(kobo), sided: money.sided(kobo) });
    }
  }
  return { link: 'account', facts: [], columns: [text('code', 'Code', { code: true, w: '24%' }), text('name', 'Description', { name: true }), text('sided', 'Balance', { right: true, w: '24%', amount: 'balance' })], rows, totals: { sided: money.sided(money.parse(add(rows, 'balance'))), balance: add(rows, 'balance') } };
}

async function register(f) {
  const rows = (await repo.list({ ...f, tab: 'all' }, ALL, 0)).map((l) => { const s = service.shape(l); return { ...person(l), months: String(l.months), amount: l.amount, remarks: l.remarks, status: s.standing.label, standing: s.standing, entered: l.applied_on }; });
  return {
    link: 'loan', landscape: true, facts: [['Status', f.standing ? rules.STATUSES[f.standing].label : 'All'], ['Entered', f.from || f.to ? `${f.from ? rules.dmy(f.from) : 'the start'} to ${f.to ? rules.dmy(f.to) : 'now'}` : 'Any date']],
    columns: [who.serviceNumber, who.name, who.type, number('months', 'Tenure (Months)', { w: '7%' }), naira('amount', 'Amount', { w: '12%' }), text('remarks', 'Remarks', { w: '16%' }), text('status', 'Status', { w: '12%' }), date('entered', 'Entered', { w: '9%' })],
    rows, totals: sums(rows, ['amount']),
  };
}

/** The loans of one batch, the highest rank first as the old list has them. */
async function batch(f) {
  const batches = await repo.batches(f.fundIds, f.typeId);
  const chosen = f.batch || batches[0] || '';
  const rows = chosen ? (await repo.list({ ...f, tab: 'all', batch: chosen, order: 'rank' }, ALL, 0)).map((l) => { const s = service.shape(l); return { ...person(l), amount: l.amount, status: s.standing.label, standing: s.standing }; }) : [];
  return {
    link: 'loan', facts: [['Batch', chosen || 'N/A'], ['Loans', String(rows.length)]], batch: chosen, template: 'loan-batch-list', ref: chosen, signed: ['Prepared By', 'Approved By'],
    columns: [text('rank', 'Rank', { w: '10%' }), { ...who.serviceNumber, w: '14%' }, who.name, naira('amount', 'Amount', { w: '17%' }), text('status', 'Status', { w: '17%' }), { ...who.type, w: '18%' }], rows, totals: sums(rows, ['amount']),
  };
}

const REPORTS = Object.freeze({ receivables, summary, behind, position, register, batch });

/** One report by its filters: ?report=&type=&batch=&year=&only=&status=&from=&to=&q=&funds=. */
async function of(fund, query) {
  const key = REPORTS[query.report] ? query.report : 'receivables';
  const { scope, f } = await service.readFilter(fund, { ...query, ...(key === 'register' ? {} : { from: '', to: '', status: '' }) });
  const typeId = toId(query.type);
  const type = typeId ? await setup.type(typeId) : null;
  const r = await REPORTS[key]({ ...f, typeId: type ? type.id : null, batch: ['receivables', 'batch'].includes(key) ? searchText(query.batch) : '', q: searchText(query.q) }, query);
  return { key, title: TITLES[key], scope, types: (await setup.types()).filter((t) => scope.fundIds.includes(t.fund_id)).map((t) => ({ id: t.id, name: t.name })), ...r, facts: [...(key === 'position' ? [] : [['Loan Type', type ? type.name : 'All']]), ...r.facts], batches: ['receivables', 'batch'].includes(key) ? await repo.batches(f.fundIds, type ? type.id : null) : [] };
}

module.exports = { TITLES, of };
