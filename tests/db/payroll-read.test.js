'use strict';

/*
 * Reading payroll's months, by the ledger's own login, from a made-up payroll with a database for each class: where a
 * month comes from, everything that makes one not ready, and that nothing half read is ever taken.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.PAYROLL_DB_TIMEOUT_SECONDS = '2';
const h = require('./harness').open('payread', { payroll: true });
const payroll = require('../../src/modules/payroll-source/payroll.months');
const there = require('../../src/modules/payroll-source/payroll.there');

const { payroll: p } = h;
const M = '202612';
const NAVY = { classCode: '3', source: 'navy', period: M };
const IPPIS = { ...NAVY, source: 'ippis' };
const line = (number, code, amount) => ({ number, code, amount });
const LINES = [line('NN/90001', 'PR401', '1000.00'), line('nn 90002', 'PR401', '750.2500'), line('NN/90002', 'PR402', '-50.1'), line('NN/90003', 'PR401', '0.00'), line('NN/90001', 'PY01', '90000.00'), line('NN/90002', 'PY01', '80000.50'), line('nn 90002', 'PY01', '10.00'),
  line('NN/90001', 'FP310', '500.00'), line('NN/90009', 'PR401', '999.00')]; // free pay is no deduction; 90009 left before December: their old lines are still in payroll's tables
const amounts = (r) => r.lines.map((l) => `${l.number} ${l.code} ${l.amount}${l.unpaid ? ' unpaid' : ''}`).sort();
const EXPECTED = ['NN/90001 PR401 1000.00', 'NN/90002 PR402 -50.10', 'NN/90009 PR401 999.00 unpaid', 'nn 90002 PR401 750.25'];
const notReady = (ask, words) => assert.rejects(payroll.take(ask), (err) => err instanceof payroll.PayrollFault && words.test(err.message) || assert.fail(`${err.name}: ${err.message}`));
const central = (sql, params) => p.query(sql, params);
const class3 = `\`${p.database}_3\``;

test.before(async () => {
  await p.make({ people: 20, awkward: false, classes: true });
});
test.after(h.drop);

test('an unpublished month is not taken, whatever is in the tables', async () => {
  await p.months('bt05', '3', { year: 2026, month: 12, previous: 12 });
  await p.months('history', '3', M, LINES);
  await notReady(NAVY, /has not published this month/);
  for (const status of ['withdrawn', 'draft', 'PUBLISHED ']) {
    await p.months('publish', { classCode: '3', period: M, status });
    await notReady(NAVY, /has not published this month/);
  }
});

test('a closed month: every line that is not zero, negatives too, as payroll writes them; PY lines only for the net pay', async () => {
  await p.months('publish', { classCode: '3', period: M, staff: 3, net: '170010.50' });
  const r = await payroll.take(NAVY);
  assert.deepEqual([r.from, amounts(r), r.net.sort().reverse(), r.staff], ['history', EXPECTED, ['90000.0000', '80000.5000', '10.0000'], 3]);
  assert.deepEqual([r.publication.packageId, r.publication.net, r.publication.staff, r.people.get('NN90001').length > 3], ['2026123', '170010.50', '3', true]);
  // November's column of the same table is another month
  await p.months('publish', { classCode: '3', period: '202611' });
  await notReady({ ...NAVY, period: '202611' }, /it has no line for this class/);
});

test('the month being worked on: people without pay in it are told apart, and only once it is calculated', async () => {
  await p.months('bt05', '4', { year: 2026, month: 12, previous: 11 });
  await p.months('publish', { classCode: '4', period: M });
  await p.months('working', '4', M, LINES, [{ number: 'NN/90001', net: '10.00' }, { number: 'nn 90002', net: '20.00' }, { number: 'NN/90002', net: '30.00' }]);
  await central(`INSERT INTO \`${p.database}_4\`.py_mastercum (his_Empno, his_type, his_netmth) VALUES ('NN/90009', 11, 5.00)`);
  const r = await payroll.take({ ...NAVY, classCode: '4' });
  assert.deepEqual([r.from, amounts(r), [...r.net].sort(), r.staff], ['working', EXPECTED, ['10.00', '20.00', '30.00'], 3]);
  await p.months('bt05', '4', { year: 2026, month: 12, previous: 11, stage: 777 });
  await notReady({ ...NAVY, classCode: '4' }, /has not finished calculating December 2026/);
  await p.months('bt05', '4', { year: 2026, month: 11, previous: 10 });
  await notReady({ ...NAVY, classCode: '4' }, /still on November 2026/);
  await p.months('bt05', '4', { year: 2026, month: 12, previous: 11 });
});

test('IPPIS: the rows of the month by bpm, whatever month the class is on', async () => {
  await p.months('ippis', '3', M, [line('NN/90001', 'PR401', '12.34'), line('NN/90002', 'PR401', '0')]);
  await p.months('ippis', '3', '202611', [line('NN/90001', 'PR401', '99.99')]);
  const r = await payroll.take(IPPIS);
  assert.deepEqual([r.from, amounts(r), r.net, r.staff], ['ippis', ['NN/90001 PR401 12.34'], null, null]);
});

test('looking: each class and source with its state, and payroll’s own words for the codes', async () => {
  const seen = await payroll.look(M);
  const of = (c, s) => seen.rows.find((r) => r.classCode === c && r.source === s);
  assert.deepEqual([of('3', 'navy').state, of('3', 'navy').lines, of('3', 'navy').total], ['ready', 4, '2699.15']);
  assert.deepEqual([of('3', 'ippis').state, of('4', 'ippis').state, of('5', 'navy').state], ['ready', 'none', 'not-published']);
  assert.deepEqual(seen.published, ['202611', '202612']);
  assert.equal(seen.codes.find((c) => c.code === 'PR401').name, 'NAVIP CONTRIBUTION');
  assert.equal(seen.rows.length, 12);
  assert.deepEqual(['PR401', 'PR409', 'PL510'].map((code) => seen.codes.find((c) => c.code === code).byIppis), [true, false, null]);
});

test('whether a code comes through IPPIS is unknown when payroll has no such column, and the codes are read all the same', async () => {
  await central('ALTER TABLE py_elementtype RENAME COLUMN ipis TO away');
  try {
    const { codes } = await payroll.look(M);
    assert.deepEqual([codes.length, codes.find((c) => c.code === 'PR401')], [9, { code: 'PR401', name: 'NAVIP CONTRIBUTION', byIppis: null }]);
  } finally { await central('ALTER TABLE py_elementtype RENAME COLUMN away TO ipis'); }
});

test('while a package is applied nothing is read, and one that was applied meanwhile throws the reading away', async () => {
  await central("INSERT INTO sync_runs (run_uuid, package_id, status, started_at) VALUES (UUID(), 1, 'applying', '2026-12-28 05:00:00')");
  await notReady(NAVY, /applying a package \(started 2026-12-28 05:00\)/);
  await assert.rejects(payroll.look(M), /applying a package/);
  await central('UPDATE sync_runs SET finished_at = NOW() WHERE finished_at IS NULL');

  // published again, or a run come and gone, once the moment that is read has begun: the race, made to happen every time
  const original = there.noPackageNow;
  const during = async (change) => {
    let asks = 0;
    const file = require.resolve('../../src/modules/payroll-source/payroll.months');
    const kept = require.cache[file];
    delete require.cache[file];
    there.noPackageNow = async (...args) => { asks += 1; const last = await original(...args); if (asks === 1) await change(); return last; };
    try {
      const again = require('../../src/modules/payroll-source/payroll.months'); // eslint-disable-line global-require
      await assert.rejects(again.take(NAVY), /Payroll changed while it was being read/);
      assert.equal(asks, 2);
    } finally {
      there.noPackageNow = original;
      require.cache[file] = kept;
    }
  };
  await during(() => p.months('publish', { classCode: '3', period: M, packageId: 999, publishedAt: '2026-12-29 10:00:00' }));
  await during(() => p.months('publish', { classCode: '3', period: M, status: 'withdrawn' }));
  await p.months('publish', { classCode: '3', period: M });
  await during(() => central("INSERT INTO sync_runs (run_uuid, package_id, status, started_at, finished_at) VALUES (UUID(), 1, 'done', NOW(), NOW())"));
  assert.equal((await payroll.take(NAVY)).lines.length, 4);
});

test('a package that is prepared and not live yet: payroll names it already, and its lines are still the old ones', async () => {
  await central("INSERT INTO sync_runs (id, run_uuid, package_id, status, started_at, finished_at) VALUES (900, UUID(), 900, 'prepared', NOW(), NOW())");
  await p.months('publish', { classCode: '3', period: M, packageId: 900, runId: 900, staff: 4, net: '999.00' });
  await notReady(NAVY, /new package of this month that is not live yet/);
  const taken = await payroll.compare([{ ...NAVY, mark: 'x' }]);
  assert.deepEqual([taken[0].state, /not live yet/.test(taken[0].reason)], ['unknown', true]);
  assert.match((await payroll.look(M)).rows.find((r) => r.classCode === '3' && r.source === 'navy').reason, /not live yet/);
  await central('UPDATE sync_runs SET live_at = NOW() WHERE id = 900');
  assert.equal((await payroll.take(NAVY)).lines.length, 4);
  await p.months('publish', { classCode: '3', period: M, staff: 3, net: '170010.50' });
});

test('a month has the same mark before payroll closes it and after', async () => {
  const month = { classCode: '5', source: 'navy', period: M };
  await p.months('bt05', '5', { year: 2026, month: 12, previous: 11 });
  await p.months('publish', { classCode: '5', period: M });
  await p.months('working', '5', M, LINES.filter((l) => !l.code.startsWith('PY')), ['NN/90001', 'NN/90002', 'nn 90002'].map((number) => ({ number, net: '10.00' })));
  const before = await payroll.take(month);
  await p.months('history', '5', M, LINES.filter((l) => l.code !== 'FP310')); // month-end leaves free pay out
  await p.months('bt05', '5', { year: 2026, month: 12, previous: 12 });
  const after = await payroll.take(month);
  assert.deepEqual([before.from, after.from, amounts(after)], ['working', 'history', amounts(before)]);
  assert.equal(before.mark, after.mark);
  await p.months('publish', { classCode: '5', period: M, status: 'withdrawn' });
});

test('a table or a column that is not there makes the month not ready; it is never read as nothing', async () => {
  const without = async (sql, back, ask, words) => {
    for (const s of [sql].flat()) await central(s);
    try { await notReady(ask, words); } finally { for (const s of [back].flat()) await central(s); }
  };
  await without(`RENAME TABLE ${class3}.py_payhistory TO ${class3}.away`, `RENAME TABLE ${class3}.away TO ${class3}.py_payhistory`, NAVY, /“Pay History” is not there/);
  await without(`ALTER TABLE ${class3}.py_payhistory RENAME COLUMN amtthismth12 TO away`, `ALTER TABLE ${class3}.py_payhistory RENAME COLUMN away TO amtthismth12`, NAVY, /“Amount of Month 12” of payroll’s table “Pay History”/);
  await without(`RENAME TABLE ${class3}.py_stdrate TO ${class3}.away`, `RENAME TABLE ${class3}.away TO ${class3}.py_stdrate`, NAVY, /“Payroll Period” is not there/);
  await without(`DELETE FROM ${class3}.py_stdrate`, `INSERT INTO ${class3}.py_stdrate (type, ord, mth, pmth, sun) VALUES ('BT05', 2026, 12, 12, 999)`, NAVY, /own month for this class cannot be read/);
  await without(`ALTER TABLE ${class3}.py_ipis_payhistory RENAME COLUMN bpm TO away`, `ALTER TABLE ${class3}.py_ipis_payhistory RENAME COLUMN away TO bpm`, IPPIS, /“IPPIS Lines” is not there/);
  await without('RENAME TABLE sync_publications TO away', 'RENAME TABLE away TO sync_publications', NAVY, /“Published Months” is not there/);
  await without('RENAME TABLE sync_runs TO away', 'RENAME TABLE away TO sync_runs', NAVY, /“Packages” is not there|“.*” is not there/);
});

test('the class databases are found from payroll’s own list, and a name that is no name is not used', async () => {
  const set = (name) => central("UPDATE py_payrollclass SET db_name = ? WHERE classcode = '3'", [name]);
  for (const [name, words] of [['', /does not say which database/], ['x`; DROP', /not one that can be used/], ['mysql', /not one that can be used/], ['no_such_db', /“Payroll Period” is not there/]]) {
    await set(name);
    await notReady(NAVY, words);
  }
  await set(`${p.database}_3`);
  await notReady({ ...NAVY, classCode: '9' }, /no such class/);
  await central("INSERT INTO py_payrollclass (classcode, classname, status, db_name) VALUES ('9', 'NEW', 'ACTIVE', 'whatever')");
  await notReady({ ...NAVY, classCode: '9' }, /under which name payroll publishes class 9/);
  await central("DELETE FROM py_payrollclass WHERE classcode = '9'");
});

test('a line that cannot be read stops the month; one with more than two decimals does not', async () => {
  await central(`ALTER TABLE ${class3}.py_ipis_payhistory MODIFY bpm VARCHAR(20)`);
  await p.months('ippis', '3', M, [line('NN/90003', 'PR401', '1.0050')]);
  assert.ok(amounts(await payroll.take(IPPIS)).includes('NN/90003 PR401 1.005'));
  await p.months('ippis', '3', M, [line('NN/90003', 'PR401', '5,000')]);
  await notReady(IPPIS, /cannot be read/);
  await central(`DELETE FROM ${class3}.py_ipis_payhistory WHERE bpm = '5,000'`);
});

test('comparing: the same, changed by one kobo, withdrawn, or not to be said', async () => {
  const taken = await payroll.take(NAVY);
  const ask = async (more = {}) => { const [r] = await payroll.compare([{ ...NAVY, mark: taken.mark, ...more }]); return r.state; };
  assert.equal(await ask(), 'same');
  await p.months('publish', { classCode: '3', period: M, packageId: 998 });
  assert.equal(await ask(), 'same'); // published again, the same lines
  await central(`UPDATE ${class3}.py_payhistory SET amtthismth12 = amtthismth12 + 0.01 WHERE his_type = 'PY01'`);
  assert.equal(await ask(), 'same'); // net pay is not a deduction
  await central(`UPDATE ${class3}.py_payhistory SET amtthismth12 = 999.99 WHERE amtthismth12 = 1000`);
  await central(`UPDATE ${class3}.py_payhistory SET amtthismth12 = 750.26 WHERE amtthismth12 = 750.25`);
  assert.equal(await ask(), 'other'); // the count and the sum are what they were, and it is still seen
  await p.months('publish', { classCode: '3', period: M, status: 'withdrawn' });
  assert.equal(await ask(), 'withdrawn');
  await p.months('publish', { classCode: '3', period: M });
  await p.months('bt05', '3', { year: 2026, month: 11, previous: 10 });
  const [r] = await payroll.compare([{ ...NAVY, mark: taken.mark }]);
  assert.deepEqual([r.state, r.reason], ['unknown', 'Payroll is still on November 2026 for this class.']);
});

test('the login reads the named columns of every class database, nothing else there, and cannot write', async () => {
  assert.ok((await p.asReader(`SELECT his_empno, amtthismth12 FROM ${class3}.py_payhistory`)).length > 0);
  for (const sql of [`SELECT * FROM ${class3}.py_masterpayded`, `SELECT totpaidtodate FROM ${class3}.py_masterpayded`, `SELECT 1 FROM ${class3}.py_payhistory WHERE amtthismth1 IN (SELECT totpaidtodate FROM ${class3}.py_masterpayded)`,
    `UPDATE ${class3}.py_payhistory SET amtthismth1 = 0`, `INSERT INTO ${class3}.py_ipis_payhistory (numb, period) VALUES ('x', '202612')`, `DELETE FROM ${class3}.py_mastercum`, "UPDATE sync_publications SET status = 'published'", `CREATE TABLE ${class3}.x (id INT)`]) {
    await assert.rejects(p.asReader(sql), { code: /DENIED/ }, sql);
  }
});

test('payroll away or slow is said in plain words, with nothing of the login in them', async () => {
  const { execFileSync } = require('child_process'); // eslint-disable-line global-require
  const ask = `require('./src/modules/payroll-source/payroll.months').take(${JSON.stringify(NAVY)}).then(() => console.log('taken'), (e) => console.log(e.message))`;
  assert.equal(execFileSync(process.execPath, ['-e', ask], { cwd: require('path').join(__dirname, '..', '..'), env: { ...process.env, PAYROLL_DB_PORT: '1' }, encoding: 'utf8' }).trim(), 'Payroll could not be reached.'); // eslint-disable-line global-require
  assert.equal(execFileSync(process.execPath, ['-e', ask], { cwd: require('path').join(__dirname, '..', '..'), env: { ...process.env, PAYROLL_DB_PASSWORD: 'wrong' }, encoding: 'utf8' }).trim(), 'Payroll refused the login of this system.'); // eslint-disable-line global-require
  const conn = await require('mysql2/promise').createConnection({ host: process.env.DB_HOST || '127.0.0.1', port: Number.parseInt(process.env.DB_PORT || '3306', 10), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: p.database }); // eslint-disable-line global-require
  try {
    await conn.query('LOCK TABLES sync_publications WRITE');
    await assert.rejects(payroll.take(NAVY), /^PayrollFault: Payroll took too long to answer\.$/);
  } finally { await conn.end(); }
});
