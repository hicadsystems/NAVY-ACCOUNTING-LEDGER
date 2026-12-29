#!/usr/bin/env node
'use strict';

/*
 * npm run test:speed:statements: how fast the statements answer with 200,000 journal lines and 30,002 members' accounts
 * behind them. It makes a database of its own (<DB_NAME>_test_speed_statements), fills it, checks the filling with the
 * ledger's own check, asks the real routes, prints the times and drops the database. An answer over a second fails it.
 *
 * The books: two funds, January 2025 to December 2026, 100,000 entries of two lines. In both, each entry is on the bank;
 * the other line is a member's contribution (15,001 accounts a fund) or, every tenth, income or an expense.
 */
const h = require('../db/harness').open('speed_statements');
const { start } = require('../db/api');

const { db } = h;
const ENTRIES = 100000;
const MEMBERS = 15001; // in each fund; not a multiple of ten, so that the entries reach every one
const LIMIT_MS = 1000;
const TIMES = 5;
const DIGIT = '(SELECT 0 AS d UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9)';
const NUMBERS = `(SELECT a.d + 10 * b.d + 100 * c.d + 1000 * e.d + 10000 * f.d AS n FROM ${DIGIT} a, ${DIGIT} b, ${DIGIT} c, ${DIGIT} e, ${DIGIT} f)`;

/** Written straight into the tables: for this database only, and the ledger's check then goes over them. */
async function fill(w) {
  const [enter, approve] = [w.people.enter.userId, w.people.approve.userId];
  await db.query(
    `INSERT INTO members (id, service_number, number_key, full_name, surname, other_names)
     SELECT n + 1, CONCAT('SP/', 10000 + n), CONCAT('SP', 10000 + n), CONCAT('MEMBER', n, ' Test'), CONCAT('MEMBER', n), 'Test' FROM ${NUMBERS} x WHERE n < ? ORDER BY n`,
    [MEMBERS]
  );
  const first = {};
  for (const [key, main] of [['a', w.mains.contributionA], ['b', w.mains.contributionB]]) {
    await db.query('INSERT INTO accounts (main_id, fund_id, member_id, created_by) SELECT ?, ?, id, ? FROM members ORDER BY id', [main, w.funds[key], enter]);
    first[key] = (await db.query('SELECT MIN(id) AS id FROM accounts WHERE fund_id = ?', [w.funds[key]]))[0].id;
  }
  const DAY = "DATE_ADD('2025-01-01', INTERVAL n MOD 730 DAY)";
  await db.query(
    `INSERT INTO journal_entries (id, fund_id, period, entry_date, kind, number, reference, narration, total, source_key, entered_by, approved_by, created_by)
     SELECT n + 1, IF(n MOD 2, ?, ?), DATE_FORMAT(${DAY}, '%Y%m'), ${DAY}, IF(n MOD 30 = 10, 'payment', 'receipt'), CONCAT('N', LPAD(n, 7, '0')), CONCAT('REF-', n), CONCAT('Entry ', n),
            1 + n MOD 1000 + (n MOD 100) / 100, CONCAT('document:', n + 1), ?, ?, ? FROM ${NUMBERS} x ORDER BY n`,
    [w.funds.b, w.funds.a, enter, approve, approve]
  );
  const bank = 'IF(e.fund_id = ?, ?, ?)';
  const other = `CASE WHEN e.kind = 'payment' THEN ? WHEN (e.id - 1) MOD 10 = 0 THEN ? ELSE IF(e.fund_id = ?, ?, ?) + (e.id - 1) DIV 2 MOD ? END`;
  for (const [no, account, params] of [
    [1, bank, [w.funds.a, w.acc.bankA, w.acc.bankB]],
    [2, other, [w.acc.stationery, w.acc.income, w.funds.a, first.a, first.b, MEMBERS]],
  ]) {
    const debit = `IF((e.kind = 'receipt') = (${no} = 1), e.total, 0)`;
    await db.query(
      `INSERT INTO journal_lines (entry_id, line_no, fund_id, period, entry_date, account_id, debit, credit)
       SELECT e.id, ${no}, e.fund_id, e.period, e.entry_date, ${account}, ${debit}, e.total - ${debit} FROM journal_entries e ORDER BY e.id`,
      params
    );
  }
  await db.query('INSERT INTO account_balances (fund_id, account_id, period, debit, credit) SELECT fund_id, account_id, period, SUM(debit), SUM(credit) FROM journal_lines GROUP BY fund_id, account_id, period');
  await db.query('INSERT INTO ledger_source_keys (source_key, entry_id) SELECT source_key, id FROM journal_entries');
  await db.query('ANALYZE TABLE journal_entries, journal_lines, account_balances, accounts, members');
}

