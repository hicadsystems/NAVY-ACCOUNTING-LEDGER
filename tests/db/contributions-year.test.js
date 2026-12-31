'use strict';

/*
 * A fund collected once a year (contributions.rules.js, Y1 to Y8). Alpha Fund: every active member. Beta Fund: those payroll sends. Both once a
 * year, usually from June, from 2026 on. The ledger's open month is December 2027 throughout, so every payroll month below is posted in another
 * month than its own: the payroll month decides.
 *
 *   class 5   members 1 to 6     class 6   members 7 to 10     a Seaman gives 5,000.00 a year and an Able Seaman 8,000.00; all are Seamen
 *
 * Every figure is worked out by hand beside its step. A row is [the amount due, what came in the month, what came in the year, how it stands].
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness').open('contributions_year');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const { credits } = require('../../src/modules/contributions/contributions.credits');
const service = require('../../src/modules/contributions/contributions.service');

const { db } = h;
let w;
let serial = 0;
const fundOf = (k) => ({ id: w.funds[k], code: k === 'a' ? 'ALP' : 'BET', name: k === 'a' ? 'Alpha Fund' : 'Beta Fund', period: '202712' });
const FIVE = '5000.00';
const all = (ids, amount = FIVE) => Object.fromEntries(ids.map((id) => [id, amount]));
const class5 = [1, 2, 3, 4, 5, 6];
const class6 = [7, 8, 9, 10];

/** What the payroll link does for a class: `sent` { member id: amount }, `late` how much of it is arrears. Answers the document. */
async function takeIn(k, classCode, period, sent, late = {}) {
  serial += 1;
  const sourceKey = `payroll:${k}:${classCode}:${period}:${serial}`;
  const fundId = w.funds[k];
  return ledger.transaction(async (tx) => {
    const items = Object.entries(sent).map(([id, amount]) => ({ memberId: Number(id), amount, arrears: late[id] || '0.00' }));
    const { lines, total } = await credits(tx, w.people.approve, { fundId, period, classCode, sourceKey, items });
    return documents.createPosted(tx, w.people.approve, {
      fundId, kind: 'journal', date: '2027-12-20', reference: 'Payroll', narration: `Contributions ${period}`, sourceKey, enteredBy: w.people.enter.userId, enteredAt: null,
      lines: [{ accountId: k === 'a' ? w.acc.bankA : w.acc.bankB, debit: total, credit: '0.00', memo: '' }, ...lines],
    });
  });
}
const page = async (k, period, query = {}) => service.monthly(fundOf(k), { month: period, ...query }, 100);
const rows = async (k, period, query) => Object.fromEntries((await page(k, period, query)).rows.map((r) => [r.memberId, [r.expected, r.came, r.received, r.status]]));
const says = async (k, period) => (await page(k, period)).meta.year.notes.map((n) => n.text);
const same = (ids, row) => Object.fromEntries(ids.map((id) => [id, row]));
const recordOf = async (id) => (await service.ofMember({ id, ids: [id], class_code: class5.includes(id) ? '5' : '6', rank_id: 1 }));
/** Each test begins with no contribution at all; the people and the amounts as they were. */
async function clean() {
  await db.query('DELETE FROM contribution_receipts');
  await db.query('DELETE FROM contribution_batches');
  await db.query('DELETE FROM payroll_seen');
  await db.query("UPDATE members SET status = 'active', joined_on = NULL, date_left = NULL, class_code = IF(id <= 6, '5', '6')");
  await db.query("DELETE FROM member_ranks WHERE from_date > '1901-01-01'");
}

