#!/usr/bin/env node
'use strict';

/*
 * npm run test:speed: how fast the accounting pages answer with 200,000 journal lines behind them. It makes a database
 * of its own (<DB_NAME>_test_speed), fills it, checks the filling with ledger:check, asks the real routes, prints the
 * times and the plan of every query that took part, and drops the database. A page over a second fails the run.
 *
 * The books: one fund, twelve months, 100,000 posted documents of two lines. Every one is on the bank account, so its
 * history has 100,000 rows: the worst case. The other line falls on 2,000 accounts in turn.
 */
const h = require('../db/harness').open('speed');
const { start, EVERY } = require('../db/api');

const { db } = h;
const DOCUMENTS = 100000;
const ACCOUNTS = 2000;
const LIMIT_MS = 1000;
const TIMES = 5;
// 0 to 99,999
const DIGIT = '(SELECT 0 AS d UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9)';
const NUMBERS = `(SELECT a.d + 10 * b.d + 100 * c.d + 1000 * e.d + 10000 * f.d AS n FROM ${DIGIT} a, ${DIGIT} b, ${DIGIT} c, ${DIGIT} e, ${DIGIT} f)`;

/** 200,000 lines written straight into the tables: for this database only, and ledger:check then goes over them. */
async function fill(w) {
  const fund = w.funds.a;
  const [enter, approve] = [w.people.enter.userId, w.people.approve.userId];
  await db.query(
    `INSERT INTO accounts (main_id, serial, code, name) SELECT ?, 100 + n, CONCAT('5010-', LPAD(100 + n, 4, '0')), CONCAT('Expense ', n) FROM ${NUMBERS} x WHERE n < ? ORDER BY n`,
    [w.mains.expense, ACCOUNTS]
  );
  const [{ first }] = await db.query("SELECT MIN(id) AS first FROM accounts WHERE name LIKE 'Expense %'");
  // day n of the year, an amount from 1.00 to 1,000.99, a receipt (bank debited) every third
  const DAY = "DATE_ADD('2026-01-01', INTERVAL n MOD 365 DAY)";
  await db.query(
    `INSERT INTO journal_entries (id, fund_id, period, entry_date, kind, number, reference, narration, total, source_key, entered_by, approved_by, created_by)
     SELECT n + 1, ?, DATE_FORMAT(${DAY}, '%Y%m'), ${DAY}, IF(n MOD 3 = 0, 'receipt', 'payment'), CONCAT(IF(n MOD 3 = 0, 'R', 'P'), '2026', LPAD(n, 6, '0')), CONCAT('REF-', n), CONCAT('Entry number ', n),
            1 + n MOD 1000 + (n MOD 100) / 100, CONCAT('document:', n + 1), ?, ?, ? FROM ${NUMBERS} x ORDER BY n`,
    [fund, enter, approve, approve]
  );
  for (const [no, account] of [[1, '?'], [2, '? + (e.id - 1) MOD ?']]) {
    const debit = `IF((e.kind = 'receipt') = (${no} = 1), e.total, 0)`;
    // eslint-disable-next-line no-await-in-loop
    await db.query(
      `INSERT INTO journal_lines (entry_id, line_no, fund_id, period, entry_date, account_id, debit, credit)
       SELECT e.id, ${no}, e.fund_id, e.period, e.entry_date, ${account}, ${debit}, e.total - ${debit} FROM journal_entries e ORDER BY e.id`,
      no === 1 ? [w.acc.bankA] : [first, ACCOUNTS]
    );
  }
  await db.query('INSERT INTO account_balances (fund_id, account_id, period, debit, credit) SELECT fund_id, account_id, period, SUM(debit), SUM(credit) FROM journal_lines GROUP BY fund_id, account_id, period');
  await db.query('INSERT INTO ledger_source_keys (source_key, entry_id) SELECT source_key, id FROM journal_entries');
  await db.query(
    `INSERT INTO documents (id, fund_id, kind, number, period, document_date, reference, narration, status, total_debit, total_credit, entered_by, changed_by, sent_by, approved_by, entry_id)
     SELECT id, fund_id, kind, number, period, entry_date, reference, narration, 'posted', total, total, entered_by, entered_by, entered_by, approved_by, id FROM journal_entries`
  );
  await db.query('INSERT INTO document_lines (document_id, line_no, account_id, debit, credit) SELECT entry_id, line_no, account_id, debit, credit FROM journal_lines');
  await db.query('ANALYZE TABLE journal_entries, journal_lines, account_balances, documents, document_lines, accounts');
}

