'use strict';

/*
 * What stood before the program, for the load of the old records (WP11): a claim as it stands, and a member's NAVIP record with its dates.
 * No page has it, and nothing here posts: whatever an old claim paid is in the opening balances already. A claim brought in is of the
 * origin `brought`, keeps the figures it is given, and is never reversed here (there is nothing of it to reverse). C6 (old claims paid
 * with other members' loans taken off) is for the load to check before the balances are brought in.
 *
 * In the caller's transaction:
 *   claim(tx, actor, { typeId, memberId, reason, dependant, date, gross, addition, deducted, due, beneficiary, bankId, accountNumber,
 *                      remarks, batch, status, paidOn })                                            { id, number }
 *                      status: waiting, approved, paid or rejected, as it stood. A claim that stands takes its place (one of a kind)
 *   navip(tx, actor, { memberId, batch, beneficiary, bankId, accountNumber, ranks: [{ rankId, from }] })   { id }
 */
const audit = require('../../shared/audit');
const money = require('../../shared/money');
const { conflict, validationError } = require('../../shared/errors');
const repo = require('./claims.repo');
const setupRepo = require('./claims.setup.repo');
const navipRepo = require('./claims.navip.repo');
const rules = require('./claims.rules');
const { oneKeyOf } = require('./claims.work');

const STATUSES = ['waiting', 'approved', 'paid', 'rejected'];
const set = (field, to, from = null) => ({ field, from, to });
const amount = (v, what) => { try { const k = money.parse(v || '0.00'); if (k < 0n) throw new Error(); return money.toDecimal(k); } catch (_) { throw validationError(`${what} is not an amount.`); } };

async function claim(tx, actor, v) {
  const conn = tx.connection;
  const type = await setupRepo.type(v.typeId, conn);
  const member = await repo.member(v.memberId, conn);
  if (!type || !member) throw conflict('An old claim is brought in for a claim type and a member that are here.', 'NOT_HERE');
  if (!STATUSES.includes(v.status)) throw validationError(`An old claim stands as one of ${STATUSES.join(', ')}.`);
  const standing = v.status !== 'rejected';
  const id = await repo.insert({
    type_id: type.id, fund_id: type.fund_id, member_id: member.id, reason: v.reason || null, dependant: v.dependant || null, claim_date: v.date, remarks: v.remarks || null, batch: v.batch || null,
    beneficiary: v.beneficiary || member.full_name, bank_id: v.bankId || null, account_number: v.accountNumber || null,
    gross: amount(v.gross, 'The claim'), addition: amount(v.addition, 'The addition'), deducted: amount(v.deducted, 'The deduction'), due: amount(v.due, 'The amount due'),
    seen: rules.fingerprint({ brought: true, gross: v.gross, due: v.due }), status: v.status, origin: 'brought', paid_on: v.status === 'paid' ? v.paidOn || v.date : null,
    one_key: standing ? oneKeyOf(type, member.id, v.dependant) : null, entered_by: actor.userId, approved_by: ['approved', 'paid'].includes(v.status) ? actor.userId : null,
  }, conn);
  const c = await repo.find(id, conn);
  await audit.record(tx, actor, { action: 'INSERT', table: 'claims', recordId: c.number, changes: [set('brought in', 'with the old records'), set('member', member.service_number), set('type', type.name), set('due', v.due), set('status', v.status)] });
  return { id, number: c.number };
}

async function navip(tx, actor, v) {
  const conn = tx.connection;
  if (await navipRepo.ofMember(v.memberId, conn)) throw conflict('This member has a Navip record already.', 'ALREADY_THERE');
  const id = await navipRepo.insert({ member_id: v.memberId, batch: v.batch, beneficiary: v.beneficiary, bank_id: v.bankId || null, account_number: v.accountNumber || null, entered_by: actor.userId }, conn);
  await navipRepo.putRanks(id, v.ranks || [], conn);
  await audit.record(tx, actor, { action: 'INSERT', table: 'navip_records', recordId: String(v.memberId), changes: [set('brought in', 'with the old records'), set('batch', v.batch), set('ranks', (v.ranks || []).length)] });
  return { id };
}

module.exports = { claim, navip };
