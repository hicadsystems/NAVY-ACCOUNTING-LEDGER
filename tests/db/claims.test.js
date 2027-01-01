'use strict';

/*
 * Claims and NAVIP over the real routes, with the figures worked out by hand (docs/waves/wave-8-claims-navip.md, Tests and finish).
 *
 * Alpha Fund is the NAVIP fund (collected once a year, so Pay Per-Rank holds the year's amount), Beta the Dependant Fund, and Welfare a
 * fund that only lends. Each pays claims from its own bank; Claims Paid to Members is 5010-0003.
 *
 *   NAVIP    AB from 01/03/2021, LS from 01/07/2023, left 01/10/2024. AB 22 x 2,000 = 44,000 and 6 x 2,500 = 15,000; LS 15 x 3,000 = 45,000.
 *            Sum 104,000.00, 12% 12,480.00, payout 116,480.00
 *   paying   balance 96,000: member 96,000 and Claims Paid 20,480, bank 116,480. Balance 130,000: member 116,480, bank 116,480, 13,520 stays
 *   DPF      150,000.00 for one dependant of an LS; against a balance of 24,000: member 24,000 and Claims Paid 126,000
 *   Discharge  NAVIP 96,000 and DPF 24,000, a Welfare loan of 45,500.50: due 74,499.50; the 10% shown, 12,000.00, not paid
 *   Death    111,666.67 at 40%, 30%, 30%: 44,666.67, 33,500.00, 33,500.00
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const h = require('./harness').open('claims');
const { start } = require('./api');
const clock = require('../../src/shared/clock');
const money = require('../../src/shared/money');
const ledger = require('../../src/modules/ledger/ledger.api');
const documents = require('../../src/modules/documents/documents.service');
const loans = require('../../src/modules/loans/loans.api');
const { check } = require('../../src/modules/claims/claims.check');

let today = '2027-01-15';
clock.today = () => today;

const { db } = h;
let w;
let app;
let ada; // enters
let ben; // approves
let cal; // approves, and is member 1
let dee; // approves too
let nobody; // may do nothing of claims
const t = {}; // the claim types
const acc = {};
let wel; // the Welfare fund
let key = 0;
const CLAIMS = ['claims.register:view', 'claims.register:add', 'claims.register:approve', 'claims.payments:view', 'claims.payments:add', 'claims.payments:approve', 'claims.types:view', 'claims.types:add', 'claims.types:edit', 'claims.types:approve',
  'claims.reports:view', 'navip.records:view', 'navip.records:add', 'navip.records:edit', 'navip.reports:view', 'accounts.documents:view'];
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body.data; };
const no = (r, status, code) => assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code], JSON.stringify(r.body));
const bal = async (accountId, fundId) => ledger.balance({ fundId, accountId });
const member = async (fundId, memberId, type = 'contribution') => { const id = await ledger.findMemberAccount({ fundId, memberId, type }); return id ? bal(id, fundId) : null; };

/** A member's balance, as payroll would have credited it: debit the trustee, credit the member. */
async function credit(fundId, trustee, memberId, amount, type = 'contribution') {
  key += 1;
  await ledger.transaction(async (tx) => {
    const accountId = await ledger.openMemberAccount(tx, w.people.approve, { fundId, memberId, type });
    const lines = type === 'contribution'
      ? [{ accountId: trustee, debit: amount, credit: '0.00' }, { accountId: accountId.accountId, debit: '0.00', credit: amount }]
      : [{ accountId: accountId.accountId, debit: amount, credit: '0.00' }, { accountId: trustee, debit: '0.00', credit: amount }];
    await documents.createPosted(tx, w.people.approve, { fundId, kind: 'journal', date: '2027-01-02', reference: `T${key}`, narration: 'Test balance', sourceKey: `test:${key}`, enteredBy: w.people.enter.userId, lines });
  });
}
/** A loan owed, as the old books bring it: the register's loan and the ledger's balance. */
async function owes(memberId, amount) {
  await credit(wel.id, wel.trustee, memberId, amount, 'loan');
  return ledger.transaction((tx) => loans.bringIn(tx, w.people.approve, { memberId, typeId: wel.type, amount, rate: '0', months: 12, owed: amount, effectiveOn: '2026-06-01', batch: 'OLD', remarks: '' }));
}
const claim = async (id, who = ada) => ok(await who.get(`/api/claims/${id}`));
const apply = async (body, who = ada) => ok(await who.post('/api/claims', { date: today, reason: 'Retirement', bankId: 1, accountNumber: '0123456789', ...body }), 201).id;
const approveClaim = async (id, who = ben, over = {}) => { const c = await claim(id, who); return who.post(`/api/claims/${id}/approve`, { version: c.version, seen: c.working.seen, ...over }); };
let cheque = 100;
const pay = async (claimIds, over = {}) => ok(await ada.post('/api/claims/payments', { claimIds, batch: claimIds.length > 1 ? `B${cheque}` : '', chequeNumber: `CHQ${cheque += 1}`, chequeDate: today, ...over }), 201).id;
const approvePay = async (id, who = ben, over = {}) => { const p = ok(await who.get(`/api/claims/payments/${id}`)); return who.post(`/api/claims/payments/${id}/approve`, { version: p.version, seen: p.willPost.seen, ...over }); };
const linesOf = async (claimId) => {
  const c = await claim(claimId);
  const out = {};
  for (const d of c.documents) out[d.fund] = (await db.query('SELECT a.code, l.debit, l.credit, l.memo FROM document_lines l JOIN accounts a ON a.id = l.account_id JOIN documents d ON d.id = l.document_id WHERE d.number = ? AND d.fund_id = (SELECT id FROM funds WHERE name = ?) ORDER BY l.id', [d.number, d.fund])).map((l) => [l.code || 'member', l.debit, l.credit]);
  return out;
};

