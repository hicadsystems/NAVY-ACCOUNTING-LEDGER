'use strict';

/*
 * Excel and CSV: the one place a workbook is written or read. Every workbook of the app has one design
 * (CONVENTIONS.md, Excel).
 *
 *   buildTemplateWorkbook(sheetName, columns, notes, options)   an upload template: the sheet to fill, Guidance, Lists
 *   buildExportWorkbook(sheetName, options)                     what a page shows, with its heading and totals
 *   buildExportSheets([{ sheetName, ...options }])              several of those in one workbook
 *   readUpload(buffer, columns)                                 { headerErrors, rows: [{ rowNumber, data }] }
 *   buildListWorkbook(sheetName, columns, rows)                 a bare table, its header on row 1, as an upload is read
 *   buildCsv(columns, rows)                                     the same as CSV text
 *
 * A column is { key, header, width, required, aliases, kind, text }. `kind` is money (right-aligned), number
 * (right-aligned) or date; `text` keeps Excel from changing what is typed (leading zeros, long numbers), and money and
 * date columns have it always: an amount keeps its kobo and 05/03/2027 stays the fifth of March.
 *
 * Amounts: hand them over as the strings the database gives ("1234.50"), in a column of kind money, never as
 * numbers. An export writes each as an Excel number, 1,234.50, so that a column can be added up there; one too long for Excel
 * to hold to the kobo stays text (amountCell). An uploaded cell is returned as a string; read an amount from it with money.parse, which refuses anything
 * with more than two decimals instead of rounding it.
 */
const { PassThrough } = require('stream');
const ExcelJS = require('exceljs');
const clock = require('./clock');
const { NAVY, DIRECTORATE } = require('./organisation');

const APP_NAME = 'NAVY ACCOUNTING LEDGER';

// The workbooks' header: the printouts' navy, with white text (public/css/input.css).
const BAND = 'FF153D77';
const BAND_EDGE = 'FF0E2A54';
const ON_BAND = 'FFFFFFFF';
const PALE = 'FFE8EEF7'; // totals and the headings of groups
const EXAMPLE = 'FFFFF4D6'; // what is only an example
const FONT = 'Calibri';
const WIDEST = 60;
const LIST_ROWS = 5000; // rows of a template that offer a list to choose from

// The heading of a template, as NAVY-PAYROLL's templates have it: the navy's band, a grey band that says what the sheet is, a thin
// gap, then the columns, white on blue and centred.
const GREY_BAND = 'FFD9D9D9';
const COLUMN_BAND = 'FF2E5C8A';
const HEADING_FONT = 'Arial';
const HEADER_ROW = 4;

const solid = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const isText = (c) => c.text || c.kind === 'money' || c.kind === 'date';
const isRight = (c) => c.kind === 'money' || c.kind === 'number';

function styleHeaderRow(row, columns = []) {
  row.height = 24;
  row.eachCell((cell, at) => {
    cell.font = { bold: true, color: { argb: ON_BAND }, size: 10, name: FONT };
    cell.fill = solid(BAND);
    cell.alignment = { vertical: 'middle', ...(columns[at - 1] && isRight(columns[at - 1]) ? { horizontal: 'right', indent: 1 } : { horizontal: 'left' }), wrapText: false };
    cell.border = { bottom: { style: 'thin', color: { argb: BAND_EDGE } } };
  });
}

function newWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.creator = APP_NAME;
  wb.created = new Date();
  return wb;
}

/** Wide enough for its heading and for what is in it. */
function widthOf(column, rows = []) {
  let most = Math.max(column.width || 0, String(column.header).length + 5);
  for (const row of rows) {
    const { length } = String(row[column.key] ?? '');
    const n = length + 2 + (column.kind === 'money' ? Math.ceil(length / 3) : 0); // room for the commas, or Excel shows ####
    if (n > most) most = n;
  }
  return Math.min(most, Math.max(WIDEST, column.width || 0));
}

const styleOf = (c) => ({
  ...(isText(c) ? { numFmt: '@' } : {}),
  alignment: isRight(c) ? { horizontal: 'right', vertical: 'top', indent: 1 } : { vertical: 'top' },
});

const AMOUNT = '#,##0.00';

