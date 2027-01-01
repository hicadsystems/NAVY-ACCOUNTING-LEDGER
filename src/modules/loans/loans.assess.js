'use strict';

/*
 * What an application comes to and how it stands the tests: asked while it is typed, when it is sent, when it is approved and when it
 * is paid out, always worked out from what stands then.
 *
 *   months   the loan type's own (the old test)
 *   limit    not above the most the member's rank may borrow (the old test)
 *   batch    not in the same batch of the type already (the old upload's)
 *   service  payroll has the member as serving
 *   owing    what the member still owes. The old test never worked; a loan still owed is shown and stops nothing (LN5)
 *
 * One that fails may still be approved, with a written reason (LN6). `ok` is true, false, or 'note' for what stops nothing.
 */
const crypto = require('crypto');
const money = require('../../shared/money');
const { validationError } = require('../../shared/errors');
const rules = require('./loans.rules');
const repo = require('./loans.repo');
const setup = require('./loans.setup.repo');

const naira = (decimal) => money.format(money.parse(decimal));

/** The rate of a type on a date, or a refusal that says there is none. */
async function rateFor(type, date, conn = null) {
  const found = rules.rateOn(await setup.approvedRates(type.id, conn), date);
  if (!found) {
    const message = `${type.name} has no approved rate on ${rules.dmy(date)}. Enter one under Review Loan Type first.`;
    throw validationError(message, { effectiveOn: message });
  }
  return found;
}

/** The terms as the register keeps them, decimal text. */
function termsOf(amount, rate, months) {
  const t = rules.terms(money.parse(amount), rate, months);
  if (t.monthly <= 0n) throw validationError('The amount is too small for so many months.', { amount: 'Too small for so many months.' });
  return { rate, interest: money.toDecimal(t.interest), total: money.toDecimal(t.total), monthly: money.toDecimal(t.monthly), last: money.toDecimal(t.last) };
}

/** a: { type, member, amount, months, batch }; limit, owing and inBatch are what the tables say of them. */
function tests(a, { limit, owing, inBatch }) {
  const { member, type } = a;
  const rank = member.rank_name || 'no rank in payroll';
  const serving = member.status === 'active';
  return [
    { key: 'service', title: 'The member is in service', ok: serving, detail: serving ? 'Payroll has them as serving.' : `Payroll has them as left${member.date_left ? ` on ${rules.dmy(member.date_left)}` : ''}${member.exit_type ? `: ${member.exit_type}` : ''}.` },
    { key: 'months', title: 'Months are the loan type’s months', ok: a.months === type.months, detail: `Asked ${a.months}; ${type.name} runs ${type.months} months.` },
    { key: 'limit', title: 'Amount is within the limit for the rank', ok: limit !== null && money.parse(a.amount) <= money.parse(limit), detail: `Asked ${naira(a.amount)}; ${limit === null ? `no limit is set for ${rank}` : `the limit for ${rank} is ${naira(limit)}`}.` },
    { key: 'batch', title: 'Not already in the same batch', ok: !inBatch, detail: !a.batch ? 'No batch given.' : inBatch ? `Already in batch ${a.batch}.` : `Not yet in batch ${a.batch}.` },
    { key: 'owing', title: 'Loans still owed', ok: owing.length ? 'note' : true, detail: owing.length ? `${owing.map((o) => `${o.type_name} ${naira(o.owed)}`).join(', ')}. This is shown and stops nothing.` : 'Owes on no loan.' },
  ];
}
const failed = (list) => list.filter((t) => t.ok === false);

/** A short mark of what was shown, which comes back with the approval. */
const markOf = (terms, list) => crypto.createHash('sha256').update(JSON.stringify([terms.rate, terms.interest, terms.monthly, list.map((t) => [t.key, t.ok, t.detail])])).digest('hex').slice(0, 24);

/** One application worked out: { terms, tests, failed, seen, rateFrom }. a: { type, member, amount, months, effectiveOn, batch, loanId }. */
async function assess(a, conn = null) {
  const rate = await rateFor(a.type, a.effectiveOn, conn);
  const terms = termsOf(a.amount, rate.rate, a.months);
  const [limit, owing, inBatch] = [
    a.member.rank_id ? await setup.limitFor(a.type.id, a.member.rank_id, conn) : null, (await repo.owing([a.member.id], conn)).filter((o) => o.id !== a.loanId), await repo.inBatch(a.type.id, a.batch, [a.member.id], a.loanId || 0, conn),
  ];
  const list = tests(a, { limit, owing, inBatch: inBatch.length > 0 });
  return { terms, tests: list, failed: failed(list), seen: markOf(terms, list), rateFrom: rate.from_date };
}

module.exports = { rateFor, termsOf, tests, failed, assess };