async function sound() {
  const c = await check();
  assert.deepEqual(c.differences, []);
  for (const f of [w.funds.a, w.funds.b, wel.id]) assert.deepEqual((await ledger.check({ fundId: f })).problems, [], 'the ledger agrees with itself');
}

test.before(async () => {
  await h.create();
  w = await h.world({ first: '202611', period: '202701' });
  await db.query("INSERT INTO ref_rank (id, name, code, sort_order) VALUES (4, 'Able Seaman', 'AB', 4), (5, 'Leading Seaman', 'LS', 5), (7, 'Warrant Officer', 'WO', 7)");
  await db.query("UPDATE members SET rank_id = 5, date_left = '2024-10-01', status = 'left' WHERE id IN (1, 2, 6, 7, 8)");
  await db.query('UPDATE members SET rank_id = 5 WHERE id IN (3, 4)');
  await db.query('UPDATE members SET rank_id = 7 WHERE id = 5');
  await db.query("INSERT INTO ref_bank (id, name, code) VALUES (1, 'Demo Bank', '01'), (2, 'Other Bank', '02')");
  // Welfare: a fund that lends, with its own bank and trustee, and a loan type
  const main = (code, name) => db.query('INSERT INTO main_accounts (code, name, kind, balance_sheet_line_id) VALUES (?, ?, ?, (SELECT id FROM balance_sheet_lines LIMIT 1))', [code, name, 'gl']);
  const loanMain = (await main('1330', 'Members Loans W')).insertId;
  const account = async (m, serial, code, name) => (await db.query('INSERT INTO accounts (main_id, serial, code, name) VALUES (?, ?, ?, ?)', [m, serial, code, name])).insertId;
  const bankW = await account(w.mains.bank, 3, '1010-0003', 'Welfare Bank');
  const trusteeW = await account(w.mains.trustee, 3, '1020-0003', 'Welfare Trustee');
  acc.cost = await account(w.mains.expense, 3, '5010-0003', 'Claims Paid to Members');
  const welId = (await db.query(`INSERT INTO funds (code, name, started_on, loan_main_id, bank_account_id, trustee_account_id, income_account_id, interest_account_id, surplus_account_id) VALUES ('WEL', 'Welfare Fund', '2026-01-01', ?, ?, ?, ?, ?, ?)`, [loanMain, bankW, trusteeW, w.acc.income, w.acc.income, w.acc.surplus])).insertId;
  for (const [p, open] of [['202611', 0], ['202612', 0], ['202701', 1]]) await db.query('INSERT INTO fund_periods (fund_id, open_fund_id, period, status) VALUES (?, ?, ?, ?)', [welId, open ? welId : null, p, open ? 'open' : 'closed']);
  const typeW = (await db.query("INSERT INTO loan_types (code, name, fund_id, months, pay_codes, is_active) VALUES ('WLF', 'Welfare Loan', ?, 12, '', 1)", [welId])).insertId;
  wel = { id: welId, bank: bankW, trustee: trusteeW, type: typeW };
  // Alpha is collected once a year from 2021: its Pay Per-Rank is the year's amount
  await db.query("INSERT INTO fund_collections (fund_id, from_year, how, usual_month) VALUES (?, 2021, 'year', 6)", [w.funds.a]);
  for (const [from, ab, ls] of [['202101', '24000.00', '36000.00'], ['202301', '30000.00', '36000.00']]) {
    const s = (await db.query("INSERT INTO contribution_rate_sets (fund_id, from_period, status, entered_by, decided_by, approved_period) VALUES (?, ?, 'approved', ?, ?, ?)", [w.funds.a, from, w.people.enter.userId, w.people.approve.userId, from])).insertId;
    await db.query('INSERT INTO contribution_rates (set_id, rank_id, amount) VALUES (?, 4, ?), (?, 5, ?)', [s, ab, s, ls]);
  }
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: CLAIMS });
  ben = await app.person({ username: 'ben', fund: w.funds.a, may: CLAIMS });
  cal = await app.person({ username: 'cal', fund: w.funds.a, may: CLAIMS, memberId: 1 });
  dee = await app.person({ username: 'dee', fund: w.funds.a, may: CLAIMS });
  nobody = await app.person({ username: 'nobody', fund: w.funds.a, may: ['accounts.documents:view'] });
  // every bank holds enough
  for (const [fundId, bank] of [[w.funds.a, w.acc.bankA], [w.funds.b, w.acc.bankB], [welId, bankW]]) {
    await ledger.transaction((tx) => documents.createPosted(tx, w.people.approve, { fundId, kind: 'journal', date: '2027-01-01', reference: 'START', narration: 'To begin with', sourceKey: `test:start:${fundId}`, enteredBy: w.people.enter.userId, lines: [{ accountId: bank, debit: '10000000.00', credit: '0.00' }, { accountId: w.acc.surplus, debit: '0.00', credit: '10000000.00' }] }));
  }
});
test.after(async () => { if (app) await app.stop(); await require('../../src/shared/printouts').close(); await h.drop(); }); // eslint-disable-line global-require

