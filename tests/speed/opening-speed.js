#!/usr/bin/env node
'use strict';

/*
 * npm run test:speed:opening: payroll's history of 42,000 made-up people, over 2,000,000 rows in one workbook of some 90 MB: read and
 * tried, loaded, loaded again, opened on Open Balance, and approved with some 40,000 members in one fund. Over five minutes for any of
 * them, a page over two seconds, or more than 1 GB of memory fails the run. What came out is compared with what was made, to the kobo.
 * PEOPLE=2000 makes it a small one. A database of its own, dropped at the end.
 */
const path = require('path');
const h = require('../db/harness').open('ospeed');
const cases = require('../fixtures/opening-cases');
const P = require('../fixtures/payroll-history');
const F = require('../fixtures/old-books-folder');
const money = require('../../src/shared/money');

const { db } = h;
const PEOPLE = Number.parseInt(process.env.PEOPLE || '42000', 10);
const LAST = '202611';
const MINUTES = 5 * 60 * 1000;
const naira = (n) => BigInt(n) * 100n;

/** What the load has to find, from how the people were made. */
function expected(member) {
  const t = { navip: 0n, dependant: 0n, members: 0, loans: 0, owed: 0n, unnamed: 0n };
  for (let i = 0; i < PEOPLE; i += 1) {
    const m = member(i);
    if (!m.known) { t.unnamed += naira(m.navip); continue; }
    t.members += 1;
    t.navip += naira(m.navip);
    t.dependant += naira(m.dependant);
    // 250,000.00 at 12%: 280,000.00, less 11,666.67 for each month deducted
    if (m.loan && m.loan.left) { t.loans += 1; t.owed += 28000000n - 1166667n * BigInt(m.loan.taken); }
  }
  return t;
}