test.before(async () => {
  await h.create();
  w = await h.world({ first: '202601', period: '202712', members: 10 });
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (1, 'Seaman', 'SM', 1), (2, 'Able Seaman', 'AB', 2)");
  await db.query("INSERT INTO payroll_classes (code, name) VALUES ('5', 'Rate A'), ('6', 'Rate B') ON DUPLICATE KEY UPDATE name = VALUES(name)");
  await db.query("INSERT INTO member_ranks (member_id, from_date, rank_id, rank_text) SELECT id, '1901-01-01', 1, 'SM' FROM members");
  await db.query("UPDATE members SET rank_id = 1");
  for (const f of [w.funds.a, w.funds.b]) {
    const set = (await db.query("INSERT INTO contribution_rate_sets (fund_id, from_period, approved_period, status, entered_by, decided_by, decided_at) VALUES (?, '202601', '202601', 'approved', ?, ?, NOW())", [f, w.people.enter.userId, w.people.approve.userId])).insertId;
    await db.query('INSERT INTO contribution_rates (set_id, rank_id, amount) VALUES (?, 1, 5000), (?, 2, 8000)', [set, set]);
    await db.query("INSERT INTO fund_collections (fund_id, from_year, how, usual_month) VALUES (?, 2026, 'year', 6)", [f]);
  }
  await db.query("UPDATE funds SET contributions_due = 'sent' WHERE id = ?", [w.funds.b]);
});
test.beforeEach(clean);
test.after(h.drop);

test('both funds in June: due once, in June; no other month has anybody due or missing', async () => {
  for (const k of ['a', 'b']) {
    await takeIn(k, '5', '202706', all([1, 2, 3, 4, 5]));
    await takeIn(k, '6', '202706', all(class6));
  }
  const matched = [FIVE, FIVE, FIVE, 'matched'];
  // Alpha: member 6 gave nothing and is missing. Beta: nobody was sent before, so member 6 is not due
  assert.deepEqual(await rows('a', '202706'), { ...same([1, 2, 3, 4, 5, ...class6], matched), 6: [FIVE, '0.00', '0.00', 'missing'] });
  assert.deepEqual(await rows('b', '202706'), same([1, 2, 3, 4, 5, ...class6], matched));
  // Alpha: 10 x 5,000.00 due, 9 x 5,000.00 came
  const { meta } = await page('a', '202706');
  assert.deepEqual([meta.expected, meta.received, meta.difference, meta.came, meta.how, meta.counts], ['50000.00', '45000.00', '-5000.00', '45000.00', 'year', { matched: 9, short: 0, over: 0, missing: 1, different: 1, twice: 0, counted: 0, alone: 0 }]);
  assert.deepEqual(await says('a', '202706'), ['Alpha Fund was collected in June 2027.']);
  for (const p of ['202701', '202705', '202707', '202712']) assert.deepEqual([p, await rows('a', p)], [p, {}]);
  assert.deepEqual(await says('a', '202709'), ['Alpha Fund was collected in June 2027. Nothing came in September 2027.']);
});

test('one fund in June and the other in August, each by itself; and a year without the one', async () => {
  await takeIn('b', '5', '202606', all(class5)); // the year before: Beta alone
  await takeIn('a', '5', '202706', all(class5));
  await takeIn('b', '5', '202708', all(class5));
  assert.deepEqual([await says('a', '202708'), await says('b', '202708')].map((s) => s[0]), ['Alpha Fund was collected in June 2027. Nothing came in August 2027.', 'Beta Fund was collected in August 2027.']);
  assert.deepEqual([Object.keys(await rows('a', '202708')).length, Object.keys(await rows('b', '202706')).length, (await rows('b', '202708'))[1]], [0, 0, [FIVE, FIVE, FIVE, 'matched']]);
  // in 2026 Alpha was not collected: nobody was due in any month of it, and the year says so
  for (const p of ['202606', '202612']) assert.deepEqual([await rows('a', p), await says('a', p)], [{}, ['Alpha Fund was not collected in 2026.']]);
  assert.equal(await service.yearLine(w.funds.a), null);
});

test('the dashboard’s line: a year that has had none yet, and none once there is one', async () => {
  assert.equal(await service.yearLine(w.funds.a), 'Alpha Fund has not been collected in 2027, and the year ends with this month.');
  const open = (p) => db.query('UPDATE fund_periods SET status = IF(period = ?, "open", "closed"), open_fund_id = IF(period = ?, fund_id, NULL) WHERE fund_id = ? ORDER BY period = ?', [p, p, w.funds.a, p]);
  const at = async (p) => { await open(p); return service.yearLine(w.funds.a); };
  try {
    assert.deepEqual([await at('202705'), await at('202706')], ['Alpha Fund was not collected in 2026.', 'Alpha Fund has not been collected in 2027. It usually comes from June.']);
    await open('202712');
    await takeIn('a', '6', '202606', all(class6)); // one class is a collection of the year
    assert.deepEqual([await at('202705'), await at('202706')], [null, 'Alpha Fund has not been collected in 2027. It usually comes from June.']);
  } finally { await open('202712'); }
});

