'use strict';

/* Account History and the Trial Balance: what the ledger answers, on the screen, on paper and in Excel. */
const money = require('../../shared/money');
const periods = require('../../shared/period');
const excel = require('../../shared/excel');
const { renderPdf, today } = require('../../shared/printouts');
const { notFound, validationError } = require('../../shared/errors');
const { toId, pageNumber, readMonth } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.repo');
const chart = require('../chart/chart.repo');
const periodsRepo = require('../periods/periods.repo');

const EVERYTHING = 1000000; // a whole list, for paper and Excel
const blank = (amount) => (amount === '0.00' ? '' : amount);
const sided = (decimal) => money.sided(money.parse(decimal));

/** The fund's months, the open one first: [{ code, label }]. */
async function months(fund) {
  return (await periodsRepo.months(fund.id)).map((p) => ({ code: p.period, label: periods.label(p.period), open: p.status === 'open' }));
}

// ---- one account's history ----

async function readHistory(fund, query, paged) {
  const all = await months(fund);
  const accountId = query.account ? toId(query.account) : (await documents.fundBank(fund.id)).id;
  const account = accountId ? await documents.accountOption(fund.id, accountId) : null;
  if (!account) throw notFound(`That account is not in ${fund.name}.`);
  const to = readMonth(query.to, fund.period, 'to');
  const from = readMonth(query.from, all[all.length - 1].code, 'from');
  const h = await ledger.history({ fundId: fund.id, accountId, from, to, ...(paged ? { page: pageNumber(query.page) } : { pageSize: EVERYTHING }) });
  return { account, from, to, months: all, ...h };
}

async function history(fund, query) {
  const { rows, page, pageSize, total, totalPages, ...rest } = await readHistory(fund, query, true);
  const behind = await documents.byEntries(rows.map((r) => r.entryId));
  return { rows: rows.map((r) => ({ ...r, documentId: behind.get(r.entryId) || null })), page, pageSize, total, totalPages, meta: rest };
}

/**
 * The months of the trial balance: a December whose year is closed is there twice, as it stands and as it was before the year was closed
 * (202612-before): { period, before }.
 */
const BEFORE = '-before';
async function trialMonths(fund) {
  const closed = new Set((await ledger.yearsClosed([fund.id])).filter((y) => y.number).map((y) => y.period));
  return (await months(fund)).flatMap((m) => (closed.has(m.code) ? [m, { code: `${m.code}${BEFORE}`, label: beforeLabel(m.code), open: false }] : [m]));
}
const beforeLabel = (period) => `${periods.label(period)}, before Closing`;
const atLabel = (t) => (t.before ? beforeLabel(t.upTo) : periods.label(t.upTo));

const range = (from, to) => (from === to ? periods.label(from) : `${periods.label(from)} to ${periods.label(to)}`);

