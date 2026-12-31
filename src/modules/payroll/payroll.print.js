'use strict';

/*
 * The Payroll Posting Summary, the lines not posted and the discrepancies of a payroll month, on paper and in Excel. One summary for a class's
 * month, with what came from the navy and what came from IPPIS as its two subtotals. A month of before 30/12/2026 keeps the name it had.
 */
const money = require('../../shared/money');
const { ALL_FUNDS } = require('../../shared/organisation');
const { renderPdf, today } = require('../../shared/printouts');
const { buildExportWorkbook } = require('../../shared/excel');
const { conflict } = require('../../shared/errors');
const { SOURCES, total } = require('../payroll-source/payroll.rules');
const periods = require('../../shared/period');
const months = require('./payroll.months');
const repo = require('./payroll.repo');
const { FROM } = require('./payroll.choices');


// the heading of every Excel file of a month
const aboutOf = (m, fund = null) => [...(fund ? [['Fund', fund]] : []), ...(m.source ? [['Payroll', SOURCES[m.source]]] : []), ['Class', m.class_name], ['Month', periods.label(m.period)], ['Package', m.package_id], ['Status', STATUS[m.status]]];

// one printout at most: about 200 pages. Excel takes them all
const MOST = 8000;
const ALL = 1000000;

const STATUS = { checking: 'Being Checked', waiting: 'Waiting for Approval', posted: 'Posted', reversed: 'Reversed' };
const naira = (v) => { const text = months.plain(v); return /\.\d{2}$/.test(text) ? money.format(money.parse(text)) : `₦${text}`; };
const fileOf = (what, m, type) => `NAVY-LEDGER_payroll-${what}_${m.source ? `${m.source}-` : ''}${m.class_code}_${m.period}.${type}`;
const factsOf = (m) => [
  ...(m.source ? [{ label: 'Payroll', value: SOURCES[m.source] }] : []), { label: 'Class', value: m.class_name }, { label: 'Month', value: periods.label(m.period) },
  { label: 'Published', value: String(m.published_at).slice(0, 10), kind: 'date' }, { label: 'Package', value: m.package_id }, { label: 'Status', value: STATUS[m.status] },
];
/** The total on the IPPIS schedule and how far it is from the IPPIS lines; and that the month went without IPPIS. */
const scheduleOf = (d) => (d.outside ? [{ label: 'Total on the IPPIS Schedule', value: d.outside.total === null ? 'Not entered' : naira(d.outside.total) }, ...(d.outside.gap === null ? [] : [{ label: 'Schedule Less Our IPPIS Lines', value: naira(d.outside.gap) }])] : d.noIppis ? [{ label: 'IPPIS', value: 'No lines when it was taken in' }] : []);
const subtitle = (m) => `${m.source ? `${SOURCES[m.source]}  |  ` : ''}${m.class_name}  |  ${periods.label(m.period)}`;
/** The two parts of a sum of the month, for a heading under it: 'Navy ₦1.00, IPPIS ₦2.00'; nothing when all of it is of one. */
const partsOf = (navy, ippis) => (navy === '0.00' || ippis === '0.00' ? '' : `, Navy ${naira(navy)} and IPPIS ${naira(ippis)}`);

/** What the approver was shown of each fund's contributions: who is collected from a second time in the year above all, and the arrears. */
const collectionNotes = (d) => d.collections.flatMap((c) => [
  c.twice.text && `${c.fund}: ${c.twice.text}`, ...c.notes.map((n) => `${c.fund}: ${n.text}`),
  c.arrears && `${c.fund}: ${naira(c.arrears.amount)} of arrears from ${c.arrears.members} ${c.arrears.members === 1 ? 'member' : 'members'}. It is posted, and is not set against the amount due.`,
].filter(Boolean));

const FUND_COLUMNS = [
  { label: 'Account Code', key: 'code', kind: 'code', w: '17%' }, { label: 'Account Name', key: 'name', kind: 'name' },
  { label: 'Debit Amount', key: 'dr', kind: 'money', nowrap: true, w: '15%' }, { label: 'Credit Amount', key: 'cr', kind: 'money', nowrap: true, w: '15%' },
];