test('a collection in March is one, with a note that it is before June', async () => {
  await takeIn('a', '5', '202703', all(class5));
  assert.deepEqual((await rows('a', '202703'))[1], [FIVE, FIVE, FIVE, 'matched']);
  assert.deepEqual(await says('a', '202703'), ['Alpha Fund was collected in March 2027.', 'Not collected yet in 2027: Rate B.', 'March 2027 is before June, the month it is usually expected from.']);
});

test('one class in June and another in July: each is due in its own month and missing in no other', async () => {
  await takeIn('a', '5', '202706', all([1, 2, 3, 4, 5]));
  assert.deepEqual(Object.keys(await rows('a', '202706')), ['1', '2', '3', '4', '5', '6']); // nobody of class 6 yet
  await takeIn('a', '6', '202707', all([7, 8, 9]));
  assert.deepEqual((await rows('a', '202706'))[6], [FIVE, '0.00', '0.00', 'missing']);
  assert.deepEqual(await rows('a', '202707'), { ...same([7, 8, 9], [FIVE, FIVE, FIVE, 'matched']), 10: [FIVE, '0.00', '0.00', 'missing'] });
  assert.deepEqual(await says('a', '202707'), ['Alpha Fund was collected in June 2027 (Rate A) and July 2027 (Rate B).']);
});

test('left out in June and deducted in July: short of nothing, seen in June, and July shows what came', async () => {
  await takeIn('a', '5', '202706', { ...all([1, 2, 3, 4]), 5: '2000.00' });
  const june = async () => { const r = await rows('a', '202706'); return [r[5], r[6]]; };
  assert.deepEqual(await june(), [[FIVE, '2000.00', '2000.00', 'short'], [FIVE, '0.00', '0.00', 'missing']]);
  await takeIn('a', '5', '202707', { 5: '3000.00', 6: FIVE });
  // 2,000.00 + 3,000.00, and 0.00 + 5,000.00
  assert.deepEqual(await june(), [[FIVE, '2000.00', FIVE, 'matched'], [FIVE, '0.00', FIVE, 'matched']]);
  // in July nobody is due. Member 5 has something in both months, which is said; it comes to no more than what is due, which is said too
  assert.deepEqual(await rows('a', '202707'), { 5: [null, '3000.00', FIVE, 'twice'], 6: [null, FIVE, FIVE, 'counted'] });
  const { meta, rows: list } = await page('a', '202707');
  assert.deepEqual([meta.expected, meta.received, meta.came, meta.counts.missing], ['0.00', '0.00', '8000.00', 0]);
  assert.deepEqual([meta.year.twice.members, meta.year.twice.within], [1, 1]);
  assert.deepEqual(list.map((r) => r.note), ['Collected from in June 2027 too, and no more than the amount in the year', 'Counts for the collection of June 2027']);
  assert.deepEqual((await page('a', '202706')).meta.difference, '0.00'); // 6 x 5,000.00 due, 4 x 5,000.00 + 5,000.00 + 5,000.00 came
});

test('the code left Active: everybody comes again in July, and it is said first, with who and from when', async () => {
  await takeIn('a', '5', '202706', all(class5));
  await takeIn('a', '5', '202707', all([1, 2, 3, 4, 5]));
  assert.deepEqual(await rows('a', '202707'), same([1, 2, 3, 4, 5], [null, FIVE, '10000.00', 'twice']));
  const july = await page('a', '202707');
  assert.deepEqual([july.meta.year.twice.text, july.meta.counts.twice, july.meta.counts.different], ['5 members have been collected from already in June 2027.', 5, 5]);
  // June is still the collection: five gave 10,000.00 in the year and are over by 5,000.00, and member 6 is not
  const june = await rows('a', '202706');
  assert.deepEqual([june[1], june[6]], [[FIVE, FIVE, '10000.00', 'over'], [FIVE, FIVE, FIVE, 'matched']]);
  assert.deepEqual(Object.keys(await rows('a', '202706', { status: 'twice' })), ['1', '2', '3', '4', '5']);
  assert.equal((await page('a', '202706')).meta.year.twice.text, '5 members were collected from in July 2027 too.');
  // on the list of what is different they stand before the others
  await takeIn('a', '6', '202707', all([8, 9, 10]));
  const list = (await service.discrepancies(fundOf('a'), { month: '202707' }, 100)).rows.map((r) => [r.memberId, r.status]);
  assert.deepEqual(list, [[1, 'twice'], [2, 'twice'], [3, 'twice'], [4, 'twice'], [5, 'twice'], [7, 'missing']]);
});

