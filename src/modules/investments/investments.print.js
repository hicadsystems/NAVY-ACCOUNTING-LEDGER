'use strict';

/* The Investment Register and the Stock List, on paper and in Excel: what the page shows, by the same filters. */
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const { renderPdf, today } = require('../../shared/printouts');
const { buildExportWorkbook } = require('../../shared/excel');
const { conflict } = require('../../shared/errors');
const rules = require('./investments.rules');
const repo = require('./investments.repo');
const service = require('./investments.service');
const setup = require('./investments.setup');

const MOST = 5000; // on paper, about 200 pages. Excel takes them all
const ALL = 1000000;
const TAB_NAMES = { running: 'Outstanding Investment', due: `Due Within ${rules.DUE_DAYS} Days`, waiting: 'Waiting for Approval', closed: 'Closed', all: 'All' };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const sum = (rows, key) => money.toDecimal(rows.reduce((t, r) => money.add(t, money.parse(r[key] || '0.00')), 0n));
const signature = (role) => ({ role, name: '' });

/** The rows of the page by its filters, fund by fund: { groups: [{ fund, rows }] }. */
async function registerRows(fund, query, most) {
  const { scope, f } = await service.readFilter(fund, query);
  const { n } = await repo.totals(f);
  if (n > most) throw conflict(`This is ${n} investments, too many for paper. Choose dates or a tab, or take the Excel file.`, 'TOO_MANY');
  const rows = await service.rowsOf({ ...f, byFund: true }, most, 0);
  const about = [
    ['Shows', TAB_NAMES[f.tab]], ['Type', f.kind ? rules.KINDS[f.kind] : ''], ['Date', f.from || f.to ? `${f.from ? rules.dmy(f.from) : 'the start'} to ${f.to ? rules.dmy(f.to) : 'now'}` : ''], ['Search', f.q],
  ].filter(([, v]) => v);
  const groups = [];
  for (const r of rows) {
    if (!groups.length || groups[groups.length - 1].fundId !== r.fundId) groups.push({ fundId: r.fundId, fund: r.fund, rows: [] });
    groups[groups.length - 1].rows.push(r);
  }
  return { scope, rows, groups, about, running: rows.filter((r) => r.status === 'running').length };
}

const forPaper = (r) => ({
  type: r.kindName, due: r.due, name: r.kind === 'shares' ? `${r.name}, ${rules.unitsText(r.units)} units` : r.name, receiving: r.receiving, amount: r.amount, standing: r.principal, interest: r.interest || '', days: r.days ? String(r.days) : '',
  voucher: r.voucher, fund: r.fund, date: r.date, rate: r.rate ? `${r.rate}%` : '', status: r.waitingFor ? 'Waiting' : r.standing.label,
});
const forSheet = (r) => ({ ...forPaper(r), due: r.due ? rules.dmy(r.due) : '', date: rules.dmy(r.date), closed: r.closedOn ? rules.dmy(r.closedOn) : '', remark: r.remark });
// the amounts placed are not added up: what was rejected, reversed or taken back is among them. What stands is, and what came
const totalOf = (rows, over) => ({ ...over, standing: sum(rows, 'principal'), interest: sum(rows, 'interest') });
const TITLE = 'Investment Register';
const fileOf = (what, scope, ext) => `NAVY-LEDGER_${scope.code}_${what}_${clock.today()}.${ext}`;

// the fund is the heading of its part, so it has no column of its own on paper: the names get the room
async function register(fund, query, user) {
  const { scope, rows, groups, about, running } = await registerRows(fund, query, MOST);
  const money_ = (label, key, w) => ({ label, key, kind: 'money', nowrap: true, w });
  const columns = [
    { label: 'S/N', kind: 'index', w: '3%' }, { label: 'Investment Type', key: 'type', w: '7%' }, { label: 'Mature Date', key: 'due', kind: 'date', w: '7%' }, { label: 'Issuance Bank', key: 'name', kind: 'name' }, { label: 'Receiving Bank', key: 'receiving', w: '12%' },
    money_('Amount', 'amount', '10%'), money_('Standing', 'standing', '10%'), money_('Interest', 'interest', '8%'), { label: 'Tenure', key: 'days', kind: 'num', w: '5%' }, { label: 'Voucher', key: 'voucher', kind: 'code', w: '8%' },
    { label: 'Date', key: 'date', kind: 'date', w: '7%' }, { label: 'Rate', key: 'rate', w: '5%', nowrap: true }, { label: 'Status', key: 'status', w: '7%' },
  ];
  const buffer = await renderPdf('investment-register', {
    title: TITLE.toUpperCase(), generatedBy: user.fullName, subtitle: `${scope.name}  |  Printed ${today()}`,
    facts: [{ label: 'Fund', value: scope.name }, { label: 'Running', value: plural(running, 'investment') }, { label: 'Running Total', value: sum(rows, 'principal'), kind: 'money' }, ...about.map(([label, value]) => ({ label, value }))],
    groups: (groups.length ? groups : [{ rows: [] }]).map((g) => ({
      heading: scope.all ? g.fund : null, columns, rows: g.rows.map(forPaper), totals: g.rows.length ? totalOf(g.rows, { name: g.fund ? `Total ${g.fund}` : 'Total' }) : null, empty: 'No investment.',
    })),
    summary: scope.all && groups.length > 1 ? [{ label: 'Standing, All Funds', value: money.format(money.parse(sum(rows, 'principal'))) }, { label: 'Interest and Dividends, All Funds', value: money.format(money.parse(sum(rows, 'interest'))) }] : null,
  });
  return { buffer, fileName: fileOf('investment-register', scope, 'pdf') };
}

