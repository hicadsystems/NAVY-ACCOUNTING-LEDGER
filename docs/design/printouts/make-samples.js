/*
 * Writes the sample data of each printout in this folder, from the demo's own books, so a sample can never
 * disagree with the screens:  node docs/design/printouts/make-samples.js
 */
const fs = require('fs');
const path = require('path');
const { loadData } = require('../load-data');
const { samples } = require('./samples');

const D = loadData();

samples(D, D.buildBook()).forEach(([name, data]) => {
  const full = { generatedBy: 'Adaeze Nwankwo', generatedAt: '2026-12-28T09:30:00Z', orientation: 'portrait', ...data };
  fs.writeFileSync(path.join(__dirname, `${name}.sample.json`), `${JSON.stringify(full, null, 2)}\n`);
  console.log(`wrote ${name}.sample.json`);
});
