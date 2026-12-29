'use strict';

/*
 * The statements over the demo books: the seeds, npm run demo:books and npm run demo:members in a database of their own,
 * and then every fund and all funds together, in every month. Nothing here knows a figure: each statement is held against
 * the other, the trial balance, and the accounts behind it.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const h = require('./harness').open('statements_demo', { payroll: true });
const ledger = require('../../src/modules/ledger/ledger.api');
const service = require('../../src/modules/reports/reports.service');
const money = require('../../src/shared/money');

const { db } = h;
const ROOT = path.join(__dirname, '..', '..');
const run = (...args) => promisify(execFile)(process.execPath, args, { cwd: ROOT, env: process.env });
const kobo = (cell) => money.parse(cell.amount);
let funds;

test.before(async () => {
  await h.create();
  await run('migrate.js', 'seed');
  await run('scripts/dev/demo-books.js');
  await run('scripts/dev/demo-members.js');
  funds = (await db.query('SELECT id, code, name FROM funds ORDER BY code'));
});
test.after(h.drop);

test('in every fund and month the sheet balances and its surplus is the surplus report’s and the trial balance’s', async () => {
  const seen = [];
  for (const fund of funds) {
    const { months } = await service.balanceSheet(fund, {});
    for (const { code } of months) {
      const sheet = await service.balanceSheet(fund, { upTo: code });
      const year = await service.surplusDeficit(fund, { upTo: code });
      const [assets, liabilities, own] = sheet.sections.map((s) => kobo(s.total[0]));
      assert.equal(assets, liabilities + own, `${fund.code} ${code}`);
      assert.equal(sheet.balances, true);
      const surplus = kobo(sheet.sections[2].lines.find((l) => l.key === 'surplus').cells[0]);
      assert.equal(surplus, kobo(year.surplus.cells[0]), `${fund.code} ${code}`);
      const trial = await ledger.trialBalance({ fundId: fund.id, upTo: code, mode: 'main', pageSize: 1000 });
      assert.ok(trial.agrees);
      const of = (...first) => trial.rows.filter((r) => first.includes(r.code[0])).reduce((t, r) => t + money.parse(r.debit) - money.parse(r.credit), 0n);
      assert.deepEqual([assets, liabilities, surplus], [of('1'), -of('2'), -of('4', '5')], `${fund.code} ${code}`); // the demo books hold one year only
      seen.push(`${fund.code} ${code}`);
    }
  }
  assert.equal(seen.length, 19, seen.join(', ')); // three funds from July to December, one in December only
});

test('all funds together is the sum of the funds, line by line', async () => {
  const { months } = await service.balanceSheet(funds[0], { funds: 'all' });
  assert.equal(months.length, 6);
  for (const { code } of months) {
    const all = await service.balanceSheet(funds[0], { funds: 'all', upTo: code });
    assert.equal(all.balances, true);
    const open = (await Promise.all(funds.map((f) => service.balanceSheet(f, {})))).map((s, i) => [funds[i], s.months.some((m) => m.code === code)]).filter(([, has]) => has);
    const each = await Promise.all(open.map(([f]) => service.balanceSheet(f, { upTo: code })));
    for (const [i, section] of all.sections.entries()) {
      for (const line of section.lines) {
        const sum = each.reduce((t, s) => { const l = s.sections[i].lines.find((x) => x.key === line.key); return t + (l ? kobo(l.cells[0]) : 0n); }, 0n);
        assert.equal(kobo(line.cells[0]), sum, `${code} ${line.name}`);
      }
    }
  }
});

test('the accounts behind each figure add up to it, and the members to their row', async () => {
  let members = 0;
  for (const query of [{}, { funds: 'all' }]) {
    const nvp = funds.find((f) => f.code === 'NVP');
    for (const [read, behind] of [['balanceSheet', 'sheetAccounts'], ['surplusDeficit', 'surplusAccounts']]) {
      const s = await service[read](nvp, query);
      for (const line of s.sections.flatMap((x) => x.lines).filter((l) => l.opens)) {
        const a = await service[behind](nvp, { ...query, line: line.key });
        const sum = a.rows.reduce((t, r) => t + kobo(r.cells[0]), 0n);
        assert.equal(a.totalPages, 1);
        assert.deepEqual([sum, kobo(a.meta.totals[0])], [kobo(line.cells[0]), kobo(line.cells[0])], line.name);
        for (const row of a.rows.filter((r) => r.membersOf)) {
          let total = 0n;
          let count = 0;
          for (let page = 1, last = 1; page <= last; page += 1) {
            const m = await service[behind](nvp, { ...query, line: line.key, members: String(row.membersOf), page: String(page) });
            last = m.totalPages;
            assert.ok(m.rows.length <= 25);
            total += m.rows.reduce((t, r) => t + kobo(r.cells[0]), 0n);
            count += m.rows.length;
          }
          assert.deepEqual([total, count], [kobo(row.cells[0]), row.members], row.name);
          members += count;
        }
      }
    }
  }
  assert.ok(members > 25, `${members} members' accounts`);
});
