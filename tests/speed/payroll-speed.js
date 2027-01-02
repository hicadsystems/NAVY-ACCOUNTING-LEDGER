#!/usr/bin/env node
'use strict';

/*
 * npm run test:speed:payroll: one class of 30,000 members with 200,000 lines in a month, which is every class of the navy
 * in one: half of them from the Navy and half from IPPIS, and 10,000 deductions in both of payroll's tables. Taking it in, or approving it, over a minute, or a page over a second, fails the run. Databases of its own, dropped
 * at the end.
 *
 * With --yearly both funds are collected once a year and everybody was collected from in June already: the whole class is collected from a second time.
 */
const h = require('../db/harness').open('pspeed', { payroll: true });
const { start, EVERY } = require('../db/api');
const ledger = require('../../src/modules/ledger/ledger.api');
const periods = require('../../src/shared/period');

const { db, payroll } = h;
const PEOPLE = 30000;
const M = periods.parse('202612').code;
const WORK_MS = 60000;
const PAGE_MS = 1000;
const TIMES = 5;
const YEARLY = process.argv.includes('--yearly');
const number = (i) => `NN/${100000 + i}`;

/**
 * Seven lines for two of three people and six for the third: 200,000, each with the table it is in. Two funds for everybody, one from IPPIS
 * and one from the Navy, a loan, a line in the table its code does not come from for one of three, which is not taken in, and the rest not ours.
 */
function* allLines() {
  for (let i = 1; i <= PEOPLE; i += 1) {
    const of = (from, code, amount) => ({ from, number: i % 50 ? number(i) : number(i).toLowerCase().replace('/', ' '), code, amount });
    yield of('ippis', 'PR401', i % 100 === 7 ? '999.50' : '1000.00');
    yield of('navy', 'PR402', '500.25');
    yield of('navy', 'PL501', '2500.00');
    yield of('navy', 'BP101', '90000.00');
    yield of('ippis', 'PR301', '7200.00');
    yield of('ippis', 'PL601', '3300.00');
    if (i % 3) yield i % 1000 === 1 ? of('navy', 'PR409', '10.00') : i % 3 === 1 ? of('navy', 'PR401', '1000.00') : of('navy', 'BP102', '10.00'); // payroll has one line of a code for a person in a month
  }
}

