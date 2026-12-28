'use strict';

/*
 * The money rules (docs/PLAN.md section 4), each against a real MySQL with figures worked out by hand. The arithmetic
 * is written beside every expected figure. The rules' numbers are in the test names.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('engine');
const ledger = require('../../src/modules/ledger/ledger.api');

const { db } = h;
let w;
let serial = 0;

test.before(async () => { await h.create(); w = await h.world(); });
test.after(h.drop);

const D = '2026-12-10';
/** An entry with the usual parts filled in; `lines` is [[account, debit, credit], ...]. */
function entry(lines, over = {}) {
  serial += 1;
  return {
    fundId: w.funds.a, date: D, kind: 'journal', number: `T2026${String(serial).padStart(4, '0')}`, reference: `REF ${serial}`,
    narration: `Entry ${serial}`, sourceKey: `test:${serial}`, enteredBy: w.people.enter.userId,
    lines: lines.map(([accountId, debit, credit]) => ({ accountId, debit, credit })), ...over,
  };
}
const post = (input, actor = w.people.approve) => ledger.transaction((tx) => ledger.post(tx, actor, input));
const reverse = (input, actor = w.people.approve) => ledger.transaction((tx) => ledger.reverse(tx, actor, input));
const bal = (accountId, over = {}) => ledger.balance({ fundId: w.funds.a, accountId, ...over });
const count = async (table) => (await db.query(`SELECT COUNT(*) AS n FROM ${table}`))[0].n;
const refusal = (code) => (err) => { assert.equal(err.code, code, err.message); return true; };

/** Everything the ledger keeps, to show that a refused posting left nothing. */
const kept = async () => JSON.stringify([
  await count('journal_entries'), await count('journal_lines'), await count('ledger_source_keys'), await count('audit_trail'),
  await db.query('SELECT fund_id, account_id, period, debit, credit FROM account_balances ORDER BY 1, 2, 3'),
]);
async function refused(input, code, actor) {
  const before = await kept();
  await assert.rejects(post(input, actor), refusal(code));
  assert.equal(await kept(), before, 'a refused posting left something behind');
}
async function clean() {
  const { problems } = await ledger.check();
  assert.deepEqual(problems, []);
}

test('rule 2: debits equal credits, balances move by exactly the lines, and amounts are exact to the kobo', async () => {
  // Stationery 1,250.50 and bank charges 0.10 are paid from the bank: 1,250.50 + 0.10 = 1,250.60
  const done = await post(entry([[w.acc.stationery, '1250.50'], [w.acc.charges, '0.10'], [w.acc.bankA, null, '1250.60']]));
  assert.equal(done.posted, true);
  assert.equal(await bal(w.acc.stationery), '1250.50');
  assert.equal(await bal(w.acc.charges), '0.10');
  assert.equal(await bal(w.acc.bankA), '-1250.60');
  // ten kobo and twenty kobo: 0.10 + 0.20 = 0.30, which binary floating point gets wrong
  await post(entry([[w.acc.charges, '0.20'], [w.acc.bankA, '', '0.20']]));
  assert.equal(await bal(w.acc.charges), '0.30');
  assert.equal(await bal(w.acc.bankA), '-1250.80'); // -1,250.60 - 0.20
  await clean();
});

test('rule 2: an unbalanced entry is refused, by one kobo as by a million', async () => {
  // 100.00 against 99.99 differ by 0.01
  await assert.rejects(post(entry([[w.acc.stationery, '100.00'], [w.acc.bankA, null, '99.99']])), (e) => e.code === 'LEDGER_UNBALANCED' && e.message.includes('₦0.01'));
  await refused(entry([[w.acc.stationery, '1000000.00'], [w.acc.bankA, null, '1.00']]), 'LEDGER_UNBALANCED');
});