async function summary(rawId, user) {
  const d = await months.get(rawId, user);
  const m = await repo.month(d.id);
  const parts = [...d.postings.map((p) => ({ ...p, postingId: p.id, heading: `${p.fund}, ${p.number}${p.supplement ? `, supplement ${p.supplement}` : ''}${p.reversal ? `, reversed by ${p.reversal.number}` : ''}${partsOf(p.navy, p.ippis)}` })), ...d.posting.map((p) => ({ ...p, heading: `${p.fund}, not posted yet${partsOf(p.navy, p.ippis)}` }))];
  const listed = parts.reduce((n, p) => n + p.members, 0) <= MOST;
  const accounts = await repo.accountsOf(parts.map((p) => p.fundId));
  const funds = [];
  for (const p of parts) {
    const at = accounts.get(p.fundId);
    const into = p.into || { code: at.trustee_code, name: at.trustee_name };
    const rows = listed ? await repo.credits(d.id, p.fundId, { postingId: p.postingId || null }) : [];
    funds.push({
      heading: p.heading, columns: FUND_COLUMNS,
      rows: [
        { code: into.code, name: into.name, dr: p.amount, cr: '' },
        ...(listed ? rows.map((r) => ({ code: `${r.goes_to === 'loan' ? at.loan_main : at.contribution_main}-${r.service_number}`, name: r.full_name, dr: '', cr: r.amount })) : [{ code: at.contribution_main, name: `${p.members} members, each in the Excel file`, dr: '', cr: p.amount }]),
      ],
      totals: { name: 'Total', dr: p.amount, cr: p.amount },
    });
  }
  // those beside the line that counts, and those not for the ledger, are only summed here: nothing is missing in either, and Excel has each
  const summed = [[d.sums.otherSide, 'Held out: the person has the line that counts too'], [d.sums.notOurs, 'Not for the ledger']].filter(([x]) => x.lines);
  const named = d.sums.leftOut.lines - summed.reduce((n, [x]) => n + x.lines, 0);
  const left = named <= MOST ? (await months.lines(d.id, { list: 'all' }, ALL)).rows.filter((l) => !['matched', 'other-side', 'not-ours'].includes(l.state)) : null;
  const leftRows = [
    ...(left ? left.map((l) => ({ svc: l.number, name: l.name || 'N/A', code: l.code, from: l.fromLabel, why: l.why, amount: l.amount })) : [{ svc: '', name: `${named} lines, each in the Excel file`, code: '', why: '', amount: total([d.sums.leftOut.amount, ...summed.map(([x]) => negative(x.amount))]) }]),
    ...summed.map(([x, reason]) => ({ svc: '', name: `${x.lines} ${x.lines === 1 ? 'line' : 'lines'}`, code: '', why: reason, amount: x.amount })),
  ];
  const codes = (await months.codes(d.id, {})).rows.map((c) => ({ ...c, description: c.description || 'N/A', from: c.fromLabel, to: !c.goesTo ? 'Not matched' : !c.fund ? 'Not for the ledger' : c.counts ? c.fund : 'Held out', lines: String(c.lines) }));
  const part = (from) => { const own = codes.filter((c) => c.from === FROM[from]); return own.length ? [...own, { description: `Total from ${from === 'navy' ? 'the Navy' : 'IPPIS'}`, lines: String(d.tables[from].lines), amount: d.tables[from].total, sum: true }] : []; };
  const buffer = await renderPdf('payroll-posting-summary', {
    fund: [...new Set(parts.map((p) => p.fund))].join(', ') || ALL_FUNDS, title: 'PAYROLL POSTING SUMMARY', generatedBy: user.fullName, subtitle: subtitle(m), facts: [...factsOf(m), ...scheduleOf(d)], notes: collectionNotes(d),
    summary: [{ label: 'Lines', value: String(d.lines) }, { label: 'Total in Payroll', value: naira(d.total) }, { label: 'Posted', value: naira(d.sums.posted.amount) }, { label: 'Not Posted', value: naira(total([d.total, negative(d.sums.posted.amount)])) }],
    codes: {
      heading: 'By Pay Code',
      columns: [{ label: 'Pay Code', key: 'code', kind: 'code', w: '14%' }, { label: 'Description in Payroll', key: 'description' }, { label: 'From', key: 'from', w: '9%' }, { label: 'Goes To', key: 'to', w: '24%' }, { label: 'Lines', key: 'lines', kind: 'num', w: '10%' }, { label: 'Amount', key: 'amount', kind: kindOf([...codes, { amount: d.total }]), nowrap: true, w: '18%' }],
      rows: [...part('navy'), ...part('ippis')], totals: { description: 'Total', lines: String(d.lines), amount: d.total },
    },
    funds,
    left: {
      heading: 'Lines Not Posted', empty: 'Every line is posted.',
      columns: [{ label: 'Service Number', key: 'svc', kind: 'code', w: '14%' }, { label: 'Name in Payroll', key: 'name' }, { label: 'Pay Code', key: 'code', kind: 'code', w: '10%' }, { label: 'From', key: 'from', w: '9%' }, { label: 'Why', key: 'why', w: '26%' }, { label: 'Amount', key: 'amount', kind: kindOf([...leftRows, d.sums.leftOut]), nowrap: true, w: '15%' }],
      rows: leftRows, ...(leftRows.length ? { totals: { why: 'Total', amount: d.sums.leftOut.amount } } : {}),
    },
    signatures: [['Taken In By', d.takenBy, d.takenAt], ['Sent By', d.sentBy, d.sentAt], ['Approved By', d.approvedBy, d.approvedAt]].map(([role, by, at]) => ({ role, name: by ? by.name : '', date: at || null })),
  });
  return { buffer, fileName: fileOf('summary', m, 'pdf') };
}

