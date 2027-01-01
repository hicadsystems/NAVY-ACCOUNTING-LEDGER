'use strict';

/*
 * What a member owes on their loans in a fund, kept beside the ledger's balance on their loan account. Everything that debits or
 * credits that account for a loan comes through here, in the transaction that posts it:
 *
 *   await hold(tx, fundId, memberIds)       first of all: one at a time for a member
 *   await receive(tx, actor, { ... })       what came, under the source key it is posted with
 *   await mayGiveBack(tx, sourceKey)        throws while a refund of its money stands, and names it
 *   await giveBack(tx, sourceKey)           its posting is reversed: it counts no more. Asks mayGiveBack itself
 *   await reckon(tx, fundId, memberIds)     works out what is owed of each loan and what stands in credit (loans.divide.js)
 *
 * Order of the locks: the members' loan accounts by their ids, then their loans, then the ledger's own.
 */
const money = require('../../shared/money');
const { conflict } = require('../../shared/errors');
const { divide } = require('./loans.divide');
const rules = require('./loans.rules');
const repo = require('./loans.money.repo');
const refunds = require('./loans.refunds.repo');

const ordered = (ids) => [...new Set(ids)].sort((a, b) => a - b);
const by = (rows, key) => { const m = new Map(); for (const r of rows) { if (m.has(r[key])) m.get(r[key]).push(r); else m.set(r[key], [r]); } return m; };

const hold = (tx, fundId, memberIds) => repo.hold(fundId, ordered(memberIds), tx.connection);

/** The loans of a member as the division needs them. */
const forDivision = (l, stops) => ({ id: l.id, typeId: l.type_id, ...rules.figures(l), firstPeriod: l.first_period, after: l.receipts_before, paused: rules.pauses(stops || []) });

/** Works everything out again for these members and writes what changed: { loans: how many changed }. The members are held. */
async function reckon(tx, fundId, rawIds) {
  const conn = tx.connection;
  const memberIds = ordered(rawIds);
  const before = await repo.hold(fundId, memberIds, conn);
  const loans = await repo.lent(fundId, memberIds, conn);
  const [stops, receipts] = [by(await repo.stops(loans.map((l) => l.id), conn), 'loan_id'), await repo.standing(fundId, memberIds, conn)];
  const ids = receipts.map((r) => r.id);
  const [codes, kept, refunded] = [by(await repo.codes(ids, conn), 'receipt_id'), by(await repo.parts(ids, conn), 'receipt_id'), await repo.refunded(ids, conn)];
  const [loansOf, receiptsOf] = [by(loans, 'member_id'), by(receipts, 'member_id')];
  const [gone, added, owed, credits] = [[], [], [], []];
  for (const s of before) {
    const own = loansOf.get(s.member_id) || [];
    const came = receiptsOf.get(s.member_id) || [];
    const d = divide(own.map((l) => forDivision(l, stops.get(l.id))), came.map((r) => ({
      id: r.id, period: r.period, loanId: r.loan_id, amount: money.parse(r.amount), refunded: money.parse(refunded.get(r.id) || '0.00'), codes: (codes.get(r.id) || []).map((c) => ({ typeId: c.type_id, amount: money.parse(c.amount) })),
    })));
    for (const r of came) {
      const [now, was] = [d.parts.get(r.id).map((p) => ({ loanId: p.loanId, amount: money.toDecimal(p.amount) })), kept.get(r.id) || []];
      if (now.length === was.length && now.every((p) => was.some((w) => w.loan_id === p.loanId && w.amount === p.amount))) continue;
      gone.push(...was.map((w) => w.id));
      added.push(...now.map((p) => [r.id, p.loanId, p.amount]));
    }
    for (const l of own) {
      const left = d.owed.get(l.id);
      const last = d.ended.get(l.id);
      const row = { id: l.id, owed: money.toDecimal(left), status: left > 0n ? 'paid' : 'repaid', repaidOn: left > 0n ? null : last ? came.find((r) => r.id === last).received_on : l.repaid_on };
      if (row.owed !== l.owed || row.status !== l.status || row.repaidOn !== l.repaid_on) owed.push(row);
    }
    if (money.toDecimal(d.credit) !== s.in_credit) credits.push({ memberId: s.member_id, credit: money.toDecimal(d.credit) });
  }
  await repo.removeParts(gone, conn);
  await repo.addParts(added, conn);
  await repo.writeOwed(owed, conn);
  await repo.writeCredit(fundId, credits, conn);
  return { loans: owed.length };
}