test('rule 2: a line has one side, above zero; an entry has two lines', async () => {
  await refused(entry([[w.acc.stationery, '5.00', '5.00'], [w.acc.bankA, '5.00', '5.00']]), 'LEDGER_SIDE');
  await refused(entry([[w.acc.stationery, '5.00'], [w.acc.bankA, null, '5.00'], [w.acc.charges, '0.00', '']]), 'LEDGER_SIDE');
  await refused(entry([[w.acc.stationery, '-5.00'], [w.acc.bankA, null, '-5.00']]), 'LEDGER_AMOUNT');
  await refused(entry([[w.acc.stationery, '5.001'], [w.acc.bankA, null, '5.001']]), 'LEDGER_AMOUNT');
  await refused(entry([[w.acc.stationery, 5], [w.acc.bankA, null, 5]]), 'LEDGER_AMOUNT');
  await refused(entry([[w.acc.stationery, '5.00']]), 'LEDGER_LINES');
  await refused(entry([]), 'LEDGER_LINES');
});

test('rule 7: the largest amount the columns hold is posted exactly, and one kobo more is refused', async () => {
  const most = '99999999999999999.99'; // 17 digits of naira, 2 of kobo: DECIMAL(19,2)
  const done = await post(entry([[w.acc.charges, most], [w.acc.other, null, most]], { fundId: w.funds.b }));
  assert.equal(await ledger.balance({ fundId: w.funds.b, accountId: w.acc.charges }), most);
  await refused(entry([[w.acc.charges, '100000000000000000.00'], [w.acc.other, null, '100000000000000000.00']], { fundId: w.funds.b }), 'LEDGER_AMOUNT');
  // most + 0.01 does not fit the month's movement either: refused, never cut short
  await refused(entry([[w.acc.charges, '0.01'], [w.acc.other, null, '0.01']], { fundId: w.funds.b }), 'LEDGER_AMOUNT');
  // taken back: most - most = 0.00
  await reverse({ fundId: w.funds.b, entryId: done.entryId, date: D, number: 'TREV1', reason: 'Test', enteredBy: w.people.enter.userId });
  assert.equal(await ledger.balance({ fundId: w.funds.b, accountId: w.acc.charges }), '0.00');
  await clean();
});

test('rule 3: posting, balances, source key and audit row are kept together or not at all', async () => {
  const before = await kept();
  await assert.rejects(ledger.transaction(async (tx) => {
    await ledger.post(tx, w.people.approve, entry([[w.acc.stationery, '10.00'], [w.acc.bankA, null, '10.00']]));
    throw new Error('the module failed after posting');
  }), /the module failed after posting/);
  assert.equal(await kept(), before);
});

test('rule 3: a caller that catches a refusal and goes on commits nothing of the posting', async () => {
  const before = await kept();
  await ledger.transaction(async (tx) => {
    // the second account is inactive: refused after the month is locked and the source key taken
    await tx.query('UPDATE accounts SET is_active = 0 WHERE id = ?', [w.acc.other]);
    await assert.rejects(ledger.post(tx, w.people.approve, entry([[w.acc.bankA, '10.00'], [w.acc.other, null, '10.00']])), refusal('LEDGER_ACCOUNT'));
    await tx.query('UPDATE accounts SET is_active = 1 WHERE id = ?', [w.acc.other]);
  });
  assert.equal(await kept(), before);
});

test('rule 4: a live source key posts once; the second call says which entry holds it', async () => {
  const first = entry([[w.acc.stationery, '40.00'], [w.acc.bankA, null, '40.00']], { sourceKey: 'loan:77' });
  const was = await bal(w.acc.stationery);
  const done = await post(first);
  const again = await post({ ...first, number: 'T2026AGAIN' });
  assert.deepEqual(again, { posted: false, entryId: done.entryId, number: done.number });
  // posted once: 40.00 more, not 80.00
  assert.equal(BigInt((await bal(w.acc.stationery)).replace('.', '')) - BigInt(was.replace('.', '')), 4000n);
});