// kind money refuses more than two decimals, which a line of payroll may have
const kindOf = (rows) => (rows.every((r) => /\.\d{2}$/.test(r.amount)) ? 'money' : 'num');
const { negative } = months;

/** Every line of the month and where it stands, for Excel. */
async function summaryExcel(rawId, user) {
  const { rows, month } = await months.lines(rawId, { list: 'all' }, ALL);
  const notes = collectionNotes(await months.get(rawId, user));
  const both = [['the Navy', 'navy'], ['IPPIS', 'ippis']].map(([name, from]) => [name, rows.filter((l) => l.from === from)]).filter(([, own]) => own.length);
  const text = (key, header, width) => ({ key, header, width, text: true });
  const buffer = await buildExportWorkbook('Lines', {
    title: 'Payroll Lines', about: aboutOf(month, 'Every fund'), by: user.fullName,
    columns: [text('number', 'Service Number', 18), text('name', 'Name', 32), text('code', 'Pay Code', 12), text('description', 'Description', 30), { key: 'amount', header: 'Amount (NGN)', width: 18, kind: 'money' }, text('fromLabel', 'From', 10), text('fund', 'Fund', 22), text('stands', 'State', 30)],
    rows: rows.map((l) => ({ ...l, stands: l.state === 'matched' ? (l.posted ? 'Posted' : 'To be posted') : l.why })),
    totals: [...both.map(([name, own]) => ({ number: `Total from ${name}`, amount: total(own.map((l) => l.amount)) })), { number: 'Total', amount: total(rows.map((l) => l.amount)) }], notes,
  });
  return { buffer, fileName: fileOf('lines', month, 'xlsx') };
}

// ---- the lines nobody can post yet ----

const LEFT_COLUMNS = [
  ['number', 'Service Number', 'code', '15%'], ['name', 'Name in Payroll', 'name', null], ['code', 'Pay Code', 'code', '11%'], ['description', 'Description', null, '20%'], ['fromLabel', 'From', null, '7%'], ['why', 'Why', null, '19%'], ['amount', 'Amount', 'money', '13%'],
];

async function unmatchedRows(rawId, most) {
  const { rows, month } = await months.lines(rawId, { list: 'all' }, ALL);
  const left = rows.filter((l) => ['no-member', 'no-code'].includes(l.state)).map((l) => ({ ...l, name: l.name || 'N/A' }));
  if (left.length > most) throw conflict(`This list has ${left.length} lines, too many for one printout. Take the Excel file.`, 'TOO_MANY');
  return { rows: left, month };
}

async function unmatched(rawId, user) {
  const { rows, month } = await unmatchedRows(rawId, MOST);
  const buffer = await renderPdf('static-table-list', {
    fund: ALL_FUNDS, title: 'PAYROLL LINES NOT MATCHED', generatedBy: user.fullName, orientation: 'landscape', subtitle: `${subtitle(month)}  |  ${rows.length} ${rows.length === 1 ? 'line' : 'lines'}  |  Printed ${today()}`, facts: factsOf(month),
    table: {
      columns: [{ label: 'No', kind: 'index', w: '5%' }, ...LEFT_COLUMNS.map(([key, label, kind, w]) => ({ key, label, ...(kind ? { kind: kind === 'money' ? kindOf(rows) : kind } : {}), ...(w ? { w } : {}), ...(kind === 'money' ? { nowrap: true } : {}) }))],
      rows, empty: 'Every line is matched.', ...(rows.length ? { totals: { why: 'Total', amount: total(rows.map((r) => r.amount)) } } : {}),
    },
  });
  return { buffer, fileName: fileOf('unmatched', month, 'pdf') };
}

