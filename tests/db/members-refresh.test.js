'use strict';

/*
 * The refresh against a real second database: a made-up payroll, read by a login that has the named columns and
 * nothing else. Every case of docs/waves/wave-5-members.md section 1.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const h = require('./harness').open('refresh', { payroll: true });
const refresh = require('../../src/modules/members/members.refresh');
const runs = require('../../src/modules/members/members.runs');
const members = require('../../src/modules/members/members.service');

const { db, payroll } = h;
let w;
let me;
const run = (options) => refresh.run(me, options);
const by = async (number) => (await db.query('SELECT * FROM members WHERE number_key = ?', [number.replace(/\W/g, '').toUpperCase()]))[0];
const changesOf = (runId, kind) => db.query('SELECT c.field, c.was, c.is_now, m.service_number FROM member_refresh_changes c JOIN members m ON m.id = c.member_id WHERE c.refresh_id = ? AND c.kind = ? ORDER BY c.id', [runId, kind]);
/** The register as text: the same before and after means that nothing at all was changed. */
const picture = async () => {
  const out = [];
  for (const t of ['members', 'member_numbers', 'member_ranks', 'member_family', 'member_settlements', 'member_refresh_changes']) out.push(await db.query(`SELECT * FROM ${t} ORDER BY id`));
  return JSON.stringify(out);
};
const counts = (r) => [r.added, r.changed, r.left, r.returned, r.renumbered, r.gone];

test.before(async () => {
  await h.create();
  w = await h.world({ members: 0 });
  me = w.people.enter;
  await db.query("INSERT INTO ref_rank (name, code, sort_order) VALUES ('Seaman', 'SM', 1), ('Able Seaman', 'AB', 2), ('Warrant', 'WO', 3), ('Commander', 'CDR', 4), ('Captain', 'CAPT', 5)");
  await payroll.make({ people: 60 });
  await payroll.query(`REVOKE SELECT (gsm_number) ON hr_employees FROM '${payroll.user}'@'%'`); // a column nobody granted
});
test.after(h.drop);

test('the login reads its columns, cannot read a password, and cannot write', async () => {
  assert.equal((await payroll.asReader('SELECT Empl_ID, Surname FROM hr_employees')).length, 61);
  for (const column of ['password', 'token', 'reset_hash', 'reset_expires_at', 'password_changed_at']) {
    await assert.rejects(payroll.asReader(`SELECT ${column} FROM hr_employees`), { code: 'ER_COLUMNACCESS_DENIED_ERROR' }, column);
  }
  await assert.rejects(payroll.asReader('SELECT * FROM hr_employees'), { code: /DENIED/ });
  await assert.rejects(payroll.asReader("SELECT 1 FROM hr_employees WHERE password LIKE 'n%'"), { code: 'ER_COLUMNACCESS_DENIED_ERROR' });
  await assert.rejects(payroll.asReader('SELECT totpaidtodate FROM py_masterpayded'), { code: /DENIED/ });
  for (const sql of ["UPDATE hr_employees SET Surname = 'X'", "INSERT INTO children (child_id) VALUES (999)", 'DELETE FROM nextofkin', 'CREATE TABLE x (id INT)', 'DROP TABLE children', `SELECT 1 FROM \`${h.database}\`.members`]) {
    await assert.rejects(payroll.asReader(sql), { code: /DENIED/ }, sql);
  }
});

