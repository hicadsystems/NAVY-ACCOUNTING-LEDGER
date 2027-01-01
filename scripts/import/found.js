'use strict';

/*
 * What the load found, row by row, for the Excel list; and the counts, which are all the screen is ever shown. One of these a run.
 */
const excel = require('../../src/shared/excel');

// in the order of the list: what needs a person first
const RESULT = Object.freeze({
  stops: 'Stops the Load', refused: 'Refused', waits: 'Waits', differs: 'Differs', out: 'Not Brought In', added: 'Added', here: 'There Already',
});
const COLUMNS = [
  { key: 'result', header: 'Result', width: 18, text: true }, { key: 'step', header: 'Step', width: 24, text: true }, { key: 'what', header: 'What', width: 20, text: true },
  { key: 'number', header: 'Old Number or Code', width: 22, text: true }, { key: 'name', header: 'Name', width: 36, text: true }, { key: 'why', header: 'Why', width: 90, text: true },
];

function open() {
  const rows = [];
  const at = (step) => {
    const add = (result) => (what, number, name, why = '') => { rows.push({ result, step, what, number: String(number ?? ''), name: String(name ?? ''), why }); };
    return Object.fromEntries(Object.keys(RESULT).map((r) => [r, add(r)]));
  };
  const count = (result, step = null) => rows.filter((r) => r.result === result && (!step || r.step === step)).length;

  /** The list as a workbook. `title` says whether it was tried or kept; `steps` are the titles; `sheets` are what a step lists besides. */
  async function book({ title, by, steps, about = [], sheets = [] }) {
    const order = Object.keys(RESULT);
    const sorted = [...rows].sort((a, b) => order.indexOf(a.result) - order.indexOf(b.result) || steps.indexOf(a.step) - steps.indexOf(b.step));
    return Buffer.from(await excel.buildExportSheets([{
      sheetName: 'Old Books', title, by, about: [...about, ...order.map((r) => [RESULT[r], String(count(r))])], columns: COLUMNS, rows: sorted.map((r) => ({ ...r, result: RESULT[r.result] })),
    }, ...sheets.map((s) => ({ by, ...s }))]));
  }
  /** Lines of counts for the screen: no name, number or amount is among them. */
  function lines(steps) {
    const head = ['', ...Object.values(RESULT)];
    const body = [...steps, null].map((s) => [s || 'All', ...Object.keys(RESULT).map((r) => String(count(r, s)))]);
    const wide = head.map((h, i) => Math.max(h.length, ...body.map((b) => b[i].length)));
    return [head, ...body].map((r) => r.map((c, i) => (i ? c.padStart(wide[i]) : c.padEnd(wide[i]))).join('  '));
  }
  return { rows, at, count, book, lines };
}

module.exports = { RESULT, open };
