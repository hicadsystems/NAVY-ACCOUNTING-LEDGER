'use strict';

/*
 * Claims and NAVIP on paper and in Excel: the register and the reports by the filters of their page, the calculation and the voucher of
 * one claim, a payment's schedule, Claim Type with its amounts by rank, the NAVIP fund's amounts, and the NAVIP schedule of a batch or of
 * dates. Titles are right where the old ones were not: the NAVIP schedule is NAVIP's, the batch printed is the batch named, and the
 * designation is the member's real rank, never "Civilian". Every list has its totals and its signatures.
 */
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { ALL_FUNDS } = require('../../shared/organisation');
const { renderPdf, today } = require('../../shared/printouts');
const { buildExportWorkbook } = require('../../shared/excel');
const { conflict, notFound, validationError } = require('../../shared/errors');
const { paging, toId, searchText } = require('../../shared/request');
const rules = require('./claims.rules');
const repo = require('./claims.repo');
const service = require('./claims.service');
const setup = require('./claims.setup');
const navip = require('./claims.navip');
const navipRepo = require('./claims.navip.repo');

const MOST = 5000; // on paper, about 200 pages. Excel takes them all
const PAPER = { money: 'money', number: 'num', date: 'date' };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const fileOf = (what, code, ext) => `NAVY-LEDGER_${code}_${what}_${clock.today()}.${ext}`;
const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const dmy = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const naira = (v) => money.format(money.parse(v || '0.00'));
const fact = (label, value, kind) => ({ label, value: value === null || value === undefined ? '' : value, ...(kind ? { kind } : {}) });
const sumOf = (rows, key) => money.toDecimal(rows.reduce((t, r) => t + money.parse(r[key] || '0.00'), 0n));
const SCOPE = { name: ALL_FUNDS, code: 'ALL' };

/** A table on paper. t: { title, scope, columns, rows, totals, facts, landscape, template, ref, signed, empty }. */
async function onPaper(t, user) {
  if (t.rows.length > MOST) throw conflict(`This is ${t.rows.length} rows, too many for paper. Choose a claim type or fewer dates, or take the Excel file.`, 'TOO_MANY');
  const first = t.columns.find((c) => c.name) || t.columns[0];
  const buffer = await renderPdf(t.template || 'static-table-list', {
    fund: t.scope.name, title: t.title.toUpperCase(), generatedBy: user.fullName, subtitle: t.subtitle || `${plural(t.rows.length, 'row')}  |  Printed ${today()}`, orientation: t.landscape ? 'landscape' : 'portrait', ...(t.ref ? { ref: t.ref } : {}),
    facts: t.facts.map(([label, value]) => fact(label, value)),
    table: {
      columns: [{ label: 'S/No', kind: 'index', w: '4%' }, ...t.columns.map((c) => ({ label: c.paper || c.label, key: c.key, kind: c.name ? 'name' : c.code ? 'code' : c.right ? 'num' : PAPER[c.kind], nowrap: c.kind === 'money' || c.right, w: c.w }))],
      rows: t.rows, totals: t.rows.length && t.totals ? { [first.key]: 'Total', ...t.totals } : null, empty: t.empty || 'Nothing to show.',
    },
    signatures: (t.signed || ['Prepared By', 'Checked By', 'Approved By']).map((role) => ({ role, name: '' })),
  });
  return { buffer, fileName: fileOf(slug(t.title), t.scope.code, 'pdf') };
}

