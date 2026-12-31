'use strict';

/*
 * ledger:check: every balance worked out again from the journal, and the journal held to its own rules. It names every
 * difference and repairs nothing: a difference means the books were touched from outside the app, or a fault in it, and
 * a person decides.
 *
 *   check({ fundId, period }, conn)   { entries, lines, balances, problems: [text] }
 *     without a fundId every fund, without a period every month; with one, only what is dated or kept in that month,
 *     and only { problems }
 *
 * It reads at one moment, so postings made while it runs are either wholly in or wholly out.
 */
const db = require('../../db');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const repo = require('./ledger.check.repo');

const naira = (decimal) => money.format(money.parse(decimal));

async function run(scope, conn) {
  const problems = [];
  for (const r of await repo.movements(scope, conn)) {
    problems.push(`${r.fund}, ${r.code} ${r.name}, ${periods.label(r.period)}: the journal adds up to ${naira(r.journal_debit)} debit and ${naira(r.journal_credit)} credit; the balance kept is ${naira(r.kept_debit)} debit and ${naira(r.kept_credit)} credit.`);
  }
  for (const r of await repo.entries(scope, conn)) {
    problems.push(`${r.fund}, ${r.number}: ${r.line_count} lines, ${naira(r.debit)} debit, ${naira(r.credit)} credit, total recorded ${naira(r.total)}.`);
  }
  for (const r of await repo.strayLines(scope, conn)) problems.push(`${r.fund}, ${r.number}, line ${r.line_no}: its fund, month or date is not its entry's.`);
  for (const r of await repo.reversals(scope, conn)) problems.push(`${r.fund}, ${r.number}: it is not the exact opposite of ${r.original}, which it reverses.`);
  for (const r of await repo.sourceKeys(scope, conn)) {
    problems.push(r.reversed ? `${r.fund}, ${r.number}: it is reversed but still holds its source key.` : `${r.fund}, ${r.number}: it stands but its source key is not held.`);
  }
  for (const r of await repo.documents(scope, conn)) problems.push(`${r.fund}, ${r.number}: the document is marked ${r.status}, and the journal does not say the same.`);
  for (const r of await repo.closedYears(scope, conn)) problems.push(`${r.fund}, ${r.period.slice(0, 4)}: the year is closed, and its income and expense accounts still hold ${naira(r.held)}.`);
  for (const r of await repo.strayClosings(scope, conn)) problems.push(`${r.fund}, ${r.number}: it closed the year ${r.period.slice(0, 4)}, and the year is not marked closed by it.`);
  if (scope.period) return { problems };
  const n = await repo.counts(scope, conn);
  return { entries: n.entries, lines: n.line_count, balances: n.balances, problems };
}

function check({ fundId = null, period = null } = {}, conn = null) {
  const scope = { fundId, period };
  return conn ? run(scope, conn) : db.transaction((tx) => run(scope, tx.connection));
}

module.exports = { check };
