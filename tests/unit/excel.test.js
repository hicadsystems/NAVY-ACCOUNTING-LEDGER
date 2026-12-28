'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const excel = require('../../src/shared/excel');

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
  assert.equal(wb.worksheets[0].getCell('A1').value, 'Service Number *');
  assert.deepEqual(await excel.readUpload(buffer, columns), { headerErrors: [], rows: [] });
});

test('an upload without a required column is refused', async () => {
  const buffer = await excel.buildListWorkbook('List', [{ key: 'amount', header: 'Amount' }], [{ amount: '1' }]);
  const read = await excel.readUpload(buffer, columns);
  assert.match(read.headerErrors[0], /^Missing column\(s\) on row 1: Service Number\./);
});
