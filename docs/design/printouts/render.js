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
 *
 * A template still being designed lives here (<name>.hbs, beside its sample) until its screen is built. The app's
 * renderer reads src/templates/printouts only, so for those it is pointed at a temporary copy of that folder
 * with the designs added. The samples of these come from make-samples.js.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

// the app's renderer, told that the templates are in a temporary copy (the browser keeps the real settings)
function renderer() {
  require('../../../src/shared/printouts/browser');
  const config = require('../../../src/config');
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-templates-'));
  const templates = path.join(copy, 'src', 'templates', 'printouts');
  fs.cpSync(path.join(config.rootDir, 'src', 'templates', 'printouts'), templates, { recursive: true });
  // helpers.js requires the money helper beside it
  fs.mkdirSync(path.join(copy, 'src', 'shared'));
  fs.copyFileSync(path.join(config.rootDir, 'src', 'shared', 'money.js'), path.join(copy, 'src', 'shared', 'money.js'));
  fs.readdirSync(__dirname).filter((f) => f.endsWith('.hbs')).forEach((f) => fs.copyFileSync(path.join(__dirname, f), path.join(templates, f)));
  require.cache[require.resolve('../../../src/config')].exports = Object.freeze({ ...config, rootDir: copy });
  return { ...require('../../../src/shared/printouts'), remove: () => fs.rmSync(copy, { recursive: true, force: true }) };
}
const { renderPdf, close, remove } = renderer();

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
        // the heading names the fund, as a screen's own data does
        data.fund = data.fund || (data.facts || []).filter((f) => f.label === 'Fund').map((f) => f.value)[0];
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
    remove();
  }
  if (failed) throw new Error(`${failed} of ${names.length} failed.`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
