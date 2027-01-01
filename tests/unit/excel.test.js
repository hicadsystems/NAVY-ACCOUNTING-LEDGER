'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const excel = require('../../src/shared/excel');
const { parseTypedDate } = require('../../src/shared/dates');

const columns = [
  { key: 'number', header: 'Service Number', required: true, text: true },
  { key: 'amount', header: 'Amount', text: true },
];

test('a CSV keeps a formula from running and leaves a negative amount alone', () => {
  const csv = excel.buildCsv(columns, [
    { number: '=1+1', amount: '-12.50' },
    { number: 'A, "B"', amount: null },
  ]);
  assert.equal(csv, 'Service Number,Amount\r\n\'=1+1,-12.50\r\n"A, ""B""",\r\n');
});

test('an amount goes into a workbook and comes back as the same text', async () => {
  const buffer = await excel.buildListWorkbook('List', columns, [{ number: '00042', amount: '90000000000000000.01' }]);
  const read = await excel.readUpload(buffer, columns);
  assert.deepEqual(read, { headerErrors: [], rows: [{ rowNumber: 2, data: { number: '00042', amount: '90000000000000000.01' } }] });
});

test('a template marks what is required and is read by those headers', async () => {
  const buffer = await excel.buildTemplateWorkbook('Upload', columns, [['Amount', 'Naira and kobo']]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  assert.equal(wb.worksheets[0].getCell('A4').value, 'Service Number *');
  assert.deepEqual(await excel.readUpload(buffer, columns), { headerErrors: [], rows: [] });
});

test('an upload without a required column is refused', async () => {
  const buffer = await excel.buildListWorkbook('List', [{ key: 'amount', header: 'Amount' }], [{ amount: '1' }]);
  const read = await excel.readUpload(buffer, columns);
  assert.match(read.headerErrors[0], /^Missing column\(s\) on row 1: Service Number\./);
});

// ---- the one designed form ----

const open = async (buffer) => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buffer); return wb; };
const BAND = 'FF153D77';

const designed = [
  { key: 'number', header: 'Service Number', required: true, text: true, accepts: 'As payroll writes it.', example: 'NN/0000' },
  { key: 'kind', header: 'Kind', required: true, accepts: 'What is claimed.', example: 'NAVIP', list: { title: 'Kinds', values: [['NAVIP', 'NAVIP claim'], ['DEP', 'Dependant Fund']] } },
  { key: 'amount', header: 'Amount', kind: 'money', accepts: 'Naira and kobo.', example: '1250.50' },
  { key: 'date', header: 'Claim Date', kind: 'date', accepts: 'dd/mm/yyyy', example: '05/03/2027' },
];

