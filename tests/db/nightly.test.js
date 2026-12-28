'use strict';

/*
 * The nightly check: each fund's books on their own, what it found kept, and the dashboard showing that and working
 * nothing out itself.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const mails = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-nightly-'));
process.env.MAIL_DIR = mails;
process.env.SMTP_HOST = '';
const h = require('./harness').open('nightly');
const { start, EVERY } = require('./api');
const jobs = require('../../src/shared/jobs');
const ledger = require('../../src/modules/ledger/ledger.api');
const checkRepo = require('../../src/modules/ledger/ledger.check.repo');

const { db } = h;
let w;
let app;
let ada;
let bea;

test.before(async () => {
  await h.create();
  w = await h.world();
  app = await start(h);
  ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  bea = await ada.as(w.funds.b);
  for (const [n, fundId, bank] of [[1, w.funds.a, w.acc.bankA], [2, w.funds.b, w.acc.bankB]]) {
    await ledger.transaction((tx) => ledger.post(tx, w.people.approve, {
      fundId, date: '2026-12-10', kind: 'receipt', number: `R${n}`, reference: 'R', narration: 'Interest', sourceKey: `t:${n}`, enteredBy: w.people.enter.userId,
      lines: [{ accountId: bank, debit: '100.00' }, { accountId: w.acc.income, credit: '100.00' }],
    }));
  }
  await db.query("INSERT INTO documents (fund_id, kind, number, period, document_date, reference, narration, status, entered_by, changed_by) VALUES (?, 'payment', 'P1', '202612', '2026-12-10', 'r', 'n', 'draft', ?, ?)", [w.funds.a, ada.userId, ada.userId]);
  jobs.loadAll();
});
test.after(async () => { await app.stop(); await h.drop(); fs.rmSync(mails, { recursive: true, force: true }); });

const night = async (who) => { const r = await who.get('/api/dashboard'); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.data.figures.monthEnd; };
const run = async (today) => (await jobs.runDue({ today })).find((j) => j.name === 'ledger.check');

test('before it has run the dashboard says so, and lists what waits without working out a balance', async () => {
  const real = checkRepo.movements;
  checkRepo.movements = async () => { throw new Error('the dashboard worked out the balances'); };
  try {
    const seen = await night(ada);
    assert.equal(seen.lastCheck, null);
    assert.ok(seen.checks.includes('Drafts and rejected documents: 1'), seen.checks.join());
  } finally { checkRepo.movements = real; }
});

test('a sound night, then a fault in one fund: only that fund shows it, with the time', async () => {
  assert.equal((await run('2026-12-10')).note, 'the balances agree with the journal (2 entries, 4 balances)');
  assert.deepEqual([(await night(ada)).lastCheck.differences, (await night(bea)).lastCheck.differences], [0, 0]);
  await db.query('UPDATE account_balances SET debit = debit + 1, credit = credit + 1 WHERE fund_id = ? AND account_id = ?', [w.funds.a, w.acc.bankA]);
  // nothing is worked out until the next night
  assert.equal((await night(ada)).lastCheck.differences, 0);
  assert.match((await run('2026-12-11')).note, /^1 difference\(s\) between the balances and the journal \(2 entries, 4 balances\)/);
  const seen = (await night(ada)).lastCheck;
  assert.equal(seen.differences, 1);
  assert.ok(Math.abs(Date.now() - new Date(seen.at).getTime()) < 60000, `checked at ${seen.at}`);
  assert.equal((await night(bea)).lastCheck.differences, 0);
});