async function main() {
  const folder = F.empty();
  let wrong = 0;
  const timed = async (label, limit, work) => {
    const from = process.hrtime.bigint();
    const out = await work();
    const ms = Number.parseInt(String((process.hrtime.bigint() - from) / 1000000n), 10);
    if (ms > limit) wrong += 1;
    console.log(`${label.padEnd(34)} ${String(ms).padStart(7)} ms${ms > limit ? '  TOO SLOW' : ''}`);
    return out;
  };
  const same = (what, got, want) => { if (got !== want) { wrong += 1; console.error(`${what}: ${got}, and it should be ${want}`); } };
  try {
    await h.create();
    const w = await h.world();
    await F.seed(db);
    // the welfare fund lends and has no contributions
    const main = (await db.query("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) SELECT '1330', 'Members Loans C', 'gl', id FROM balance_sheet_lines LIMIT 1")).insertId;
    w.funds.c = (await db.query("INSERT INTO funds (code, name, started_on, contribution_main_id, loan_main_id, bank_account_id, trustee_account_id, income_account_id, interest_account_id, surplus_account_id) VALUES ('WEL', 'Welfare Fund', '2026-01-01', NULL, ?, ?, ?, ?, ?, ?)", [main, w.acc.bankA, w.acc.trusteeA, w.acc.income, w.acc.income, w.acc.surplus])).insertId;
    await db.query("INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, '202612', 'open')", [w.funds.c, w.funds.c]);
    await cases.setUp(db, w);
    await cases.matches(db, w);
    await db.query("INSERT INTO accounts (main_id, serial, code, name) VALUES (?, 9, '3010-0009', 'Contributions With No Member'), (?, 8, '3010-0008', 'Contributions With No Member, Beta')", [w.mains.surplus, w.mains.surplus]);
    const made = P.crowd({ people: PEOPLE, last: LAST });
    const known = Array.from({ length: PEOPLE }, (_, i) => i).filter((i) => made.member(i).known);
    for (let at = 0; at < known.length; at += 5000) await db.query('INSERT INTO members (service_number, number_key, full_name, surname, other_names) VALUES ?', [known.slice(at, at + 5000).map((i) => [made.member(i).number, made.member(i).number.replace('/', ''), `Family${i} Given`, `Family${i}`, 'Given'])]);
    await F.put(folder, cases.books(), {});
    for (const name of ['Npf_ClaimRegisters', 'pf_LoanRegisters', 'person']) { const index = JSON.parse(folder.read('read.json')); index.rows[name] = 0; folder.write(`${name}.json`, '[]'); folder.write('read.json', JSON.stringify(index)); }
    await timed('the made-up workbook', MINUTES, () => P.workbook(path.join(folder.dir, 'payroll-history.xlsx'), made.sheets));
    const want = expected(made.member);

    const load = require('../../scripts/import/load'); // eslint-disable-line global-require
    for (const [label, keep] of [['read and tried', false], ['read and loaded', true], ['read and loaded again', true]]) {
      const lines = [];
      const r = await timed(label, MINUTES, () => load.run({ folder, username: 'enter', keep, begins: '01/12/2026', unnamed: 'ALP=3010-0009,BET=3010-0008', say: (l) => lines.push(l) })); // eslint-disable-line no-loop-func
      if (r.failed || r.stops) { wrong += 1; console.error(lines.join('\n')); }
      console.log(`${''.padEnd(34)} memory ${Number.parseInt(String(process.resourceUsage().maxRSS / 1024), 10)} MB at most so far`);
      if (label === 'read and tried') console.log(lines.find((l) => /rows read/.test(l)));
      same('opening batches', (await db.query('SELECT COUNT(*) AS n FROM opening_balances'))[0].n, keep ? 3 : 0);
    }
    const { start, EVERY } = require('../db/api'); // eslint-disable-line global-require
    const app = await start(h);
    const ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
    const [welfare, beta] = [await ben.as(w.funds.c), await ben.as(w.funds.b)];
    const states = [];
    for (const [label, who] of [['NAVIP', ben], ['loans', welfare], ['Dependant Fund', beta]]) states.push(await timed(`the page while it waits, ${label}`, 2000, async () => (await who.get('/api/opening')).body.data)); // eslint-disable-line no-loop-func
    const [a, c, b] = states;
    same('NAVIP', a.worked.contributions.amount, money.toDecimal(want.navip));
    same('the Dependant Fund', b.worked.contributions.amount, money.toDecimal(want.dependant));
    same('members', a.worked.contributions.count, want.members);
    same('what is owed', c.worked.loans.amount, money.toDecimal(want.owed));
    same('loans', c.worked.loans.loans, want.loans);
    same('the unnamed sum', a.worked.unnamed, money.toDecimal(want.unnamed));
    for (const [label, who, s] of [['NAVIP', ben, a], ['loans', welfare, c], ['Dependant Fund', beta, b]]) {
      const r = await timed(`approved, ${label}`, MINUTES, () => who.post('/api/opening/approve', { version: s.version })); // eslint-disable-line no-loop-func
      same(`the approval, ${label}`, r.status, 200);
    }
    same('loans in the register', (await db.query('SELECT COUNT(*) AS n FROM loans'))[0].n, want.loans);
    await timed('the page when it is loaded', 2000, () => ben.get('/api/opening'));
    const checks = await timed('ledger:check and loans:check', MINUTES, async () => [(await require('../../src/modules/ledger/ledger.api').check()).problems, (await require('../../src/modules/loans/loans.service').check()).differences]); // eslint-disable-line global-require
    same('problems', checks.flat().length, 0);
    await app.stop();
    const peak = Number.parseInt(String(process.resourceUsage().maxRSS / 1024), 10);
    console.log(`most memory: ${peak} MB`);
    if (peak > 1024) wrong += 1;
  } finally {
    F.remove(folder);
    await h.drop();
  }
  process.exitCode = wrong ? 1 : 0;
}
main().catch((err) => { console.error(err); process.exitCode = 1; });
