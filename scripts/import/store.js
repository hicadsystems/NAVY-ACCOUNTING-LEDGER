'use strict';

/* What import:read keeps in the folder: a file for each old table, and read.json, written last, that says what there is. */
const clock = require('../../src/shared/clock');
const { TABLES } = require('./old.repo');
const { Refusal } = require('./refusal');

const INDEX = 'read.json';
const AGAIN = 'Read the old books again: npm run import:read.';

function write(folder, { tables, membersUnder, stays }) {
  // until the last file is there, the folder says it holds nothing
  folder.write(INDEX, '{}');
  const rows = {};
  for (const [name, list] of Object.entries(tables)) {
    folder.write(`${name}.json`, JSON.stringify(list));
    rows[name] = list.length;
  }
  folder.write(INDEX, JSON.stringify({ readOn: clock.today(), rows, membersUnder, stays }));
}

/** { old: { table: rows, membersUnder }, stays, readOn } */
function read(folder) {
  const json = (name) => { try { return JSON.parse(folder.read(name)); } catch (_) { return null; } };
  const index = json(INDEX);
  if (!index || !index.rows) throw new Refusal(`The old books are not whole in that folder. ${AGAIN}`);
  const old = { membersUnder: index.membersUnder };
  for (const name of Object.keys(TABLES)) {
    old[name] = json(`${name}.json`);
    if (!Array.isArray(old[name]) || old[name].length !== index.rows[name]) throw new Refusal(`The old books are not whole in that folder (${name}). ${AGAIN}`);
  }
  return { old, stays: index.stays, readOn: index.readOn.split('-').reverse().join('/') };
}

module.exports = { write, read };