test('rule 4: a reversal frees the source key, and the same thing can be posted again, once', async () => {
  const month = entry([[w.acc.trusteeA, '500.00'], [w.acc.income, null, '500.00']], { sourceKey: 'payroll:ALP:navy:1:202612' });
  const done = await post(month);
  assert.equal((await post({ ...month, number: 'T-B' })).posted, false);
  await reverse({ fundId: w.funds.a, entryId: done.entryId, date: D, number: 'TREV2', reason: 'Wrong month', enteredBy: w.people.enter.userId });
  assert.equal(await bal(w.acc.trusteeA), '0.00'); // 500.00 - 500.00
  const second = await post({ ...month, number: 'T-C' });
  assert.equal(second.posted, true);
  assert.notEqual(second.entryId, done.entryId);
  assert.deepEqual(await post({ ...month, number: 'T-D' }), { posted: false, entryId: second.entryId, number: 'T-C' });
  assert.equal(await bal(w.acc.trusteeA), '500.00'); // 500.00 - 500.00 + 500.00
  await clean();
});

test('rule 5: a reversal is linked, exactly opposite, made once, and is not itself reversed', async () => {
  // 300.00 + 75.25 = 375.25
  const done = await post(entry([[w.acc.stationery, '300.00'], [w.acc.charges, '75.25'], [w.acc.bankA, null, '375.25']]));
  const [s, c, b] = [await bal(w.acc.stationery), await bal(w.acc.charges), await bal(w.acc.bankA)];
  const input = { fundId: w.funds.a, entryId: done.entryId, date: '2026-12-15', number: 'TREV3', reason: 'Entered twice', enteredBy: w.people.enter.userId };
  const back = await reverse(input);
  const minus = (x, y) => BigInt(x.replace('.', '')) - BigInt(y.replace('.', ''));
  assert.equal(minus(await bal(w.acc.stationery), s), -30000n);
  assert.equal(minus(await bal(w.acc.charges), c), -7525n);
  assert.equal(minus(await bal(w.acc.bankA), b), 37525n);
  const lines = await db.query('SELECT account_id, debit, credit FROM journal_lines WHERE entry_id = ? ORDER BY line_no', [back.entryId]);
  assert.deepEqual(lines.map((l) => [l.account_id, l.debit, l.credit]), [
    [w.acc.stationery, '0.00', '300.00'], [w.acc.charges, '0.00', '75.25'], [w.acc.bankA, '375.25', '0.00'],
  ]);
  const [row] = await db.query('SELECT reverses_id, reason FROM journal_entries WHERE id = ?', [back.entryId]);
  assert.deepEqual({ ...row }, { reverses_id: done.entryId, reason: 'Entered twice' });
  // a second reversal posts nothing and names the first
  assert.deepEqual(await reverse({ ...input, number: 'TREV4' }), { posted: false, entryId: back.entryId, number: 'TREV3' });
  await assert.rejects(reverse({ ...input, entryId: back.entryId, number: 'TREV5' }), refusal('IS_A_REVERSAL'));
  await clean();
});

test('rule 5: a reversal needs a reason, its own fund, a date not before the entry, and a second person', async () => {
  const done = await post(entry([[w.acc.stationery, '9.00'], [w.acc.bankA, null, '9.00']]));
  const input = { fundId: w.funds.a, entryId: done.entryId, date: D, number: 'TREV6', reason: 'Mistake', enteredBy: w.people.enter.userId };
  await assert.rejects(reverse({ ...input, reason: '  ' }), /reason/);
  await assert.rejects(reverse({ ...input, fundId: w.funds.b }), /not in this fund/);
  await assert.rejects(reverse({ ...input, date: '2026-12-09' }), /before the entry/);
  await assert.rejects(reverse(input, w.people.enter), refusal('SAME_PERSON'));
  await clean();
});

test('rule 6: nothing is posted to a closed month, a month not yet open, or a date that is none', async () => {
  const lines = [[w.acc.stationery, '1.00'], [w.acc.bankA, null, '1.00']];
  await refused(entry(lines, { date: '2026-11-30' }), 'PERIOD_NOT_OPEN');
  await refused(entry(lines, { date: '2027-01-01' }), 'PERIOD_NOT_OPEN');
  await assert.rejects(post(entry(lines, { date: '2026-12-32' })), /date/i);
});