async function main() {
  let app;
  let slow = 0;
  const say = (label, ms, limit) => {
    if (ms > limit) slow += 1;
    console.log(`${label.padEnd(58)} ${String(Math.round(ms)).padStart(7)} ms${ms > limit ? '   TOO SLOW' : ''}`);
  };
  const timed = async (label, limit, work) => {
    const t = Date.now();
    const r = await work();
    say(label, Date.now() - t, limit);
    if (r.status !== 200) throw new Error(`${label}: ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
    return r.body.data;
  };
  try {
    await h.create();
    const w = await h.world({ members: 0 });
    await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1)");
    const people = Array.from({ length: PEOPLE }, (_, i) => [i + 1, number(i + 1), number(i + 1).replace('/', ''), `SURNAME${(i * 7) % 900} Test`, `SURNAME${(i * 7) % 900}`, 'Test', 1, '5']);
    for (let i = 0; i < PEOPLE; i += 5000) await db.query('INSERT INTO members (id, service_number, number_key, full_name, surname, other_names, rank_id, class_code) VALUES ?', [people.slice(i, i + 5000)]);
    await db.query("INSERT INTO member_ranks (member_id, from_date, rank_id, rank_text) SELECT id, '1901-01-01', 1, 'SM' FROM members");
    for (const f of [w.funds.a, w.funds.b]) {
      const set = (await db.query("INSERT INTO contribution_rate_sets (fund_id, from_period, approved_period, status, entered_by, decided_by, decided_at) VALUES (?, ?, ?, 'approved', ?, ?, NOW())", [f, YEARLY ? '202601' : '202611', YEARLY ? '202601' : '202611', w.people.enter.userId, w.people.approve.userId])).insertId;
      await db.query('INSERT INTO contribution_rates (set_id, rank_id, amount) VALUES (?, 1, ?)', [set, f === w.funds.a ? '1000.00' : '500.25']);
    }
    await db.query("UPDATE funds SET contributions_due = 'sent' WHERE id = ?", [w.funds.b]);
    if (YEARLY) {
      const { credits } = require('../../src/modules/contributions/contributions.credits'); // eslint-disable-line global-require
      const documents = require('../../src/modules/documents/documents.service'); // eslint-disable-line global-require
      for (const [f, bank, amount] of [[w.funds.a, w.acc.bankA, '1000.00'], [w.funds.b, w.acc.bankB, '500.25']]) {
        await db.query("INSERT INTO fund_collections (fund_id, from_year, how, usual_month, created_by) VALUES (?, 2026, 'year', 6, ?)", [f, w.people.enter.userId]);
        await ledger.transaction(async (tx) => {
          const sourceKey = `payroll:${f}:5:202606`;
          const { lines, total } = await credits(tx, w.people.approve, { fundId: f, period: '202606', classCode: '5', sourceKey, items: people.map((p) => ({ memberId: p[0], amount })) });
          await documents.createPosted(tx, w.people.approve, { fundId: f, kind: 'journal', date: '2026-12-28', reference: 'JUNE', narration: 'June', sourceKey, enteredBy: w.people.enter.userId, enteredAt: null, lines: [{ accountId: bank, debit: total, credit: '0.00', memo: '' }, ...lines] });
        });
      }
      await db.query('ANALYZE TABLE contribution_receipts, contribution_batches, accounts, account_balances, journal_lines');
    }
    await payroll.make({ people: 30, awkward: false, classes: true });
    const [basic] = await payroll.query("SELECT * FROM py_elementtype WHERE PaymentType = 'BP101'");
    await payroll.query('INSERT INTO py_elementtype SET ?', [{ ...basic, PaymentType: 'BP102', elmDesc: 'ANOTHER PAYMENT' }]);
    const lines = [...allLines()];
    await payroll.months('bt05', '5', { year: 2026, month: 12, previous: 12 });
    await payroll.months('publish', { classCode: '5', period: M, staff: PEOPLE, net: '1.00' });
    await payroll.months('says', '5', { PR401: 'Yes', PR402: 'No', PL501: 'No', BP101: 'No', PR301: 'Yes', PL601: 'Yes', BP102: 'No' });
    for (const [table, from] of [['history', 'navy'], ['ippis', 'ippis']]) await payroll.months(table, '5', M, lines.filter((l) => l.from === from));
    app = await start(h);
    const ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
    const ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
    await timed('Looking at payroll, every class', WORK_MS, () => ada.post('/api/payroll/look', { period: M }));
    const code = async (name, goesTo, fundId) => {
      const [{ id }] = await db.query('SELECT id FROM payroll_codes WHERE code = ?', [name]);
      await db.query("INSERT INTO payroll_code_matches (code_id, from_period, approved_period, goes_to, fund_id, status, entered_by, decided_by, decided_at) VALUES (?, '202601', '202601', ?, ?, 'approved', ?, ?, NOW())", [id, goesTo, fundId, ada.userId, ben.userId]);
    };
    await code('PR401', 'contribution', w.funds.a);
    await code('PR402', 'contribution', w.funds.b);
    await code('PL501', 'loan', w.funds.a);
    for (const c of ['BP101', 'BP102', 'PR301', 'PL601']) await code(c, 'none', null);

    const { id } = await timed(`Taking in ${lines.length} lines of ${PEOPLE} members`, WORK_MS, () => ada.post('/api/payroll/months', { classCode: '5', period: M }));
    const get = async (who = ada) => (await who.get(`/api/payroll/months/${id}`)).body.data;
    let m = await get();
    if (m.lines < 190000 || m.lines >= 200000 || m.sums.toPost.lines !== 3 * PEOPLE) throw new Error(JSON.stringify([m.lines, m.sums]));
    await db.query('ANALYZE TABLE members, member_ranks, payroll_lines, payroll_month_codes');

    const pages = async (what, list) => {
      console.log(`\n${what}, the slowest of ${TIMES}`);
      for (const [label, url] of list) {
        let worst = 0;
        for (let i = 0; i < TIMES; i += 1) {
          const t = Date.now();
          const res = await ada.get(url);
          worst = Math.max(worst, Date.now() - t);
          if (res.status !== 200) throw new Error(`${label}: ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
        }
        say(label, worst, PAGE_MS);
      }
      console.log('');
    };
    const at = `/api/payroll/months/${id}`;
    const lists = [
      ['Months', `/api/payroll/months?month=${M}`], ['The month', at], ['Matched, first page', `${at}/lines?list=matched`], ['Matched, last page', `${at}/lines?list=matched&page=99999`],
      ['Matched, from IPPIS', `${at}/lines?list=matched&from=ippis`], ['Matched, one fund', `${at}/lines?list=matched&fund=${w.funds.b}`], ['Matched, by a number', `${at}/lines?list=matched&q=nn 115000`], ['Matched, by a name', `${at}/lines?list=matched&q=surname77`], ['Matched, nobody found', `${at}/lines?list=matched&q=zzzz`],
      ['Left out, first page', `${at}/lines?list=left-out`], ['Left out, last page', `${at}/lines?list=left-out&page=99999`], ['Left out, by a number', `${at}/lines?list=left-out&q=115000`],
      ['Short', `${at}/against?state=short`], ['Over', `${at}/against?state=over`], ['Missing', `${at}/against?state=missing`], ['Short, a fund of those payroll sends', `${at}/against?state=short&fund=${w.funds.b}`],
      ...(YEARLY ? [['Collected twice', `${at}/against?state=twice`], ['Collected twice, by a name', `${at}/against?state=twice&q=surname77`]] : []),
      ['By pay code', `${at}/codes`], ['Codes nobody matched', `${at}/codes?unmatched=1`], ['Pay codes', '/api/payroll/codes'],
    ];
    await pages('While it is checked', [...lists, ['What will be posted, last page', `${at}/credits?fund=${w.funds.a}&page=99999`]]);
    await timed('Matching again', WORK_MS, () => ada.post(`${at}/match`, { version: m.version }));
    await timed('Sending', WORK_MS, () => ada.post(`${at}/send`, { version: m.version }));
    m = await get(ben);
    if (YEARLY && Object.values(m.twice).join() !== `${PEOPLE},${PEOPLE}`) throw new Error(JSON.stringify(m.twice));
    await timed(`Approving: ${2 * PEOPLE} credits in two funds`, WORK_MS, () => ben.post(`${at}/approve`, { version: m.version, opens: m.opens, twice: m.twice }));
    m = await get(ben);
    await db.query('ANALYZE TABLE payroll_lines, payroll_posted, contribution_receipts, accounts, account_balances');
    await pages('Posted', [...lists, ['What was posted, last page', `${at}/credits?posting=${m.postings[0].id}&page=99999`], ['Contribution Generated', `/api/contributions?month=${M}`]]);
    await timed('Comparing, nothing changed', WORK_MS, () => ada.post('/api/payroll/compare'));
    await payroll.query(`UPDATE \`${payroll.database}_5\`.py_ipis_payhistory SET bpm = bpm + 1 WHERE Type = 'PR401'`);
    const found = await timed(`Comparing, ${PEOPLE} lines changed`, WORK_MS, () => ada.post('/api/payroll/compare'));
    if (found.changed !== 1) throw new Error(JSON.stringify(found));
    await pages('Changed', [['Differences, last page', `${at}/differences?page=99999`]]);
    await timed('Summary on paper', WORK_MS, () => ada.get(`${at}/summary/print`));
    await timed('Every line in Excel', WORK_MS, () => ada.get(`${at}/summary/excel`));
    m = await get();
    await timed('Asking for the reversal', WORK_MS, () => ada.post(`${at}/reversal`, { version: m.version, reason: 'Speed' }));
    m = await get();
    await timed('Reversing, both funds', WORK_MS, () => ben.post(`${at}/reversal/approve`, { version: m.version }));
    const books = await ledger.check({});
    if (books.problems.length) throw new Error(books.problems.slice(0, 3).join('; '));
    console.log(`The books agree: ${books.lines} lines.`);
  } finally {
    if (app) await app.stop();
    await require('../../src/shared/printouts').close(); // eslint-disable-line global-require
    await h.drop();
  }
  console.log(slow ? `\n${slow} too slow` : '\nTaking in and approving in under a minute each, every page in under a second');
  process.exitCode = slow ? 1 : 0;
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