test('Claim Type: a type, its figures and a fund’s accounts, each entered by one person and approved by another', async () => {
  const fields = async (r) => { assert.equal(r.status, 422, JSON.stringify(r.body)); return Object.keys(r.body.error.fields).sort(); };
  assert.deepEqual(await fields(await ada.post('/api/claims/types', {})), ['calculation', 'code', 'name']);
  assert.deepEqual(await fields(await ada.post('/api/claims/types', { code: 'XX', name: 'X', calculation: 'navip' })), ['fundId']);
  assert.deepEqual(await fields(await ada.post('/api/claims/types', { code: 'XX', name: 'X', calculation: 'navip', fundId: wel.id })), ['fundId'], 'a fund with no contributions');
  for (const [code, name, calculation, fundId, oldCode] of [['NVP', 'NAVIP Claim', 'navip', w.funds.a, '10'], ['DPF', 'Dependant Fund Claim', 'dependant', w.funds.b, '20'], ['DIS', 'Discharge Claim', 'discharge', null, '']]) {
    const { id } = ok(await ada.post('/api/claims/types', { code, name, calculation, fundId, oldCode }), 201);
    no(await ada.post(`/api/claims/types/types/${id}/approve`), 403, 'SAME_PERSON');
    const both = await Promise.all([ben, dee].map((p) => p.post(`/api/claims/types/types/${id}/approve`)));
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], 'approved once');
    t[calculation] = id;
  }
  assert.deepEqual(await fields(await ada.post('/api/claims/types', { code: 'NV2', name: 'NAVIP Again', calculation: 'navip', fundId: w.funds.a })), ['calculation'], 'one NAVIP type a fund');
  // the 12%, from January 2021; the Dependant Fund's amount for one dependant by rank
  assert.deepEqual(await fields(await ada.post('/api/claims/types/sets', { typeId: t.navip, from: '202101', addition: '101' })), ['addition']);
  const s1 = ok(await ada.post('/api/claims/types/sets', { typeId: t.navip, from: '202101', addition: '12' }), 201);
  no(await ada.post('/api/claims/types/sets', { typeId: t.navip, from: '202102', addition: '11' }), 409, 'ALREADY_WAITING');
  no(await ada.post(`/api/claims/types/sets/${s1.id}/approve`), 403, 'SAME_PERSON');
  ok(await ben.post(`/api/claims/types/sets/${s1.id}/approve`));
  const s2 = ok(await ada.post('/api/claims/types/sets', { typeId: t.dependant, from: '202601', amounts: { 5: '150000.00', 7: '111666.67' } }), 201);
  ok(await ben.post(`/api/claims/types/sets/${s2.id}/approve`));
  // the accounts of Alpha and Welfare; Beta's later, to see a claim refused without them
  assert.deepEqual(await fields(await ada.post('/api/claims/types/accounts', { fundId: w.funds.a, bankAccountId: w.acc.bankA, costAccountId: w.acc.income })), ['costAccountId'], 'Claims Paid to Members is an expense');
  for (const [fundId, bank] of [[w.funds.a, w.acc.bankA], [wel.id, wel.bank]]) {
    const a = ok(await ada.post('/api/claims/types/accounts', { fundId, bankAccountId: bank, costAccountId: acc.cost }), 201);
    no(await ada.post(`/api/claims/types/accounts/${a.id}/approve`), 403, 'SAME_PERSON');
    ok(await ben.post(`/api/claims/types/accounts/${a.id}/approve`));
  }
  // a change of a type waits too
  assert.deepEqual(await fields(await ada.put(`/api/claims/types/${t.discharge}`, { name: 'Discharge Claim', active: true })), ['name'], 'nothing changed');
  const ch = ok(await ada.put(`/api/claims/types/${t.discharge}`, { name: 'Discharge', active: true }));
  ok(await ben.post(`/api/claims/types/changes/${ch.id}/approve`));
  const all = ok(await ada.get('/api/claims/types'));
  assert.deepEqual([all.types.length, all.types.find((x) => x.id === t.discharge).name, all.sets.find((x) => x.typeId === t.navip).standing, all.accounts.length], [3, 'Discharge', 'now', 2]);
});