async function main() {
  const began = Date.now();
  const seconds = () => ((Date.now() - began) / 1000).toFixed(1);
  let app;
  let slow = 0;
  try {
    await h.create();
    const w = await h.world({ first: '202601' });
    await fill(w);
    const { check } = require('../../src/modules/ledger/ledger.check');
    const found = await check();
    if (found.problems.length) throw new Error(`the filling is wrong: ${found.problems.slice(0, 3).join('; ')}`);
    console.log(`${found.entries} entries, ${found.lines} lines, ${found.balances} balances, ledger:check finds no difference (${seconds()} s)\n`);
    app = await start(h);
    const who = await app.person({ username: 'speed', fund: w.funds.a, may: EVERY });
    const bank = w.acc.bankA;
    const asked = [
      ['Account history, first page', `/api/books/history?account=${bank}&from=202601&to=202612`], ['Account history, last page', `/api/books/history?account=${bank}&from=202601&to=202612&page=4000`],
      ['Account history, one month', `/api/books/history?account=${bank}&from=202612&to=202612`],
      ['Trial balance, main accounts', '/api/books/trial-balance?mode=main'], ['Trial balance, all accounts', '/api/books/trial-balance?mode=all'], ['Trial balance, last page', '/api/books/trial-balance?mode=all&page=80'],
      ['Documents, the open month', '/api/documents?month=202612'], ['Documents, all months', '/api/documents?month=all'], ['Documents, all months, last page', '/api/documents?month=all&page=4000'],
      ['Documents, search in all months', '/api/documents?month=all&q=number 9999'], ['Documents, search by account', '/api/documents?month=all&q=5010-0777'],
      ['Chart of Accounts', '/api/chart/accounts'], ['Dashboard', '/api/dashboard'], ['Month-End, with its checks', '/api/periods/month-end'],
      ['Year-End, with what it would post', '/api/periods/year-end'],
    ];
    // every statement each page runs, by the page, for the plans
    const plans = new Map();
    const real = db.query;
    console.log('page                                    slowest of 5    middle');
    for (const [label, url] of asked) {
      const ms = [];
      for (let i = 0; i < TIMES; i += 1) {
        const t = process.hrtime.bigint();
        const res = await who.get(url);
        ms.push(Number((process.hrtime.bigint() - t) / 10000n) / 100);
        if (res.status !== 200) throw new Error(`${label}: ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      }
      ms.sort((a, b) => a - b);
      const worst = ms[TIMES - 1];
      if (worst > LIMIT_MS) slow += 1;
      console.log(`${label.padEnd(38)} ${worst.toFixed(0).padStart(8)} ms ${ms[2].toFixed(0).padStart(8)} ms${worst > LIMIT_MS ? '   OVER A SECOND' : ''}`);
      if (process.argv.includes('--plans') || worst > LIMIT_MS) {
        db.query = async (sql, params, conn) => {
          const t = Date.now();
          const rows = await real(sql, params, conn);
          if (/^\s*(SELECT|WITH)/i.test(sql) && /journal_|account_balances|documents/.test(sql)) plans.set(sql, [label, params, Date.now() - t]);
          return rows;
        };
        await who.get(url);
        db.query = real;
      }
    }
    const ledger = require('../../src/modules/ledger/ledger.api');
    const t = Date.now();
    for (let i = 0; i < 20; i += 1) {
      await ledger.transaction(async (tx) => ledger.post(tx, w.people.approve, {
        fundId: w.funds.a, date: '2026-12-10', kind: 'journal', number: await ledger.nextNumber(tx, { fundId: w.funds.a, kind: 'journal', date: '2026-12-10' }), reference: 'S', narration: 'Speed', sourceKey: `speed:${i}`, enteredBy: w.people.enter.userId,
        lines: [{ accountId: w.acc.charges, debit: '1.00' }, { accountId: bank, credit: '1.00' }],
      }));
    }
    console.log(`${'One posting'.padEnd(38)} ${((Date.now() - t) / 20).toFixed(0).padStart(8)} ms (mean of 20)`);
    for (const [sql, [label, params, ms]] of plans) {
      const rows = await real(`EXPLAIN ${sql}`, params);
      console.log(`\n${label}: ${ms} ms\n  ${sql.replace(/\s+/g, ' ').trim().slice(0, 230)}`);
      rows.forEach((r) => console.log(`    ${String(r.table).padEnd(12)} ${String(r.type).padEnd(8)} key=${r.key || '-'} rows=${r.rows || '-'} ${r.Extra || ''}`));
    }
  } finally {
    if (app) await app.stop();
    await h.drop();
  }
  console.log(`\n${slow ? `${slow} page(s) over a second` : 'Every page answered in under a second'}. Total time: ${seconds()} s`);
  process.exitCode = slow ? 1 : 0;
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
