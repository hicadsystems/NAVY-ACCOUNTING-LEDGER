'use strict';

/*
 * Service numbers to settle. A refresh asks two kinds of question (members.compare.js):
 *
 *   gone     a number is not in payroll any more: who is that person now, or did they leave?
 *   double   two numbers in payroll look like one person: are they?
 *
 *   open → proposed (one person answers, with a reason) → settled (another approves)      refused goes back to open
 *
 * The answer 'same' joins the two records: the older one keeps its id, takes the number in use and what payroll says
 * under it, and everything that pointed at the newer one is the older one's. When both have an account of one kind in
 * a fund, the newer one's balance is moved by a journal dated in the fund's open month, and that account is closed.
 * The answer 'different' leaves a number that is gone as someone who has left, and never asks about a double again.
 *
 * Nobody answers or approves a question about their own record. Every table with a foreign key to members is handled
 * here: tests/db/settle.test.js reads the declared keys and fails when a new one is not.
 */
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const { person } = require('../../shared/person');
const { AppError, conflict, forbidden, notFound, validationError } = require('../../shared/errors');
const { toId, paging, readReason } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const receipts = require('../contributions/contributions.receipts.repo');
const payroll = require('../payroll/payroll.repo');
const beneficiaries = require('./beneficiaries.repo');
const repo = require('./members.runs.repo');
const students = require('../school/students.service');
const loans = require('../loans/loans.api');
const claims = require('../claims/claims.give');
const opening = require('../opening/opening.repo');
const register = require('./members.refresh.repo');
const links = require('./members.links.repo');

const OWN_TEXT = 'You gave this answer, so another person must approve it.';
const ABOUT_TEXT = 'This is about your own member record, so other people must settle it.';

const side = (s, as) => (s[`${as}_id`] ? {
  id: s[`${as}_id`], serviceNumber: s[`${as}_service_number`], name: s[`${as}_full_name`], rank: s[`${as}_rank_text`], birthDate: s[`${as}_birth_date`],
  inPayroll: !!s[`${as}_in_payroll`], status: s[`${as}_status`],
} : null);

function shape(s, user) {
  const about = !!user.memberId && [s.member_id, s.other_id, s.suggested_id].includes(user.memberId);
  return {
    id: s.id, kind: s.kind, status: s.status, version: s.version, askedOn: s.created_at,
    member: side(s, 'older'),
    // someone it may be while nothing is answered; whoever the answer names afterwards
    other: s.answer === 'different' && s.kind === 'gone' ? null : side(s, 'newer'),
    answer: s.answer, reason: s.reason, proposedBy: person(s, 'proposer'), proposedAt: s.proposed_at,
    refusedBy: person(s, 'refuser'), refusedReason: s.refused_reason, own: s.proposed_by === user.id, aboutMe: about,
  };
}

async function list(query, user) {
  const p = paging(await repo.countToSettle(), query.page);
  return { ...p, rows: (await repo.toSettle({ limit: p.pageSize, offset: p.offset })).map((s) => shape(s, user)) };
}

async function take(tx, rawId, body, status) {
  const id = toId(rawId);
  const s = id ? await repo.lockSettlement(id, tx.connection) : null;
  if (!s) throw notFound('That question is not there.');
  if (s.status !== status) {
    const now = { open: 'has no answer yet', proposed: 'has an answer that waits for approval', settled: 'is settled', closed: 'is closed: payroll answered it' }[s.status];
    throw conflict(`This number ${now}. Load the page again.`, 'STATUS_CHANGED');
  }
  if (toId(body && body.version) !== s.version) throw conflict('Someone else changed this after you opened it. Load the page again.', 'STATUS_CHANGED');
  return s;
}

const refuseOwn = (user, ids) => { if (user.memberId && ids.includes(user.memberId)) throw forbidden(ABOUT_TEXT, 'OWN_RECORD'); };
const labelOf = (m) => m.service_number;

/** body: { answer: 'same' | 'different', otherId, reason, version }. A question about two numbers names the other itself. */
async function propose(rawId, body, user, actor) {
  const answer = body && body.answer;
  if (!['same', 'different'].includes(answer)) throw validationError('Say whether it is the same person.', { answer: 'Choose one.' });
  const reason = readReason(body.reason, 'the reason, for whoever approves it');
  return ledger.transaction(async (tx) => {
    const s = await take(tx, rawId, body, 'open');
    let otherId = null;
    if (s.kind === 'double') otherId = s.suggested_id;
    else if (answer === 'same') {
      otherId = toId(body.otherId);
      if (!otherId) throw validationError('Choose who it is now.', { otherId: 'Choose the person.' });
    }
    refuseOwn(user, [s.member_id, otherId]);
    const [older, newer] = await pair(s.member_id, otherId, tx.connection);
    if (answer === 'same') assertJoinable(s, older, newer);
    await repo.propose(s.id, { answer, otherId, reason, by: actor.userId }, tx.connection);
    await audit.record(tx, actor, {
      action: 'UPDATE', table: 'member_settlements', recordId: labelOf(older),
      changes: [{ field: 'answer', from: null, to: answer === 'same' ? `The same person as ${labelOf(newer)}` : newer ? `Not the same person as ${labelOf(newer)}` : 'Left; nobody else' }, { field: 'reason', from: null, to: reason }],
    });
    return { id: s.id };
  });
}