/** Which loan type each pay code names in a fund: Map(code -> type id). */
async function typeOfCode(fundId, conn) {
  return new Map((await repo.namedTypes(fundId, conn)).flatMap((t) => t.pay_codes.split(',').map((c) => [c.trim().toUpperCase(), t.id])));
}

/**
 * What came for members' loans, under the source key it is posted with in this transaction. items: [{ memberId, amount, loanId, codes: [{ code, amount }] }],
 * a member once.
 */
async function receive(tx, actor, { fundId, kind, period, receivedOn, classCode, repaymentId, sourceKey, items }) {
  const conn = tx.connection;
  const memberIds = items.map((i) => i.memberId);
  await hold(tx, fundId, memberIds);
  const types = kind === 'payroll' ? await typeOfCode(fundId, conn) : new Map();
  await repo.insertReceipts({ fundId, kind, period, receivedOn, classCode, repaymentId, sourceKey, by: actor.userId }, items.map((i) => ({ ...i, codes: (i.codes || []).map((c) => ({ ...c, typeId: types.get(c.code.toUpperCase()) || null })) })), conn);
  return reckon(tx, fundId, memberIds);
}

/**
 * Money that was given back must have been above what was owed, so what it came from stays while the refund stands: the receipt it was
 * taken from, and any earlier one without which the member would still have owed then. Of money that was not covered before, as
 * after two records were joined, only the first is asked.
 */
async function mayGiveBack(tx, sourceKey) {
  const conn = tx.connection;
  for (const [fundId, rows] of by(await repo.underKey(sourceKey, conn), 'fund_id')) await hold(tx, fundId, rows.map((r) => r.member_id));
  let stands = await refunds.takenFrom(sourceKey, conn);
  for (const f of stands ? [] : await refunds.after(sourceKey, conn)) {
    const at = await refunds.standingAt(f, conn);
    const above = money.parse(at.came) - money.parse(at.lent) - money.parse(at.given);
    if (above >= 0n && above < money.parse(f.going)) { stands = f; break; }
  }
  if (stands) throw conflict(`${money.format(money.parse(stands.amount))} of this money was refunded to ${stands.full_name}, ${stands.service_number}, by ${stands.document_number} (cheque ${stands.cheque_number}). Reverse that refund on Loan Refund first.`, 'REFUND_STANDS');
}

/** The posting of this key is reversed in this transaction: what it brought counts no more. Answers whether it had brought anything for a loan. */
async function giveBack(tx, sourceKey) {
  const conn = tx.connection;
  await mayGiveBack(tx, sourceKey);
  const byFund = by(await repo.underKey(sourceKey, conn), 'fund_id');
  for (const [fundId, rows] of byFund) {
    const memberIds = rows.map((r) => r.member_id);
    await hold(tx, fundId, memberIds);
    await repo.reverseKey(sourceKey, conn);
    await reckon(tx, fundId, memberIds);
  }
  return byFund.size > 0;
}

/**
 * What of these amounts would be above everything the member owes in the fund, in the order given: [{ memberId, amount, owed, loans, over }].
 * It stands in credit on the member's loan account.
 */
async function aboveOwed(fundId, items, conn = null) {
  if (!items.length) return [];
  const known = new Map((await repo.owedBy(fundId, ordered(items.map((i) => i.memberId)), conn)).map((r) => [r.member_id, r]));
  return items.flatMap((i) => {
    const own = known.get(i.memberId);
    const over = money.subtract(money.parse(i.amount), own ? money.parse(own.owed) : 0n);
    return over > 0n ? [{ memberId: i.memberId, amount: i.amount, owed: own ? own.owed : '0.00', loans: own ? Number.parseInt(own.loans, 10) : 0, over: money.toDecimal(over) }] : [];
  });
}

/** One of two joined records gives the other its loans and what came for them (members.settle.js). */
async function giveLoans(tx, fromId, toId) {
  const funds = await repo.give(fromId, toId, tx.connection);
  for (const fundId of funds) await reckon(tx, fundId, [toId]);
}

module.exports = { hold, reckon, receive, mayGiveBack, giveBack, aboveOwed, giveLoans, forDivision };
