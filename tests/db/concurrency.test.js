'use strict';

/*
 * Many at once, against a real MySQL, each caller on its own connection. After every one the balances agree with the
 * journal (npm run ledger:check, the same code).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.TEST_POOL = '60';
const h = require('./harness').open('concurrency');
const ledger = require('../../src/modules/ledger/ledger.api');

const { db } = h;
let w;
let n = 0;
const D = '2026-12-10';

test.before(async () => { await h.create(); w = await h.world(); });
test.after(h.drop);
test.afterEach(async () => { assert.deepEqual((await ledger.check()).problems, []); });

const entry = (lines, over = {}) => {
  n += 1;
  return {
    fundId: w.funds.a, date: D, kind: 'journal', number: `C${n}`, reference: 'R', narration: `Entry ${n}`, sourceKey: `c:${n}`, enteredBy: w.people.enter.userId,
    lines: lines.map(([accountId, debit, credit]) => ({ accountId, debit, credit })), ...over,
  };
};
const post = (input) => ledger.transaction((tx) => ledger.post(tx, w.people.approve, input));
const bal = (accountId, fundId = w.funds.a) => ledger.balance({ fundId, accountId });
const times = (count, make) => Promise.all(Array.from({ length: count }, (_, i) => make(i)));

test('fifty postings to one account at once all count', async () => {
  // 100.01 + 100.02 + ... + 100.50 = 50 x 100.00 + (1 + 2 + ... + 50) kobo = 5,000.00 + 12.75 = 5,012.75
  const kobo = (i) => `100.${String(i + 1).padStart(2, '0')}`;
  const done = await times(50, (i) => post(entry([[w.acc.stationery, kobo(i)], [w.acc.bankA, null, kobo(i)]])));
  assert.ok(done.every((d) => d.posted));
  assert.equal(await bal(w.acc.stationery), '5012.75');
  assert.equal(await bal(w.acc.bankA), '-5012.75');
});

test('fifty at once whose lines name the accounts in every order, in two funds', async () => {
  const before = await bal(w.acc.charges);
  const done = await times(50, (i) => {
    const fund = i % 2 ? w.funds.a : w.funds.b;
    const bank = i % 2 ? w.acc.bankA : w.acc.bankB;
    const lines = [[w.acc.charges, '3.00'], [w.acc.stationery, '2.00'], [bank, null, '5.00']];
    return post(entry(i % 3 ? lines : lines.reverse(), { fundId: fund }));
  });
  assert.ok(done.every((d) => d.posted));
  assert.equal(before, '0.00');
  assert.equal(await bal(w.acc.charges), '75.00'); // 25 of the 50 are Alpha's: 25 x 3.00
  assert.equal(await bal(w.acc.charges, w.funds.b), '75.00');
});

test('one source key from ten callers posts once, and the nine are told which entry', async () => {
  const input = entry([[w.acc.trusteeA, '250.00'], [w.acc.income, null, '250.00']], { sourceKey: 'loan:9' });
  const done = await times(10, (i) => post({ ...input, number: `K${i}` }));
  const [one, ...none] = done.filter((d) => d.posted);
  assert.ok(one);
  assert.equal(none.length, 0);
  assert.ok(done.every((d) => d.entryId === one.entryId && d.number === one.number));
  assert.equal(await bal(w.acc.trusteeA), '250.00');
});

test('one entry reversed by ten callers is reversed once', async () => {
  const done = await post(entry([[w.acc.trusteeA, '60.00'], [w.acc.income, null, '60.00']]));
  const back = await times(10, (i) => ledger.transaction((tx) => ledger.reverse(tx, w.people.approve, {
    fundId: w.funds.a, entryId: done.entryId, date: D, number: `V${i}`, reason: 'Mistake', enteredBy: w.people.enter.userId,
  })));
  assert.equal(back.filter((b) => b.posted).length, 1);
  assert.equal(new Set(back.map((b) => b.entryId)).size, 1);
  assert.equal(await bal(w.acc.trusteeA), '250.00'); // 250.00 + 60.00 - 60.00
});

test('while one is reversed, its key is posted again by ten: it stands once at the end', async () => {
  const input = entry([[w.acc.trusteeA, '10.00'], [w.acc.income, null, '10.00']], { sourceKey: 'payroll:ALP:navy:2:202612' });
  const first = await post(input);
  const jobs = [ledger.transaction((tx) => ledger.reverse(tx, w.people.approve, {
    fundId: w.funds.a, entryId: first.entryId, date: D, number: 'W0', reason: 'Again', enteredBy: w.people.enter.userId,
  })), ...Array.from({ length: 10 }, (_, i) => post({ ...input, number: `W${i + 1}` }))];
  const [back, ...again] = await Promise.all(jobs);
  assert.equal(back.posted, true);
  // whichever came first, at most one new posting took the freed key
  const fresh = again.filter((d) => d.posted).length;
  assert.ok(fresh <= 1, `${fresh} new postings`);
  assert.equal(await bal(w.acc.trusteeA), fresh ? '260.00' : '250.00'); // 250.00 + 10.00 - 10.00, and + 10.00 when posted again
});

test('fifty numbers taken at once are fifty different ones without a gap', async () => {
  const got = await times(50, () => ledger.transaction((tx) => ledger.nextNumber(tx, { fundId: w.funds.a, kind: 'receipt', date: D })));
  assert.deepEqual([...got].sort(), Array.from({ length: 50 }, (_, i) => `R2026${String(i + 1).padStart(4, '0')}`));
  assert.equal(await ledger.transaction((tx) => ledger.nextNumber(tx, { fundId: w.funds.a, kind: 'receipt', date: '2027-01-04' })), 'R20270001');
  assert.equal(await ledger.transaction((tx) => ledger.nextNumber(tx, { fundId: w.funds.b, kind: 'receipt', date: D })), 'R20260001');
});

test('a posting and the closing of its month: wholly before it, or refused', async () => {
  // twenty post while one closes; the close locks the same row
  let inside = null;
  const close = db.transaction(async (tx) => {
    await tx.query("SELECT id FROM fund_periods WHERE fund_id = ? AND period = '202612' FOR UPDATE", [w.funds.b]);
    [inside] = await tx.query('SELECT COUNT(*) AS n FROM journal_entries WHERE fund_id = ? FOR SHARE', [w.funds.b]);
    await tx.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND period = '202612'", [w.funds.b]);
  });
  const tried = await Promise.allSettled([...Array.from({ length: 20 }, () => post(entry([[w.acc.stationery, '1.00'], [w.acc.bankB, null, '1.00']], { fundId: w.funds.b }))), close]);
  const refused = tried.filter((t) => t.status === 'rejected');
  assert.ok(refused.every((t) => t.reason.code === 'PERIOD_NOT_OPEN'), refused.map((t) => t.reason.message).join('\n'));
  const [after] = await db.query('SELECT COUNT(*) AS n FROM journal_entries WHERE fund_id = ?', [w.funds.b]);
  assert.equal(after.n, inside.n, 'an entry was posted after the month closed');
  await db.query("UPDATE fund_periods SET status = 'open', open_fund_id = fund_id WHERE fund_id = ? AND period = '202612'", [w.funds.b]);
});

test('a deadlock is tried again, and the work is done once', async () => {
  // two transactions take the two accounts’ rows in opposite orders, then both post
  let tries = 0;
  const meet = async (first, second) => ledger.transaction(async (tx) => {
    tries += 1;
    await tx.query('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [first]);
    await new Promise((r) => { setTimeout(r, 60); });
    await tx.query('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [second]);
    return ledger.post(tx, w.people.approve, entry([[w.acc.surplus, '1.00'], [w.acc.other, null, '1.00']]));
  });
  const done = await Promise.all([meet(w.acc.surplus, w.acc.other), meet(w.acc.other, w.acc.surplus)]);
  assert.ok(done.every((d) => d.posted));
  assert.ok(tries >= 3, `${tries} tries: no deadlock was met`);
  assert.equal(await bal(w.acc.surplus), '2.00');
});

test('after a deadlock nothing more runs on that transaction, so half of the work cannot be committed', async () => {
  const meet = (first, second) => db.transaction(async (tx) => {
    await tx.query('INSERT INTO settings (setting_key, value, description) VALUES (?, 1, 1)', [`half.${first}`]);
    await tx.query('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [first]);
    await new Promise((r) => { setTimeout(r, 60); });
    try {
      await tx.query('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [second]);
    } catch (_) { /* code that swallows the error and goes on */ }
    await tx.query('INSERT INTO settings (setting_key, value, description) VALUES (?, 1, 1)', [`rest.${first}`]);
  });
  const done = await Promise.allSettled([meet(w.acc.surplus, w.acc.other), meet(w.acc.other, w.acc.surplus)]);
  assert.equal(done.filter((d) => d.status === 'rejected' && d.reason.code === 'ER_LOCK_DEADLOCK').length, 1);
  const rows = await db.query("SELECT setting_key FROM settings WHERE setting_key LIKE 'half.%' OR setting_key LIKE 'rest.%'");
  assert.equal(rows.length, 2, 'half of the work of a deadlocked transaction was kept');
});
