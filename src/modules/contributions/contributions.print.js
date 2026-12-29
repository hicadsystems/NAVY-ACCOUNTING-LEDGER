'use strict';

/* Contribution Generated, the Discrepancy Report and Pay Per-Rank on paper. */
const money = require('../../shared/money');
const { renderPdf, today } = require('../../shared/printouts');
const { conflict, notFound } = require('../../shared/errors');
const { toId, searchText } = require('../../shared/request');
const service = require('./contributions.service');
const repo = require('./contributions.repo');

const STATUS = { matched: 'Matched', short: 'Short', over: 'Over', missing: 'Missing', 'not-taken': 'Not Taken Yet' };
// one printout at most: about 200 pages. A larger one is asked for in parts
const MOST = 8000;

const members = (n) => `${n} ${n === 1 ? 'member' : 'members'}`;
const received = (r) => (r.received === null ? '-' : money.format(money.parse(r.received), { symbol: false }));

async function whole(read, fund, query) {
  const list = await read(fund, query, MOST);
  if (list.total > MOST) throw conflict(`This list has ${list.total} members, too many for one printout. Choose a status or search first.`, 'TOO_MANY');
  const main = await repo.mainCode(fund.id);
  return { ...list, rows: list.rows.map((r) => ({ ...r, account: `${main}-${r.serviceNumber}` })) };
}

/** Every member of the month, as the screen's filter has it; the old list's columns first: Account, Name, Amount. */
async function printMonth(fund, query, generatedBy) {
  const { rows, meta, total } = await whole(service.monthly, fund, query);
  const buffer = await renderPdf('static-table-list', {
    title: 'CONTRIBUTION GENERATED', generatedBy, orientation: 'portrait', subtitle: `${members(total)}  |  Printed ${today()}`,
    facts: [{ label: 'Fund', value: fund.name }, { label: 'Month', value: meta.monthLabel }, { label: 'Status', value: STATUS[query.status] || 'All' }, ...(searchText(query.q) ? [{ label: 'Search', value: searchText(query.q) }] : [])],
    table: {
      columns: [
        { label: 'No', kind: 'index', w: '6%' }, { label: 'Account', key: 'account', kind: 'code' }, { label: 'Name', key: 'name', kind: 'name' }, { label: 'Amount', key: 'expected', kind: 'money', nowrap: true },
        { label: 'Service No', key: 'serviceNumber', kind: 'code' }, { label: 'Rank', key: 'rank' }, { label: 'Amount Received', key: 'received', kind: 'num', nowrap: true }, { label: 'Status', key: 'status' },
      ],
      rows: rows.map((r) => ({ ...r, received: received(r), status: STATUS[r.status] })),
      empty: 'Nothing is expected for this month.',
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_contribution-generated_${meta.month}.pdf` };
}

async function printDiscrepancies(fund, query, generatedBy) {
  const { rows, meta, total } = await whole(service.discrepancies, fund, query);
  const buffer = await renderPdf('discrepancy-list', {
    title: 'CONTRIBUTION DISCREPANCY REPORT', generatedBy, orientation: 'landscape', subtitle: `${fund.name}  |  ${meta.monthLabel}`,
    facts: [{ label: 'Fund', value: fund.name }, { label: 'Month', value: meta.monthLabel }, { label: 'Members Listed', value: String(total) }],
    table: {
      columns: [
        { label: 'No', kind: 'index', w: '4%' }, { label: 'Account', key: 'account', kind: 'code', w: '13%' }, { label: 'Name', key: 'name', kind: 'name' },
        { label: 'Amount', key: 'expected', kind: 'money', nowrap: true, w: '10%' }, { label: 'Amount Received', key: 'received', kind: 'money', nowrap: true, w: '10%' },
        { label: 'Difference', key: 'difference', kind: 'money', nowrap: true, w: '10%' }, { label: 'Rank', key: 'rankCode', w: '5%' },
        { label: 'Last Month', key: 'previous', kind: 'money', nowrap: true, w: '10%' }, { label: 'What Is Different', key: 'note', w: '18%' },
      ],
      rows: rows.map((r) => ({ ...r, previous: r.previous === null ? '' : r.previous, difference: r.difference === '0.00' ? '' : r.difference })),
      empty: 'Nothing is different this month.',
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_discrepancy_${meta.month}.pdf` };
}

/** One approved set of amounts. */
async function printRates(fund, rawId, user) {
  const { sets } = await service.rates(fund, user);
  const s = sets.find((x) => x.id === toId(rawId));
  if (!s) throw notFound('Those amounts are not in this fund.');
  if (!s.decidedBy || ['waiting', 'rejected'].includes(s.state)) throw conflict('Only approved amounts are printed.', 'STATUS_CHANGED');
  const buffer = await renderPdf('static-table-list', {
    title: 'CONTRIBUTION PAYABLE AND ACCRUING', generatedBy: user.fullName, orientation: 'portrait', subtitle: `${fund.name}  |  from ${s.fromLabel}`,
    facts: [{ label: 'Fund', value: fund.name }, { label: 'Takes Effect', value: s.fromLabel }, { label: 'Approved By', value: s.decidedBy.name }],
    table: {
      columns: [{ label: 'No', kind: 'index', w: '6%' }, { label: 'Rank/Rate', key: 'rank', kind: 'name' }, { label: `Monthly Contributor ${s.from.slice(0, 4)}`, key: 'amount', kind: 'money' }, { label: 'Code', key: 'code', kind: 'code' }],
      rows: s.amounts,
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_pay-per-rank_${s.from}.pdf` };
}

module.exports = { printMonth, printDiscrepancies, printRates };
