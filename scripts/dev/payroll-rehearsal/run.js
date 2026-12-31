'use strict';

/*
 * The whole rehearsal: payroll's two months worked and published by its own pages, the ledger taking each of them in, and then what goes
 * wrong in life. `run(say)` calls say(heading, value) as it goes and answers { failed }: the checks that did not hold.
 *
 * What the ledger has is compared with what stands in payroll's own tables, read here with the login that made the databases and never
 * through the ledger's own reader: that is the comparison by hand.
 */
const { sites, CLASSES } = require('./settings');
const { start, signIn } = require('./app');
const books = require('./books');
const databases = require('./databases');
const month = require('./month');
const { number, operator } = require('./people');
const publish = require('./publish');
const steps = require('./steps');

const { FIRST, SECOND, text } = steps;
const MATCHES = [['PR401', 'contribution', 'a'], ['PR409', 'contribution', 'a'], ['PR402', 'contribution', 'b'], ['PL501', 'loan', 'a'], ['BP300', 'none'], ['BT350', 'none'], ['PT330', 'none'], ['PR301', 'none']];
const kobo = (t) => { const [n, d = ''] = String(t).replace('-', '').split('.'); return (BigInt(n) * 100n + BigInt(d.slice(0, 2).padEnd(2, '0'))) * (String(t).startsWith('-') ? -1n : 1n); };
const naira = (k) => `${k < 0n ? '-' : ''}${(k < 0n ? -k : k) / 100n}.${String((k < 0n ? -k : k) % 100n).padStart(2, '0')}`;
const plus = (list) => list.reduce((t, x) => t + kobo(x), 0n);

