'use strict';

/* Contribution Generated, the Discrepancy Report and Pay Per-Rank on paper. */
const { renderPdf, today } = require('../../shared/printouts');
const { conflict, notFound } = require('../../shared/errors');
const { toId, searchText } = require('../../shared/request');
const service = require('./contributions.service');
const repo = require('./contributions.repo');

const STATUS = { matched: 'Matched', short: 'Short', over: 'Over', missing: 'Missing', 'not-taken': 'Not Taken Yet', twice: 'Collected Twice', counted: 'Counts for the Year', alone: 'On Its Own', arrears: 'Arrears' };
// one printout at most: about 200 pages. A larger one is asked for in parts
const MOST = 8000;

const members = (n) => `${n} ${n === 1 ? 'member' : 'members'}`;

async function whole(read, fund, query) {
  const list = await read(fund, query, MOST);
  if (list.total > MOST) throw conflict(`This list has ${list.total} members, too many for one printout. Choose a status or search first.`, 'TOO_MANY');
  const main = await repo.mainCode(fund.id);
  return { ...list, rows: list.rows.map((r) => ({ ...r, account: `${main}-${r.serviceNumber}` })) };
}

const blank = (v) => (v === null || v === undefined ? '' : v);
const notesOf = (meta) => (meta.year ? [meta.year.twice.text, ...meta.year.notes.map((n) => n.text)].filter(Boolean) : []);
/** The columns a fund of once a year has where the other has what came: what came in the month, and in the whole year. And the arrears of either, where there are any. */
const cameColumns = (meta, w = null) => {
  const col = (label, key) => ({ label, key, kind: 'money', nowrap: true, ...(w ? { w } : {}) });
  return [...(meta.year ? [col(`Came in ${meta.monthLabel.split(' ')[0]}`, 'came'), col(`In ${meta.year.year}`, 'received')] : [col('Amount Received', 'received')]), ...(meta.arrears !== '0.00' ? [col('Arrears', 'arrears')] : [])];
};
const cells = (r) => ({ ...r, expected: blank(r.expected), received: blank(r.received), difference: r.difference === '0.00' ? '' : blank(r.difference), arrears: r.arrears === '0.00' ? '' : r.arrears });

/** Every member of the month, as the screen's filter has it; the old list's columns first: Account, Name, Amount. */
async function printMonth(fund, query, generatedBy) {
  const { rows, meta, total } = await whole(service.monthly, fund, query);
  const buffer = await renderPdf('static-table-list', {
    fund: fund.name, title: 'CONTRIBUTION GENERATED', generatedBy, orientation: 'portrait', subtitle: `${members(total)}  |  Printed ${today()}`,
    facts: [{ label: 'Fund', value: fund.name }, { label: 'Month', value: meta.monthLabel }, { label: 'Status', value: STATUS[query.status] || 'All' }, ...(searchText(query.q) ? [{ label: 'Search', value: searchText(query.q) }] : [])], notes: notesOf(meta),
    table: {
      columns: [
        { label: 'No', kind: 'index', w: '6%' }, { label: 'Account', key: 'account', kind: 'code', nowrap: true }, { label: 'Name', key: 'name', kind: 'name' }, { label: 'Amount', key: 'expected', kind: 'money', nowrap: true },
        { label: 'Service No', key: 'serviceNumber', kind: 'code', nowrap: true }, { label: 'Rank', key: 'rank' }, ...cameColumns(meta), { label: 'Status', key: 'status' },
      ],
      rows: rows.map((r) => ({ ...cells(r), status: STATUS[r.twice && r.status !== 'twice' ? 'twice' : r.status] })),
      empty: meta.year ? 'Nobody was due in this month, and nothing came.' : 'Nothing is expected for this month.',
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_contribution-generated_${meta.month}.pdf` };
}

async function printDiscrepancies(fund, query, generatedBy) {
  const { rows, meta, total } = await whole(service.discrepancies, fund, query);
  const buffer = await renderPdf('discrepancy-list', {
    fund: fund.name, title: 'CONTRIBUTION DISCREPANCY REPORT', generatedBy, orientation: 'landscape', subtitle: meta.monthLabel,
    facts: [{ label: 'Fund', value: fund.name }, { label: 'Month', value: meta.monthLabel }, { label: 'Members Listed', value: String(total) }], notes: notesOf(meta),
    table: {
      columns: [
        { label: 'No', kind: 'index', w: '4%' }, { label: 'Account', key: 'account', kind: 'code', w: '13%' }, { label: 'Name', key: 'name', kind: 'name' },
        { label: 'Amount', key: 'expected', kind: 'money', nowrap: true, w: '10%' }, ...cameColumns(meta, '10%'),
        { label: 'Difference', key: 'difference', kind: 'money', nowrap: true, w: '10%' }, { label: 'Rank', key: 'rankCode', w: '5%' },
        { label: meta.year ? (meta.year.before ? `In ${meta.year.before}` : 'The Collection Before') : 'Last Month', key: 'previous', kind: 'money', nowrap: true, w: '10%' }, { label: 'What Is Different', key: 'note', w: '18%' },
      ],
      rows: rows.map((r) => ({ ...cells(r), previous: blank(r.previous) })),
      empty: 'Nothing is different this month.',
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_discrepancy_${meta.month}.pdf` };
}

/** One set of amounts: approved, or waiting for approval, which the paper then says. */
async function printRates(fund, rawId, user) {
  const { sets } = await service.rates(fund, user);
  const s = sets.find((x) => x.id === toId(rawId));
  if (!s) throw notFound('Those amounts are not in this fund.');
  if (s.state === 'rejected') throw conflict('Rejected amounts are not printed.', 'STATUS_CHANGED');
  const waits = s.state === 'waiting';
  const buffer = await renderPdf('static-table-list', {
    fund: fund.name, title: 'CONTRIBUTION PAYABLE AND ACCRUING', generatedBy: user.fullName, orientation: 'portrait', subtitle: `From ${s.fromLabel}${waits ? '  |  NOT YET APPROVED' : ''}`,
    facts: [{ label: 'Fund', value: fund.name }, { label: 'Takes Effect', value: s.fromLabel }, waits ? { label: 'Status', value: 'Waiting for Approval' } : { label: 'Approved By', value: s.decidedBy ? s.decidedBy.name : 'N/A' }],
    table: {
      columns: [{ label: 'No', kind: 'index', w: '6%' }, { label: 'Rank/Rate', key: 'rank', kind: 'name' }, { label: `${s.how === 'year' ? 'Yearly' : 'Monthly'} Contributor ${s.from.slice(0, 4)}`, key: 'amount', kind: 'money' }, { label: 'Code', key: 'code', kind: 'code' }],
      rows: s.amounts.map((a) => (a.amount === null ? { ...a, rank: `${a.rank}: none due`, amount: '' } : a)),
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_pay-per-rank_${s.from}.pdf` };
}

module.exports = { printMonth, printDiscrepancies, printRates };