test('Navip: the record, its dates checked, the schedule to the kobo, and its history', async () => {
  const fields = async (r) => { assert.equal(r.status, 422, JSON.stringify(r.body)); return Object.keys(r.body.error.fields).sort(); };
  const body = { batch: 'NAV-2701', beneficiary: 'MEMBER1 Test', bankId: 1, accountNumber: '0123456789', dates: { 4: '2021-03-01', 5: '2023-07-01' } };
  assert.deepEqual(await fields(await ada.put('/api/claims/navip/1', { ...body, dates: { 4: '2023-08-01', 5: '2023-07-01' } })), ['rank-5']);
  assert.deepEqual(await fields(await ada.put('/api/claims/navip/1', { ...body, dates: { 4: '2021-03-01', 5: '2027-02-01' } })), ['rank-5']);
  assert.deepEqual(await fields(await ada.put('/api/claims/navip/1', { ...body, dates: { 4: '2021-03-01' } })), ['rank-5'], 'the present rank is dated');
  ok(await ada.put('/api/claims/navip/1', { ...body, dates: { 4: '2021-03-01', 5: '2023-05-01' } }));
  let n = ok(await ada.get('/api/claims/navip/1'));
  ok(await ada.put('/api/claims/navip/1', { ...body, version: n.record.version }));
  n = ok(await ada.get('/api/claims/navip/1'));
  assert.equal(n.history.length, 1, 'what it was is kept');
  assert.match(n.history[0].ranks, /Leading Seaman 01\/05\/2023/);
  assert.deepEqual(n.working.rows.map((r) => [r.rank, r.months, r.each, r.value]), [['Able Seaman', 22, '2000.00', '44000.00'], ['Able Seaman', 6, '2500.00', '15000.00'], ['Leading Seaman', 15, '3000.00', '45000.00']]);
  assert.deepEqual([n.working.sum, n.working.rate, n.working.addition, n.working.total, n.working.problem], ['104000.00', '12.0000', '12480.00', '116480.00', null]);
  // the same for members 2, 6, 7 and 8
  for (const m of [2, 6, 7, 8]) ok(await ada.put(`/api/claims/navip/${m}`, { ...body, beneficiary: `MEMBER${m} Test` }));
  const list = await ada.get('/api/claims/navip?batch=NAV-2701');
  assert.equal(list.body.meta.total, 5);
  const report = await ada.get('/api/claims/navip/report?batch=NAV-2701');
  assert.equal(report.body.meta.totals.total, '582400.00'); // 5 x 116,480.00
  no(await nobody.get('/api/claims/navip/1'), 403, 'FORBIDDEN');
});

test('NAVIP paid against a balance of 96,000: the member’s account to nil and 20,480 a cost; a second NAVIP claim refused', async () => {
  await credit(w.funds.a, w.acc.trusteeA, 1, '96000.00');
  const work = ok(await ada.post('/api/claims/work-out', { typeId: t.navip, memberId: 1, reason: 'Retirement', date: today, bankId: 1, accountNumber: '0123456789' }));
  assert.deepEqual([work.gross, work.addition, work.deducted, work.due, work.ready], ['116480.00', '12480.00', '0.00', '116480.00', true]);
  assert.deepEqual(work.charge, { fund: 'Alpha Fund', balance: '96000.00', member: '96000.00', cost: '20480.00', stays: '0.00' });
  const id = await apply({ typeId: t.navip, memberId: 1 });
  no(await ada.post('/api/claims', { typeId: t.navip, memberId: 1, reason: 'Retirement', date: today }), 409, 'CLAIM_EXISTS');
  no(await approveClaim(id, ada), 403, 'SAME_PERSON');
  no(await approveClaim(id, cal), 403, 'OWN_RECORD');
  ok(await approveClaim(id));
  const p = await pay([id]);
  no(await approvePay(p, ada), 403, 'SAME_PERSON');
  no(await approvePay(p, cal), 403, 'OWN_RECORD');
  ok(await approvePay(p));
  assert.deepEqual(await linesOf(id), { 'Alpha Fund': [['member', '96000.00', '0.00'], ['5010-0003', '20480.00', '0.00'], ['1010-0001', '0.00', '116480.00']] });
  assert.deepEqual([await member(w.funds.a, 1), await bal(acc.cost, w.funds.a)], ['0.00', '20480.00']);
  const c = await claim(id);
  assert.deepEqual([c.status, c.due, c.payees.map((x) => [x.name, x.amount])], ['paid', '116480.00', [['MEMBER1 Test', '116480.00']]]);
  no(await ada.post('/api/claims', { typeId: t.navip, memberId: 1, reason: 'Retirement', date: today }), 409, 'CLAIM_EXISTS');
  await sound();
});