test('the first refresh brings everyone, says what payroll did not send, and lists what needs a look', async () => {
  const r = await run();
  assert.deepEqual([r.status, r.people, counts(r)], ['done', 60, [60, 0, 0, 0, 0, 0]]);
  assert.deepEqual(r.missing.map((m) => [m.table, m.columns]), [['Members', ['Phone Number']]]);
  const said = r.notices.list.map((n) => n.text).join('\n');
  assert.match(said, /"NN\/90007" and "nn 90007"/);
  assert.match(said, /Date of Birth "19800231" is not a date/);
  assert.match(said, /rank "XYZ" of 1 member is not in the Rank table/);
  const left = await by('NN/90005');
  assert.deepEqual([left.status, left.date_left, left.service_number], ['left', '2026-06-30', 'NN/90005']);
  assert.deepEqual([(await by('NN/90008')).birth_date, (await by('NN/90009')).birth_date, (await by('NN/90010')).birth_date], [null, null, '1980-11-11']);
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM member_family WHERE kind = 'kin'"))[0].n, 60);
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM payroll_classes'))[0].n, 6);
  // nothing of the sign-in columns is anywhere here
  assert.ok(!(await picture()).includes(payroll.madeUp.UNREADABLE));
});

test('codes come as what payroll’s lists say they stand for, and a rank also by its description', async () => {
  const m = await by('NN/90005');
  assert.deepEqual([m.payroll_status, m.exit_type, m.command, m.location, m.branch, m.address], ['ACTIVE', 'RETIRED', 'COMMAND 3', 'B06', 'BASE 6', '5 MADE UP STREET']);
  const kin = await db.query("SELECT DISTINCT relationship FROM member_family WHERE kind = 'kin' ORDER BY 1");
  assert.deepEqual(kin.map((k) => k.relationship), ['BROTHER', 'SON', 'WIFE']);
  const named = await db.query("SELECT kind, COUNT(first_name) AS named, COUNT(*) AS n FROM member_family WHERE kind <> 'kin' GROUP BY kind ORDER BY kind");
  assert.deepEqual(named.map((x) => [x.kind, x.named, x.n]), [['spouse', 20, 20], ['child', 30, 30]]);
  // payroll writes LT; this Rank table has the rank under its name alone
  await db.query("INSERT INTO ref_rank (name, code, sort_order) VALUES ('Lieutenant', 'LTN', 9)");
  assert.equal((await run()).status, 'done');
  const [{ n }] = await db.query("SELECT COUNT(*) AS n FROM members m JOIN ref_rank r ON r.id = m.rank_id WHERE m.rank_text = 'LT' AND r.code = 'LTN'");
  assert.ok(n > 0);
});

test('a unit twice in payroll’s list doubles nobody, and a code with no unit has no branch', async () => {
  const before = (await db.query('SELECT COUNT(*) AS n FROM members'))[0].n;
  await payroll.query("INSERT INTO ac_costcentre (unitcode, unitdesc) VALUES (' b06 ', 'ANOTHER NAME'), ('B06', '')");
  await payroll.query("DELETE FROM ac_costcentre WHERE unitcode = 'B05'");
  assert.equal((await run()).status, 'done');
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM members'))[0].n, before);
  assert.deepEqual((await db.query("SELECT DISTINCT location, branch FROM members WHERE location IN ('B05', 'B06') ORDER BY location")).map((m) => [m.location, m.branch]), [['B05', null], ['B06', 'ANOTHER NAME']]);
});

test('the same payroll again changes nothing', async () => {
  const before = await picture();
  assert.deepEqual(counts(await run()), [0, 0, 0, 0, 0, 0]);
  assert.equal(await picture(), before);
});

