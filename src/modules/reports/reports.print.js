'use strict';

/* The two statements on paper, in the approved templates, and in Excel: what the screen shows, read again. */
const periods = require('../../shared/period');
const excel = require('../../shared/excel');
const organisation = require('../../shared/organisation');
const { renderPdf, today } = require('../../shared/printouts');
const { validationError } = require('../../shared/errors');
const service = require('./reports.service');
const rules = require('./reports.rules');

const onPaper = (cell) => cell.words || rules.bracketed(cell.amount);
const paperRow = (name, cells) => ({ name, now: onPaper(cells[0]), before: onPaper(cells[1]) });
const sheetRow = (name, cells) => ({ name, now: cells[0].words || cells[0].amount, before: cells[1].words || cells[1].amount });

function started(s) {
  if (s.empty) throw validationError(s.notes[0].text);
  return s;
}

function groupsOf(s) {
  const columns = [
    { label: 'Line', key: 'name', kind: 'name' },
    // the amounts come ready written, a negative in brackets
    { label: s.columns[0].label, key: 'now', kind: 'num', nowrap: true, w: '25%' }, { label: s.columns[1].label, key: 'before', kind: 'num', nowrap: true, w: '25%' },
  ];
  return s.sections.map((g) => ({ heading: g.title, columns, rows: g.lines.map((l) => paperRow(l.name, l.cells)), totals: paperRow(`Total ${g.title}`, g.total), empty: 'Nothing.' }));
}

const asAt = (s) => (s.balances
  ? 'The balance sheet balances: assets equal liabilities, accumulated fund and surplus.'
  : `The balance sheet does not balance. Assets less liabilities, fund and surplus: ${s.columns.map((c, i) => `${c.label} ${onPaper(s.difference[i])}`).join('; ')}.`);

async function printSheet(fund, query, generatedBy) {
  const s = started(await service.balanceSheet(fund, query));
  const buffer = await renderPdf('balance-sheet', {
    fund: s.fund, title: rules.HEADINGS.sheet, generatedBy, subtitle: `Printed ${today()}`,
    facts: [{ label: 'Fund', value: s.fund }, { label: 'As at the End of', value: periods.label(s.upTo) }, { label: 'Against', value: s.columns[1].label }],
    groups: groupsOf(s),
    summary: s.columns.map((c, i) => ({ label: `Liabilities, Fund and Surplus, ${c.label}`, value: onPaper(s.funded.cells[i]) })),
    verdict: asAt(s), wrong: !s.balances,
    notes: s.notes.map((n) => n.text),
    signatures: organisation.signatures('statement'),
  });
  return { buffer, fileName: `NAVY-LEDGER_${s.fundCode}_balance-sheet_${s.upTo}.pdf` };
}

async function printSurplus(fund, query, generatedBy) {
  const s = started(await service.surplusDeficit(fund, query));
  const buffer = await renderPdf('surplus-deficit', {
    fund: s.fund, title: rules.HEADINGS.surplus, generatedBy, subtitle: `Printed ${today()}`,
    facts: [{ label: 'Fund', value: s.fund }, { label: 'Shows', value: s.modeName }, { label: 'Month', value: periods.label(s.upTo) }],
    groups: groupsOf(s),
    summary: s.columns.map((c, i) => ({ label: s.surplus.cells[i].amount === null ? c.label : `${s.surplus.words[i]}, ${c.label}`, value: onPaper(s.surplus.cells[i]) })),
    notes: s.notes.map((n) => n.text),
    signatures: organisation.signatures('statement'),
  });
  return { buffer, fileName: `NAVY-LEDGER_${s.fundCode}_surplus-deficit_${s.mode}_${s.upTo}.pdf` };
}

// amounts go over as text, as the trial balance's do: a spreadsheet's own numbers lose kobo from sixteen digits on
async function workbook(name, s, { about, rows, by }) {
  const group = (text) => ({ name: text, now: '', before: '', part: 'group' });
  const total = (row) => ({ ...row, part: 'total' });
  return excel.buildExportWorkbook(name, {
    title: name, by, about: [['Fund', s.fund], ...about, ['Against', s.columns[1].label]],
    columns: [{ key: 'name', header: 'Line', width: 48 }, { key: 'now', header: `${s.columns[0].label} (NGN)`, width: 26, kind: 'money' }, { key: 'before', header: `${s.columns[1].label} (NGN)`, width: 26, kind: 'money' }],
    rows: [...s.sections.flatMap((g) => [group(g.title), ...g.lines.map((l) => sheetRow(l.name, l.cells)), total(sheetRow(`Total ${g.title}`, g.total))]), ...rows.map(total)],
    notes: s.notes.map((n) => n.text),
  });
}

async function sheetExcel(fund, query, by) {
  const s = started(await service.balanceSheet(fund, query));
  const rows = [sheetRow(s.funded.name, s.funded.cells), ...(s.balances ? [] : [sheetRow('Does not balance, by', s.difference)])];
  const buffer = await workbook('Balance Sheet', s, { by, rows, about: [['As at the end of', periods.label(s.upTo)]] });
  return { buffer, fileName: `NAVY-LEDGER_${s.fundCode}_balance-sheet_${s.upTo}.xlsx` };
}

async function surplusExcel(fund, query, by) {
  const s = started(await service.surplusDeficit(fund, query));
  const buffer = await workbook('Surplus and Deficit', s, { by, rows: [sheetRow(s.surplus.name, s.surplus.cells)], about: [['Shows', s.modeName], ['Month', periods.label(s.upTo)]] });
  return { buffer, fileName: `NAVY-LEDGER_${s.fundCode}_surplus-deficit_${s.mode}_${s.upTo}.xlsx` };
}

module.exports = { printSheet, printSurplus, sheetExcel, surplusExcel };