async function main() {
  const began = Date.now();
  const seconds = () => ((Date.now() - began) / 1000).toFixed(1);
  let app;
  let slow = 0;
  try {
    await h.create();
    const w = await h.world({ first: '202501', members: 0 });
    await fill(w);
    const found = await require('../../src/modules/ledger/ledger.check').check();
    if (found.problems.length || found.entries !== ENTRIES) throw new Error(`the filling is wrong: ${found.problems.slice(0, 3).join('; ')}`);
    const [{ n }] = await db.query('SELECT COUNT(DISTINCT account_id) AS n FROM account_balances b JOIN accounts a ON a.id = b.account_id WHERE a.member_id IS NOT NULL');
    console.log(`${found.entries} entries, ${found.lines} lines, ${found.balances} balances, ${n} members' accounts posted to, ledger:check finds no difference (${seconds()} s)\n`);
    app = await start(h);
    const who = await app.person({ username: 'speed', fund: w.funds.a, may: ['reports.statements:view'] });
    const [{ line }] = await db.query("SELECT id AS line FROM balance_sheet_lines WHERE code = 'T1'");
    const members = `line=liabilities-${line}&members=${w.mains.contributionA}`;
    const asked = [
      ['Balance sheet', '/balance-sheet?'], ['Balance sheet, a middle month', '/balance-sheet?upTo=202603'],
      ['Accounts behind the assets', `/balance-sheet/accounts?line=assets-${line}`], ['Accounts behind the liabilities', `/balance-sheet/accounts?line=liabilities-${line}`],
      ['Accounts behind the surplus', '/balance-sheet/accounts?line=surplus'], ['Members, first page', `/balance-sheet/accounts?${members}`], ['Members, last page', `/balance-sheet/accounts?${members}&page=600`],
      ['Surplus, year so far', '/surplus?'], ['Surplus, one month', '/surplus?mode=month'], ['Accounts behind the income', `/surplus/accounts?line=${w.mains.income}`],
    ].flatMap(([label, url]) => [[label, url], [`${label}, all funds`, `${url}&funds=all`]]);
    console.log('page                                          slowest of 5    middle');
    for (const [label, url] of asked) {
      const ms = [];
      for (let i = 0; i < TIMES; i += 1) {
        const t = process.hrtime.bigint();
        const res = await who.get(`/api/reports${url}`);
        ms.push(Number((process.hrtime.bigint() - t) / 10000n) / 100);
        if (res.status !== 200) throw new Error(`${label}: ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
        if (res.body.data.sections && res.body.data.balances === false) throw new Error(`${label}: does not balance`);
      }
      ms.sort((a, b) => a - b);
      const worst = ms[TIMES - 1];
      if (worst > LIMIT_MS) slow += 1;
      console.log(`${label.padEnd(44)} ${worst.toFixed(0).padStart(8)} ms ${ms[2].toFixed(0).padStart(8)} ms${worst > LIMIT_MS ? '   OVER A SECOND' : ''}`);
    }
  } finally {
    if (app) await app.stop();
    await h.drop();
  }
  console.log(`\n${slow ? `${slow} answer(s) over a second` : 'Every answer in under a second'}. Total time: ${seconds()} s`);
  process.exitCode = slow ? 1 : 0;
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