async function printHistory(fund, query, generatedBy) {
  const h = await readHistory(fund, query, false);
  const buffer = await renderPdf('account-history', {
    fund: fund.name, title: 'AUDIT TRAIL: ACCOUNT HISTORY', ref: h.account.code, generatedBy, subtitle: `Printed ${today()}`,
    facts: [
      { label: 'Account', value: h.account.name }, { label: 'Period', value: range(h.from, h.to) }, { label: 'Fund', value: fund.name },
      { label: 'Brought Forward', value: sided(h.opening) }, { label: 'Balance', value: sided(h.closing) },
    ],
    table: {
      columns: [
        { label: 'Date', key: 'date', kind: 'date', w: '11%' }, { label: 'Document No', key: 'number', kind: 'code', w: '12%' }, { label: 'Remark', key: 'narration' },
        { label: 'Debit', key: 'debit', kind: 'money', nowrap: true, w: '16%' }, { label: 'Credit', key: 'credit', kind: 'money', nowrap: true, w: '16%' },
        { label: 'Balance', key: 'balance', kind: 'num', w: '18%', nowrap: true },
      ],
      rows: h.rows.map((r) => ({ ...r, debit: blank(r.debit), credit: blank(r.credit), balance: sided(r.balance) })),
      totals: { narration: 'Total', debit: h.debit, credit: h.credit, balance: sided(h.closing) },
      empty: 'Nothing was posted in these months.',
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_${h.account.code}_history.pdf` };
}

// ---- the trial balance ----

const ONE_ONLY = 'One main account only: the debit and credit totals need not agree.';
// the old report's Indicator
const MODES = { main: 'Main Ledger', all: 'Subsidiary Ledger', one: 'Specific Main Ledger' };

async function readTrial(fund, query, paged) {
  const mode = query.mode ? String(query.mode) : 'main';
  if (!MODES[mode]) throw validationError('Choose what the trial balance shows.', { mode: 'Choose from the list.' });
  const mains = (await chart.mains.all()).map((m) => ({ id: m.id, code: m.code, name: m.name }));
  let main = null;
  if (mode === 'one') {
    // without a choice, the main account the fund's members' accounts hang on, as the demo opens
    const [control] = await chart.members.controls(fund.id);
    main = query.main ? mains.find((m) => m.id === toId(query.main)) : mains.find((m) => control && m.code === control.code);
    if (!main) throw validationError('Choose the main account.', { main: 'Choose the main account.' });
  }
  const before = String(query.upTo || '').endsWith(BEFORE);
  const upTo = readMonth(before ? query.upTo.slice(0, -BEFORE.length) : query.upTo, fund.period, 'upTo');
  const t = await ledger.trialBalance({ fundId: fund.id, upTo, beforeClosing: before, mode, mainId: main ? main.id : null, ...(paged ? { page: pageNumber(query.page) } : { pageSize: EVERYTHING }) });
  return { ...t, upTo, before, mode, main, mains, rows: t.rows.map((r) => ({ ...r, debit: blank(r.debit), credit: blank(r.credit) })) };
}

async function trialBalance(fund, query) {
  const { rows, page, pageSize, total, totalPages, ...rest } = await readTrial(fund, query, true);
  return { rows, page, pageSize, total, totalPages, meta: { ...rest, upTo: `${rest.upTo}${rest.before ? BEFORE : ''}`, months: await trialMonths(fund) } };
}

const indicator = (t) => (t.mode === 'one' ? `${MODES.one} ${t.main.code}` : MODES[t.mode]);

async function printTrial(fund, query, generatedBy) {
  const t = await readTrial(fund, query, false);
  const buffer = await renderPdf('trial-balance', {
    fund: fund.name, title: t.mode === 'main' ? 'MAIN TRIAL BALANCE' : 'TRIAL BALANCE', generatedBy, subtitle: `Printed ${today()}`,
    facts: [{ label: 'Fund', value: fund.name }, { label: 'At the End Of', value: atLabel(t) }, { label: 'Indicator', value: indicator(t) }],
    table: {
      columns: [
        { label: 'Code', key: 'code', kind: 'code', w: '18%' }, { label: 'Description', key: 'name', kind: 'name' },
        { label: 'Debit Balance', key: 'debit', kind: 'money', nowrap: true, w: '18%' }, { label: 'Credit Balance', key: 'credit', kind: 'money', nowrap: true, w: '18%' },
      ],
      rows: t.rows,
      totals: { name: 'Total', debit: t.debit, credit: t.credit },
    },
    note: t.mode === 'one' ? ONE_ONLY : '',
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_trial-balance_${t.upTo}${t.before ? BEFORE : ''}.pdf` };
}

async function trialExcel(fund, query, by) {
  const t = await readTrial(fund, query, false);
  // amounts go over as the text the database gives: a spreadsheet's own numbers lose kobo from sixteen digits on
  const buffer = await excel.buildExportWorkbook('Trial Balance', {
    title: t.mode === 'main' ? 'Main Trial Balance' : 'Trial Balance', by,
    about: [['Fund', fund.name], ['At the end of', atLabel(t)], ['Indicator', indicator(t)]],
    columns: [
      { key: 'code', header: 'Code', width: 16, text: true }, { key: 'name', header: 'Description', width: 40 },
      { key: 'debit', header: 'Debit Balance (NGN)', width: 22, kind: 'money' }, { key: 'credit', header: 'Credit Balance (NGN)', width: 22, kind: 'money' },
    ],
    rows: t.rows, totals: { name: 'Total', debit: t.debit, credit: t.credit },
    notes: t.mode === 'one' ? [ONE_ONLY] : [],
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_trial-balance_${t.upTo}${t.before ? BEFORE : ''}.xlsx` };
}

module.exports = { months, history, printHistory, trialBalance, printTrial, trialExcel };