/** What an export's money cell holds: an Excel number when it is exact to the kobo (15 digits), else the text as given. */
function amountCell(value) {
  const text = String(value ?? '').replace(/(\.\d\d)0+$/, '$1'); // payroll's have four decimals
  return /^-?\d+(\.\d{1,2})?$/.test(text) && text.replace(/\D/g, '').length <= 15 ? Number(text) : text;
}

const paper = (headerRow) => ({ paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${headerRow}:${headerRow}` });
function onPaper(sheet, headerRow) { sheet.pageSetup = paper(headerRow); }

/** A sheet that is a table from its first row down. */
function addSheet(wb, name, columns, rows = []) {
  const sheet = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = columns.map((c) => ({ header: c.header, key: c.key, width: widthOf(c, rows), style: styleOf(c) }));
  styleHeaderRow(sheet.getRow(1), columns);
  onPaper(sheet, 1);
  return sheet;
}

const edges = (argb, sides) => Object.fromEntries(sides.map((side) => [side, { style: 'thin', color: { argb } }]));

/** Rows 1 to 3 of a template's sheet: the two bands over `across` columns, and the gap. */
function addBands(sheet, across, text) {
  [[`${NAVY}, ${DIRECTORATE}`, BAND, ON_BAND, 13], [text, GREY_BAND, 'FF000000', 11]].forEach(([value, fill, ink, size], i) => {
    const row = sheet.getRow(i + 1);
    const cell = row.getCell(1);
    if (across > 1) sheet.mergeCells(i + 1, 1, i + 1, across);
    cell.value = value;
    cell.numFmt = '@';
    cell.font = { name: HEADING_FONT, size, bold: true, color: { argb: ink } };
    cell.fill = solid(fill);
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = edges('FF000000', ['bottom']);
    // Excel does not grow the height of joined cells by itself: a narrow sheet gets the room for a second line
    const width = Array.from({ length: across }, (_, at) => sheet.getColumn(at + 1).width || 9).reduce((a, b) => a + b, 0);
    row.height = (i ? 18 : 22) * Math.ceil((String(value).length * size * 1.25) / (width * 11));
  });
  sheet.getRow(3).height = 5;
}

/** The sheet to fill: the bands, its columns on row 4, and nothing under them. */
function addFormSheet(wb, name, columns, text) {
  const sheet = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: HEADER_ROW }] });
  sheet.columns = columns.map((c) => ({ key: c.key, width: widthOf(c), style: styleOf(c) }));
  addBands(sheet, columns.length, text);
  const row = sheet.getRow(HEADER_ROW);
  row.height = 22;
  columns.forEach((c, i) => {
    const cell = row.getCell(i + 1);
    cell.value = c.header;
    cell.numFmt = '@';
    cell.font = { name: HEADING_FONT, size: 10, bold: true, color: { argb: ON_BAND } };
    cell.fill = solid(COLUMN_BAND);
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = { ...edges('FF000000', ['top', 'bottom']), ...edges(ON_BAND, ['left', 'right']) };
  });
  onPaper(sheet, HEADER_ROW);
  return sheet;
}

const pick = (columns, row) => Object.fromEntries(columns.map((c) => [c.key, row[c.key] ?? '']));

async function buildListWorkbook(sheetName, columns, rows) {
  const wb = newWorkbook();
  const sheet = addSheet(wb, sheetName, columns, rows);
  rows.forEach((row) => sheet.addRow(pick(columns, row)));
  return wb.xlsx.writeBuffer();
}

/**
 * What a page shows, as a workbook:
 *
 *   title, about: [[label, value]]      the heading: the fund first, then the period and every filter in force
 *   by                                  the full name of who asked; the time is added
 *   columns, rows                       a row with `part: 'group'` is a heading among the rows, `part: 'total'` a sum
 *   totals                              the page's own totals, as one more row, or a list of them: nothing is added up here
 *   notes: [text]                       sentences under the table
 */
async function buildExportWorkbook(sheetName, options) {
  const wb = newWorkbook();
  addExport(wb, sheetName, options);
  // packed lightly: a fifth faster for a payroll month of 200,000 lines, and the file is a little larger
  return wb.xlsx.writeBuffer({ zip: { compression: 'DEFLATE', compressionOptions: { level: 3 } } });
}
/**
 * Several of them in one workbook: [{ sheetName, title, about, by, columns, rows, totals, notes }]. Each row is written and let go, so that
 * a hundred thousand of them take a hundred megabytes and not two thousand.
 */
async function buildExportSheets(list) {
  const stream = new PassThrough();
  const parts = [];
  const read = (async () => { for await (const part of stream) parts.push(part); })();
  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream, useStyles: true, useSharedStrings: false, zip: { zlib: { level: 3 } } });
  wb.creator = APP_NAME;
  for (const { sheetName, ...options } of list) {
    addExport(wb, sheetName, options).commit();
    await new Promise(setImmediate); // what was written goes out before the next sheet
  }
  await wb.commit();
  await read;
  return Buffer.concat(parts);
}
/** One sheet of it, written from the first row to the last: one that is streamed cannot go back to a row. */
function addExport(wb, sheetName, { title, about = [], by, columns, rows, totals = null, notes = [] }) {
  if (!title || !by) throw new Error('An export says what it is and who asked for it: give title and by.');
  const told = about.filter(([, value]) => value);
  const first = told.length + 5; // the directorate, the title, what it is about, who made it and a gap come before the header
  const sheet = wb.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: first }], pageSetup: paper(first) });
  const all = [...rows, ...(totals ? [totals].flat().map((t) => ({ ...t, part: 'total' })) : [])];
  sheet.columns = columns.map((c) => ({ key: c.key, width: widthOf(c, all), style: { ...styleOf(c), ...(c.kind === 'money' ? { numFmt: AMOUNT } : {}) } }));

  const line = (text, font, height = null) => {
    const row = sheet.addRow([text]);
    if (height) row.height = height;
    row.getCell(1).font = { name: FONT, ...font };
    row.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell(1).numFmt = '@';
    row.commit();
  };
  line(`${NAVY}, ${DIRECTORATE}`, { size: 10, color: { argb: BAND } });
  line(title, { size: 14, bold: true, color: { argb: BAND } }, 22);
  told.forEach(([label, value]) => line(`${label}: ${value}`, { size: 11 }));
  line(`Made by ${by} on ${clock.now()}`, { size: 10, italic: true });
  sheet.addRow([]).commit();

  const header = sheet.addRow(columns.map((c) => c.header));
  styleHeaderRow(header, columns);
  header.commit();

  all.forEach((data) => {
    const row = sheet.addRow(pick(columns, data));
    columns.forEach((c, i) => { if (c.kind === 'money') row.getCell(i + 1).value = amountCell(data[c.key]); });
    if (data.part) {
      columns.forEach((c, i) => {
        const cell = row.getCell(i + 1);
        cell.font = { name: FONT, bold: true };
        if (data.part === 'total') cell.border = { top: { style: 'thin', color: { argb: BAND_EDGE } } };
        cell.fill = solid(PALE);
      });
    }
    row.commit();
  });
  // a list can be filtered in Excel; a statement, with headings among its rows, cannot
  if (rows.length && !rows.some((r) => r.part)) sheet.autoFilter = { from: { row: first, column: 1 }, to: { row: first + rows.length, column: columns.length } };
  if (notes.length) {
    sheet.addRow([]).commit();
    notes.forEach((text) => line(text, { size: 10, italic: true }));
  }
  return sheet;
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

/**
 * The upload template: the sheet to fill, with the navy's heading over it and its columns on row 4; Guidance, which says what each column takes and
 * shows an example; and Lists, the values to choose from.
 *
 * Besides what every column has, a template's column says:
 *   accepts    what is accepted, in a sentence
 *   example    a value for the example row
 *   must       what "Required" says when it is neither Yes nor No ("Debit or Credit")
 *   list       { title, values: [value or [value, meaning]], only }  a list to choose from in every row. `only: false` offers it
 *              and still takes anything else
 * notes      [[label, sentence]] for what belongs to no column
 * options    { title, about: [[label, value]], examples: [row] when one example is not enough, lists: [{ title, values }] to look up only }
 */
async function buildTemplateWorkbook(sheetName, columns, notes = [], { title = sheetName, about = [], examples = null, lists = [] } = {}) {
  const wb = newWorkbook();
  const what = [title, ...about.map(([, value]) => value).filter(Boolean)].join(', ').toUpperCase();
  const sheet = addFormSheet(wb, sheetName, columns.map((c) => (c.required ? { ...c, header: `${c.header} *` } : c)), what);
  const guide = wb.addWorksheet('Guidance');
  const chosen = columns.filter((c) => c.list);
  const shown = [...chosen.map((c) => c.list), ...lists].filter((l, i, every) => every.indexOf(l) === i);
  const places = shown.length ? addLists(wb, shown) : new Map();

  chosen.forEach((c) => {
    const letter = sheet.getColumn(c.key).letter;
    sheet.dataValidations.add(`${letter}${HEADER_ROW + 1}:${letter}${HEADER_ROW + LIST_ROWS}`, {
      type: 'list', allowBlank: true, formulae: [places.get(c.list)], showErrorMessage: c.list.only !== false,
      errorStyle: 'stop', errorTitle: c.header.slice(0, 32), error: 'Choose a value from the list. All of them are on the sheet Lists.',
    });
  });
  addGuidance(guide, { title, about, columns, notes, examples, lists: shown });
  return wb.xlsx.writeBuffer();
}

/** One column for each list, and one for what its values mean. Answers list -> the range a cell chooses from. */
function addLists(wb, lists) {
  const columns = [];
  lists.forEach((l, i) => {
    columns.push({ key: `v${i}`, header: l.title, text: true, values: l.values.map((v) => (Array.isArray(v) ? v[0] : v)) });
    if (l.values.some(Array.isArray)) columns.push({ key: `m${i}`, header: `${l.title}: Name`, text: true, values: l.values.map((v) => (Array.isArray(v) ? v[1] : '')) });
  });
  const longest = Math.max(...columns.map((c) => c.values.length));
  const rows = Array.from({ length: longest }, (_, r) => Object.fromEntries(columns.map((c) => [c.key, c.values[r] ?? ''])));
  const sheet = addSheet(wb, 'Lists', columns, rows);
  rows.forEach((row) => sheet.addRow(row));
  return new Map(lists.map((l, i) => {
    const { letter } = sheet.getColumn(`v${i}`);
    return [l, `Lists!$${letter}$2:$${letter}$${Math.max(l.values.length, 1) + 1}`];
  }));
}

function addGuidance(sheet, { title, about, columns, notes, examples, lists }) {
  const table = examples || (columns.some((c) => c.example !== undefined) ? [Object.fromEntries(columns.map((c) => [c.key, c.example ?? '']))] : []);
  // the explanation needs four columns; the example as many as the template has
  const least = [30, 18, 70, 24];
  const guideWidth = (i) => Math.max(least[i] || 0, columns[i] ? Math.min(widthOf(columns[i], table), i === 1 ? 24 : 30) : 0);
  sheet.columns = Array.from({ length: Math.max(least.length, columns.length) }, (_, i) => ({ width: guideWidth(i), style: { numFmt: '@' } }));
  const line = (text, font) => {
    const row = sheet.addRow([text]);
    row.getCell(1).font = { name: FONT, ...font };
    return row;
  };
  const wrapped = (values) => {
    const row = sheet.addRow(values);
    row.eachCell((cell) => { cell.alignment = { wrapText: true, vertical: 'top' }; });
    row.getCell(1).font = { name: FONT, bold: true };
    return row;
  };
  // Excel does not grow the height of joined cells by itself
  const lines = (text, width) => 15 * Math.max(1, Math.ceil(String(text).length / width));

  addBands(sheet, least.length, `HOW TO FILL: ${title.toUpperCase()}`);
  about.filter(([, value]) => value).forEach(([label, value]) => line(`${label}: ${value}`, { size: 11 }));
  line('Fill the first sheet from row 5, one row for each record, and leave rows 1 to 4 as they are. A column marked * must be there. Only the first sheet is read.', { size: 11 });
  sheet.addRow([]);
  styleHeaderRow(sheet.addRow(['Column', 'Required', 'What Is Accepted', 'Example']));
  columns.forEach((c) => {
    let accepts = c.accepts || '';
    if (c.list) accepts += c.list.only === false ? ` The list offers what is on the sheet Lists, under ${c.list.title}.` : ` Choose from the list: all of it is on the sheet Lists, under ${c.list.title}.`;
    accepts = accepts.trim();
    const example = c.example ?? (table.map((r) => r[c.key]).find((v) => v) || '');
    wrapped([c.header, c.must || (c.required ? 'Yes' : 'No'), accepts, example]).height = lines(accepts, 66);
  });
  if (table.length) {
    sheet.addRow([]);
    line('EXAMPLE ONLY. Made-up values: nothing on this sheet is read.', { bold: true, size: 11 });
    styleHeaderRow(sheet.addRow(columns.map((c) => (c.required ? `${c.header} *` : c.header))), columns);
    table.forEach((data) => {
      const row = sheet.addRow(columns.map((c) => data[c.key] ?? ''));
      columns.forEach((c, i) => {
        const cell = row.getCell(i + 1);
        cell.font = { name: FONT, italic: true };
        cell.fill = solid(EXAMPLE);
        cell.alignment = isRight(c) ? { horizontal: 'right', vertical: 'top', indent: 1 } : { horizontal: 'left', vertical: 'top' };
      });
    });
  }
  if (notes.length) {
    sheet.addRow([]);
    styleHeaderRow(sheet.addRow(['Also', 'What to Know', '', '']));
    notes.forEach(([label, text]) => {
      const row = wrapped([label, text]);
      sheet.mergeCells(row.number, 2, row.number, 4);
      row.height = lines(text, 105);
    });
  }
  const only = lists.filter((l) => !columns.some((c) => c.list === l));
  if (only.length) {
    sheet.addRow([]);
    line(`Also on the sheet Lists, to look up: ${only.map((l) => l.title).join(', ')}.`, { size: 11 });
  }
  sheet.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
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

// "User Name *" and "Date (YYYY-MM-DD)" match "user name" and "date"
const headerKey = (label) => String(label || '')
  .toLowerCase()
  .replace(/\*/g, '')
  .replace(/\(.*?\)/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const LOOKED_AT = 20; // rows in which the header is looked for: row 4 of a template, row 1 of a plain table

/** Reads the first sheet of an uploaded .xlsx against `columns`, from under its header; blank rows are skipped. */
async function readUpload(buffer, columns) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheet = wb.worksheets[0];
  if (!sheet) return { headerErrors: ['The workbook has no worksheet.'], rows: [] };

  const names = new Map();
  columns.forEach((c) => [c.header, ...(c.aliases || [])].forEach((label) => names.set(headerKey(label), c.key)));
  const headings = (number) => {
    const at = new Map(); // column number -> key
    sheet.getRow(number).eachCell({ includeEmpty: false }, (cell, column) => {
      if (cell.isMerged && cell.master !== cell) return; // a band over the table is one cell, not one for each column
      const key = names.get(headerKey(cellText(cell.value)));
      if (key && ![...at.values()].includes(key)) at.set(column, key);
    });
    return at;
  };
  const missingIn = (at) => columns.filter((c) => c.required && ![...at.values()].includes(c.key)).map((c) => c.header);

  // the first row with every required column; when there is none, the row that comes nearest says what is missing
  let header = 0;
  let at = new Map();
  for (let r = 1; r <= Math.min(sheet.rowCount, LOOKED_AT); r += 1) {
    const there = headings(r);
    if (there.size > at.size) { header = r; at = there; }
    if (there.size && !missingIn(there).length) { header = r; at = there; break; }
  }
  if (!at.size) return { headerErrors: ['The first sheet has none of the template’s columns. Keep the template\'s header row.'], rows: [] };
  const missing = missingIn(at);
  if (missing.length) return { headerErrors: [`Missing column(s) on row ${header}: ${missing.join(', ')}. Keep the template's header row.`], rows: [] };

  const rows = [];
  for (let r = header + 1; r <= sheet.rowCount; r += 1) {
    const row = sheet.getRow(r);
    const data = {};
    for (const [number, key] of at.entries()) data[key] = cellText(row.getCell(number).value);
    if (Object.values(data).some((v) => v !== '')) rows.push({ rowNumber: r, data });
  }
  return { headerErrors: [], rows };
}

module.exports = {
  buildListWorkbook,
  buildExportWorkbook,
  buildExportSheets,
  buildCsv,
  buildTemplateWorkbook,
  readUpload,
};