test('three claims from two funds in one payment: 13,520 stays on an account, and a Dependant Fund claim is paid above the balance', async () => {
  await credit(w.funds.a, w.acc.trusteeA, 2, '130000.00');
  await credit(w.funds.b, w.acc.trusteeB, 3, '24000.00');
  const navipId = await apply({ typeId: t.navip, memberId: 2 });
  const d1 = await apply({ typeId: t.dependant, memberId: 3, reason: 'Death of a dependant', dependant: 'CHILD One' });
  const d2 = await apply({ typeId: t.dependant, memberId: 3, reason: 'Death of a dependant', dependant: 'CHILD Two' });
  no(await ada.post('/api/claims', { typeId: t.dependant, memberId: 3, reason: 'Death of a dependant', dependant: 'child  one', date: today }), 409, 'CLAIM_EXISTS');
  // Beta has no accounts for claims yet: seen, and not approved
  const c1 = await claim(d1);
  assert.deepEqual([c1.working.due, c1.working.ready, c1.working.tests.find((x) => x.key === 'accounts').ok], ['150000.00', false, false]);
  no(await approveClaim(d1), 409, 'NOT_READY');
  const a = ok(await ada.post('/api/claims/types/accounts', { fundId: w.funds.b, bankAccountId: w.acc.bankB, costAccountId: acc.cost }), 201);
  ok(await ben.post(`/api/claims/types/accounts/${a.id}/approve`));
  for (const id of [navipId, d1, d2]) ok(await approveClaim(id));
  const p = await pay([navipId, d1, d2]);
  ok(await approvePay(p));
  assert.deepEqual(await linesOf(navipId), { 'Alpha Fund': [['member', '116480.00', '0.00'], ['1010-0001', '0.00', '116480.00']] });
  assert.equal(await member(w.funds.a, 2), '-13520.00', '13,520.00 stays on the account');
  // the first takes the balance: 24,000 and 126,000 a cost; the second finds nothing left, all a cost
  const both = [await linesOf(d1), await linesOf(d2)];
  const all = [...both[0]['Beta Fund'], ...both[1]['Beta Fund']];
  assert.deepEqual(all.filter((l) => l[0] === 'member').map((l) => l[1]), ['24000.00']);
  assert.deepEqual(all.filter((l) => l[0] === '5010-0003').map((l) => l[1]).sort(), ['126000.00', '150000.00']);
  assert.equal(await member(w.funds.b, 3), '0.00');
  await sound();
});

test('Discharge: 74,499.50 due after a Welfare loan of 45,500.50; the money moves between the funds’ banks; reversed whole, and entered again', async () => {
  await credit(w.funds.a, w.acc.trusteeA, 4, '96000.00');
  await credit(w.funds.b, w.acc.trusteeB, 4, '24000.00');
  await owes(4, '45500.50');
  const work = ok(await ada.post('/api/claims/work-out', { typeId: t.discharge, memberId: 4, reason: 'Leaving the service', date: today, bankId: 1, accountNumber: '0123456789' }));
  assert.deepEqual([work.gross, work.deducted, work.due, work.tenPercent], ['120000.00', '45500.50', '74499.50', '12000.00']);
  const id = await apply({ typeId: t.discharge, memberId: 4, reason: 'Leaving the service' });
  ok(await approveClaim(id));
  const p = await pay([id]);
  const before = [await bal(w.acc.bankA, w.funds.a), await bal(w.acc.bankB, w.funds.b), await bal(wel.bank, wel.id)];
  ok(await approvePay(p));
  const lines = await linesOf(id);
  assert.deepEqual(lines['Alpha Fund'], [['member', '96000.00', '0.00'], ['1010-0001', '0.00', '45500.50'], ['1010-0001', '0.00', '50499.50']]);
  assert.deepEqual(lines['Beta Fund'], [['member', '24000.00', '0.00'], ['1010-0002', '0.00', '24000.00']]);
  // Welfare: loans' own receipt, its bank debited and the loan credited
  const after = [await bal(w.acc.bankA, w.funds.a), await bal(w.acc.bankB, w.funds.b), await bal(wel.bank, wel.id)];
  assert.deepEqual(after.map((x, i) => money.toDecimal(money.parse(x) - money.parse(before[i]))), ['-96000.00', '-24000.00', '45500.50']);
  assert.deepEqual([await member(w.funds.a, 4), await member(w.funds.b, 4), await member(wel.id, 4, 'loan')], ['0.00', '0.00', '0.00']);
  assert.equal((await loans.owes(4)).length, 0, 'the loan is settled');
  await sound();

  // reversed whole: asked by one person and approved by another
  const c = await claim(id);
  no(await ada.post(`/api/claims/${id}/reversal`, { version: c.version }), 422, 'VALIDATION_ERROR');
  ok(await ada.post(`/api/claims/${id}/reversal`, { version: c.version, reason: 'Paid to the wrong account' }));
  const waiting = await claim(id);
  no(await ada.post(`/api/claims/${id}/reversal/approve`, { version: waiting.version }), 403, 'SAME_PERSON');
  const r = ok(await ben.post(`/api/claims/${id}/reversal/approve`, { version: waiting.version }));
  assert.equal(r.documents.length, 3, 'the loan’s receipt and the two documents');
  assert.deepEqual([await member(w.funds.a, 4), await member(w.funds.b, 4), await member(wel.id, 4, 'loan')], ['-96000.00', '-24000.00', '45500.50']);
  assert.equal((await loans.owes(4))[0].owed, '45500.50', 'the loan is owed again');
  assert.deepEqual((await linesOf(id))['Alpha Fund'].length, 3, 'nothing is deleted');
  await sound();
  // a reversed claim may be entered again
  const again = await apply({ typeId: t.discharge, memberId: 4, reason: 'Leaving the service' });
  assert.equal((await claim(again)).working.due, '74499.50');
  ok(await ben.post(`/api/claims/${again}/reject`, { version: (await claim(again)).version, reason: 'Entered for the test' }));
  no(await ada.post('/api/claims', { typeId: t.navip, memberId: 4, reason: 'Retirement', date: today }), 409, 'NOT_WORKED_OUT');
});