test('added, changed, left, returned, renumbered, and a number nobody can place', async () => {
  const twelve = (await by('NN/90012')).id;
  const thirteen = (await by('NN/90013')).id;
  const user = (await db.query("SELECT id FROM users WHERE username = 'third'"))[0].id;
  await db.query('UPDATE users SET member_id = ? WHERE id = ?', [twelve, user]);
  await payroll.later({ people: 60 });
  await payroll.query("UPDATE hr_employees SET OtherName = 'Renamed Person' WHERE Empl_ID = 'NN/90017'");
  const r = await run();
  assert.deepEqual([r.status, counts(r)], ['done', [2, 5, 1, 1, 1, 1]]);
  // renumbered: the same id, the old number kept, nothing lost
  const m = await by('NN/98012');
  assert.deepEqual([m.id, await by('NN/90012')], [twelve, undefined]);
  assert.deepEqual((await members.get(twelve, {})).formerNumbers.map((n) => n.serviceNumber), ['NN/90012']);
  assert.equal((await members.list({ tab: 'all', q: 'nn90012' })).rows[0].id, twelve, 'found by the number it had');
  assert.deepEqual((await changesOf(r.runId, 'renumbered')).map((c) => [c.was, c.is_now]), [['NN/90012', 'NN/98012']]);
  // the account linked to a member carries payroll's name for them
  assert.equal((await db.query('SELECT full_name FROM users WHERE id = ?', [user]))[0].full_name, m.full_name);
  // the one that cannot be placed: gone, still a member, listed with who it may be
  const gone = (await db.query('SELECT * FROM members WHERE id = ?', [thirteen]))[0];
  assert.deepEqual([gone.in_payroll, gone.status, gone.number_key], [0, 'active', 'NN90013']);
  const [question] = await db.query("SELECT * FROM member_settlements WHERE status = 'open'");
  assert.deepEqual([question.member_id, question.kind, question.suggested_id], [thirteen, 'gone', (await by('NN/98013')).id]);
  assert.equal((await by('NN/90005')).status, 'active');
  assert.equal((await by('NN/90014')).status, 'left');
  assert.deepEqual((await changesOf(r.runId, 'changed')).filter((c) => c.service_number === 'NN/90015').map((c) => [c.field, c.was, c.is_now]), [['Rank', 'WO', 'CDR'], ['Account Number', '3000000555', '3888888888']]);
  // the rank before is kept with the day the new one came
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM member_ranks WHERE member_id = ?', [(await by('NN/90015')).id]))[0].n, 2);
  const again = await run();
  assert.deepEqual([counts(again), await changesOf(again.runId, 'changed')], [[0, 0, 0, 0, 0, 0], []]);
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM member_settlements'))[0].n, 1);
});

test('a payroll class that is not for the ledger: nobody of it comes in, and who is moved to it goes', async () => {
  const all = (await db.query('SELECT id, service_number, number_key FROM members m WHERE in_payroll = 1 AND joined_into_id IS NULL AND NOT EXISTS (SELECT 1 FROM member_settlements s WHERE m.id IN (s.member_id, s.suggested_id, s.other_id)) ORDER BY id DESC LIMIT 2'));
  const [plainOne, withMoney] = all;
  const classOf = async (m) => (await payroll.query('SELECT payrollclass FROM hr_employees WHERE Empl_ID = ?', [m.service_number]))[0].payrollclass;
  const was = new Map();
  for (const m of all) was.set(m.id, await classOf(m));
  await db.query("UPDATE users SET member_id = ? WHERE id = ?", [withMoney.id, me.userId]);
  await payroll.query("INSERT INTO py_payrollclass (classcode, classname) VALUES ('Z', 'Not for Pay')");
  await payroll.query("UPDATE hr_employees SET payrollclass = 'Z' WHERE Empl_ID IN (?)", [[plainOne.service_number, withMoney.service_number]]);
  const r = await run();
  assert.equal(r.status, 'done', r.problem);
  assert.deepEqual([r.gone, r.added], [0, 0]);
  assert.equal(await by(plainOne.service_number), undefined); // nothing recorded: off the register
  const kept = await by(withMoney.service_number);
  assert.deepEqual([kept.id, kept.in_payroll], [withMoney.id, 0]);
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM member_settlements WHERE member_id = ? AND status = 'open'", [withMoney.id]))[0].n, 0);
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM payroll_classes WHERE code = 'Z'"))[0].n, 0);
  assert.ok(r.notices.list.some((n) => /^1 person of a payroll class that is not for the ledger taken off/.test(n.text)) && r.notices.list.some((n) => /^1 of that class is kept/.test(n.text)));
  const before = await picture();
  const second = await run();
  assert.deepEqual([counts(second), await picture()], [[0, 0, 0, 0, 0, 0], before]);
  // taken out of the class again: both are in the register
  for (const m of [plainOne, withMoney]) await payroll.query('UPDATE hr_employees SET payrollclass = ? WHERE Empl_ID = ?', [was.get(m.id), m.service_number]);
  await payroll.query("DELETE FROM py_payrollclass WHERE classcode = 'Z'");
  const third = await run();
  assert.deepEqual([third.added, third.returned, (await by(withMoney.service_number)).in_payroll, !!(await by(plainOne.service_number))], [1, 1, 1, true]);
  await db.query('UPDATE users SET member_id = NULL WHERE id = ?', [me.userId]);
});