test('one person’s line is not their class’s collection: it is shown, and nobody else is missing', async () => {
  await takeIn('a', '5', '202702', { 3: FIVE });
  assert.deepEqual(await rows('a', '202702'), { 3: [null, FIVE, FIVE, 'alone'] });
  assert.deepEqual(await says('a', '202702'), [
    'Alpha Fund has not been collected in 2027. It usually comes from June.',
    '1 member of Rate A had something in February 2027, out of 6 who are due. That is not taken for the class’s collection, so nobody else is said to be missing.',
  ]);
  // June is the collection, and February counts for it: member 3 is short of nothing without a June line, and collected twice with one
  await takeIn('a', '5', '202706', all([1, 2, 4, 5, 6]));
  assert.deepEqual([(await rows('a', '202706'))[3], (await rows('a', '202702'))[3]], [[FIVE, '0.00', FIVE, 'matched'], [null, FIVE, FIVE, 'counted']]);
  await takeIn('a', '5', '202706', { 3: FIVE }); // a second part of the same June
  assert.deepEqual([(await rows('a', '202706'))[3], (await page('a', '202706')).meta.year.twice.text], [[FIVE, FIVE, '10000.00', 'over'], '1 member has been collected from already in February 2027.']);
});

test('arrears, before the collection and after it: shown, and neither a collection, nor twice, nor anybody’s amount', async () => {
  await takeIn('a', '5', '202702', all([1, 2, 3, 4], '700.00'), all([1, 2, 3, 4], '700.00')); // four of six: still no collection
  assert.deepEqual(await rows('a', '202702'), same([1, 2, 3, 4], [null, '0.00', '0.00', 'arrears']));
  assert.deepEqual(await says('a', '202702'), ['Alpha Fund has not been collected in 2027. It usually comes from June.']);
  // in June member 1 has 5,000.00 and 300.00 of arrears in one posting, and member 2 has arrears alone
  await takeIn('a', '5', '202706', { ...all([3, 4, 5, 6]), 1: '5300.00', 2: '300.00' }, { 1: '300.00', 2: '300.00' });
  await takeIn('a', '5', '202709', { 5: '700.00' }, { 5: '700.00' });
  const june = await page('a', '202706');
  const row = (id) => { const r = june.rows.find((x) => x.memberId === id); return [r.expected, r.came, r.arrears, r.status, r.twice, r.note]; };
  assert.deepEqual([row(1), row(2), row(5)], [[FIVE, FIVE, '300.00', 'matched', false, 'Arrears of 300.00, not counted'], [FIVE, '0.00', '300.00', 'missing', false, 'Nothing came in the year. Arrears of 300.00, not counted'], [FIVE, FIVE, '0.00', 'matched', false, '']]);
  // 30,000.00 due, 25,000.00 came for the year, and 600.00 of arrears: 25,600.00 was posted
  assert.deepEqual([june.meta.expected, june.meta.received, june.meta.came, june.meta.arrears, june.meta.counts.arrears], ['30000.00', '25000.00', '25000.00', '600.00', 2]);
  assert.deepEqual(await rows('a', '202709'), { 5: [null, '0.00', FIVE, 'arrears'] });
  assert.deepEqual([await says('a', '202709'), (await page('a', '202709')).meta.year.twice.members], [['Alpha Fund was collected in June 2027. Only arrears came in September 2027.', 'Not collected yet in 2027: Rate B.'], 0]);
  // in Beta, of those payroll sends, arrears make nobody due
  await takeIn('b', '5', '202702', all([1, 2, 3], '700.00'), all([1, 2, 3], '700.00'));
  await takeIn('b', '5', '202706', all([4, 5]));
  assert.deepEqual(Object.keys(await rows('b', '202706')), ['4', '5']);
  assert.equal((await recordOf(1)).find((f) => f.fund === 'Beta Fund').isDue, false);
});