test('Death of the member: 111,666.67 at 40%, 30% and 30%; shares of 90% refused', async () => {
  await db.query("INSERT INTO ref_relationship (id, name, code) VALUES (1, 'Spouse', 'SPS'), (2, 'Son', 'SON') ON DUPLICATE KEY UPDATE name = name");
  const setId = (await db.query("INSERT INTO beneficiary_sets (member_id, status, entered_by, decided_by, current_member_id) VALUES (5, 'approved', ?, ?, 5)", [w.people.enter.userId, w.people.approve.userId])).insertId;
  await db.query("INSERT INTO beneficiaries (set_id, position, name, relationship_id, share, bank_id, account_number) VALUES (?, 1, 'WIFE Five', 1, 60.00, 1, '1111111111'), (?, 2, 'SON Five', 2, 30.00, 2, '2222222222')", [setId, setId]);
  const id = await apply({ typeId: t.dependant, memberId: 5, reason: 'Death of the member', dependant: 'The member' });
  const c = await claim(id);
  assert.deepEqual([c.working.due, c.working.shares.total, c.working.shares.ready], ['111666.67', '90.00', false]);
  no(await approveClaim(id), 409, 'NOT_READY');
  await db.query('UPDATE beneficiaries SET share = 40.00 WHERE set_id = ? AND position = 1', [setId]);
  await db.query("INSERT INTO beneficiaries (set_id, position, name, relationship_id, share, bank_id, account_number) VALUES (?, 3, 'DAUGHTER Five', 2, 30.00, 1, '3333333333')", [setId]);
  no(await ben.post(`/api/claims/${id}/approve`, { version: c.version, seen: c.working.seen }), 409, 'WHAT_IS_POSTED_CHANGED');
  ok(await approveClaim(id));
  ok(await approvePay(await pay([id])));
  assert.deepEqual((await claim(id)).payees.map((x) => [x.name, x.share, x.amount]), [['WIFE Five', '40.00', '44666.67'], ['SON Five', '30.00', '33500.00'], ['DAUGHTER Five', '30.00', '33500.00']]);
  await sound();
});

test('loans above the claim: entered, never approved', async () => {
  await owes(6, '200000.00');
  const id = await apply({ typeId: t.navip, memberId: 6 });
  const c = await claim(id);
  assert.deepEqual([c.working.gross, c.working.deducted, c.working.tests.find((x) => x.key === 'due').ok], ['116480.00', '200000.00', false]);
  no(await approveClaim(id), 409, 'NOT_READY');
  ok(await ben.post(`/api/claims/${id}/reject`, { version: c.version, reason: 'The loan is settled first' }));
});

test('the 12% changed from a month: a claim before it and one after; and the amount changed after the page was shown', async () => {
  const s = ok(await ada.post('/api/claims/types/sets', { typeId: t.navip, from: '202612', addition: '10' }), 201);
  ok(await ben.post(`/api/claims/types/sets/${s.id}/approve`));
  const before = ok(await ada.post('/api/claims/work-out', { typeId: t.navip, memberId: 7, reason: 'Retirement', date: '2026-11-20' }));
  const after = ok(await ada.post('/api/claims/work-out', { typeId: t.navip, memberId: 7, reason: 'Retirement', date: '2026-12-01' }));
  assert.deepEqual([before.addition, before.gross, after.addition, after.gross], ['12480.00', '116480.00', '10400.00', '114400.00']);
  // shown, then a balance moves: the approval is refused and the page shows the new working
  const id = await apply({ typeId: t.navip, memberId: 7, date: '2026-12-01' });
  const shown = await claim(id);
  await owes(7, '1000.00');
  no(await ben.post(`/api/claims/${id}/approve`, { version: shown.version, seen: shown.working.seen }), 409, 'WHAT_IS_POSTED_CHANGED');
  assert.equal((await claim(id)).working.due, '113400.00');
});

test('a payment approved twice at once, and by two people at once, posts once; a cheque date after the open month is refused', async () => {
  const id = (await claim((await db.query("SELECT id FROM claims WHERE member_id = 7 AND status = 'waiting'"))[0].id)).id;
  ok(await approveClaim(id));
  const p = await pay([id], { chequeDate: '2027-02-03' });
  no(await approvePay(p), 409, 'NOT_READY');
  ok(await ben.post(`/api/claims/payments/${p}/reject`, { version: ok(await ben.get(`/api/claims/payments/${p}`)).version, reason: 'Wrong date' }));
  const again = await pay([id]);
  const view = ok(await ben.get(`/api/claims/payments/${again}`));
  const all = await Promise.all([ben, dee, ben].map((who) => who.post(`/api/claims/payments/${again}/approve`, { version: view.version, seen: view.willPost.seen })));
  assert.deepEqual(all.map((r) => r.status).sort(), [200, 409, 409]);
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM claim_documents WHERE claim_id = ?', [id]))[0].n, 1, 'Alpha, once; Welfare’s receipt of the loan of 1,000.00 is loans’ own');
  // Claims Paid to Members in Alpha: 20,480.00 of member 1, and all of member 7's 114,400.00 (10% from December 2026), who had no balance
  assert.deepEqual([await member(wel.id, 7, 'loan'), await bal(acc.cost, w.funds.a)], ['0.00', '134880.00']);
  await sound();
});

