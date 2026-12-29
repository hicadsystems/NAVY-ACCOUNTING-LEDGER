'use strict';

/*
 * The ledger beside the rehearsal: its own routes on a database of its own, reading the online payroll with the login the grants make.
 *
 *   const books = await open(settings)
 *   books.refresh()                             Refresh From Payroll, and what it says
 *   books.look(period)                          Look at Payroll
 *   books.takeIn(classCode, source, period)     the month, taken in: { id, ... } as its page has it, or { refused }
 *   books.post(id)                              sent by one, approved by another
 *   books.lines(id), books.balance(fund, member), books.check(), books.compare(), books.close()
 */
const path = require('path');

async function open(reader, { period = '202611' } = {}) {
  const tests = path.join(__dirname, '..', '..', '..', 'tests', 'db');
  const h = require(path.join(tests, 'harness')).open('rehearsal', { reader }); // eslint-disable-line global-require, import/no-dynamic-require
  const { start, EVERY } = require(path.join(tests, 'api')); // eslint-disable-line global-require, import/no-dynamic-require
  const ledger = require('../../../src/modules/ledger/ledger.api'); // eslint-disable-line global-require
  const { check } = require('../../../src/modules/ledger/ledger.check'); // eslint-disable-line global-require
  const { db } = h;
  await h.create();
  const w = await h.world({ first: period, period, members: 0 });
  await db.query("INSERT IGNORE INTO ref_rank (name, code, sort_order) SELECT * FROM (VALUES ROW('Trainee', 'TR', 90)) AS v (name, code, sort_order)");
  for (const statement of require('fs').readFileSync(path.join(__dirname, '../../../src/db/seeds/001_static_tables.sql'), 'utf8').match(/INSERT IGNORE INTO ref_rank[\s\S]*?;/g)) await db.query(statement); // eslint-disable-line global-require
  const app = await start(h);
  const ada = await app.person({ username: 'ada', fund: w.funds.a, may: EVERY });
  const ben = await app.person({ username: 'ben', fund: w.funds.a, may: EVERY });
  const ok = (r) => { if (r.status >= 300) throw new Error(`${r.status} ${JSON.stringify(r.body)}`); return r.body.data; };
  const page = async (id) => ok(await ada.get(`/api/payroll/months/${id}`));
  const act = async (who, id, what, more = {}) => { const m = await page(id); return ok(await who.post(`/api/payroll/months/${id}/${what}`, { version: m.version, opens: m.opens, ...more })); };

  return {
    h, db, w, ada, ben, ledger, page, act,
    async refresh() {
      const { runId } = ok(await ada.post('/api/members/refresh'));
      for (;;) {
        const [r] = await db.query('SELECT * FROM member_refreshes WHERE id = ?', [runId]);
        if (r.status !== 'running') return r;
        await new Promise((resolve) => { setTimeout(resolve, 50); });
      }
    },
    look: async (month) => { const r = await ada.post('/api/payroll/look', { period: month }); return r.status === 200 ? ok(await ada.get(`/api/payroll/months?month=${month}`)) : { refused: r.body.error.message }; },
    async matchCodes(list) {
      for (const [code, source, goesTo, fund] of list) {
        const [{ id: codeId }] = await db.query('SELECT id FROM payroll_codes WHERE code = ?', [code]);
        const { id } = ok(await ada.post('/api/payroll/codes', { codeId, source, goesTo, fundId: fund ? w.funds[fund] : null, from: period }));
        ok(await ben.post(`/api/payroll/codes/${id}/approve`));
      }
    },
    async takeIn(classCode, source, month) {
      const r = await ada.post('/api/payroll/months', { classCode, source, period: month });
      return r.status === 200 ? page(r.body.data.id) : { refused: r.body.error.message };
    },
    async post(id) { await act(ada, id, 'send'); await act(ben, id, 'approve'); return page(id); },
    lines: async (id) => ok(await ada.get(`/api/payroll/months/${id}/lines?list=all`)),
    differences: async (id, others = 0) => ok(await ada.get(`/api/payroll/months/${id}/differences?others=${others}`)),
    compare: async () => ok(await ada.post('/api/payroll/compare')),
    async balance(fund, memberId) {
      const accountId = await ledger.findMemberAccount({ fundId: w.funds[fund], memberId, type: 'contribution' });
      return accountId ? ledger.balance({ fundId: w.funds[fund], accountId }) : '0.00';
    },
    check: () => check(),
    async close() { await app.stop(); await h.drop(); },
  };
}

module.exports = { open };
