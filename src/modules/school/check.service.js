'use strict';

/*
 * The school's records beside the ledger: what each school owes, what is left of each claim, and every posted record with its
 * document. The ledger's own balances are read, never worked out here. It names every difference and repairs none; the page
 * shows it (GET /api/school/check) and so does npm run school:check.
 *
 *   check()    { set, agrees, compared: { schools, students }, totals, differences: [{ says }] }
 */
const money = require('../../shared/money');
const ledger = require('../ledger/ledger.api');
const accounts = require('./accounts.repo');
const repo = require('./check.repo');
const rules = require('./money.rules');

async function check(conn = null) {
  const set = await accounts.current(conn);
  const rows = await repo.standing(conn);
  const differences = [];
  const totals = { due: [], claims: [] };
  const held = set && rows.length ? await ledger.balances(set.fund_id, rows.map((r) => r.account_id), conn) : new Map();
  for (const r of rows) {
    // a school owes: a debit. What is left of a claim is owed to the student: a credit
    const books = money.parse(held.get(r.account_id) || '0.00') * (r.whose === 'school' ? 1n : -1n);
    const ours = money.parse(r.standing);
    totals[r.whose === 'school' ? 'due' : 'claims'].push(ours);
    if (books !== ours) differences.push({ account: r.code, says: `${r.code} ${r.name}: the ledger has ${money.toDecimal(books)} and the school’s records ${r.standing}, a difference of ${money.toDecimal(money.subtract(books, ours))}.` });
  }
  for (const d of await repo.documents(conn)) differences.push({ document: d.number, says: `${d.what}: the document ${d.number} is ${d.status} for ${d.document_total}, and the school’s record ${d.stands ? 'stands' : 'does not stand'} for ${d.record_total}.` });
  for (const b of await repo.broken(conn)) differences.push({ says: `${b.why}: ${b.what}${b.has === null ? '' : `, ${b.has} and ${b.told}`}.` });
  return {
    set: !!set, fund: set ? set.fund_name : null, agrees: !differences.length, compared: { schools: totals.due.length, students: totals.claims.length },
    totals: { due: money.toDecimal(rules.sum(totals.due)), claims: money.toDecimal(rules.sum(totals.claims)) }, differences,
  };
}

module.exports = { check };
