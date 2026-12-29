#!/usr/bin/env node
'use strict';

/*
 * npm run test:speed:investments: how fast the Investment Register answers with 5,000 investments and 16,000 events in two
 * funds. It makes a database of its own (<DB_NAME>_test_speed_investments), fills it, checks that the register agrees
 * with the ledger, asks the real routes, prints the times and drops the database. A page over a second fails it; a whole
 * register on paper or in Excel is no page, and may take 30 seconds.
 *
 * The filling: 4,400 deposits brought in and 600 holdings of shares in 40 companies; three interests or dividends each;
 * 1,000 of the deposits taken back. Their documents are written straight into the tables, for this database only.
 */
const h = require('../db/harness').open('speed_investments');
const { start, EVERY } = require('../db/api');
const pdf = require('../../src/shared/printouts/browser');
const clock = require('../../src/shared/clock');
const ledger = require('../../src/modules/ledger/ledger.api');
const money = require('../../src/shared/money');
const documents = require('../../src/modules/documents/documents.service');
const service = require('../../src/modules/investments/investments.service');
const { addDays } = require('../../src/modules/investments/investments.rules');

clock.today = () => '2026-12-28';
const { db } = h;
const DEPOSITS = 4400;
const HOLDINGS = 600;
const CLOSED = 1000;
const EACH = 3;
const TIMES = 5;
const PAGE_MS = 1000;
const WHOLE_MS = 30000;

async function fill(w) {
  const [enter, approve] = [w.people.enter.userId, w.people.approve.userId];
  const insert = async (sql, params) => (await db.query(sql, params)).insertId;
  const line = (await db.query('SELECT balance_sheet_line_id AS id FROM main_accounts WHERE id = ?', [w.mains.bank]))[0].id;
  const main = await insert("INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES ('1210', 'Investments', 'Assets', ?)", [line]);
  const account = (m, serial, code, name) => insert('INSERT INTO accounts (main_id, serial, code, name) VALUES (?, ?, ?, ?)', [m, serial, code, name]);
  const acc = { deposit: await account(main, 1, '1210-0001', 'Deposits'), share: await account(main, 2, '1210-0002', 'Shares'), dividend: await account(w.mains.income, 3, '4010-0003', 'Dividends') };
  const banks = [];
  for (let i = 1; i <= 20; i += 1) banks.push(await insert('INSERT INTO ref_bank (name) VALUES (?)', [`Made Up Bank ${i}`]));
  const stocks = [];
  for (let i = 1; i <= 40; i += 1) stocks.push(await insert('INSERT INTO investment_stocks (code, name) VALUES (?, ?)', [`CO${i}`, `Made Up Company ${i} Plc`]));

  const funds = [[w.funds.a, w.acc.bankA], [w.funds.b, w.acc.bankB]];
  const held = new Map(funds.map(([id]) => [id, { deposit: 0n, share: 0n }]));
  const rows = [];
  for (let i = 0; i < DEPOSITS + HOLDINGS; i += 1) {
    const [fundId] = funds[i % 2];
    const shares = i >= DEPOSITS;
    const closed = i < CLOSED;
    const kobo = 100000000n + BigInt(i) * 12345n;
    const amount = money.toDecimal(kobo);
    const on = addDays('2025-02-01', closed ? i % 300 : 100 + (i % 560));
    if (!closed) held.get(fundId)[shares ? 'share' : 'deposit'] += kobo;
    rows.push([fundId, shares ? 'shares' : 'money', 'brought', `V-${i}`, `V-${i}`, shares ? null : banks[i % 20], shares ? stocks[i % 40] : null, shares ? 100 + i : null, 'Made up', on, shares ? null : addDays(on, closed ? 90 : 760 - (i % 560)), shares ? null : '11.2500',
      amount, closed ? '0.00' : amount, shares ? acc.share : acc.deposit, closed ? 'taken-back' : 'running', closed ? addDays(on, 91) : null, enter]);
  }
  await db.query('INSERT INTO investments (fund_id, kind, origin, voucher, live_voucher, bank_id, stock_id, units, remark, placed_on, due_on, rate, amount, principal, account_id, status, closed_on, created_by) VALUES ?', [rows]);
  const kept = await db.query('SELECT id, fund_id, kind, amount, status, placed_on FROM investments ORDER BY id');
  const events = kept.flatMap((i) => [
    ...Array.from({ length: EACH }, (_, n) => [i, i.kind === 'shares' ? 'dividend' : 'interest', addDays(i.placed_on, 20 + 20 * n), '0.00', '15000.25']),
    ...(i.status === 'taken-back' ? [[i, 'taken-back', addDays(i.placed_on, 91), i.amount, '1200.10']] : []),
  ]);
  const bankOf = Object.fromEntries(funds);
  for (let from = 0; from < events.length; from += 4000) {
    const part = events.slice(from, from + 4000);
    await db.query("INSERT INTO documents (id, fund_id, kind, number, period, document_date, reference, narration, status, entered_by, changed_by, approved_by) VALUES ?",
      [part.map(([i, , on], n) => [from + n + 1, i.fund_id, 'investment', `X${from + n}`, on.slice(0, 7).replace('-', ''), on, `R-${from + n}`, 'Made up', 'posted', enter, enter, approve])]);
    await db.query('INSERT INTO investment_events (investment_id, kind, event_date, reference, principal, interest, bank_account_id, status, document_id, entered_by, decided_by, decided_at) VALUES ?',
      [part.map(([i, kind, on, principal, interest], n) => [i.id, kind, on, `R-${from + n}`, principal, interest, bankOf[i.fund_id], 'posted', from + n + 1, enter, approve, `${on} 10:00:00`])]);
  }
  for (const [fundId, bank] of funds) {
    await db.query("INSERT INTO investment_accounts (fund_id, current_fund_id, deposit_account_id, share_account_id, interest_account_id, dividend_account_id, status, entered_by, decided_by, decided_at) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?, NOW())",
      [fundId, fundId, acc.deposit, acc.share, w.acc.income, acc.dividend, enter, approve]);
    const { deposit, share } = held.get(fundId);
    const side = (accountId, kobo, debit) => ({ accountId, debit: debit ? money.toDecimal(kobo) : '0.00', credit: debit ? '0.00' : money.toDecimal(kobo) });
    await ledger.transaction((tx) => documents.createPosted(tx, w.people.approve, {
      fundId, kind: 'journal', date: '2026-12-01', reference: 'START', narration: 'To begin with', sourceKey: `test:start:${fundId}`, enteredBy: enter,
      lines: [side(acc.deposit, deposit, true), side(acc.share, share, true), side(bank, 100000000000n, true), side(w.acc.surplus, deposit + share + 100000000000n, false)],
    }));
  }
  await db.query('ANALYZE TABLE investments, investment_events, documents, journal_lines, account_balances');
  return { events: events.length, bank: banks[0], stock: stocks[0], open: kept.find((i) => i.status === 'running' && i.fund_id === w.funds.a).id };
}