test('a designed template: the band, the widths, text columns, a list to choose from, guidance with an example', async () => {
  const buffer = await excel.buildTemplateWorkbook('Claims', designed, [['Totals', 'Do not add a total row.']], { title: 'Claim Upload', about: [['Fund', 'Alpha Fund']] });
  const wb = await open(buffer);
  assert.deepEqual(wb.worksheets.map((w) => w.name), ['Claims', 'Guidance', 'Lists']);
  const [sheet, guide, lists] = wb.worksheets;
  assert.deepEqual(sheet.getRow(4).values.slice(1), ['Service Number *', 'Kind *', 'Amount', 'Claim Date']);
  assert.deepEqual(['A1', 'A2'].map((c) => sheet.getCell(c).value), ['NIGERIAN NAVY, DIRECTORATE OF NON-PROFIT FUNDS', 'CLAIM UPLOAD, ALPHA FUND']);
  assert.deepEqual(['A1', 'D1', 'A2', 'A4', 'D4'].map((c) => sheet.getCell(c).fill.fgColor.argb), [BAND, BAND, 'FFD9D9D9', 'FF2E5C8A', 'FF2E5C8A']);
  assert.equal(sheet.getCell('D1').master.address, 'A1');
  assert.equal(sheet.views[0].ySplit, 4);
  designed.forEach((c, i) => assert.ok(sheet.getColumn(i + 1).width >= c.header.length + 2, c.header));
  assert.deepEqual([1, 3, 4].map((n) => sheet.getColumn(n).numFmt), ['@', '@', '@']);
  assert.equal(sheet.getColumn(3).alignment.horizontal, 'right');
  assert.equal(sheet.rowCount, 4, 'nothing is under the header');

  const rule = sheet.getCell('B5').dataValidation;
  assert.deepEqual([rule.type, rule.formulae, rule.showErrorMessage], ['list', ['Lists!$A$2:$A$3'], true]);
  assert.ok(sheet.getCell('B5004').dataValidation && !sheet.getCell('B4').dataValidation && !sheet.getCell('A5').dataValidation);
  assert.deepEqual(lists.getSheetValues().slice(1).map((r) => r.slice(1)), [['Kinds', 'Kinds: Name'], ['NAVIP', 'NAVIP claim'], ['DEP', 'Dependant Fund']]);

  const rows = guide.getSheetValues().filter(Boolean).map((r) => r.slice(1));
  assert.ok(rows.some((r) => r[0] === 'Fund: Alpha Fund'));
  assert.deepEqual(rows.find((r) => r[0] === 'Amount'), ['Amount', 'No', 'Naira and kobo.', '1250.50']);
  assert.match(rows.find((r) => r[0] === 'Kind')[2], /^What is claimed\. Choose from the list/);
  const said = rows.findIndex((r) => /^EXAMPLE ONLY/.test(r[0]));
  assert.deepEqual(rows[said + 2], ['NN/0000', 'NAVIP', '1250.50', '05/03/2027']);
  assert.ok(rows.some((r) => r[0] === 'Totals' && r[1] === 'Do not add a total row.'));
  assert.deepEqual(await excel.readUpload(buffer, designed), { headerErrors: [], rows: [] }, 'the example is never read');
});

test('a filled template is read as it was typed, and one from before the design still is', async () => {
  const wb = await open(await excel.buildTemplateWorkbook('Claims', designed));
  wb.worksheets[0].addRow(['0042', 'DEP', '90000000000000000.01', '05/03/2027']);
  assert.deepEqual((await excel.readUpload(await wb.xlsx.writeBuffer(), designed)).rows, [{ rowNumber: 5, data: { number: '0042', kind: 'DEP', amount: '90000000000000000.01', date: '05/03/2027' } }]);

  // a template as it was written before: the header on row 1, a Guidance sheet of two columns
  const old = new ExcelJS.Workbook();
  old.addWorksheet('Open Balance').addRows([['Service Number *', 'Amount'], ['NN/1', 12.5]]);
  old.addWorksheet('Guidance').addRows([['Field', 'Details'], ['Amount', 'Naira and kobo']]);
  assert.deepEqual(await excel.readUpload(await old.xlsx.writeBuffer(), columns), { headerErrors: [], rows: [{ rowNumber: 2, data: { number: 'NN/1', amount: '12.5' } }] });
});

test('an export: title, fund, filter, who and when, a frozen band, amounts on the right, totals', async () => {
  const wb = await open(await excel.buildExportWorkbook('List', {
    title: 'Members Owing', by: 'Ada Printer', about: [['Fund', 'Alpha Fund'], ['Month', 'December 2026'], ['Search', '']],
    columns: [{ key: 'number', header: 'Service Number', text: true }, { key: 'amount', header: 'Amount (NGN)', kind: 'money' }],
    rows: [{ number: '0042', amount: '-16250.50' }, { number: '=1+1', amount: '90000000000000000.01' }], totals: { number: 'Total', amount: '89999999999983749.51' }, notes: ['Two members.'],
  }));
  const sheet = wb.worksheets[0];
  const rows = sheet.getSheetValues().map((r) => (r ? r.slice(1) : []));
  assert.deepEqual(rows.slice(1, 5).flat(), ['NIGERIAN NAVY, DIRECTORATE OF NON-PROFIT FUNDS', 'Members Owing', 'Fund: Alpha Fund', 'Month: December 2026']);
  assert.match(rows[5][0], /^Made by Ada Printer on \d\d\/\d\d\/\d{4} \d\d:\d\d$/);
  assert.deepEqual(rows.slice(7, 11), [['Service Number', 'Amount (NGN)'], ['0042', -16250.5], ['=1+1', '90000000000000000.01'], ['Total', '89999999999983749.51']]);
  assert.equal(rows[12][0], 'Two members.');
  assert.deepEqual([sheet.views[0].state, sheet.views[0].ySplit, sheet.getCell('A7').fill.fgColor.argb], ['frozen', 7, BAND]);
  assert.deepEqual(['B7', 'B8', 'B10'].map((c) => sheet.getCell(c).alignment.horizontal), ['right', 'right', 'right']);
  assert.deepEqual([sheet.getCell('A9').type, sheet.getCell('A10').font.bold], [ExcelJS.ValueType.String, true]);
  assert.deepEqual([sheet.getCell('B8').numFmt, sheet.getCell('B9').type], ['#,##0.00', ExcelJS.ValueType.String]); // a number to add up; too long for one, text
  assert.ok(sheet.getColumn(2).width >= '90,000,000,000,000,000.01'.length);
  await assert.rejects(excel.buildExportWorkbook('List', { title: 'No one', columns, rows: [] }), /who asked/);
});

