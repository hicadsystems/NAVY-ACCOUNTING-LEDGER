'use strict';

/*
 * A random run: thousands of postings and reversals over three months and two funds, eight at a time, beside a second
 * set of books kept in this file with BigInt alone. At the end ledger:check finds nothing, every trial balance
 * balances, and every balance is the one the second books say. The seed is printed; SEED=<n> repeats a run.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('random');
const ledger = require('../../src/modules/ledger/ledger.api');
const money = require('../../src/shared/money');

const { db } = h;
const SEED = Number.parseInt(process.env.SEED || String(Date.now() % 1000000), 10);
const POSTINGS = Number.parseInt(process.env.POSTINGS || '4000', 10);
const MONTHS = ['202610', '202611', '202612'];

// mulberry32: small, and the same on every machine
let state = SEED;
function random() {
  state = (state + 0x6D2B79F5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const upTo = (n) => Math.floor(random() * n);
const pick = (list) => list[upTo(list.length)];

test.before(h.create);
test.after(h.drop);

test(`random postings and reversals (SEED=${SEED})`, async () => {
  const started = Date.now();
  const w = await h.world({ first: '202610', period: '202612' });
  const shared = [w.acc.surplus, w.acc.income, w.acc.other, w.acc.stationery, w.acc.charges];
  const funds = [
    { id: w.funds.a, accounts: [w.acc.bankA, w.acc.trusteeA, ...shared] },
    { id: w.funds.b, accounts: [w.acc.bankB, w.acc.trusteeB, ...shared] },
  ];
  for (const f of funds) {
    for (let m = 1; m <= 20; m += 1) {
      for (const type of ['contribution', 'loan']) {
        f.accounts.push((await ledger.transaction((tx) => ledger.openMemberAccount(tx, w.people.enter, { fundId: f.id, memberId: m, type }))).accountId);
      }
    }
  }

  // the second books: "fund account period" -> { debit, credit } in kobo
  const books = new Map();
  const write = (fund, period, lines, turned = false) => {
    for (const l of lines) {
      const key = `${fund} ${l.accountId} ${period}`;
      const at = books.get(key) || { debit: 0n, credit: 0n };
      at[(l.debit > 0n) !== turned ? 'debit' : 'credit'] += l.debit + l.credit;
      books.set(key, at);
    }
  };

  const standing = [];
  let serial = 0;
  let reversed = 0;
  let twice = 0;

  function makeLines(accounts) {
    // some debits, then the same total cut into credits at random places
    const debits = Array.from({ length: 1 + upTo(4) }, () => BigInt(1 + upTo(random() < 0.1 ? 900000000 : 500000)));
    let left = debits.reduce((a, b) => a + b, 0n);
    const lines = debits.map((kobo) => ({ accountId: pick(accounts), debit: kobo, credit: 0n }));
    for (let i = upTo(4); i > 0 && left > 1n; i -= 1) {
      const kobo = 1n + BigInt(upTo(Number(left - 1n)));
      lines.push({ accountId: pick(accounts), debit: 0n, credit: kobo });
      left -= kobo;
    }
    lines.push({ accountId: pick(accounts), debit: 0n, credit: left });
    return lines.sort(() => random() - 0.5);
  }

  for (const period of MONTHS) {
    await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE status = 'open'");
    await db.query("UPDATE fund_periods SET status = 'open', open_fund_id = fund_id WHERE period = ?", [period]);
    const date = () => `${period.slice(0, 4)}-${period.slice(4)}-${String(1 + upTo(28)).padStart(2, '0')}`;
    // the choices are made here, one after another, so that the seed alone decides them; only the posting is at once
    const work = Array.from({ length: Math.ceil(POSTINGS / MONTHS.length) }, () => {
      serial += 1;
      const number = `X${serial}`;
      const old = standing.length && random() < 0.2 ? standing.splice(upTo(standing.length), 1)[0] : null;
      if (old) return { old, number, date: `${period.slice(0, 4)}-${period.slice(4)}-28` };
      const fund = pick(funds);
      return { fund: fund.id, lines: makeLines(fund.accounts), date: date(), number, key: `x:${serial}`, twice: random() < 0.05 };
    });
    const next = [];
    const worker = async () => {
      while (work.length) {
        const job = work.shift();
        if (job.old) {
          const done = await ledger.transaction((tx) => ledger.reverse(tx, w.people.approve, {
            fundId: job.old.fund, entryId: job.old.entryId, date: job.date, number: job.number, reason: 'Random', enteredBy: w.people.enter.userId,
          }));
          assert.equal(done.posted, true);
          write(job.old.fund, period, job.old.lines, true);
          reversed += 1;
        } else {
          const post = () => ledger.transaction((tx) => ledger.post(tx, w.people.approve, {
            fundId: job.fund, date: job.date, kind: 'journal', number: job.number, reference: 'R', narration: 'Random', sourceKey: job.key, enteredBy: w.people.enter.userId,
            lines: job.lines.map((l) => ({ accountId: l.accountId, debit: money.toDecimal(l.debit), credit: money.toDecimal(l.credit) })),
          }));
          const all = await Promise.all(job.twice ? [post(), post()] : [post()]);
          assert.equal(all.filter((d) => d.posted).length, 1);
          if (job.twice) twice += 1;
          write(job.fund, period, job.lines);
          next.push({ fund: job.fund, entryId: all[0].entryId, lines: job.lines });
        }
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
    // only what an earlier month posted is reversed in the next; back in the order of the numbers, which the seed made
    next.sort((a, b) => a.entryId - b.entryId);
    standing.push(...next);
  }

  const found = await ledger.check();
  assert.deepEqual(found.problems, []);
  const kept = await db.query('SELECT fund_id, account_id, period, debit, credit FROM account_balances');
  assert.equal(kept.length, books.size);
  for (const r of kept) {
    const mine = books.get(`${r.fund_id} ${r.account_id} ${r.period}`);
    assert.deepEqual([r.debit, r.credit], [money.toDecimal(mine.debit), money.toDecimal(mine.credit)], `account ${r.account_id}, ${r.period}`);
  }
  for (const f of funds) {
    for (const period of MONTHS) {
      for (const mode of ['main', 'all']) {
        const x = await ledger.trialBalance({ fundId: f.id, upTo: period, mode });
        assert.equal(x.debit, x.credit, `fund ${f.id}, ${period}, ${mode}`);
      }
    }
  }
  console.log(`# SEED=${SEED}: ${found.entries} entries (${reversed} reversals, ${twice} sent twice), ${found.lines} lines, ${found.balances} balances, ${Math.round((Date.now() - started) / 1000)} s`);
});
