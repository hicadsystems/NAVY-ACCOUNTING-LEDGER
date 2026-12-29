'use strict';

/*
 * Payroll's own tables, as its structure file writes them (docs/legacy/payroll-structure/hicaddata.sql). The made-up payroll of the
 * tests is made from these, so that a test stands on the names, types and keys payroll really has.
 *
 *   createTable(name, where)     the CREATE TABLE of one of them, to be made at `where` (`database`.`table`)
 */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'docs', 'legacy', 'payroll-structure', 'hicaddata.sql');
let text = null;

function createTable(name, where) {
  text = text || fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
  const head = `CREATE TABLE \`${name}\` (`;
  const from = text.indexOf(`\n${head}`) + 1;
  if (!from) throw new Error(`Payroll's structure has no table ${name}.`);
  const sql = text.slice(from, text.indexOf('\n) ENGINE=', from) + 1) + /\) ENGINE=[^;]*/.exec(text.slice(from))[0];
  return sql.replace(head, `CREATE TABLE ${where} (`).replace(/ AUTO_INCREMENT=\d+/, '');
}

module.exports = { createTable };