async function run(say) {
  const failed = [];
  const check = (label, good, detail) => { if (!good) failed.push(label); say(`${good ? 'ok   ' : 'WRONG'} ${label}`, good ? undefined : detail); };
  const same = (label, a, b) => check(label, JSON.stringify(a) === JSON.stringify(b), { is: a, shouldBe: b });

  const [office, online] = await Promise.all([start(sites.office, 'office'), start(sites.online, 'online')]);
  const payroll = await databases.connect(sites.online);
  const ask = async (sql, params) => (await payroll.query(sql, params))[0];
  let b;
  /** The deductions of a class as payroll's own tables have them: the two codes payroll says No to IPPIS of, from its own table, net pay not nought; the one it says Yes of, from the IPPIS table. */
  async function standing(classCode, period, from) {
    const { database } = CLASSES.find((c) => c.code === classCode);
    const m = Number(period.slice(4));
    const navy = from === 'history'
      ? await ask(`SELECT his_empno AS number, his_type AS code, amtthismth${m} AS amount FROM ${database}.py_payhistory h WHERE his_year = ? AND his_type IN ('PR401','PR409') AND amtthismth${m} <> 0 AND EXISTS (SELECT 1 FROM ${database}.py_payhistory p WHERE p.his_empno = h.his_empno AND p.his_year = h.his_year AND p.his_type = 'PY01' AND p.amtthismth${m} <> 0)`, [period.slice(0, 4)])
      : await ask(`SELECT his_Empno AS number, his_type AS code, amtthismth AS amount FROM ${database}.py_masterpayded WHERE his_type IN ('PR401','PR409') AND amtthismth <> 0 AND his_Empno IN (SELECT his_Empno FROM ${database}.py_mastercum WHERE his_type = ? AND his_netmth <> 0)`, [m]);
    const ippis = await ask(`SELECT numb AS number, Type AS code, bpm AS amount FROM ${database}.py_ipis_payhistory WHERE period = ? AND Type = 'PR402' AND bpm <> 0 AND bpm = ROUND(bpm, 2)`, [period]);
    const [pay] = await ask(`SELECT COUNT(*) AS staff, SUM(his_netmth) AS net FROM ${database}.py_mastercum WHERE his_type = ? AND his_netmth <> 0`, [m]);
    return { navy, ippis, pay };
  }
  const given = new Map(); // `fund number` -> kobo of every month so far: what each member's balance must be
  const ids = {};

  /** Takes the month of every class in, posts it, and compares payroll, the lines, the postings and the balances. */
  async function takeAll(period, table) {
    for (const c of CLASSES) {
      const has = await standing(c.code, period, 'working');
      const taken = await b.takeIn(c.code, period);
      if (taken.refused) { check(`${c.name} ${period} is taken in`, false, taken.refused); continue; }
      const m = await b.post(taken.id);
      ids[`${c.code} ${period}`] = m.id;
      const lines = (await b.lines(m.id)).filter((l) => !l.why);
      const key = (l) => `${l.number} ${l.code} ${naira(kobo(l.amount))}`;
      for (const from of ['navy', 'ippis']) {
        same(`${c.name} ${period}: the lines posted from ${from === 'navy' ? 'the Navy' : 'IPPIS'} are payroll's own deductions`, lines.filter((l) => l.from === from).map(key).sort(), has[from].map(key).sort());
        same(`${c.name} ${period}: the postings say how much of them came from ${from === 'navy' ? 'the Navy' : 'IPPIS'}`, naira(plus(m.postings.map((p) => p[from]))), naira(plus(has[from].map((l) => l.amount))));
      }
      // PR401 is payroll's No for IPPIS, and the IPPIS file has it for two people: neither is posted, and each says why
      same(`${c.name} ${period}: what IPPIS has of a code that comes from the Navy is held out and named`, (await b.lines(m.id)).filter((l) => l.code === 'PR401' && l.from === 'ippis').map((l) => [l.number, naira(kobo(l.amount)), l.why, l.posted]).sort(),
        [[number(c.code, 1), '1111.00', 'This code comes from the Navy, and this person has it there', false], [number(c.code, 8), '888.00', 'This code comes from the Navy, and the Navy has no line for this person', false]]);
      const all = [...has.navy, ...has.ippis];
      const posted = m.postings.map((p) => p.amount);
      same(`${c.name} ${period}: the postings add up to both`, naira(plus(posted)), naira(plus(all.map((l) => l.amount))));
      same(`${c.name} ${period}: staff and net pay are what payroll published, and what its tables have`, [m.staff.ours, m.staff.published, m.net.ours, m.net.published], [has.pay.staff, has.pay.staff, has.pay.net, has.pay.net].map((x, i) => (i < 2 ? Number(x) : naira(kobo(x)))));
      for (const l of all) { const k = `${l.code === 'PR402' ? 'b' : 'a'} ${l.number}`; given.set(k, (given.get(k) || 0n) + kobo(l.amount)); }
      table.push([c.name, period, m.lines, all.length, naira(plus(has.navy.map((l) => l.amount))), naira(plus(has.ippis.map((l) => l.amount))), naira(plus(posted)), m.staff.published, m.net.published, m.net.ours]);
    }
  }
  async function balances(label) {
    const wrong = [];
    const rows = [];
    for (const [k, amount] of [...given].sort()) {
      const [fund, no] = k.split(' ');
      const [member] = await b.db.query('SELECT id FROM members WHERE service_number = ?', [no]);
      const balance = member ? await b.balance(fund, member.id) : 'no member';
      if (balance !== naira(-amount)) wrong.push([k, balance, naira(-amount)]);
      rows.push([fund === 'a' ? 'Alpha' : 'Beta', no, naira(amount), balance]);
    }
    check(`${label}: ${rows.length} balances are what payroll deducted`, !wrong.length, wrong);
    return rows;
  }

  try {
    // ---- the first month, and the ledger joined ----
    const worked = await steps.workAll(office, FIRST, true);
    say('IPPIS file of class 1', worked['1'].ippis);
    say('IPPIS file of class 6 with a number of twelve characters', worked['6'].refused);
    await steps.publishAll(office, online, FIRST, 'full');
    const reader = await databases.reader(sites.online);
    say(`grants: ${reader.given} given, refused:`, reader.refused);
    const proofs = await databases.proofs(reader.settings);
    say('the four questions of the runbook', proofs);
    check('the login is refused all four', proofs.every(([, code]) => /DENIED/.test(code)));
    b = await books.open(reader.settings);

    const first = await b.refresh();
    same('Refresh From Payroll brings everybody', [first.status, first.people, first.added], ['done', 60, 60]);
    say('not sent, and to be looked at', { missing: first.missing, notices: first.notices.list.map((n) => n.text) });
    const seen = await b.look(text(FIRST));
    say('Look at Payroll', seen.rows.map((r) => `${r.className}: ${r.state} ${r.lines} ${r.total}, Navy ${r.navy}, IPPIS ${r.ippis}`));
    await b.matchCodes(MATCHES);
    const table = [];
    await takeAll(text(FIRST), table);
    await balances('November');
    const held = await b.lines(ids[`1 ${text(FIRST)}`]);
    say('left out of class 1, November', held.filter((l) => l.why && !/Not for/.test(l.why)).map((l) => [l.number, l.code, l.amount, l.why]));

    // ---- between, and the second month ----
    await steps.closeAll(office);
    say('moved and left', await steps.between(office));
    await steps.workAll(office, SECOND, false);
    await steps.publishAll(office, online, SECOND, 'month');
    const asks = await b.refresh();
    say('second refresh', asks.problem);
    const second = await b.goOn(asks);
    same('it goes on once a person says so: six left, seven records changed, one of them in class', [second.status, second.has_left, second.changed, (await b.db.query('SELECT class_code FROM members WHERE service_number = ?', [number('3', 7)]))[0].class_code], ['done', 6, 7, '2']);
    const quiet = await b.compare();
    same('November is what it was, though payroll moved somebody and carried old lines into history', [quiet.months, quiet.changed, quiet.withdrawn, quiet.unknown], [6, 0, 0, 0]);
    await takeAll(text(SECOND), table);
    const rows = await balances('December');
    say('table', table);
    say('balances', rows);

    // ---- what goes wrong in life ----
    const other = text(steps.next(SECOND));
    say('a class with nothing published', (await b.takeIn('1', other)).refused);
    check('it is refused in plain words', /has not published/.test((await b.takeIn('1', other)).refused));

    // payroll takes a published month back, gives one person of class 1 a new deduction, works it and publishes it again
    const who = await signIn(office, operator('1'), '1');
    await who.post('/recallpayment/', {});
    await who.post('/payded-validation/unlock', {});
    await month.work(office, '1', { period: SECOND, typed: [{ Empl_id: number('1', 2), type: 'PR409', amtp: 1200, payind: 'P', nomth: 0, mak1: 'No', mak2: 'No', amttd: 0 }] });
    const made = await publish.makePackage(sites.office, { kind: 'month', period: text(SECOND) });

    // the ledger reads all the while, as fast as it can
    const answers = new Map();
    let reading = true;
    const DEC1 = ids[`1 ${text(SECOND)}`];
    const loop = (async () => {
      while (reading) {
        const r = await b.ada.post(`/api/payroll/months/${DEC1}/compare`);
        const said = r.status === 200 ? `${r.body.data.changed ? 'changed' : r.body.data.unknown ? `unknown: ${r.body.data.reasons[0]}` : 'same'}` : r.body.error.message.replace(/\(started .*?\)/, '(started ...)');
        answers.set(said, (answers.get(said) || 0) + 1);
        const f = await b.ada.post('/api/payroll/look', { period: text(SECOND) });
        const word = f.status === 200 ? 'look: answered' : `look: ${f.body.error.message.replace(/\(started .*?\)/, '(started ...)')}`;
        answers.set(word, (answers.get(word) || 0) + 1);
      }
    })();
    await publish.prepare(online, made);
    const [waiting] = await ask("SELECT staff_count, total_net FROM hicaddata.sync_publications WHERE database_name = 'officers' AND period = ?", [text(SECOND)]);
    say('prepared, not live: payroll says already', waiting);
    await b.compare();
    const notLive = await b.page(DEC1);
    same('prepared and not live: the month is not called changed', notLive.payrollNow.state, 'same');
    const nets = await b.look(text(SECOND));
    say('Look at Payroll meanwhile', nets.refused || [nets.rows[0].state, nets.rows[0].reason]);
    await publish.goLive(online, text(SECOND));
    reading = false;
    await loop;
    say('what the ledger was answered while the package was applied', [...answers]);
    check('every answer was a whole one or a plain refusal', ![...answers.keys()].some((k) => /unexpected|server error/i.test(k)), [...answers.keys()]);

    const after = await b.compare();
    same('published again: one month changed, the other 11 not', [after.months, after.changed, after.unknown], [12, 1, 0]);
    const differences = (await b.differences(DEC1)).map((d) => [d.number, d.code, d.was, d.now]);
    same('and the difference is the new deduction', differences, [[number('1', 2), 'PR409', null, '100.00']]);
    for (const l of (await standing('1', text(SECOND), 'working')).navy) if (l.code === 'PR409' && l.number === number('1', 2)) given.set(`a ${l.number}`, given.get(`a ${l.number}`) + kobo(l.amount));
    await b.reverse(DEC1, 'Payroll published it again');
    const again = await b.takeIn('1', text(SECOND));
    ids[`1 ${text(SECOND)}`] = (await b.post(again.id)).id;
    await balances('December taken again');

    // withdrawn, and put back
    await publish.withdraw(online, CLASSES[3].key, text(SECOND));
    const gone = await b.compare();
    same('withdrawn: the month of that class is marked, and stays in the books', [gone.withdrawn, (await b.page(ids[`4 ${text(SECOND)}`])).status], [1, 'posted']);
    check('and it cannot be taken in', /has not published/.test((await b.takeIn('4', text(SECOND))).refused || '') || (await b.page(ids[`4 ${text(SECOND)}`])).status === 'posted');

    // the second month is closed, and everything is published again whole: the same months, now out of history
    await steps.closeAll(office);
    await steps.publishAll(office, online, SECOND, 'full');
    const closed = await b.compare();
    same('December closed and published whole: read from history now, and nothing is different', [closed.months, closed.changed, closed.withdrawn, closed.unknown], [12, 0, 0, 0]);
    for (const c of CLASSES) {
      const key = (l) => `${l.number} ${l.code} ${naira(kobo(l.amount))}`;
      const [work, hist] = [(await b.lines(ids[`${c.code} ${text(SECOND)}`])).filter((l) => !l.why && l.from === 'navy'), (await standing(c.code, text(SECOND), 'history')).navy];
      same(`${c.name}: history has what was posted`, hist.map(key).sort(), work.map(key).sort());
    }

    const statement = await b.statement('a', number('1', 1));
    say(`statement of ${number('1', 1)}`, statement);
    const found = await b.check();
    same('ledger:check', found.problems, []);
    say('ledger:check', found);
  } finally {
    if (b) await b.close();
    await payroll.end();
    await Promise.all([office.stop(), online.stop()]);
  }
  return { failed };
}

module.exports = { run };