test('who joins or leaves in the month before the collection, in it, and after it', async () => {
  await db.query("UPDATE members SET date_left = '2027-05-31', status = 'left' WHERE id = 1"); // before: not due
  await db.query("UPDATE members SET date_left = '2027-06-10', status = 'left' WHERE id = 2"); // in it: due whole
  await db.query("UPDATE members SET date_left = '2027-07-01', status = 'left' WHERE id = 3"); // after: due
  await db.query("UPDATE members SET joined_on = '2027-05-31' WHERE id = 7");
  await db.query("UPDATE members SET joined_on = '2027-06-30' WHERE id = 8"); // on its last day: due whole
  await db.query("UPDATE members SET joined_on = '2027-07-01' WHERE id = 9"); // after: not due in this year
  await takeIn('a', '5', '202706', all([4, 5, 6]));
  await takeIn('a', '6', '202706', all([10, 7]));
  assert.deepEqual(Object.entries(await rows('a', '202706')).map(([id, r]) => [id, r[3]]), [['2', 'missing'], ['3', 'missing'], ['4', 'matched'], ['5', 'matched'], ['6', 'matched'], ['7', 'matched'], ['8', 'missing'], ['10', 'matched']]);
  // member 9 is deducted in July all the same: shown in July for what it is, and June does not call it over
  await takeIn('a', '6', '202707', { 8: FIVE, 9: FIVE });
  const july = (await page('a', '202707')).rows.map((r) => [r.memberId, r.status, r.note]);
  assert.deepEqual(july, [[8, 'counted', 'Counts for the collection of June 2027'], [9, 'alone', 'Not due in the collection of June 2027']]);
  assert.deepEqual([(await rows('a', '202706'))[8], (await rows('a', '202706'))[9]], [[FIVE, '0.00', FIVE, 'matched'], undefined]);
});

test('a promotion between June and July: the rank is that of the month the class was collected in', async () => {
  await db.query("INSERT INTO member_ranks (member_id, from_date, rank_id, rank_text) VALUES (1, '2027-07-01', 2, 'AB'), (7, '2027-07-01', 2, 'AB'), (6, '2027-07-01', 2, 'AB')");
  await takeIn('a', '5', '202706', all([1, 2, 3, 4, 5]));
  await takeIn('a', '5', '202707', { 6: FIVE }); // left out in June, a Seaman then: 5,000.00 is all of it
  await takeIn('a', '6', '202707', { ...all([8, 9, 10]), 7: FIVE }); // collected in July, an Able Seaman by then: 8,000.00
  const [june, july] = [await rows('a', '202706'), await rows('a', '202707')];
  assert.deepEqual([june[1], june[6], july[7], july[8]], [[FIVE, FIVE, FIVE, 'matched'], [FIVE, '0.00', FIVE, 'matched'], ['8000.00', FIVE, FIVE, 'short'], [FIVE, FIVE, FIVE, 'matched']]);
});

test('whoever was collected from with one class and is in another now belongs to the collection they were in', async () => {
  await takeIn('a', '5', '202706', all(class5));
  await db.query("UPDATE members SET class_code = '6' WHERE id = 1"); // moved in the ledger’s July
  await takeIn('a', '6', '202708', all([7, 8, 9]));
  assert.deepEqual([(await rows('a', '202706'))[1], (await rows('a', '202708'))[1], (await rows('a', '202708'))[10]], [[FIVE, FIVE, FIVE, 'matched'], undefined, [FIVE, '0.00', '0.00', 'missing']]);
  // and with the new class again: twice
  await takeIn('a', '6', '202708', { 1: FIVE });
  assert.deepEqual([(await rows('a', '202706'))[1][3], (await rows('a', '202708'))[1]], ['over', [null, FIVE, '10000.00', 'twice']]);
});