// the same columns as on paper
const inExcel = (columns) => columns.map(([key, header, kind]) => (kind === 'money' ? { key, header: `${header} (NGN)`, width: 20, kind } : { key, header, width: 14, text: true }));

async function unmatchedExcel(rawId, user) {
  const { rows, month } = await unmatchedRows(rawId, ALL);
  const buffer = await buildExportWorkbook('Not matched', {
    title: 'Payroll Lines Not Matched', about: aboutOf(month), by: user.fullName, columns: inExcel(LEFT_COLUMNS), rows,
    totals: rows.length ? { number: 'Total', amount: total(rows.map((r) => r.amount)) } : null, notes: rows.length ? [] : ['Every line is matched.'],
  });
  return { buffer, fileName: fileOf('unmatched', month, 'xlsx') };
}

// ---- short, over and missing ----

/** The columns; a fund of once a year has what came in the month beside what came in the year, which is what is set against the amount. */
const givenColumns = ({ month, meta }) => [
  ['serviceNumber', 'Service Number', 'code', '13%'], ['name', 'Name', 'name', null], ['rankCode', 'Rank', null, '7%'], ['expected', 'Amount', 'money', '12%'],
  ...(meta.year ? [['came', `Came in ${periods.label(month.period).split(' ')[0]}`, 'money', '11%'], ['received', `In ${meta.year.year}`, 'money', '11%']] : [['received', 'Amount Received', 'money', '12%']]),
  ['difference', 'Difference', 'money', '12%'], ['note', 'What Is Different', null, '24%'],
];
const givenNotes = ({ meta }) => (meta.year ? [meta.year.twice.text, ...meta.year.notes.filter((n) => ['early', 'stray'].includes(n.kind)).map((n) => n.text)].filter(Boolean) : []);

async function givenRows(rawId, query, most) {
  const r = await months.against(rawId, { fund: query.fund }, most);
  if (r.total > most) throw conflict(`This list has ${r.total} members, too many for one printout. Take the Excel file.`, 'TOO_MANY');
  return r;
}

async function discrepancies(rawId, query, user) {
  const r = await givenRows(rawId, query, MOST);
  const buffer = await renderPdf('discrepancy-list', {
    fund: r.fund ? r.fund.name : ALL_FUNDS, title: 'PAYROLL DISCREPANCY REPORT', generatedBy: user.fullName, orientation: 'landscape', subtitle: subtitle(r.month),
    facts: [...factsOf(r.month).slice(0, 3), { label: 'Members Listed', value: String(r.total) }], notes: givenNotes(r),
    table: { columns: [{ label: 'No', kind: 'index', w: '4%' }, ...givenColumns(r).map(([key, label, kind, w]) => ({ key, label, ...(kind ? { kind } : {}), ...(w ? { w } : {}), ...(kind === 'money' ? { nowrap: true } : {}) }))], rows: r.rows.map((x) => ({ ...x, expected: x.expected ?? '', received: x.received ?? '', difference: x.difference ?? '' })), empty: 'Nothing is different this month.' },
  });
  return { buffer, fileName: fileOf('discrepancy', r.month, 'pdf') };
}

async function discrepanciesExcel(rawId, query, user) {
  const r = await givenRows(rawId, query, ALL);
  const buffer = await buildExportWorkbook('Discrepancies', {
    title: 'Payroll Discrepancy Report', about: [...aboutOf(r.month, r.fund ? r.fund.name : 'No fund'), ['Members listed', String(r.total)]], by: user.fullName,
    columns: inExcel(givenColumns(r)), rows: r.rows, notes: [...givenNotes(r), ...(r.rows.length ? [] : ['Nothing is different this month.'])],
  });
  return { buffer, fileName: fileOf('discrepancy', r.month, 'xlsx') };
}

module.exports = { summary, summaryExcel, unmatched, unmatchedExcel, discrepancies, discrepanciesExcel };