async function main() {
  const began = Date.now();
  const seconds = () => ((Date.now() - began) / 1000).toFixed(1);
  let app;
  let slow = 0;
  try {
    await h.create();
    const w = await h.world({ first: '202501', members: 0 });
    const made = await fill(w);
    const found = await service.check();
    if (found.differences.length) throw new Error(`the filling is wrong: ${JSON.stringify(found.differences.slice(0, 3))}`);
    console.log(`${DEPOSITS + HOLDINGS} investments, ${made.events} events, investments:check finds no difference (${seconds()} s)\n`);
    app = await start(h);
    const who = await app.person({ username: 'speed', fund: w.funds.a, may: EVERY });
    const second = await app.person({ username: 'second', fund: w.funds.a, may: EVERY });
    const time = async (label, times, limit, work) => {
      const ms = [];
      for (let i = 0; i < times; i += 1) {
        const t = process.hrtime.bigint();
        const res = await work(i);
        ms.push(Number((process.hrtime.bigint() - t) / 10000n) / 100);
        if (res.status >= 300) throw new Error(`${label}: ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      }
      ms.sort((a, b) => a - b);
      const worst = ms[times - 1];
      if (worst > limit) slow += 1;
      console.log(`${label.padEnd(44)} ${worst.toFixed(0).padStart(8)} ms ${ms[Math.floor(times / 2)].toFixed(0).padStart(8)} ms${worst > limit ? '   TOO SLOW' : ''}`);
    };
    console.log('page                                          slowest of 5    middle');
    const pages = [
      ['Register, first page', '?'], ['Register, a late page', '?page=60'], ['Due Soon', '?tab=due'], ['Closed', '?tab=closed'], ['All', '?tab=all'], ['Shares', '?tab=all&kind=shares'], ['Search', '?tab=all&q=Bank%207'], ['Between two dates', '?tab=all&from=2025-06-01&to=2025-09-30'],
      ['Figures, waiting and the check', '/overview?'], ['The check', '/check?'], ['Stock List', '/stocks?'],
    ].flatMap(([label, url]) => [[label, url], [`${label}, all funds`, `${url}${url.endsWith('?') ? '' : '&'}funds=all`]]);
    for (const [label, url] of pages) await time(label, TIMES, PAGE_MS, () => who.get(`/api/investments${url}`));
    await time('One investment', TIMES, PAGE_MS, () => who.get(`/api/investments/${made.open}`));
    await time('Dashboard', TIMES, PAGE_MS, () => who.get('/api/dashboard'));
    const ids = [];
    await time('Placing', TIMES, PAGE_MS, async (i) => { const r = await who.post('/api/investments', { kind: 'money', date: '2026-12-20', due: '2027-06-20', rate: '12', amount: '1000.00', voucher: `NEW-${i}`, bankId: made.bank, bankAccountId: w.acc.bankA }); ids.push(r.body.data && r.body.data.id); return r; });
    const seen = [];
    for (const id of ids) seen.push((await second.get(`/api/investments/${id}`)).body.data);
    await time('Approving and posting', TIMES, PAGE_MS, (i) => second.post(`/api/investments/${ids[i]}/approve`, { version: seen[i].version, seen: seen[i].posts.seen }));
    await time('The whole register in Excel, all funds', 1, WHOLE_MS, () => who.get('/api/investments/excel?tab=all&funds=all'));
    await time('Four months of it on paper, all funds', 1, WHOLE_MS, () => who.get('/api/investments/print?tab=all&funds=all&from=2025-06-01&to=2025-09-30'));
  } finally {
    if (app) await app.stop();
    await h.drop();
    await pdf.close(); // else the idle one keeps this script waiting for a minute
  }
  console.log(`\n${slow ? `${slow} answer(s) too slow` : 'Every page in under a second'}. Total time: ${seconds()} s`);
  process.exitCode = slow ? 1 : 0;
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