test('a closed month: nothing posts in it', async () => {
  await credit(w.funds.a, w.acc.trusteeA, 8, '10000.00');
  const id = await apply({ typeId: t.navip, memberId: 8 });
  ok(await approveClaim(id));
  const p = await pay([id]);
  await db.query("UPDATE fund_periods SET status = 'closed', open_fund_id = NULL WHERE fund_id = ? AND period = '202701'", [w.funds.a]);
  no(await approvePay(p), 409, 'NOT_READY');
  await db.query("UPDATE fund_periods SET status = 'open', open_fund_id = fund_id WHERE fund_id = ? AND period = '202701'", [w.funds.a]);
  ok(await approvePay(p));
  await sound();
});

test('upload: one bad row saves nothing; the same file or batch twice is refused', async () => {
  const sheet = async (rows) => { const wb = new ExcelJS.Workbook(); const s = wb.addWorksheet('Sheet1'); s.addRow(['Rank', 'Service Number', 'Account Name', 'Bank', 'Account Number', 'Amount', 'Remark', 'Batch', 'Type']); rows.forEach((r) => s.addRow(r)); return Buffer.from(await wb.xlsx.writeBuffer()); };
  await db.query('UPDATE members SET rank_id = 5 WHERE id IN (11, 12)');
  const template = await ada.get('/api/claims/upload/template');
  assert.equal(template.status, 200);
  const bad = await sheet([['LS', 'TT/1010', 'CHILD Ten', '01', '1234567890', '150000', 'Year end', 'CB-1', 'Dependant Fund Claim'], ['LS', 'TT/9999', 'Nobody', '01', '1234567890', '150000', '', 'CB-1', 'Dependant Fund Claim'], ['LS', 'TT/1011', 'X', 'ZZ', '12', '-5', '', 'CB-1', 'Nothing']]);
  const checked = ok(await ada.file('/api/claims/upload/check', bad, 'bad.xlsx'));
  assert.deepEqual([checked.rows, checked.bad], [3, 2]);
  assert.match(checked.shown.find((r) => r.line === 6 - 3).wrong.join(' '), /No member/);
  no(await ada.file('/api/claims/upload', bad, 'bad.xlsx'), 422, 'VALIDATION_ERROR');
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM claims WHERE batch = 'CB-1'"))[0].n, 0, 'nothing saved');
  const good = await sheet([['LS', 'TT/1010', 'CHILD Ten', '01', '1234567890', '150000', 'Year end', 'CB-2', 'Dependant Fund Claim'], ['LS', 'TT/1011', 'CHILD Eleven', '02', '1234567891', '140000', '', 'CB-2', 'DPF']]);
  const seen = ok(await ada.file('/api/claims/upload/check', good, 'good.xlsx'));
  assert.deepEqual([seen.bad, seen.differs], [0, 1]);
  const saved = ok(await ada.file('/api/claims/upload', good, 'good.xlsx'), 201);
  assert.equal(saved.claims, 2);
  no(await ada.file('/api/claims/upload', good, 'again.xlsx'), 409, 'ALREADY_UPLOADED');
  const other = await sheet([['LS', 'TT/1012', 'CHILD Twelve', '01', '1234567892', '150000', '', 'CB-2', 'DPF']]);
  no(await ada.file('/api/claims/upload', other, 'other.xlsx'), 409, 'ALREADY_UPLOADED');
  const rows = await db.query("SELECT status, origin, due, file_amount, beneficiary FROM claims WHERE batch = 'CB-2' ORDER BY id");
  assert.deepEqual(rows.map((r) => [r.status, r.origin, r.due, r.file_amount]), [['waiting', 'upload', '150000.00', '150000.00'], ['waiting', 'upload', '150000.00', '140000.00']]);
});

