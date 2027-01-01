'use strict';

/*
 * The school's records beside the ledger: what each school owes, what is left of each claim, what is still held for students
 * and of nobody on each account of money held, every use of it with its charge, and every posted record with its
 * document. The ledger's own balances are read, never worked out here. It names every difference and repairs none; the page
 * shows it (GET /api/school/check) and so does npm run school:check.
 *
 *   check()    { set, agrees, compared: { schools, students }, totals: { due, claims, held: { total, students, nobody } }, differences: [{ says }] }
 */
const money = require('../../shared/money');
const ledger = require('../ledger/ledger.api');
const accounts = require('./accounts.repo');
const heldRepo = require('./held.repo');
const repo = require('./check.repo');
const rules = require('./money.rules');

async function check(conn = null) {
  const set = await accounts.current(conn);
  const rows = await repo.standing(conn);
  const differences = [];
  const totals = { due: [], claims: [] };
  const kept = await heldRepo.standing(conn);
  const books = set && rows.length + kept.length ? await ledger.balances(set.fund_id, [...rows, ...kept].map((r) => r.account_id), conn) : new Map();
  const inBooks = (r, side) => money.parse(books.get(r.account_id) || '0.00') * side;
  for (const r of rows) {
    // a school owes: a debit. What is left of a claim is owed to the student: a credit
    const has = inBooks(r, r.whose === 'school' ? 1n : -1n);
    const ours = money.parse(r.standing);
    totals[r.whose === 'school' ? 'due' : 'claims'].push(ours);
    if (has !== ours) differences.push({ account: r.code, says: `${r.code} ${r.name}: the ledger has ${money.toDecimal(has)} and the school’s records ${r.standing}, a difference of ${money.toDecimal(money.subtract(has, ours))}.` });
  }
  for (const r of kept) {
    // money held is owed to whoever paid it: a credit
    const [has, ours] = [inBooks(r, -1n), money.parse(r.standing)];
    if (has !== ours) differences.push({ account: r.code, says: `${r.code} ${r.name}: the ledger has ${money.toDecimal(has)} and the school’s records ${r.standing} (${r.of_students} of students, ${r.of_nobody} of nobody known), a difference of ${money.toDecimal(money.subtract(has, ours))}.` });
  }
  const sumOf = (key) => money.toDecimal(rules.sum(kept.map((r) => money.parse(r[key]))));
  for (const d of await repo.documents(conn)) differences.push({ document: d.number, says: `${d.what}: the document ${d.number} is ${d.status} for ${d.document_total}, and the school’s record ${d.stands ? 'stands' : 'does not stand'} for ${d.record_total}.` });
  for (const b of await repo.broken(conn)) differences.push({ says: `${b.why}: ${b.what}${b.has === null ? '' : `, ${b.has} and ${b.told}`}.` });
  return {
    set: !!set, fund: set ? set.fund_name : null, agrees: !differences.length, compared: { schools: totals.due.length, students: totals.claims.length },
    totals: { due: money.toDecimal(rules.sum(totals.due)), claims: money.toDecimal(rules.sum(totals.claims)), held: { total: sumOf('standing'), students: sumOf('of_students'), nobody: sumOf('of_nobody') } }, differences,
  };
}

module.exports = { check };