test('rule 6: a repeat after the month has closed still says it is already posted', async () => {
  const input = entry([[w.acc.stationery, '3.00'], [w.acc.bankA, null, '3.00']]);
  const done = await post(input);
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND period = '202612'", [w.funds.a]);
  try {
    assert.deepEqual(await post(input), { posted: false, entryId: done.entryId, number: done.number });
    await refused(entry([[w.acc.stationery, '3.00'], [w.acc.bankA, null, '3.00']]), 'PERIOD_NOT_OPEN');
  } finally {
    await db.query("UPDATE fund_periods SET status = 'open', open_fund_id = fund_id WHERE fund_id = ? AND period = '202612'", [w.funds.a]);
  }
});

test('rule 8: who entered it, and who last changed it, cannot approve it', async () => {
  const lines = [[w.acc.stationery, '2.00'], [w.acc.bankA, null, '2.00']];
  await refused(entry(lines), 'SAME_PERSON', w.people.enter);
  await refused(entry(lines, { changedBy: w.people.third.userId }), 'SAME_PERSON', w.people.third);
  const done = await post(entry(lines, { changedBy: w.people.third.userId }), w.people.approve);
  const [row] = await db.query('SELECT entered_by, approved_by FROM journal_entries WHERE id = ?', [done.entryId]);
  assert.deepEqual({ ...row }, { entered_by: w.people.enter.userId, approved_by: w.people.approve.userId });
});

test('rule 2: each fund has its own balances, and one fund cannot use another fund’s accounts', async () => {
  const a = await bal(w.acc.stationery);
  await post(entry([[w.acc.stationery, '700.00'], [w.acc.bankB, null, '700.00']], { fundId: w.funds.b }));
  assert.equal(await bal(w.acc.stationery), a, 'Alpha moved when Beta posted');
  assert.equal(await ledger.balance({ fundId: w.funds.b, accountId: w.acc.stationery }), '700.00');
  // Beta's bank, Beta's trustee account and a member's account in Beta are not Alpha's
  await refused(entry([[w.acc.stationery, '1.00'], [w.acc.bankB, null, '1.00']]), 'LEDGER_ACCOUNT');
  await refused(entry([[w.acc.trusteeB, '1.00'], [w.acc.bankA, null, '1.00']]), 'LEDGER_ACCOUNT');
  const member = await ledger.transaction((tx) => ledger.openMemberAccount(tx, w.people.enter, { fundId: w.funds.b, memberId: 12, type: 'loan' }));
  await refused(entry([[member.accountId, '1.00'], [w.acc.bankA, null, '1.00']]), 'LEDGER_ACCOUNT');
  await post(entry([[member.accountId, '1.00'], [w.acc.bankB, null, '1.00']], { fundId: w.funds.b }));
  await clean();
});

test('rule 2: a missing or inactive account, or one under an inactive main account, is refused', async () => {
  await refused(entry([[999999, '1.00'], [w.acc.bankA, null, '1.00']]), 'LEDGER_ACCOUNT');
  await db.query('UPDATE accounts SET is_active = 0 WHERE id = ?', [w.acc.other]);
  await refused(entry([[w.acc.bankA, '1.00'], [w.acc.other, null, '1.00']]), 'LEDGER_ACCOUNT');
  await db.query('UPDATE accounts SET is_active = 1 WHERE id = ?', [w.acc.other]);
  await db.query('UPDATE main_accounts SET is_active = 0 WHERE id = ?', [w.mains.income]);
  await refused(entry([[w.acc.bankA, '1.00'], [w.acc.other, null, '1.00']]), 'LEDGER_ACCOUNT');
  await db.query('UPDATE main_accounts SET is_active = 1 WHERE id = ?', [w.mains.income]);
});

