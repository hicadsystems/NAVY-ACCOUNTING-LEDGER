'use strict';

/*
 * The fund file: every main account of the old books, and beside each the fund it goes to, which a person fills in. The old
 * books are one set; this says whether the new ones are one set or several. Reading the old books again keeps what was filled in.
 */
const excel = require('../../src/shared/excel');
const tidy = require('./tidy');
const { Refusal } = require('./refusal');

const FILE = 'funds.xlsx';
const COLUMNS = [
  { key: 'main', header: 'Main Account', width: 16, text: true, required: true },
  { key: 'name', header: 'Description', width: 40, text: true },
  { key: 'accounts', header: 'Accounts under It', width: 20, kind: 'number' },
  { key: 'members', header: 'Members’ Accounts under It', width: 30, kind: 'number' },
  { key: 'fund', header: 'Fund', width: 12, text: true, required: true },
];
const ABOUT = [
  ['What to do', 'Write the fund’s three-letter code in the last column of each main account, for example GEN. One set of books: the same code everywhere. Separate books: each its own.'],
  ['Left empty', 'The main account and everything under it is listed, and not brought in'],
];

/** Map(main account → what was written beside it). */
async function read(folder) {
  let sheet;
  try { sheet = await excel.readUpload(folder.read(FILE), COLUMNS); } catch (_) { throw new Refusal(`${FILE} could not be read. Save it as .xlsx and close it, or read the old books again for a new one.`); }
  if (sheet.headerErrors.length) throw new Refusal(`${FILE} has lost its heading row. Put it back, or read the old books again for a new one.`);
  const said = new Map();
  for (const { data } of sheet.rows) {
    const main = tidy.code(data.main);
    const fund = tidy.code(data.fund);
    if (said.has(main) && said.get(main) !== fund) throw new Refusal(`${FILE} has one main account twice with two funds. Leave one row of it.`);
    said.set(main, fund);
  }
  return said;
}

async function write(folder, { tables, membersUnder }) {
  const said = folder.has(FILE) ? await read(folder) : new Map();
  const under = (main) => tables.npf_Charts.filter((a) => tidy.code(a.acctcode).startsWith(`${main}-`)).length;
  const members = new Map(membersUnder.map((m) => [tidy.code(m.main), m.count]));
  const rows = tables.mainacts.map((m) => ({ main: tidy.code(m.maincode), name: tidy.text(m.description) })).sort((a, b) => a.main.localeCompare(b.main))
    .map((m) => ({ ...m, accounts: String(under(m.main)), members: members.get(m.main) || '0', fund: said.get(m.main) || '' }));
  folder.write(FILE, Buffer.from(await excel.buildExportWorkbook('Funds', { title: 'Which Fund Each Main Account Goes To', about: ABOUT, by: 'import:read', columns: COLUMNS, rows })));
  return { mains: rows.length, filled: rows.filter((r) => r.fund).length };
}

module.exports = { FILE, read, write };