test('the header is found under a heading, and a sheet without the columns is refused in words', async () => {
  const buffer = await excel.buildExportWorkbook('List', { title: 'List', by: 'Ada', columns, rows: [{ number: 'NN/1', amount: '1.00' }] });
  assert.deepEqual(await excel.readUpload(buffer, columns), { headerErrors: [], rows: [{ rowNumber: 6, data: { number: 'NN/1', amount: '1.00' } }] });
  const other = await excel.buildListWorkbook('List', [{ key: 'x', header: 'Something Else' }], [{ x: '1' }]);
  assert.match((await excel.readUpload(other, [{ key: 'amount', header: 'Amount' }])).headerErrors[0], /^The first sheet has none of the template/);
});

test('a date in a file is read day first, or as Excel had it, and never guessed', () => {
  assert.deepEqual(['05/03/2027', '5/3/2027', '2027-03-05', ''].map((v) => parseTypedDate(v).value), ['2027-03-05', '2027-03-05', '2027-03-05', null]);
  assert.deepEqual(['31/02/2027', '12/25/2027', 'March', '5-3-27'].map((v) => parseTypedDate(v).valid), [false, false, false, false]);
});

test('several exports in one workbook have the design of one, and are read back sheet by sheet', async () => {
  const columns = [{ key: 'number', header: 'Number', text: true }, { key: 'amount', header: 'Amount', kind: 'money' }];
  const one = (sheetName, rows) => ({ sheetName, title: `The ${sheetName}`, about: [['Fund', 'Alpha'], ['Nothing', '']], by: 'Ada Person', columns, rows, totals: { number: 'Total', amount: '3.50' }, notes: ['A note'] });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await excel.buildExportSheets([one('First', [{ number: '007', amount: '1.50' }, { number: '=1+1', amount: '2.00' }]), one('Second', [])]));
  assert.deepEqual(wb.worksheets.map((s) => s.name), ['First', 'Second']);
  const s = wb.getWorksheet('First');
  const alone = new ExcelJS.Workbook();
  const { sheetName, ...options } = one('First', [{ number: '007', amount: '1.50' }, { number: '=1+1', amount: '2.00' }]);
  await alone.xlsx.load(await excel.buildExportWorkbook(sheetName, options));
  const o = alone.getWorksheet('First');
  const look = (sheet) => { const out = []; sheet.eachRow((row, n) => row.eachCell((cell, c) => out.push([n, c, /^Made by/.test(cell.text) ? 'made' : cell.value, cell.font, cell.fill, cell.numFmt, cell.alignment, cell.border]))); return out; };
  assert.deepEqual(look(s), look(o));
  assert.deepEqual([s.getCell('A7').value, s.getCell('B7').value, s.getCell('A8').value, s.views[0].ySplit, s.autoFilter, s.pageSetup.fitToPage], ['007', 1.5, '=1+1', 6, 'A6:B8', true]);
});