test('a year against the collection before it, whichever year that was; never against a month', async () => {
  await takeIn('b', '5', '202606', all([1, 2, 3]));
  await takeIn('b', '5', '202705', { 1: FIVE, 2: '5000.00', 4: FIVE, 5: '1000.00' });
  await takeIn('b', '5', '202707', { 5: FIVE });
  const { rows: list, meta } = await page('b', '202705');
  assert.equal(meta.year.before, 2026);
  // 3 was sent in 2026 and is missing: 0.00 less 5,000.00. 4 is new: 5,000.00 less nothing. 5 gave 1,000.00 + 5,000.00
  assert.deepEqual(list.map((r) => [r.memberId, r.received, r.previous, r.status, r.note]), [
    [1, FIVE, FIVE, 'matched', ''], [2, FIVE, FIVE, 'matched', ''], [3, '0.00', FIVE, 'missing', 'Nothing came in the year'], [4, FIVE, '0.00', 'matched', 'Changed from the collection before by +5,000.00'], [5, '6000.00', '0.00', 'over', 'Collected from in July 2027 too'],
  ]);
  // Alpha: nothing before, so there is nothing to compare with
  await takeIn('a', '5', '202706', all(class5));
  assert.deepEqual([(await page('a', '202706')).meta.year.before, (await page('a', '202706')).rows[0].previous], [null, null]);
});

test('those payroll sends are due from the first year a contribution of theirs stands in', async () => {
  await takeIn('b', '5', '202606', all([1, 2, 3]));
  await takeIn('b', '5', '202706', all([1, 2, 4]));
  assert.deepEqual(Object.keys(await rows('b', '202606')), ['1', '2', '3']); // 4 was not sent in 2026
  assert.deepEqual(Object.entries(await rows('b', '202706')).map(([id, r]) => `${id} ${r[3]}`), ['1 matched', '2 matched', '3 missing', '4 matched']);
  await takeIn('b', '5', '202709', { 5: FIVE }); // first sent after the collection of the same year: due in it
  assert.deepEqual((await rows('b', '202706'))[5], [FIVE, '0.00', FIVE, 'matched']);
});

test('a reversed June is no collection: what comes in August is, and a June that stands again takes it back', async () => {
  const doc = await takeIn('a', '5', '202706', all(class5));
  await ledger.transaction((tx) => documents.createReversal(tx, w.people.approve, { fundId: w.funds.a, documentId: doc.id, date: '2027-12-21', reason: 'Wrong file', enteredBy: w.people.enter.userId, enteredAt: new Date() }));
  assert.deepEqual([await rows('a', '202706'), await says('a', '202706')], [{}, ['Alpha Fund has not been collected in 2027. It usually comes from June.']]);
  await takeIn('a', '5', '202708', all(class5));
  assert.deepEqual([(await rows('a', '202708'))[1], (await page('a', '202708')).meta.year.twice.members], [[FIVE, FIVE, FIVE, 'matched'], 0]);
  await takeIn('a', '5', '202706', all([1, 2, 3, 4]));
  assert.deepEqual([(await rows('a', '202706'))[1], (await rows('a', '202706'))[5], (await rows('a', '202708'))[1], (await rows('a', '202708'))[5]], [[FIVE, FIVE, '10000.00', 'over'], [FIVE, '0.00', FIVE, 'matched'], [null, FIVE, '10000.00', 'twice'], [null, FIVE, FIVE, 'counted']]);
});

test('a June whose IPPIS part has not come: whoever gave is compared, and nobody is missing until it is there', async () => {
  await db.query("INSERT INTO payroll_seen (class_code, period, state, reason, navy_lines, ippis_lines, seen_at) VALUES ('5', '202706', 'ready', '', 3, 0, NOW())"); // payroll has the month, and it is not all posted
  await takeIn('a', '5', '202706', { ...all([1, 2]), 3: '4000.00' });
  assert.deepEqual(Object.entries(await rows('a', '202706')).map(([id, r]) => `${id} ${r[3]}`), ['1 matched', '2 matched', '3 short', '4 not-taken', '5 not-taken', '6 not-taken']);
  assert.deepEqual([(await page('a', '202706')).meta.expected, (await page('a', '202706')).meta.expectedAll], ['15000.00', '30000.00']);
  await takeIn('a', '5', '202706', all([4, 5]));
  await db.query('DELETE FROM payroll_seen');
  assert.deepEqual(Object.entries(await rows('a', '202706')).map(([id, r]) => `${id} ${r[3]}`), ['1 matched', '2 matched', '3 short', '4 matched', '5 matched', '6 missing']);
  assert.equal((await page('a', '202706')).meta.year.twice.members, 0); // two parts of one month are not two collections
});

