#!/usr/bin/env node
'use strict';

/*
 * npm run test:speed:members: 30,000 members brought from a made-up payroll and then asked for. A refresh over a minute
 * or a page over a second fails the run. Two databases of its own, dropped at the end.
 */
const periods = require('../../src/shared/period');
const h = require('../db/harness').open('mspeed', { payroll: true });
const { start, EVERY } = require('../db/api');

const { db } = h;
const PEOPLE = 30000;
const REFRESH_MS = 60000;
const PAGE_MS = 1000;
const PRINT_MS = 60000;
const TIMES = 5;

async function main() {
  let app;
  let slow = 0;
  const say = (label, ms, limit) => {
    if (ms > limit) slow += 1;
    console.log(`${label.padEnd(58)} ${String(Math.round(ms)).padStart(7)} ms${ms > limit ? '   TOO SLOW' : ''}`);
  };
  const timed = async (label, limit, work) => {
    const t = Date.now();
    const out = await work();
    say(label, Date.now() - t, limit);
    return out;
  };
  try {
    await h.create();
    const w = await h.world({ members: 0 });
    await db.query("INSERT INTO ref_rank (name, code, sort_order) VALUES ('Seaman', 'SM', 1), ('Able Seaman', 'AB', 2), ('Warrant', 'WO', 3), ('Commander', 'CDR', 4)");
    await h.payroll.make({ people: PEOPLE, awkward: false });
    const refresh = require('../../src/modules/members/members.refresh');
    const run = async () => {
      const r = await refresh.run(w.people.enter);
      if (r.status !== 'done') throw new Error(`the refresh ${r.status}: ${r.problem}`);
      return r;
    };
    const first = await timed(`Refresh, ${PEOPLE} new members`, REFRESH_MS, run);
    if (first.added !== PEOPLE) throw new Error(`${first.added} members were added`);
    const same = await timed('Refresh, nothing changed', REFRESH_MS, run);
    if (same.changed || same.added) throw new Error('the same payroll changed something');
    await h.payroll.query("UPDATE hr_employees SET location = 'MOVED', BankACNumber = CONCAT('9', SUBSTRING(BankACNumber, 2))");
    const all = await timed('Refresh, every member changed in two fields', REFRESH_MS, run);
    if (all.changed !== PEOPLE) throw new Error(`${all.changed} members were changed`);

    // two months of contributions for every active member whose rank has an amount
    const ranks = await db.query('SELECT id FROM ref_rank');
    const set = (await db.query("INSERT INTO contribution_rate_sets (fund_id, from_period, approved_period, status, entered_by, decided_by, decided_at) VALUES (?, '202611', '202611', 'approved', ?, ?, NOW())", [w.funds.a, w.people.enter.userId, w.people.approve.userId])).insertId;
    await db.query('INSERT INTO contribution_rates (set_id, rank_id, amount) VALUES ?', [ranks.map((r, i) => [set, r.id, `${(i + 1) * 500}.00`])]);
    const ledger = require('../../src/modules/ledger/ledger.api');
    const documents = require('../../src/modules/documents/documents.service');
    const { credits } = require('../../src/modules/contributions/contributions.credits');
    const list = await db.query("SELECT id FROM members WHERE class_code = '5' ORDER BY id");
    await timed(`Crediting the ${list.length} members of a class, in one posting`, REFRESH_MS, () => ledger.transaction(async (tx) => {
      const { lines, total } = await credits(tx, w.people.approve, { fundId: w.funds.a, period: '202612', classCode: '5', sourceKey: 'speed:1', items: list.map((m) => ({ memberId: m.id, amount: '500.00' })) });
      return documents.createPosted(tx, w.people.approve, { fundId: w.funds.a, kind: 'journal', date: '2026-12-28', reference: 'S', narration: 'Speed', sourceKey: 'speed:1', enteredBy: w.people.enter.userId, enteredAt: null, lines: [{ accountId: w.acc.bankA, debit: total, credit: '0.00', memo: '' }, ...lines] });
    }));
    const found = await ledger.check();
    if (found.problems.length) throw new Error(found.problems.slice(0, 3).join('; '));
    await db.query('ANALYZE TABLE members, member_ranks, member_family, member_refresh_changes, contribution_receipts, accounts, account_balances, journal_lines');

    app = await start(h);
    const who = await app.person({ username: 'speed', fund: w.funds.a, may: EVERY });
    const [{ n: runId }] = await db.query('SELECT MAX(id) AS n FROM member_refreshes');
    const id = list[Math.floor(list.length / 2)].id;
    const pages = [
      ['Register, first page', '/api/members'], ['Register, last page', '/api/members?tab=all&page=1200'], ['Register, by service number', '/api/members?tab=all&q=nn 105000'], ['Register, by a name', '/api/members?tab=all&q=bello'],
      ['Register, by the middle of a name', '/api/members?tab=all&q=ell'], ['Register, nobody found', '/api/members?tab=all&q=zzzz'], ['Register, one class', '/api/members?class=5'],
      ['Member picker, two letters', '/api/members/options?q=be'], ['Member picker, a number', '/api/members/options?q=1050'],
      ['One member', `/api/members/${id}`], ['Their family', `/api/members/${id}/family`], ['Their accounts', `/api/members/${id}/accounts`], ['Their contributions', `/api/members/${id}/contributions`], ['Their documents', `/api/members/${id}/documents`], ['Their statement', `/api/members/${id}/statement`],
      ['Refresh page', '/api/members/refresh'], ['What a refresh changed', `/api/members/refresh/runs/${runId}/changes?kind=changed`], ['Numbers to settle', '/api/members/settle'],
      ['Contributions of a month', '/api/contributions?month=202612'], ['Contributions, a search', '/api/contributions?month=202612&q=bello'], ['Contributions, a month of nothing', '/api/contributions?month=202611'],
      ['Discrepancies', '/api/contributions/discrepancies?month=202612'], ['Amounts by rank', '/api/contributions/rates'],
      ['Account box, a member’s number', '/api/documents/accounts?q=1050'], ['Trial balance with every member', '/api/books/trial-balance?mode=all'],
    ];
    console.log('\npage, the slowest of 5');
    for (const [label, url] of pages) {
      let worst = 0;
      for (let i = 0; i < TIMES; i += 1) {
        const t = process.hrtime.bigint();
        const res = await who.get(url);
        worst = Math.max(worst, Number((process.hrtime.bigint() - t) / 1000000n));
        if (res.status !== 200) throw new Error(`${label}: ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      }
      say(label, worst, PAGE_MS);
    }
    // the same fund when only those payroll sends are due, with five years of months it sent for everybody
    let past = '202611';
    for (let n = 1; n <= 60; n += 1, past = periods.previous(past)) {
      const period = past;
      const sourceKey = `speed:before:${n}`;
      await ledger.transaction(async (tx) => {
        const { lines, total } = await credits(tx, w.people.approve, { fundId: w.funds.a, period, classCode: '5', sourceKey, items: [{ memberId: id, amount: '1.00' }] });
        await documents.createPosted(tx, w.people.approve, { fundId: w.funds.a, kind: 'journal', date: '2026-12-28', reference: 'S', narration: 'Speed', sourceKey, enteredBy: w.people.enter.userId, enteredAt: null, lines: [{ accountId: w.acc.bankA, debit: total, credit: '0.00', memo: '' }, ...lines] });
      });
    }
    await db.query("INSERT INTO contribution_receipts (batch_id, member_id, amount) SELECT b.id, m.id, 1 FROM contribution_batches b JOIN members m ON m.id <> ? WHERE b.source_key LIKE 'speed:before:%'", [id]);
    await db.query('ANALYZE TABLE contribution_receipts, contribution_batches');
    await db.query("UPDATE funds SET contributions_due = 'sent' WHERE id = ?", [w.funds.a]);
    for (const [label, url] of [['Of those payroll sends, a month', '/api/contributions?month=202612'], ['Of those payroll sends, discrepancies', '/api/contributions/discrepancies?month=202612'], ['Of those payroll sends, one member', `/api/members/${id}/contributions`]]) {
      for (let i = 0; i < 2; i += 1) {
        const r = await timed(label, PAGE_MS, () => who.get(url));
        if (r.status !== 200) throw new Error(`${label}: ${r.status}`);
      }
    }
    // the same five years in a fund collected once a year. As it is: once in each year, in June. Before that with
    // a last year in which the pay codes were never switched off, so that everybody came in all twelve months of it
    await db.query('INSERT INTO fund_collections (fund_id, from_year, how, usual_month, created_by) VALUES (?, 2021, ?, 6, ?)', [w.funds.a, 'year', w.people.enter.userId]);
    const yearly = async (what) => {
      for (const who_ of ['sent', 'everyone']) {
        await db.query('UPDATE funds SET contributions_due = ? WHERE id = ?', [who_, w.funds.a]);
        for (const [label, url] of [['a month', '/api/contributions?month=202612'], ['the collection', '/api/contributions?month=202606'], ['discrepancies', '/api/contributions/discrepancies?month=202606'], ['one member', `/api/members/${id}/contributions`], ['Dashboard', '/api/dashboard']]) {
          for (let i = 0; i < 2; i += 1) {
            const r = await timed(`${what}, ${who_}, ${label}`, PAGE_MS, () => who.get(url));
            if (r.status !== 200) throw new Error(`${label}: ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
          }
        }
      }
    };
    // the table is made again after each, as if the rest had never been in it: MySQL goes on clearing away what was deleted while the pages are timed
    const only = async (which) => {
      await db.query(`DELETE r FROM contribution_receipts r JOIN contribution_batches b ON b.id = r.batch_id WHERE b.source_key LIKE 'speed:before:%' AND b.period % 100 <> 6 AND ${which}`);
      await db.query('OPTIMIZE TABLE contribution_receipts');
    };
    await only("b.period < '202601'");
    await yearly('Once a year, not switched off this year');
    await only('TRUE');
    await yearly('Once a year');
    await db.query('DELETE FROM fund_collections');
    await db.query("UPDATE funds SET contributions_due = 'everyone' WHERE id = ?", [w.funds.a]);
    await db.query("DELETE r FROM contribution_receipts r JOIN contribution_batches b ON b.id = r.batch_id WHERE b.source_key LIKE 'speed:before:%'");
    // paper: a whole service in one printout is refused at once; the longest printout there can be is made in a minute
    const print = '/api/contributions/print?month=202612';
    const all30 = await timed('Contributions on paper, everyone: refused', PAGE_MS, () => who.get(print));
    if (all30.status !== 409) throw new Error(`everyone on paper: ${all30.status}`);
    // whoever's money came is listed even after leaving; of the others, enough stay to make it 8,000
    const others = (await db.query('SELECT id FROM members WHERE rank_id IS NOT NULL AND id NOT IN (SELECT member_id FROM contribution_receipts) ORDER BY id')).map((m) => m.id);
    await db.query("UPDATE members SET status = 'left', date_left = '2026-01-31' WHERE id IN (?)", [others.slice(8000 - list.length)]);
    const due = (await who.get('/api/contributions?month=202612')).body.meta.total;
    if (due !== 8000) throw new Error(`${due} members are due, not 8000`);
    const paper = await timed(`Contributions on paper, ${due} members`, PRINT_MS, () => who.get(print));
    if (paper.status !== 200) throw new Error(`on paper: ${paper.status} ${JSON.stringify(paper.body).slice(0, 200)}`);
  } finally {
    if (app) await app.stop();
    await h.drop();
  }
  console.log(slow ? `\n${slow} too slow` : '\nEvery refresh in under a minute, every page in under a second');
  process.exitCode = slow ? 1 : 0;
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