async function inExcel(t, user) {
  const columns = t.columns.map((c) => ({ key: c.key, header: c.kind === 'money' ? `${c.label} (NGN)` : c.label, width: c.name ? 34 : 18, ...(c.kind ? { kind: c.kind } : { text: true }) }));
  const dates = t.columns.filter((c) => c.kind === 'date').map((c) => c.key);
  const buffer = await buildExportWorkbook(t.sheet || t.title.slice(0, 31), {
    title: t.title, by: user.fullName, about: [['Fund', t.scope.name], ...t.facts.filter(([, v]) => v)], columns,
    rows: t.rows.map((r) => ({ ...r, ...Object.fromEntries(dates.map((k) => [k, dmy(r[k])])) })), totals: t.rows.length && t.totals ? { [columns[0].key]: 'Total', ...t.totals } : null, notes: t.rows.length ? [] : ['Nothing to show.'],
  });
  return { buffer, fileName: fileOf(slug(t.title), t.scope.code, 'xlsx') };
}

// ---- the register ----

const TAB_NAMES = { open: 'Waiting, Approved or Being Paid', paid: 'Paid', closed: 'Rejected or Reversed', all: 'All' };
async function registerTable(query) {
  const { f, rows, total } = await service.whole(query);
  return {
    title: 'Claim Application', scope: SCOPE, landscape: true, facts: [['Shows', TAB_NAMES[f.tab] || 'All'], ...(f.q ? [['Search', f.q]] : []), ...(f.from ? [['From', dmy(f.from)]] : []), ...(f.to ? [['To', dmy(f.to)]] : [])],
    rows: rows.map((r) => ({ ...r, status: r.standing.label })), totals: { gross: sumOf(rows, 'gross'), deducted: sumOf(rows, 'deducted'), due: total }, empty: 'No claim.',
    columns: [{ key: 'number', label: 'Claim No', code: true, w: '10%' }, { key: 'serviceNumber', label: 'Service Number', paper: 'Service No', code: true, w: '9%' }, { key: 'name', label: 'Full Name', name: true }, { key: 'rank', label: 'Rank', w: '9%' },
      { key: 'type', label: 'Claim Type', w: '12%' }, { key: 'date', label: 'Date', kind: 'date', w: '8%' }, { key: 'gross', label: 'Claim', kind: 'money', w: '10%' }, { key: 'deducted', label: 'Deduction', kind: 'money', w: '9%' }, { key: 'due', label: 'Amount Due', kind: 'money', w: '10%' }, { key: 'status', label: 'Status', w: '10%' }],
  };
}
const register = async (fund, query, user) => onPaper(await registerTable(query), user);
const registerExcel = async (fund, query, user) => inExcel(await registerTable(query), user);

// ---- Claim Type ----

async function types(fund, user) {
  const all = await setup.all(fund, user);
  const approved = all.types.filter((t) => t.status === 'approved');
  const dependant = approved.filter((t) => t.calculation === 'dependant');
  const inForce = (t) => all.sets.find((s) => s.typeId === t.id && s.standing === 'now');
  return onPaper({
    title: 'Claim Type', scope: SCOPE, facts: [['Claim Types', String(approved.length)], ...approved.filter((t) => t.calculation === 'navip').map((t) => [`${t.name}, addition`, inForce(t) ? `${inForce(t).addition}% from ${inForce(t).month}` : 'None in force'])], totals: null, empty: 'No rank.',
    rows: all.ranks.map((r) => ({ rank: r.name, ...Object.fromEntries(dependant.map((t) => [`t${t.id}`, inForce(t) ? inForce(t).amounts[r.id] || '' : ''])) })),
    columns: [{ key: 'rank', label: 'Rank', name: true }, ...dependant.map((t) => ({ key: `t${t.id}`, label: `${t.name}, for one dependant`, kind: 'money', w: '30%' }))],
  }, user);
}

// ---- one claim ----