/** The two records a question is about, locked: [the one asked about, the other or null]. */
async function pair(memberId, otherId, conn) {
  const rows = new Map((await register.lockMembers([memberId, otherId].filter(Boolean), conn)).map((m) => [m.id, m]));
  if (otherId && (!rows.get(otherId) || otherId === memberId)) throw validationError('Choose who it is now.', { otherId: 'Choose another person.' });
  return [rows.get(memberId), otherId ? rows.get(otherId) : null];
}

function assertJoinable(s, asked, other) {
  if (asked.status === 'joined' || other.status === 'joined') throw conflict('One of the two is already joined to another record. Refuse this answer and look again.', 'STATUS_CHANGED');
  if (!other.in_payroll) throw validationError(`${other.full_name} (${other.service_number}) is not in payroll now, so it is nobody’s number today.`, { otherId: 'Choose someone payroll has now.' });
}

async function refuse(rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const s = await take(tx, rawId, body, 'proposed');
    const [older] = await pair(s.member_id, null, tx.connection);
    await repo.refuse(s.id, { reason, by: actor.userId }, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'member_settlements', recordId: labelOf(older), changes: [{ field: 'status', from: 'proposed', to: 'refused' }, { field: 'reason', from: null, to: reason }] });
    return { id: s.id };
  });
}

/** Approves the answer, with no refresh running: { id, memberId }, the record that stands. */
async function approve(rawId, body, user, actor) {
  return register.alone(() => ledger.transaction(async (tx) => {
    const s = await take(tx, rawId, body, 'proposed');
    if (s.proposed_by === user.id) throw new AppError(403, 'SAME_PERSON', OWN_TEXT);
    refuseOwn(user, [s.member_id, s.other_id]);
    const [asked, other] = await pair(s.member_id, s.other_id, tx.connection);
    let memberId = asked.id;
    await repo.settle(s.id, actor.userId, tx.connection);
    if (s.answer === 'same') {
      assertJoinable(s, asked, other);
      memberId = await join(tx, actor, s, asked, other);
    } else if (s.kind === 'gone') {
      await register.markLeft(asked.id, tx.connection);
    }
    await audit.record(tx, actor, { action: 'UPDATE', table: 'member_settlements', recordId: labelOf(asked), changes: [{ field: 'status', from: 'proposed', to: 'settled' }] });
    return { id: s.id, memberId };
  }), { busy: () => { throw conflict('Members are being refreshed now. Approve this when it has finished.', 'REFRESH_RUNNING'); } });
}

// ---- joining ----

async function join(tx, actor, s, asked, other) {
  const conn = tx.connection;
  const [older, newer] = asked.id < other.id ? [asked, other] : [other, asked];
  // the number in use: payroll's today, and of two that are both there the later one
  const current = asked.in_payroll ? newer : other;

  if (await beneficiaries.countWaitingOf([older.id, newer.id], conn)) throw conflict('Beneficiaries of one of the two wait for approval. Approve or reject them first.', 'BENEFICIARIES_WAITING');
  const users = await links.usersOf([older.id, newer.id], conn);
  if (users.length > 1) throw conflict(`Both have a user account (${users.map((u) => u.username).join(' and ')}). Take one of them off its member on Manage Users first.`, 'TWO_USERS');

  const changes = [{ field: 'service number', from: older.service_number, to: current.service_number }, { field: 'joined record', from: null, to: `${newer.full_name}, ${newer.service_number}` }];
  // the accounts keep their ids, so everything posted stays where it is
  const { given, both } = await ledger.giveMemberAccounts(tx, actor, { fromId: newer.id, toId: older.id });
  if (given.length) changes.push({ field: 'accounts', from: null, to: `${given.length} taken over` });
  for (const a of both) {
    const held = money.parse(a.balance);
    if (held !== 0n) {
      const amount = money.toDecimal(held < 0n ? -held : held);
      const line = (accountId, debit) => ({ accountId, debit: debit ? amount : '0.00', credit: debit ? '0.00' : amount, memo: '' });
      const made = await documents.createPosted(tx, actor, {
        fundId: a.fundId, kind: 'journal', date: await documents.dayInOpenMonth(a.fundId, conn), reference: 'Service number settled',
        narration: `Balance of ${newer.service_number} moved to ${older.service_number}, the same person`.slice(0, 200),
        sourceKey: `settle:${s.id}:${a.accountId}`, enteredBy: s.proposed_by, enteredAt: s.proposed_at,
        lines: [line(a.accountId, held < 0n), line(a.toAccountId, held > 0n)],
      });
      changes.push({ field: 'balance moved', from: null, to: `${amount} by ${made.number}` });
    }
    await ledger.closeMemberAccount(tx, actor, a);
  }
  await receipts.giveReceipts(newer.id, older.id, conn);
  await payroll.giveLines(newer.id, older.id, conn);
  await beneficiaries.giveSets(newer.id, older.id, conn);
  await students.giveStudents(newer.id, older.id, conn);
  await loans.giveLoans(tx, newer.id, older.id);
  await opening.giveWaitingLoans(newer.id, older.id, conn);
  await claims.giveClaims(tx, newer.id, older.id);
  await register.joinMembers(older, newer, current, clock.today(), conn);
  await links.moveUser(newer.id, older.id, conn);
  await repo.closeAfterJoin(older.id, newer.id, conn);
  for (const u of await register.usersToRename(conn)) await register.renameUser(u.id, u.name, conn);
  await audit.record(tx, actor, { action: 'UPDATE', table: 'members', recordId: current.service_number, changes });
  return older.id;
}

module.exports = { list, propose, refuse, approve };