test('every route refused without its privilege; the papers; the check agrees', async () => {
  for (const url of ['/api/claims', '/api/claims/types', '/api/claims/payments', '/api/claims/reports?report=member&member=1', '/api/claims/navip', '/api/claims/navip/report?batch=NAV-2701', '/api/claims/1']) no(await nobody.get(url), 403, 'FORBIDDEN');
  no(await nobody.post('/api/claims', {}), 403, 'FORBIDDEN');
  no(await nobody.post('/api/claims/1/approve', {}), 403, 'FORBIDDEN');
  no(await nobody.post('/api/claims/payments/1/approve', {}), 403, 'FORBIDDEN');
  const paidId = (await db.query("SELECT id FROM claims WHERE member_id = 1 AND status = 'paid'"))[0].id;
  for (const url of [`/api/claims/${paidId}/print/voucher`, '/api/claims/print?tab=all', '/api/claims/navip/report/print?batch=NAV-2701', '/api/claims/navip/1/print', `/api/claims/reports/print?report=schedule&type=${t.dependant}&from=2027-01-01&to=2027-01-31`, '/api/claims/types/print']) {
    const r = await ada.get(url);
    assert.equal(r.status, 200, `${url}: ${r.status}`);
    assert.match(r.type, /pdf/);
  }
  for (const url of ['/api/claims/excel?tab=all', '/api/claims/navip/report/excel?batch=NAV-2701', `/api/claims/reports/excel?report=schedule&type=${t.navip}&from=2027-01-01&to=2027-01-31`]) assert.equal((await ada.get(url)).status, 200, url);
  const waiting = (await db.query("SELECT id FROM claims WHERE status = 'waiting' LIMIT 1"))[0].id;
  assert.equal((await ada.get(`/api/claims/${waiting}/print/calculation`)).status, 200);
  const doc = (await db.query('SELECT document_id FROM claim_documents LIMIT 1'))[0].document_id;
  assert.equal(ok(await nobody.get(`/api/claims/documents/${doc}`)).href.startsWith('claims/'), true);
  // the claim form and Navip find a member with a claims privilege alone
  for (const screen of ['claims.register', 'navip.records']) {
    const finder = await app.person({ username: `find-${screen.slice(0, 5)}`, fund: w.funds.a, may: [`${screen}:view`] });
    assert.equal((await finder.get('/api/members/options?q=NN')).status, 200, screen);
  }
  assert.equal((await nobody.get('/api/members/options?q=NN')).status, 403);
  const clerk = await app.person({ username: 'clerk', fund: w.funds.a, may: ['accounts.documents:view', 'accounts.documents:add'] });
  const version = ok(await clerk.get(`/api/documents/${doc}`)).version;
  no(await clerk.post(`/api/documents/${doc}/reverse`, { version, reason: 'Not from here', date: today }), 409, 'NOT_FROM_HERE');
  await sound();
});

test('the dashboard: what of claims waits for a second person, of every fund, for whoever may open the claims', async () => {
  const [n] = await db.query("SELECT (SELECT COUNT(*) FROM claims WHERE status = 'waiting') AS claims, (SELECT COUNT(*) FROM claim_payments WHERE status = 'waiting') AS payments, (SELECT COUNT(*) FROM claims WHERE status = 'paid' AND reversal_by IS NOT NULL) AS reversals");
  const want = ['claims', 'payments', 'reversals'].reduce((t, k) => t + Number.parseInt(String(n[k]), 10), 0);
  assert.ok(want > 0, 'a claim waits');
  const dash = await app.person({ username: 'dash', fund: w.funds.b, may: [...CLAIMS, 'dashboard.home:view'] }); // another fund in view: the same claims
  const d = ok(await dash.get('/api/dashboard'));
  assert.deepEqual(d.figures.waitingIn.filter((p) => p.name === 'Claims'), [{ name: 'Claims', href: 'claims', count: want }]);
  const shown = d.figures.waiting.filter((x) => (x.href || '').startsWith('claims'));
  assert.equal(shown.length, Math.min(8, Number.parseInt(String(n.claims), 10)) + Math.min(8, Number.parseInt(String(n.payments), 10)) + Math.min(8, Number.parseInt(String(n.reversals), 10)));
  assert.ok(shown.every((x) => x.by && x.by.username), 'each says who entered or asked for it');
  const books = await app.person({ username: 'books', fund: w.funds.a, may: ['dashboard.home:view', 'accounts.documents:view'] });
  assert.ok(!ok(await books.get('/api/dashboard')).figures.waitingIn.some((p) => p.name === 'Claims'), 'nothing of claims to one who may not open them');
});

test('two records found to be one person: the newer gives its claims and its NAVIP record, unless the two would hold one twice', async () => {
  const { giveClaims } = require('../../src/modules/claims/claims.give'); // eslint-disable-line global-require
  const give = (from, to) => ledger.transaction((tx) => giveClaims(tx, from, to));
  const code = async (p) => { try { await p; return null; } catch (err) { return err.code; } };
  assert.equal(await code(give(8, 7)), 'TWO_NAVIP_RECORDS');
  const bringIn = require('../../src/modules/claims/bring-in'); // eslint-disable-line global-require
  const old = { reason: 'Retirement', date: '2026-06-01', gross: '1000.00', due: '1000.00', status: 'waiting' };
  await ledger.transaction(async (tx) => { await bringIn.claim(tx, w.people.enter, { ...old, typeId: t.discharge, memberId: 31 }); await bringIn.claim(tx, w.people.enter, { ...old, typeId: t.dependant, memberId: 32, dependant: 'CHILD Three' }); });
  assert.equal(await code(give(31, 32)), 'TWO_CLAIMS', 'a Discharge beside another standing claim');
  const before = (await db.query('SELECT id FROM claims WHERE member_id = 2 ORDER BY id')).map((c) => c.id);
  await give(2, 30);
  assert.deepEqual((await db.query('SELECT id FROM claims WHERE member_id = 30 ORDER BY id')).map((c) => c.id), before);
  assert.deepEqual((await db.query("SELECT one_key FROM claims WHERE member_id = 30 AND one_key IS NOT NULL")).map((c) => c.one_key), [`${t.navip}:30`]);
  assert.equal((await db.query('SELECT member_id FROM navip_records WHERE member_id IN (2, 30)'))[0].member_id, 30);
  assert.equal(ok(await ada.get('/api/claims/navip/30')).record.batch, 'NAV-2701', 'the record is the same record');
});