const PAPERS = ['calculation', 'voucher'];
async function claimPaper(fund, rawId, what, user) {
  const c = await service.get(rawId, user);
  const facts = [fact('Name', c.name), fact('Service Number', c.serviceNumber), fact('Rank', c.rank), fact('Claim Type', c.type), fact('Reason', c.reason || 'Not given'), ...(c.dependant ? [fact('Dependant', c.dependant)] : []), fact('Date', c.date, 'date'), fact('Status', c.standing.label)];
  const head = { fund: c.fund || ALL_FUNDS, ref: c.number, generatedBy: user.fullName, subtitle: `${c.type}  |  Printed ${today()}`, orientation: 'portrait' };
  const people = [{ role: 'Prepared By', name: c.enteredBy ? c.enteredBy.name : '' }, { role: 'Approved By', name: c.approvedBy ? c.approvedBy.name : '' }, { role: 'Received By', name: '' }];
  if (what === 'calculation') {
    const w = c.working;
    if (!w) throw conflict('A paid, rejected or reversed claim is printed as its voucher: its working is what was posted.', 'STATUS_CHANGED');
    const rows = [];
    w.steps.forEach((s, i) => {
      rows.push({ group: `${i + 1}. ${s.title}` });
      for (const [label, value, sub] of s.rows) rows.push({ item: label, detail: sub || '', amount: value });
      if (!s.rows.length) rows.push({ item: s.none || 'Nothing.', detail: '', amount: '' });
      rows.push({ item: s.label, detail: '', amount: s.total, strong: true });
    });
    const buffer = await renderPdf('claim-calculation', {
      ...head, title: 'CLAIM CALCULATION', facts,
      table: { columns: [{ label: 'Item', key: 'item', kind: 'name', w: '38%' }, { label: 'Detail', key: 'detail' }, { label: 'Amount', key: 'amount', kind: 'money', nowrap: true, w: '18%' }], rows, totals: { item: 'Amount Due', amount: w.due } },
      note: [...w.notes, ...(w.tenPercent ? [`The old discharge screen showed 10% on the contributions (${naira(w.tenPercent)}) and left it out of the total. It is not paid.`] : []), ...w.tests.filter((t) => !t.ok).map((t) => `${t.title}: ${t.detail}`)].join(' '),
      signatures: people.slice(0, 2),
    });
    return { buffer, fileName: `NAVY-LEDGER_claim-calculation_${c.number}.pdf` };
  }
  const payees = c.payees || (c.working ? c.working.payees.filter((p) => money.parse(p.amount) > 0n) : []);
  const buffer = await renderPdf('claim-voucher', {
    ...head, title: 'CLAIM VOUCHER', facts: [...facts, fact('Amount Due', c.due, 'money')],
    summary: [{ label: 'Claim', value: naira(c.working ? c.working.gross : c.gross) }, { label: 'Outstanding Loan', value: naira(c.working ? c.working.deducted : c.deducted) }, { label: 'Amount Due', value: naira(c.working ? c.working.due : c.due) }],
    table: {
      heading: 'Paid To', empty: 'No approved beneficiary.',
      columns: [{ label: 'Beneficiary', key: 'name', kind: 'name' }, { label: 'Relationship', key: 'relationship', w: '14%' }, { label: 'Bank', key: 'bank', w: '18%' }, { label: 'Account Number', key: 'account', kind: 'code', w: '14%' }, { label: 'Share', key: 'share', kind: 'num', w: '8%' }, { label: 'Amount', key: 'amount', kind: 'money', nowrap: true, w: '16%' }],
      rows: payees.map((p) => ({ name: p.name, relationship: p.relationship || '', bank: p.bank || '', account: p.accountNumber || '', share: `${String(p.share).replace(/\.00$/, '')}%`, amount: p.amount })), totals: payees.length ? { name: 'Total', amount: sumOf(payees, 'amount') } : null,
    },
    signatures: people,
  });
  return { buffer, fileName: `NAVY-LEDGER_claim-voucher_${c.number}.pdf` };
}

// ---- a payment ----