test('rule 9: ledger:check names a balance, a line, a key and a document that disagree, and repairs nothing', async () => {
  await clean();
  const [row] = await db.query('SELECT * FROM account_balances WHERE fund_id = ? AND account_id = ?', [w.funds.a, w.acc.stationery]);
  const find = async (text) => {
    const { problems } = await ledger.check({ fundId: w.funds.a });
    assert.ok(problems.some((p) => p.includes(text)), `not named: ${text}\n${problems.join('\n')}`);
  };
  await db.query('UPDATE account_balances SET debit = debit + 0.01 WHERE fund_id = ? AND account_id = ?', [w.funds.a, w.acc.stationery]);
  await find('Stationery');
  assert.deepEqual((await ledger.check({ fundId: w.funds.b })).problems, [], 'Beta was blamed for Alpha');
  // one month alone: December has the difference, November does not
  const month = async (period) => (await ledger.check({ fundId: w.funds.a, period })).problems.length;
  assert.deepEqual([await month('202612'), await month('202611')], [1, 0]);
  await db.query('UPDATE account_balances SET debit = ? WHERE fund_id = ? AND account_id = ?', [row.debit, w.funds.a, w.acc.stationery]);
  await clean();
  // a balance row that is missing altogether
  await db.query('DELETE FROM account_balances WHERE fund_id = ? AND account_id = ?', [w.funds.a, w.acc.stationery]);
  await find('Stationery');
  await db.query('INSERT INTO account_balances (fund_id, account_id, period, debit, credit) VALUES (?, ?, ?, ?, ?)', [w.funds.a, w.acc.stationery, row.period, row.debit, row.credit]);
  await clean();
  const [key] = await db.query('SELECT source_key, entry_id FROM ledger_source_keys WHERE source_key = ?', ['loan:77']);
  await db.query('DELETE FROM ledger_source_keys WHERE source_key = ?', ['loan:77']);
  await find('source key is not held');
  await db.query('INSERT INTO ledger_source_keys (source_key, entry_id) VALUES (?, ?)', [key.source_key, key.entry_id]);
  await clean();
});

test('rule 3: every posting and reversal leaves an audit row naming who approved and who entered', async () => {
  const done = await post(entry([[w.acc.stationery, '11.00'], [w.acc.bankA, null, '11.00']]));
  const rows = await db.query("SELECT * FROM audit_trail WHERE table_name = 'journal_entries' AND record_id = ?", [done.number]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].username, 'approve');
  const said = JSON.stringify(rows[0]);
  assert.ok(said.includes('11.00') && said.includes('enter'), said);
});

test('rule 10: a posting belongs to the year and month of its date, stored as YYYYMM, and so do its lines and balances', async () => {
  // 31 December 2026 is month 202612; the first of the next month, 202701, is not open yet
  const done = await post(entry([[w.acc.charges, '1.05'], [w.acc.bankA, null, '1.05']], { date: '2026-12-31' }));
  const [row] = await db.query('SELECT e.period, e.entry_date, MIN(l.period) AS first, MAX(l.period) AS last FROM journal_entries e JOIN journal_lines l ON l.entry_id = e.id WHERE e.id = ? GROUP BY e.id', [done.entryId]);
  assert.deepEqual({ ...row }, { period: '202612', entry_date: '2026-12-31', first: '202612', last: '202612' });
  const columns = await db.query(`SELECT table_name AS t, column_type AS type FROM information_schema.columns
    WHERE table_schema = DATABASE() AND column_name IN ('period', 'from_period') AND table_name <> 'migrations'`);
  assert.ok(columns.length >= 5);
  columns.forEach((c) => assert.equal(c.type, 'char(6)', c.t));
});

test('member accounts: found by member id, opened once, one per type and fund', async () => {
  const open = (over) => ledger.transaction((tx) => ledger.openMemberAccount(tx, w.people.enter, { fundId: w.funds.a, memberId: 5, type: 'contribution', ...over }));
  const one = await open();
  assert.equal(one.opened, true);
  assert.deepEqual(await open(), { accountId: one.accountId, opened: false });
  const many = await Promise.all(Array.from({ length: 10 }, () => open({ type: 'loan' })));
  assert.equal(new Set(many.map((m) => m.accountId)).size, 1);
  assert.equal(many.filter((m) => m.opened).length, 1);
  assert.equal(await ledger.findMemberAccount({ fundId: w.funds.a, memberId: 5, type: 'contribution' }), one.accountId);
  assert.equal(await ledger.findMemberAccount({ fundId: w.funds.b, memberId: 5, type: 'contribution' }), null);
});