async function registerExcel(fund, query, user) {
  const { scope, rows, groups, about } = await registerRows(fund, query, ALL);
  const text = (key, header, width) => ({ key, header, width, text: true });
  const naira = (key, header) => ({ key, header: `${header} (NGN)`, width: 20, kind: 'money' });
  const date = (key, header) => ({ key, header, width: 14, kind: 'date' });
  const buffer = await buildExportWorkbook(TITLE, {
    title: TITLE, by: user.fullName, about: [['Fund', scope.name], ...about],
    columns: [
      text('type', 'Investment Type', 18), date('due', 'Mature Date'), text('name', 'Issuance Bank', 34), text('receiving', 'Receiving Bank', 26), naira('amount', 'Amount'), naira('standing', 'Standing'), naira('interest', 'Interest'),
      { key: 'days', header: 'Tenure (Days)', width: 16, kind: 'number' }, text('voucher', 'Voucher', 16), text('fund', 'Fund', 22), date('date', 'Date'), text('rate', 'Rate', 10), text('status', 'Status', 18), date('closed', 'Closed'), text('remark', 'Remarks', 32),
    ],
    rows: scope.all ? groups.flatMap((g) => [{ type: g.fund, part: 'group' }, ...g.rows.map(forSheet), totalOf(g.rows, { type: `Total ${g.fund}`, part: 'total' })]) : rows.map(forSheet),
    totals: rows.length ? totalOf(rows, { type: scope.all ? `Total ${scope.name}` : 'Total' }) : null, notes: rows.length ? [] : ['No investment.'],
  });
  return { buffer, fileName: fileOf('investment-register', scope, 'xlsx') };
}

// ---- the companies ----

async function stockRows(fund, query) {
  const scope = await service.scopeOf(fund, query);
  const rows = (await setup.stocks(scope.fundIds)).map((s) => ({ code: s.code, name: s.name, units: String(s.units), cost: s.cost, status: s.active ? 'Active' : 'Inactive' }));
  return { scope, rows, totals: { name: 'Total', cost: sum(rows, 'cost') } };
}

async function stockList(fund, query, user) {
  const { scope, rows, totals } = await stockRows(fund, query);
  const buffer = await renderPdf('static-table-list', {
    title: 'STOCK LIST', generatedBy: user.fullName, subtitle: `${plural(rows.length, 'company', 'companies')}  |  Printed ${today()}`, orientation: 'portrait',
    facts: [{ label: 'Fund', value: scope.name }, { label: 'Companies', value: String(rows.length) }, { label: 'Cost of What Is Held', value: totals.cost, kind: 'money' }],
    table: {
      columns: [{ label: 'S/N', kind: 'index', w: '7%' }, { label: 'Code', key: 'code', kind: 'code', w: '14%' }, { label: 'Description', key: 'name', kind: 'name' }, { label: 'Units Held', key: 'units', kind: 'num', w: '14%' }, { label: 'Cost', key: 'cost', kind: 'money', nowrap: true, w: '20%' }, { label: 'Status', key: 'status', w: '11%' }],
      rows, totals,
    },
    signatures: [signature('Prepared By'), signature('Checked By')],
  });
  return { buffer, fileName: fileOf('stock-list', scope, 'pdf') };
}

async function stockExcel(fund, query, user) {
  const { scope, rows, totals } = await stockRows(fund, query);
  const buffer = await buildExportWorkbook('Stock List', {
    title: 'Stock List', by: user.fullName, about: [['Fund', scope.name]],
    columns: [{ key: 'code', header: 'Code', width: 14, text: true }, { key: 'name', header: 'Description', width: 40, text: true }, { key: 'units', header: 'Units Held', width: 16, kind: 'number' }, { key: 'cost', header: 'Cost (NGN)', width: 22, kind: 'money' }, { key: 'status', header: 'Status', width: 14, text: true }],
    rows, totals: rows.length ? totals : null, notes: rows.length ? [] : ['No company is in the list yet.'],
  });
  return { buffer, fileName: fileOf('stock-list', scope, 'xlsx') };
}

module.exports = { register, registerExcel, stockList, stockExcel };