async function paymentSchedule(fund, rawId, user) {
  const p = await service.payment(rawId, user);
  const rows = p.claimList.map((c) => ({ ...c, status: c.standing.label }));
  return onPaper({
    title: 'Claim Payment Schedule', scope: SCOPE, ref: p.label, facts: [['Payment', p.label], ['Cheque No', p.cheque], ['Cheque Date', dmy(p.chequeDate)], ['Claims', String(p.claims)], ['Status', { waiting: 'Waiting for Approval', posted: 'Posted', rejected: 'Rejected' }[p.status]]],
    rows, totals: { due: sumOf(rows, 'due') }, signed: ['Prepared By', 'Approved By'],
    columns: [{ key: 'rank', label: 'Rank', w: '12%' }, { key: 'serviceNumber', label: 'Service Number', paper: 'Service No', code: true, w: '12%' }, { key: 'name', label: 'Full Name', name: true }, { key: 'type', label: 'Claim Type', w: '16%' }, { key: 'number', label: 'Claim No', code: true, w: '12%' }, { key: 'due', label: 'Amount', kind: 'money', w: '15%' }],
  }, user);
}

// ---- Claim Report ----

/**
 * report=schedule: the payment schedule of a claim type between two dates, a row for each person paid (the member, the named account, or
 * each beneficiary); report=member: one member's claims. ?type=&status=&from=&to=&member=
 */
async function reportRows(query) {
  const key = query.report === 'member' ? 'member' : 'schedule';
  if (key === 'member') {
    const memberId = toId(query.member);
    if (!memberId) return { key, rows: [], facts: [], title: 'Claim Report By Personnel', member: null };
    const m = await repo.member(memberId);
    if (!m) throw notFound('That member is not in Personnel.');
    const rows = (await repo.ofMember(memberId)).map(service.shape);
    return {
      key, member: { id: m.id, serviceNumber: m.service_number, name: m.full_name, rank: m.rank_name }, title: 'Claim Report By Personnel', facts: [['Service No', m.service_number], ['Name', m.full_name], ['Rank', m.rank_name || '']],
      rows: rows.map((r) => ({ ...r, paidTo: r.beneficiary || r.name, status: r.standing.label })), totals: { due: sumOf(rows.filter((r) => !['rejected', 'reversed'].includes(r.status)), 'due') }, // what is owed: a claim turned down or reversed is listed, not added
      columns: [{ key: 'number', label: 'Claim No', code: true, w: '11%' }, { key: 'type', label: 'Claim Type', w: '15%' }, { key: 'gross', label: 'Contributed Amount', kind: 'money', w: '12%' }, { key: 'deducted', label: 'Outstanding Loan', kind: 'money', w: '11%' }, { key: 'due', label: 'Amount Due', kind: 'money', w: '12%' }, { key: 'paidTo', label: 'Beneficiary', name: true }, { key: 'date', label: 'Date', kind: 'date', w: '9%' }, { key: 'status', label: 'Status', w: '11%' }],
    };
  }
  const typeId = toId(query.type);
  const type = typeId ? await require('./claims.setup.repo').type(typeId) : null; // eslint-disable-line global-require
  const f = service.readFilter({ ...query, tab: 'all' });
  if (!query.from || !query.to) throw validationError('Choose the start and the end date.', { from: 'Choose the start date.' });
  const claims = await repo.list({ ...f, standing: true, sort: 'oldest' }, 1000000, 0);
  const payees = await repo.payeesOf(claims.filter((c) => c.status === 'paid').map((c) => c.id));
  const rows = [];
  for (const c of claims) {
    const paid = payees.filter((p) => p.claim_id === c.id);
    const base = { claimId: c.id, number: c.number, serviceNumber: c.service_number, rank: c.rank_name || '', type: c.type_name, status: rules.STATUSES[c.status].label, remarks: c.remarks || '' };
    if (paid.length) for (const p of paid) rows.push({ ...base, name: p.name, bank: p.bank_name || '', account: p.account_number || '', amount: p.amount });
    else rows.push({ ...base, name: c.beneficiary || c.full_name, bank: c.bank_name || '', account: c.account_number || '', amount: c.due });
  }
  return {
    key, title: `Schedule of Payment for ${type ? type.name : 'Claim'} Beneficiaries`, facts: [['Claim Type', type ? type.name : 'All'], ['From', dmy(f.from)], ['To', dmy(f.to)], ...(f.status ? [['Status', rules.STATUSES[f.status].label]] : [])], rows, totals: { amount: sumOf(rows, 'amount') },
    columns: [{ key: 'name', label: 'Account Name', name: true }, { key: 'rank', label: 'Designation', w: '13%' }, { key: 'bank', label: 'Bank', w: '16%' }, { key: 'account', label: 'Account Number', code: true, w: '12%' }, { key: 'amount', label: 'Amount', kind: 'money', w: '13%' }, { key: 'remarks', label: 'Remarks', w: '14%' }, { key: 'status', label: 'Status', w: '10%' }],
  };
}
async function report(query) {
  const r = await reportRows(query);
  const p = paging(r.rows.length, query.page);
  return { ...p, rows: r.rows.slice(p.offset, p.offset + p.pageSize), meta: { report: r.key, title: r.title, amount: r.totals ? Object.values(r.totals)[0] : '0.00', member: r.member || null } };
}
async function reportPaper(fund, query, user) {
  const r = await reportRows(query);
  return onPaper({ ...r, scope: SCOPE, template: r.key === 'schedule' ? 'claim-schedule' : null, landscape: r.key === 'member', signed: ['Prepared By', 'Checked By', 'Approved By'], empty: r.key === 'schedule' ? 'No claim in these dates.' : 'This member has made no claim.' }, user);
}
const reportExcel = async (fund, query, user) => inExcel({ ...(await reportRows(query)), scope: SCOPE }, user);

