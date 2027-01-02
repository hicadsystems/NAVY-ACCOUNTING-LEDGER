#!/usr/bin/env node
'use strict';

/*
 * npm run demo:all [-- --name navy_ledger_demo]
 *
 * Makes a database of its own on this machine with everything the User Guide's pictures show: the tables, the demo accounts, the
 * made-up books, a made-up payroll and its members, loans, claims, investments and school. It then prints the lines to put in .env.
 *
 * Development and this machine only. It never touches a database that has tables already: give another name, or drop that one.
 * DB_USER must be allowed to create databases and logins (root, on a machine of your own).
 */
require('dotenv').config({ quiet: true });
const { spawnSync } = require('child_process');
const path = require('path');
const mysql = require('mysql2/promise');

const ROOT = path.join(__dirname, '..', '..');
const LOCAL = /^(localhost|::1|127(\.\d{1,3}){3})$/i;
const STEPS = ['members', 'investments', 'loans', 'school', 'school-money', 'year-end', 'claims', 'opening'];

function run(label, args, env) {
  const started = Date.now();
  const r = spawnSync(process.execPath, args, { cwd: ROOT, env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${label} stopped:\n${`${r.stdout || ''}${r.stderr || ''}`.trim().split('\n').slice(-12).join('\n')}`);
  console.log(`  ${label.padEnd(18)} ${((Date.now() - started) / 1000).toFixed(0)} s`);
  return r.stdout;
}

async function makeDatabase(name) {
  const conn = await mysql.createConnection({ host: process.env.DB_HOST || '127.0.0.1', port: Number.parseInt(process.env.DB_PORT || '3306', 10), user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  try {
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ?', [name]);
    if (n) throw new Error(`${name} has ${n} tables already, so nothing was done. Choose another name (npm run demo:all -- --name navy_ledger_demo2), or drop it first.`);
  } finally {
    await conn.end();
  }
}

async function main(argv) {
  const at = argv.indexOf('--name');
  const name = at >= 0 ? String(argv[at + 1] || '') : 'navy_ledger_demo';
  if (!/^[a-z0-9_]{1,24}$/.test(name)) throw new Error('The name is small letters, digits and _, 24 at the most.');
  if (process.env.NODE_ENV !== 'development' || !LOCAL.test(process.env.DB_HOST || '127.0.0.1')) throw new Error('This is for a development database on this machine only: NODE_ENV=development and DB_HOST=127.0.0.1 in .env.');
  await makeDatabase(name);
  console.log(`Making ${name}:`);
  const env = { ...process.env, DB_NAME: name, PAYROLL_DB_HOST: '', PAYROLL_DB_NAME: '', PAYROLL_DB_USER: '', PAYROLL_DB_PASSWORD: '' };
  run('tables', ['migrate.js', 'up'], env);
  run('lists, accounts', ['migrate.js', 'seed'], env);
  run('books', ['scripts/dev/demo-books.js'], env);
  const lines = run('payroll', ['scripts/dev/made-up-payroll.js'], env).match(/^PAYROLL_DB_[A-Z]+=.*$/gm) || [];
  for (const line of lines) env[line.slice(0, line.indexOf('='))] = line.slice(line.indexOf('=') + 1).trim();
  for (const step of STEPS) run(step, [`scripts/dev/demo-${step}.js`], env);
  console.log(`\nDone. Put these lines in .env in place of the ones with the same names, then start the app again:\n\nDB_NAME=${name}\n${lines.join('\n')}\n`);
}

main(process.argv.slice(2)).catch((err) => { console.error(`demo:all: ${err.message}`); process.exit(1); });
