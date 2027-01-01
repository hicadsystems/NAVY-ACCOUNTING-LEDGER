'use strict';

/* A folder of the made-up old books for the load to read, as import:read leaves one, and what the list in it says. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const ExcelJS = require('exceljs');
const folders = require('../../scripts/import/folder');
const fundFile = require('../../scripts/import/fund-file');
const store = require('../../scripts/import/store');

/** A folder nobody else can open, outside the repository. */
const empty = () => folders.open(fs.mkdtempSync(path.join(os.tmpdir(), 'old-books-')));
const remove = (folder) => fs.rmSync(folder.dir, { recursive: true, force: true });

/** The fund file as a person fills it in: { main account: fund }. */
async function fill(folder, funds) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(folder.read(fundFile.FILE));
  const ws = wb.worksheets[0];
  let fund = null;
  ws.eachRow((row) => {
    row.eachCell((cell, n) => { if (cell.value === 'Fund' && n > 1) fund = n; });
    const main = String(row.getCell(1).value ?? '');
    if (fund && funds[main] !== undefined) row.getCell(fund).value = funds[main];
  });
  folder.write(fundFile.FILE, Buffer.from(await wb.xlsx.writeBuffer()));
}

async function put(folder, books, funds) {
  store.write(folder, books);
  await fundFile.write(folder, books);
  await fill(folder, funds);
}

/** What a sheet of a list says: its rows by their headings, the total among them as `part` 'total'. */
async function sheet(folder, name, title) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(folder.read(name));
  const out = [];
  let heads = null;
  wb.getWorksheet(title).eachRow((row) => {
    const v = Array.from({ length: row.cellCount }, (_, i) => String(row.getCell(i + 1).text ?? ''));
    if (heads) out.push(Object.fromEntries(heads.map((h, i) => [h, v[i] ?? ''])));
    else if (v[0] === 'Fund' && v.length > 3) heads = v;
  });
  return out;
}

/** The rows of a list: [{ result, step, what, number, name, why }], and the whole of its text. */
async function list(folder, name) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(folder.read(name));
  const rows = [];
  let on = false;
  const all = [];
  wb.worksheets[0].eachRow((row) => {
    const v = Array.from({ length: 6 }, (_, i) => String(row.getCell(i + 1).text ?? ''));
    all.push(v.join(' | '));
    if (on && v[0]) rows.push({ result: v[0], step: v[1], what: v[2], number: v[3], name: v[4], why: v[5] });
    if (v[0] === 'Result') on = true;
  });
  return { rows, text: all.join('\n') };
}

/** The lists a new database of the ledger starts with: ranks, states, and the scheme's 17 schools. */
async function seed(db) {
  for (const name of ['001_static_tables', '007_school']) {
    const sql = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'db', 'seeds', `${name}.sql`), 'utf8').split('\n').filter((l) => !l.startsWith('--')).join('\n');
    for (const one of sql.split(/;\s*\n/)) if (one.trim()) await db.query(one);
  }
}
/** How many rows each table has: what a try must leave as it was. */
async function sizes(db) {
  const tables = (await db.query("SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY 1")).map((t) => t.name);
  const out = {};
  for (const name of tables) out[name] = (await db.query('SELECT COUNT(*) AS n FROM ??', [name]))[0].n;
  return out;
}

module.exports = { empty, remove, fill, put, list, sheet, seed, sizes };