// ---- Navip ----

/** The NAVIP fund's Pay Per-Rank, each set with what a month of it is: { fund, sets: [{ from, month, yearly, amounts: { rankId: { amount, each } } }], ranks }. */
async function navipRates() {
  const type = await navip.navipType();
  if (!type) return { fund: null, sets: [], ranks: [], problem: 'No NAVIP claim type is approved yet.' };
  const basis = await navip.basisOf(type);
  const ranks = await require('./claims.setup.repo').ranks(); // eslint-disable-line global-require
  return {
    fund: type.fund_name, type: type.name, ranks: ranks.map((r) => ({ id: r.id, code: r.code, name: r.name })),
    sets: basis.sets.map((s) => {
      const yearly = basis.yearlyIn(s.from);
      return { from: s.from, month: periods.label(s.from), yearly, amounts: Object.fromEntries([...s.amounts].map(([k, v]) => [k, { amount: money.toDecimal(v), each: money.toDecimal(yearly ? (v * 2n + 12n) / 24n : v) }])) };
    }),
  };
}

const navipColumns = [{ key: 'rankCode', label: 'Rank', w: '8%' }, { key: 'beneficiary', label: 'Account Name', name: true }, { key: 'serviceNumber', label: 'Service Number', paper: 'Service No', code: true, w: '10%' }, { key: 'bank', label: 'Bank', w: '13%' },
  { key: 'accountNumber', label: 'Account Number', code: true, w: '11%' }, { key: 'total', label: 'Amount', kind: 'money', w: '12%' }, { key: 'remark', label: 'Remarks', w: '22%' }];
