'use strict';

/*
 * Excel and CSV: the one place a workbook is written or read.
 *
 *   buildListWorkbook(sheetName, columns, rows)        a list as an .xlsx buffer
 *   buildCsv(columns, rows)                            the same as CSV text
 *   buildTemplateWorkbook(sheetName, columns, notes)   an upload template with a guidance sheet
 *   readUpload(buffer, columns)                        { headerErrors, rows: [{ rowNumber, data }] }
 *
 * `columns` is [{ key, header, width, required, aliases, text }]. `text` keeps Excel from changing what is
 * typed (leading zeros, long numbers).
 *
 * Amounts: hand a list's amounts over as the strings the database gives ("1234.50"), in a column with
 * `text`, never as numbers. An uploaded cell is returned as a string; read an amount from it with
 * money.parse, which refuses anything with more than two decimals instead of rounding it.
 */
const ExcelJS = require('exceljs');

const APP_NAME = 'NAVY ACCOUNTING LEDGER';

// The workbooks' header: the printouts' teal and the app's ivory (public/css/input.css).
const BAND = 'FF00756E';
const BAND_EDGE = 'FF00635D';
const ON_BAND = 'FFFAF9F0';

function styleHeaderRow(row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: ON_BAND }, size: 10, name: 'Calibri' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BAND } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: false };
    cell.border = { bottom: { style: 'thin', color: { argb: BAND_EDGE } } };
  });
}

function newWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.creator = APP_NAME;
  wb.created = new Date();
  return wb;
}

function addSheet(wb, name, columns) {
  const sheet = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width || 18 }));
  styleHeaderRow(sheet.getRow(1));
  columns.filter((c) => c.text).forEach((c) => { sheet.getColumn(c.key).numFmt = '@'; });
  return sheet;
}

const pick = (columns, row) => Object.fromEntries(columns.map((c) => [c.key, row[c.key] ?? '']));

async function buildListWorkbook(sheetName, columns, rows) {
  const wb = newWorkbook();
  const sheet = addSheet(wb, sheetName, columns);
  rows.forEach((row) => sheet.addRow(pick(columns, row)));
  return wb.xlsx.writeBuffer();
}

/*
 * A cell that opens with = + - @ (or a tab or return) would run as a formula when the CSV is opened in a
 * spreadsheet, so it is written with a leading apostrophe. A plain negative number is left as it is.
 */
function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function buildCsv(columns, rows) {
  const lines = [columns.map((c) => csvCell(c.header)).join(',')];
  rows.forEach((row) => lines.push(columns.map((c) => csvCell(row[c.key])).join(',')));
  return `${lines.join('\r\n')}\r\n`;
}

/** The upload template: the header row to fill, and a second sheet of [label, guidance] notes. */
async function buildTemplateWorkbook(sheetName, columns, notes = []) {
  const wb = newWorkbook();
  addSheet(wb, sheetName, columns.map((c) => (c.required ? { ...c, header: `${c.header} *` } : c)));
  const guide = addSheet(wb, 'Guidance', [
    { header: 'Field', key: 'field', width: 34 },
    { header: 'Details', key: 'details', width: 85 },
  ]);
  notes.forEach(([field, details]) => {
    const row = guide.addRow({ field, details });
    row.getCell(1).font = { bold: true, size: 10 };
    row.getCell(2).alignment = { wrapText: true, vertical: 'top' };
  });
  return wb.xlsx.writeBuffer();
}

function cellText(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) return value.richText.map((part) => part.text || '').join('').trim();
    if (value.text !== undefined) return String(value.text).trim();
    if (value.result !== undefined) return cellText(value.result);
    return '';
  }
  return String(value).trim();
}

// "Service Number *" and "Date (YYYY-MM-DD)" match "service number" and "date"
const headerKey = (label) => String(label || '')
  .toLowerCase()
  .replace(/\*/g, '')
  .replace(/\(.*?\)/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

/** Reads the first sheet of an uploaded .xlsx against `columns`; blank rows are skipped. */
async function readUpload(buffer, columns) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheet = wb.worksheets[0];
  if (!sheet) return { headerErrors: ['The workbook has no worksheet.'], rows: [] };

  const names = new Map();
  columns.forEach((c) => [c.header, ...(c.aliases || [])].forEach((label) => names.set(headerKey(label), c.key)));
  const at = new Map(); // column number -> key
  sheet.getRow(1).eachCell({ includeEmpty: false }, (cell, number) => {
    const key = names.get(headerKey(cellText(cell.value)));
    if (key && ![...at.values()].includes(key)) at.set(number, key);
  });

  const found = new Set(at.values());
  const missing = columns.filter((c) => c.required && !found.has(c.key)).map((c) => c.header);
  if (missing.length) {
    return { headerErrors: [`Missing column(s) on row 1: ${missing.join(', ')}. Keep the template's header row.`], rows: [] };
  }

  const rows = [];
  for (let r = 2; r <= sheet.rowCount; r += 1) {
    const row = sheet.getRow(r);
    const data = {};
    for (const [number, key] of at.entries()) data[key] = cellText(row.getCell(number).value);
    if (Object.values(data).some((v) => v !== '')) rows.push({ rowNumber: r, data });
  }
  return { headerErrors: [], rows };
}

module.exports = {
  buildListWorkbook,
  buildCsv,
  buildTemplateWorkbook,
  readUpload,
};