test('every month until 2026 and once a year from 2027: the past stays as it was, and January 2028 is compared with no year', async () => {
  const say = (list) => db.query('DELETE FROM fund_collections WHERE fund_id = ?', [w.funds.a]).then(() => (list.length ? db.query('INSERT INTO fund_collections (fund_id, from_year, how, usual_month) VALUES ?', [list.map((r) => [w.funds.a, ...r])]) : null));
  await takeIn('a', '5', '202611', all(class5));
  await takeIn('a', '5', '202612', all([1, 2, 3, 4], '4000.00'));
  await takeIn('a', '5', '202706', all([1, 2, 3, 4, 5]));
  const past = async () => [await page('a', '202611'), await page('a', '202612')].map((p) => JSON.stringify([p.rows, p.meta.counts, p.meta.expected, p.meta.received, p.meta.how, p.meta.year]));
  try {
    await say([]); // every month
    const was = await past();
    // class 6 has brought nothing in December and is not taken; of class 5 four are short and two missing
    const december = Object.entries(await rows('a', '202612')).map(([id, r]) => `${id} ${r[3]}`);
    assert.deepEqual(december, ['1 short', '2 short', '3 short', '4 short', '5 missing', '6 missing', '7 not-taken', '8 not-taken', '9 not-taken', '10 not-taken']);
    assert.deepEqual([(await rows('a', '202707'))[1], (await page('a', '202612')).rows[0].previous], [[FIVE, '0.00', null, 'not-taken'], FIVE]);
    await say([[2027, 'year', 6]]);
    assert.deepEqual(await past(), was);
    assert.deepEqual([await rows('a', '202707'), (await rows('a', '202706'))[6], (await page('a', '202706')).rows[0].previous], [{}, [FIVE, '0.00', '0.00', 'missing'], null]);
    await say([[2027, 'month', null]]);
    assert.deepEqual(await past(), was);
    await say([[2026, 'year', 6], [2027, 'month', null]]);
    await takeIn('a', '5', '202701', all(class5));
    assert.deepEqual([(await page('a', '202701')).meta.how, (await page('a', '202701')).rows[0].previous, (await page('a', '202612')).meta.how], ['month', null, 'year']);
  } finally { await say([[2026, 'year', 6]]); }
});

test('a member’s record: the collections they are due in and the months something came, in both funds', async () => {
  await takeIn('a', '5', '202606', all(class5));
  await takeIn('a', '5', '202706', all([1, 2, 3, 4, 5]));
  await takeIn('a', '5', '202707', { 1: FIVE });
  await takeIn('b', '5', '202708', all([2, 3]));
  const of = async (id) => (await recordOf(id)).map((f) => [f.fund, f.how, f.year, f.isDue, f.amount, f.months.map((r) => `${r.month} ${r.expected} ${r.came} ${r.received} ${r.status}`)]);
  assert.deepEqual(await of(1), [
    ['Alpha Fund', 'year', { year: 2027, usual: 6, collected: 'June 2027' }, true, FIVE, ['202707 null 5000.00 10000.00 twice', '202706 5000.00 5000.00 10000.00 over', '202606 5000.00 5000.00 5000.00 matched']],
    ['Beta Fund', 'year', { year: 2027, usual: 6, collected: null }, false, null, []],
  ]);
  assert.deepEqual((await of(6))[0][5], ['202706 5000.00 0.00 0.00 missing', '202606 5000.00 5000.00 5000.00 matched']);
  assert.deepEqual((await of(2))[1].slice(3), [true, FIVE, ['202708 5000.00 5000.00 5000.00 matched']]);
});

test('two records of one member become one: their June and July are one member’s, and are twice', async () => {
  const receipts = require('../../src/modules/contributions/contributions.receipts.repo'); // eslint-disable-line global-require
  await takeIn('a', '5', '202706', { ...all([1, 2, 3]), 4: '5700.00' }, { 4: '700.00' });
  await takeIn('a', '5', '202707', { 5: FIVE });
  await db.transaction((tx) => receipts.giveReceipts(5, 4, tx.connection));
  assert.deepEqual([(await rows('a', '202707')), (await rows('a', '202706'))[4]], [{ 4: [null, FIVE, '10000.00', 'twice'] }, [FIVE, FIVE, '10000.00', 'over']]);
  assert.equal((await page('a', '202706')).rows.find((r) => r.memberId === 4).arrears, '700.00');
});