async function navipReport(fund, query) {
  const r = await navip.whole(fund, query);
  const p = paging(r.rows.length, query.page);
  return { ...p, rows: r.rows.slice(p.offset, p.offset + p.pageSize), meta: { totals: r.totals, unworked: r.unworked, batch: r.batch || null } };
}
const navipFacts = (r) => [...(r.batch ? [['Batch', r.batch]] : [['From', dmy(r.from)], ['To', dmy(r.to)]]), ['Premiums', naira(r.totals.sum)], ['Addition', naira(r.totals.addition)], ...(r.unworked ? [['Not Worked Out', String(r.unworked)]] : [])];
async function navipSchedule(fund, query, user) {
  const r = await navip.whole(fund, query);
  const type = await navip.navipType();
  return onPaper({
    title: 'Schedule of Payment for NAVIP Beneficiaries', scope: { name: type ? type.fund_name : ALL_FUNDS, code: 'NAVIP' }, ref: r.batch ? `Batch ${r.batch}` : null, template: 'claim-schedule', landscape: true,
    facts: navipFacts(r), rows: r.rows.map((x) => ({ ...x, bank: x.bank || '', accountNumber: x.accountNumber || '', total: x.problem ? '' : x.total })), totals: { total: r.totals.total }, columns: navipColumns, empty: 'Nothing to schedule.',
  }, user);
}
async function navipScheduleExcel(fund, query, user) {
  const r = await navip.whole(fund, query);
  const type = await navip.navipType();
  return inExcel({
    title: 'Navip Schedule', scope: { name: type ? type.fund_name : ALL_FUNDS, code: 'NAVIP' }, facts: navipFacts(r), rows: r.rows, totals: { sum: r.totals.sum, addition: r.totals.addition, total: r.totals.total },
    columns: [{ key: 'rankCode', label: 'Rank' }, { key: 'name', label: 'Full Name', name: true }, { key: 'serviceNumber', label: 'Service Number' }, { key: 'beneficiary', label: 'Account Name' }, { key: 'bank', label: 'Bank' }, { key: 'accountNumber', label: 'Account Number' },
      { key: 'sum', label: 'Premiums', kind: 'money' }, { key: 'addition', label: 'Addition', kind: 'money' }, { key: 'total', label: 'Grand Total', kind: 'money' }, { key: 'remark', label: 'Remarks' }, { key: 'problem', label: 'Not Worked Out' }],
  }, user);
}
async function navipOne(fund, rawMember, user) {
  const n = await navip.get(fund, rawMember, user);
  if (!n.record) throw notFound('This member has no Navip record.');
  const w = n.working;
  const rows = w.rows.map((x) => ({ item: `${x.rank}`, detail: `${dmy(x.from)} to ${dmy(x.to)}: ${x.months} months at ${naira(x.each)}${x.none ? ', no amount in force' : ''}`, amount: x.value }));
  const buffer = await renderPdf('claim-calculation', {
    fund: n.type ? n.type.fund : ALL_FUNDS, title: 'NAVIP SCHEDULE', ref: n.member.serviceNumber, generatedBy: user.fullName, subtitle: `Batch ${n.record.batch}  |  Printed ${today()}`, orientation: 'portrait',
    facts: [fact('Name', n.member.name), fact('Service Number', n.member.serviceNumber), fact('Rank', n.member.rank), fact('Employment Date', n.member.joinedOn || '', 'date'), fact('Date Left', n.member.dateLeft || '', 'date'), fact('Beneficiary', n.record.beneficiary), fact('Bank', n.record.bank || ''), fact('Account Number', n.record.accountNumber || '')],
    table: { columns: [{ label: 'Rank', key: 'item', kind: 'name', w: '22%' }, { label: 'Held', key: 'detail' }, { label: 'Premium', key: 'amount', kind: 'money', nowrap: true, w: '18%' }], rows: [...rows, { item: 'Premiums', detail: '', amount: w.sum, strong: true }, { item: `Addition${w.rate ? `, ${rules.percent(w.rate)}%` : ''}`, detail: '', amount: w.addition }], totals: { item: 'Schedule', amount: w.total } },
    note: w.problem || '', signatures: [{ role: 'Prepared By', name: '' }, { role: 'Checked By', name: '' }],
  });
  return { buffer, fileName: `NAVY-LEDGER_navip_${n.member.serviceNumber.replace(/[^A-Za-z0-9]+/g, '-')}.pdf` };
}

module.exports = { PAPERS, onPaper, inExcel, register, registerExcel, types, claimPaper, paymentSchedule, report, reportPaper, reportExcel, navipRates, navipReport, navipSchedule, navipScheduleExcel, navipOne, searchText };
