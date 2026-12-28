/*
 * Writes the sample data of each printout in this folder, from the demo's own books, so a sample can never
 * disagree with the screens:  node docs/design/printouts/make-samples.js
 */
const fs = require('fs');
const path = require('path');
const { loadData } = require('../load-data');

const D = loadData();
const book = D.buildBook();
const doc = (ref) => book.docs.find((d) => d.ref === ref && d.fund === 'NVP');
const rateA = book.batches.find((x) => x.period === '202612' && x.cls === 3 && x.source === 'navy');

const samples = [
  D.voucherData(book, doc('BA-NVP-12')),
  D.voucherData(book, doc('VCH-1020')),
  D.voucherData(book, doc('Reversal of VCH-1015')),
  D.trialData(book, 'NVP', '202612', 'all', ''),
  D.historyData(book, 'NVP', '1010-0001', '202607', '202612'),
  D.statementData(book, book.member(2), 'NVP', '202607', '202612'),
  D.payrollData(book, rateA),
  D.discrepancyData(book, 'NVP', '202612'),
];
samples.forEach(([name, data]) => {
  const full = { generatedBy: 'Adaeze Nwankwo', generatedAt: '2026-12-28T09:30:00Z', orientation: 'portrait', ...data };
  fs.writeFileSync(path.join(__dirname, `${name}.sample.json`), `${JSON.stringify(full, null, 2)}\n`);
  console.log(`wrote ${name}.sample.json`);
});