test('a number that comes back answers its own question', async () => {
  await payroll.add(13);
  const r = await run();
  assert.deepEqual([r.returned, r.status], [1, 'done']);
  assert.equal((await db.query("SELECT status FROM member_settlements ORDER BY id LIMIT 1"))[0].status, 'closed');
  assert.equal((await by('NN/90013')).in_payroll, 1);
});

test('a column or table that is not sent any more never blanks what came before', async () => {
  const before = await by('NN/90016');
  assert.ok(before.email && before.birth_date);
  await payroll.query('ALTER TABLE hr_employees DROP COLUMN email, DROP COLUMN Birthdate');
  await payroll.query('DROP TABLE children, spouse');
  await payroll.query('DELETE FROM nextofkin');
  const r = await run();
  assert.deepEqual([r.status, counts(r)], ['done', [0, 0, 0, 0, 0, 0]]);
  assert.deepEqual(r.missing.map((m) => [m.table, m.columns]), [['Members', ['Date of Birth', 'Email', 'Phone Number']], ['Children', []], ['Spouse', []]]);
  const after = await by('NN/90016');
  assert.deepEqual([after.email, after.birth_date], [before.email, before.birth_date]);
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM member_family WHERE kind = 'child'"))[0].n, 30);
  assert.ok((await db.query("SELECT COUNT(*) AS n FROM member_family WHERE kind = 'kin'"))[0].n >= 60, 'an empty list of next of kin was believed');
  assert.match(r.notices.list.map((n) => n.text).join(), /Next of Kin: payroll sent none at all/);
  // what was never brought says so; what an earlier refresh brought is shown
  const shown = await members.get(after.id, {});
  assert.ok(shown.notSent.includes('phone') && !shown.notSent.includes('email'));
});

test('one next of kin less is taken off, and one more is added', async () => {
  await payroll.make({ people: 60 });
  await payroll.query("UPDATE hr_employees SET Empl_ID = 'NN/98012' WHERE Empl_ID = 'NN/90012'");
  await payroll.query("DELETE FROM nextofkin WHERE Empl_ID = 'NN/90020'");
  await payroll.query("INSERT INTO nextofkin (Empl_ID, FirstName, LastName, RShipcode) VALUES ('nn90021', 'Another', 'Person', 'SON')");
  await run();
  const kin = async (n) => (await db.query("SELECT COUNT(*) AS n FROM member_family WHERE kind = 'kin' AND member_id = ?", [(await by(n)).id]))[0].n;
  assert.deepEqual([await kin('NN/90020'), await kin('NN/90021')], [0, 2]);
  // still under the number the member had before
  assert.equal(await kin('NN/98012'), 1);
});

/** Whatever `break_` does to payroll, the register stays as it was and the run says why. */
async function stays(break_, mend, words) {
  const before = await picture();
  await break_();
  try {
    const r = await run();
    assert.equal(r.status, 'failed');
    assert.match(r.problem, words);
    assert.equal(await picture(), before);
    const s = await runs.state();
    assert.deepEqual([s.last.status, s.last.problem, s.good.status], ['failed', r.problem, 'done']);
  } finally {
    await mend();
  }
  assert.equal((await run()).status, 'done', 'it does not go on once payroll is well again');
}

