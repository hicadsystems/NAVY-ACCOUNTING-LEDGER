'use strict';
/*
 * Renders the printouts that have sample data here, to PDF, with the app's own renderer
 * (src/shared/printouts) and templates (src/templates/printouts), so what comes out is what the app prints.
 *
 *   npm run printouts:render                        every <name>.sample.json in this folder
 *   npm run printouts:render -- static-table-list   one of them
 *
 * No database or running app is needed. The PDFs go to PRINTOUTS_OUT if set, else to a
 * navy-ledger-printouts folder in the system's temp folder; each path is printed.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { renderPdf, close } = require('../../../src/shared/printouts');

const OUT = path.resolve(process.env.PRINTOUTS_OUT || path.join(os.tmpdir(), 'navy-ledger-printouts'));

async function main() {
  const only = process.argv.slice(2);
  const all = fs.readdirSync(__dirname).filter((f) => f.endsWith('.sample.json')).map((f) => f.slice(0, -'.sample.json'.length)).sort();
  const unknown = only.filter((n) => !all.includes(n));
  if (unknown.length) throw new Error(`No sample data for: ${unknown.join(', ')}. There is: ${all.join(', ')}.`);
  const names = only.length ? only : all;
  fs.mkdirSync(OUT, { recursive: true });
  let failed = 0;
  try {
    for (const name of names) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(__dirname, `${name}.sample.json`), 'utf8'));
        const file = path.join(OUT, `${name}.pdf`);
        fs.writeFileSync(file, await renderPdf(name, data));
        console.log(`ok   ${file}`);
      } catch (e) {
        failed += 1;
        console.error(`FAIL ${name}: ${e.message}`);
      }
    }
  } finally {
    await close();
  }
  if (failed) throw new Error(`${failed} of ${names.length} failed.`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