test('nobody in the answer, no list of people, a package being applied, and no connection: the last good copy stays', async () => {
  await stays(() => payroll.query('RENAME TABLE hr_employees TO kept'), () => payroll.query('RENAME TABLE kept TO hr_employees'), /list of people is not there/);
  await stays(async () => { await payroll.query('CREATE TABLE kept AS SELECT * FROM hr_employees'); await payroll.query('DELETE FROM hr_employees'); }, () => payroll.query('INSERT INTO hr_employees SELECT * FROM kept'), /nobody in it/);
  await stays(() => payroll.query("INSERT INTO sync_runs (run_uuid, package_id, status, started_at) VALUES (UUID(), 1, 'running', NOW())"), () => payroll.query('UPDATE sync_runs SET finished_at = NOW()'), /applying a package/);
  const reader = require('../../src/modules/payroll-source/payroll.reader');
  const { read } = reader;
  await stays(() => { reader.read = () => { throw new reader.PayrollFault('Payroll could not be reached.'); }; }, () => { reader.read = read; }, /could not be reached. Nothing was changed/);
});

test('a login that payroll refuses: a plain sentence, without the login’s name', async () => {
  const mysql = require('mysql2/promise');
  const conn = await mysql.createConnection({ host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  await conn.query(`ALTER USER '${payroll.user}'@'%' ACCOUNT LOCK`);
  try {
    const r = await run();
    assert.equal(r.status, 'failed');
    assert.ok(!r.problem.includes(payroll.user), r.problem);
  } finally {
    await conn.query(`ALTER USER '${payroll.user}'@'%' ACCOUNT UNLOCK`);
    await conn.end();
  }
});

test('more than the set share gone or left stops and asks; a person goes on, for that many and no more', async () => {
  const before = await picture();
  // the setting is 5 per cent: 3 of 59 or 60 active members is over it
  const gone = ['NN/90031', 'NN/90032', 'NN/90033', 'NN/90034'];
  await payroll.query('DELETE FROM hr_employees WHERE Empl_ID IN (?)', [gone]);
  const r = await run();
  assert.deepEqual([r.status, r.gone], ['stopped', 4]);
  assert.match(r.problem, /4 of the \d+ active members .* more than 5%/);
  assert.equal(await picture(), before);
  const s = await runs.state();
  assert.deepEqual(s.asks, { id: r.runId, going: 4 });
  // one more has gone since the person looked: it asks again
  await payroll.query("DELETE FROM hr_employees WHERE Empl_ID = 'NN/90035'");
  const more = await run({ allow: r.runId });
  assert.deepEqual([more.status, more.gone], ['stopped', 5]);
  await assert.rejects(run({ allow: r.runId }), { code: 'STATUS_CHANGED' });
  const done = await run({ allow: more.runId });
  assert.deepEqual([done.status, done.gone], ['done', 5]);
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM member_settlements WHERE status = 'open'"))[0].n >= 5, true);
  assert.equal((await runs.state()).asks, null);
  for (const n of [31, 32, 33, 34, 35]) await payroll.add(n);
  assert.equal((await run()).returned, 5);
});

test('a refresh begun the moment another has ended is not told that it is still running', async () => {
  for (let i = 0; i < 25; i += 1) assert.equal((await run()).status, 'done');
});

test('a refresh that ends while the page asks about it is not taken for one that was cut off', async (t) => {
  // eslint-disable-next-line global-require
  const register = require('../../src/modules/members/members.refresh.repo');
  const { insertId } = await db.query("INSERT INTO member_refreshes (status) VALUES ('running')");
  // the row has been read as running; the refresh ends, and only then is the lock looked at
  t.mock.method(register, 'isBusy', async () => {
    await db.query("UPDATE member_refreshes SET status = 'done', finished_at = NOW() WHERE id = ?", [insertId]);
    return false;
  });
  const { last, good } = await runs.state();
  assert.deepEqual([last.id, last.status, good.id], [insertId, 'done', insertId]);
  await db.query('DELETE FROM member_refreshes WHERE id = ?', [insertId]);
});

test('two at once: one runs, the other is told', async () => {
  const all = await Promise.allSettled([run(), run(), run()]);
  assert.equal(all.filter((x) => x.status === 'fulfilled' && x.value.status === 'done').length, 1);
  assert.deepEqual(all.filter((x) => x.status === 'rejected').map((x) => x.reason.code), ['REFRESH_RUNNING', 'REFRESH_RUNNING']);
});

test('cut off in the middle: nothing is changed, the page says so, and the next one runs', async (t) => {
  const before = await picture();
  await payroll.query("UPDATE hr_employees SET location = 'ELSEWHERE', Title = 'CDR' WHERE Empl_ID < 'NN/90040'");
  // this connection holds one member, so the other process stops half way through its writing
  const hold = await db.getPool().getConnection();
  await hold.query('START TRANSACTION');
  await hold.query("SELECT id FROM members WHERE number_key = 'NN90030' FOR UPDATE");
  const script = `const r = require('${path.join(__dirname, '../../src/modules/members/members.refresh')}'); r.run({ userId: null, username: 'SYSTEM' });`;
  const child = spawn(process.execPath, ['-e', script], { env: process.env, stdio: 'ignore' });
  t.after(() => { child.kill('SIGKILL'); hold.destroy(); });
  for (let i = 0; ; i += 1) {
    assert.ok(i < 200, 'the other process never came to the member that is held');
    const [{ n }] = await db.query("SELECT COUNT(*) AS n FROM information_schema.PROCESSLIST WHERE DB = DATABASE() AND INFO LIKE 'INSERT INTO members%'");
    if (n) break;
    await new Promise((resolve) => { setTimeout(resolve, 50); });
  }
  assert.equal((await runs.state()).last.status, 'running');
  child.kill('SIGKILL');
  await new Promise((resolve) => { child.on('exit', resolve); });
  await hold.query('ROLLBACK');
  // MySQL sees that it is dead, undoes what it wrote and lets go of its lock
  for (let i = 0; (await runs.state()).last.status === 'running'; i += 1) { assert.ok(i < 100); await new Promise((resolve) => { setTimeout(resolve, 50); }); }
  assert.match((await runs.state()).last.problem, /cut off/);
  assert.equal(await picture(), before);
  const r = await run();
  assert.deepEqual([r.status, r.changed > 30], ['done', true]);
  assert.equal((await db.query("SELECT COUNT(*) AS n FROM member_refreshes WHERE status = 'running'"))[0].n, 0);
});

test('the daily job: it says how it went, and a run that failed fails the job', async () => {
  const jobs = require('../../src/shared/jobs');
  require('../../src/modules/members/members.jobs');
  const today = async (day) => (await jobs.runDue({ today: day })).find((j) => j.name === 'members.refresh');
  const good = await today('2026-12-29');
  assert.deepEqual([good.status, /people: 0 added/.test(good.note)], ['done', true], good.note);
  await payroll.query("INSERT INTO sync_runs (run_uuid, package_id, status, started_at) VALUES (UUID(), 1, 'running', NOW())");
  const bad = await today('2026-12-30');
  assert.deepEqual([bad.status, /applying a package/.test(bad.note)], ['failed', true], bad.note);
  await payroll.query('UPDATE sync_runs SET finished_at = NOW()');
  assert.equal((await today('2026-12-30')).status, 'done', 'a day that failed is not tried again');
});

test('a refresh is one row in the audit trail, with what it did', async () => {
  const rows = await db.query("SELECT username, changes FROM audit_trail WHERE table_name = 'members' ORDER BY id");
  assert.ok(rows.length >= 3);
  assert.deepEqual(rows[0].username, 'enter');
});
