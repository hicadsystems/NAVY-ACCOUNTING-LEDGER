'use strict';

/*
 * Claim Application Approval: one cheque or schedule pays the approved claims ticked, each from its own fund. A second person's approval
 * of the payment posts it at once: for each claim, in each fund its money comes from, one document of kind `claim`, balanced by itself,
 * in that fund's open month, with the source key claim:<claim>:<fund code>.
 *
 *   NAVIP, Dependant Fund   debit the member's contribution account of the claim's fund, up to its balance; what is paid above it, the
 *                           fund's Claims Paid to Members (section 10). A larger balance stays on the account
 *   Discharge               debit each of the member's contribution accounts with its whole balance
 *   the loans               each of the member's own loans, through loans.api.js settle, inside this transaction: a loan of the fund is
 *                           credited in the same document; a loan of another fund is paid to that fund's bank (N2), and loans posts that
 *                           fund's receipt itself
 *   whoever is paid         credit the fund's bank for claims (chosen on Claim Type) with what goes to them
 *
 * Every figure is worked out again when the payment is approved: what the approver saw comes back as `seen`, and a payment whose working
 * changed meanwhile is refused. The claims, their documents, the loans and the payment change in one transaction or not at all. The
 * cheque date is the date of each document in a fund whose open month holds it; an earlier date posts on the first day of the open month
 * and says so in the narration; a later month is refused.
 *
 * A paid claim is reversed whole, by claim, asked for by one person and approved by another with a reason: the opposite of each of its
 * documents in each fund's open month, and each loan owes again (loans.api.js unsettle). Nothing is deleted. It may then be entered again.
 *
 * Order of the locks: the payments that wait, the payment, the claims, then what loans and the ledger lock.
 */
const audit = require('../../shared/audit');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { parseIsoDate } = require('../../shared/dates');
const { AppError, conflict, notFound, validationError } = require('../../shared/errors');
const { readFields, readReason, throwIf, toId } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.service');
const loans = require('../loans/loans.api');
const rules = require('./claims.rules');
const repo = require('./claims.repo');
const setupRepo = require('./claims.setup.repo');
const work = require('./claims.work');

const MOST = 500;
const CHEQUE = /^[A-Za-z0-9/-]{1,20}$/;
const BATCH = /^[A-Za-z0-9 ./-]{1,30}$/;
const USED = 'That cheque number is on another payment that stands.';
const OWN_PAY = 'You entered this payment, so another person must approve it.';
const OWN_REVERSAL = 'You asked for this reversal, so another person must approve it.';
const ABOUT_ME = 'A claim of your own is in this payment. Another person must approve it.';
const set = (field, to, from = null) => ({ field, from, to });
const text = (kobo) => money.toDecimal(kobo);

/** The day a document of a fund is dated: the cheque date in the open month, else the first day of the open month; null when later. */
function postingDate(chequeDate, open) {
  const month = rules.periodOf(chequeDate);
  if (periods.compare(month, open) === 0) return chequeDate;
  return periods.compare(month, open) < 0 ? periods.firstDay(open) : null;
}

async function once(w) {
  try {
    return await w();
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_claim_payments_cheque/.test(err.sqlMessage || err.message)) throw validationError(USED, { chequeNumber: USED });
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_claim_payment_items_live/.test(err.sqlMessage || err.message)) throw conflict('One of these claims is in another payment now. Load the page again.', 'STATUS_CHANGED');
    throw err;
  }
}

// ---- what it posts, worked out again ----

/**
 * The working of every claim of a payment now, and whether it can be posted: { claims: [{ claim, working, dates }], problem, seen, total }.
 * `dates`: fund id -> the date its document would have.
 */
async function willPost(p, rows, conn = null) {
  const out = [];
  let problem = null;
  const opens = new Map();
  const used = new Map(); // member id -> Map(fund id -> kobo): what the claims before take of the same balance
  for (const c of rows) {
    const [type, member] = [await setupRepo.type(c.type_id, conn), await repo.member(c.member_id, conn)];
    if (!used.has(member.id)) used.set(member.id, new Map());
    const mine = used.get(member.id);
    const w = await work.workOut({ ...work.inputOf(c, type, member), used: mine }, conn);
    if (w.charged) mine.set(w.charged.fundId, (mine.get(w.charged.fundId) || 0n) + w.charged.member);
    const dates = {};
    for (const x of w.postings) {
      if (!opens.has(x.fundId)) opens.set(x.fundId, await ledger.openPeriod(x.fundId, conn));
      const open = opens.get(x.fundId);
      dates[x.fundId] = open ? postingDate(p.cheque_date, open) : null;
      if (!problem && !open) problem = `${x.fund} has no open month, so nothing can be posted in it.`;
      if (!problem && open && !dates[x.fundId]) problem = `The cheque date is after ${periods.label(open)}, the open month of ${x.fund}.`;
    }
    if (!problem && w.blocking) problem = `${c.number}, ${member.full_name}: ${w.blocking.detail}`;
    out.push({ claim: c, type, member, working: w, dates });
  }
  const total = out.reduce((t, x) => t + (x.working.due > 0n ? x.working.due : 0n), 0n);
  const seen = rules.fingerprint({ claims: out.map((x) => [x.claim.id, x.working.seen, x.dates]) });
  return { claims: out, problem, seen, total };
}

// ---- the first person ----

/** body: { claimIds, batch, chequeNumber, chequeDate }. One claim needs no batch: its number names the payment. */
async function enter(body, actor) {
  const { values, errors } = readFields(body, { batch: ['The batch number', 30, false], chequeNumber: ['The cheque number', 20, true] });
  const ids = [...new Set((Array.isArray(body && body.claimIds) ? body.claimIds : []).map(toId).filter(Boolean))];
  if (!ids.length) errors.claimIds = 'Tick at least one claim.';
  if (ids.length > MOST) errors.claimIds = `A payment holds at most ${MOST} claims.`;
  if (values.chequeNumber && !errors.chequeNumber && !CHEQUE.test(values.chequeNumber)) errors.chequeNumber = 'Use letters, digits, / and - only.';
  if (values.batch && !BATCH.test(values.batch)) errors.batch = 'Use letters, digits, spaces and . / - only.';
  if (ids.length > 1 && !values.batch) errors.batch = 'Give the batch a number.';
  const date = parseIsoDate(body && body.chequeDate);
  if (!date.valid || !date.value) errors.chequeDate = 'Write the cheque date as dd/mm/yyyy.';
  throwIf(errors);
  return once(() => ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const rows = await repo.lockMany(ids, conn);
    if (rows.length !== ids.length) throw conflict('One of these claims is not in the register. Load the page again.', 'STATUS_CHANGED');
    const other = rows.find((c) => c.status !== 'approved');
    if (other) throw conflict(`${other.number} is ${rules.STATUSES[other.status].label.toLowerCase()} now. Load the page again.`, 'STATUS_CHANGED');
    const shown = await willPost({ cheque_date: date.value }, rows, conn);
    const unfit = shown.claims.find((x) => x.working.blocking);
    if (unfit) throw conflict(`${unfit.claim.number}: ${unfit.working.blocking.detail}`, 'NOT_READY');
    const label = values.batch ? `Batch ${values.batch}` : rows[0].number;
    const id = await repo.payInsert({ label, batch: values.batch || null, cheque_number: values.chequeNumber, cheque_date: date.value, claim_count: rows.length, amount: text(shown.total), entered_by: actor.userId }, conn);
    await repo.payItemsInsert(id, ids, conn);
    await repo.update(ids, { status: 'paying', payment_id: id, ...(values.batch ? { batch: values.batch } : {}) }, conn);
    await audit.record(tx, actor, { action: 'INSERT', table: 'claim_payments', recordId: label, changes: [set('claims', rows.length), set('amount', text(shown.total)), set('cheque', values.chequeNumber), set('cheque date', date.value), set('status', 'waiting')] });
    return { id };
  }));
}

// ---- the second person ----

async function takePayment(tx, rawId, body) {
  const id = toId(rawId);
  const p = id ? await repo.payLock(id, tx.connection) : null;
  if (!p) throw notFound('That payment is not there.');
  if (p.status !== 'waiting') throw conflict(`This payment is ${p.status} now. Load the page again.`, 'STATUS_CHANGED');
  if (toId(body && body.version) !== p.version) throw conflict(work.CHANGED, 'STATUS_CHANGED');
  return p;
}
async function refuseOwnPayment(tx, p, actor, user) {
  if (p.entered_by === actor.userId) throw new AppError(403, 'SAME_PERSON', OWN_PAY);
  if (user && user.memberId && await repo.payTouches(p.id, user.memberId, tx.connection)) throw new AppError(403, 'OWN_RECORD', ABOUT_ME);
}

/** Posts one claim of a payment, as `x` of willPost has it. */
async function postClaim(tx, actor, p, x) {
  const conn = tx.connection;
  const { claim: c, member: m, working: w, type } = x;
  const accounts = await setupRepo.accountsInForce(w.postings.map((q) => q.fundId), conn);
  const cheque = `Cheque ${p.cheque_number}`;
  const narration = (fund) => `${type.name} ${c.number}, ${m.full_name} ${m.service_number}${x.dates[fund] !== p.cheque_date ? `, cheque of ${p.cheque_date.split('-').reverse().join('/')}` : ''}`.slice(0, 200);
  const made = [];
  const payees = w.payees.filter((y) => money.parse(y.amount) > 0n);
  for (const q of w.postings.filter((z) => !z.byLoans)) {
    const a = accounts.get(q.fundId);
    const lines = [];
    const debitMember = q.lines.filter((l) => l.kind === 'member').reduce((t, l) => t + money.parse(l.debit), 0n);
    if (debitMember > 0n) {
      const accountId = (await ledger.openMemberAccounts(tx, actor, { fundId: q.fundId, memberIds: [m.id], type: 'contribution' })).get(m.id);
      lines.push({ accountId, debit: text(debitMember), credit: '0.00', memo: type.calculation === 'discharge' ? 'Contributions paid out' : 'From the member’s own contributions' });
    }
    for (const l of q.lines.filter((z) => z.kind === 'cost')) lines.push({ accountId: a.cost_account_id, debit: l.debit, credit: '0.00', memo: l.memo });
    // the loans taken from this fund's money
    for (const t of w.plan.taken.filter((z) => z.fromFundId === q.fundId)) {
      const sourceKey = `claim-loan:${c.id}:${t.loanId}:${t.fromFundId}`;
      const settled = await loans.settle(tx, actor, { loanId: t.loanId, amount: text(t.amount), claimFundId: t.fromFundId, sourceKey, reference: `${c.number} ${cheque}`.slice(0, 50), narration: null, enteredBy: p.entered_by, enteredAt: p.entered_at });
      // the credit of the claim's fund for a loan of another fund is what leaves its bank: the bank it pays claims from
      for (const l of settled.lines) lines.push(settled.document && l.accountId !== a.bank_account_id ? { ...l, accountId: a.bank_account_id } : l);
      await repo.loanInsert({ claim_id: c.id, loan_id: t.loanId, from_fund_id: t.fromFundId, amount: text(t.amount), source_key: sourceKey }, conn);
    }
    for (const pd of w.plan.paid.filter((z) => z.fromFundId === q.fundId)) {
      const who = payees.find((y) => y.position === pd.position);
      lines.push({ accountId: a.bank_account_id, debit: '0.00', credit: text(pd.amount), memo: `Paid to ${who.name}`.slice(0, 200) });
    }
    const doc = await documents.createPosted(tx, actor, {
      fundId: q.fundId, kind: 'claim', date: x.dates[q.fundId], reference: cheque, narration: narration(q.fundId), sourceKey: `claim:${c.id}:${q.fundCode}`, enteredBy: p.entered_by, enteredAt: p.entered_at, lines,
    });
    await repo.documentInsert({ claim_id: c.id, fund_id: q.fundId, document_id: doc.id }, conn);
    made.push(doc.number);
  }
  await repo.payeesInsert(c.id, payees.map((y) => ({ ...y, share: y.share })), conn);
  await repo.update(c.id, { status: 'paid', paid_on: p.cheque_date, gross: text(w.gross), addition: text(w.addition), deducted: text(w.deducted), due: text(w.due), seen: w.seen }, conn);
  await audit.record(tx, actor, { action: 'UPDATE', table: 'claims', recordId: c.number, changes: [set('status', 'paid', 'paying'), set('documents', made.join(', ')), set('due', text(w.due))] });
  return made;
}

/** body: { version, seen }. */
async function approve(rawId, body, actor, user) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    await repo.payLockWaiting(conn);
    const p = await takePayment(tx, rawId, body);
    await refuseOwnPayment(tx, p, actor, user);
    const rows = await repo.lockMany(await repo.payClaimIds(p.id, conn), conn);
    const lost = rows.find((c) => c.status !== 'paying' || c.payment_id !== p.id);
    if (lost) throw conflict(`${lost.number} is no longer in this payment. Load the page again.`, 'STATUS_CHANGED');
    const shown = await willPost(p, rows, conn);
    if (shown.problem) throw conflict(shown.problem, 'NOT_READY');
    if (shown.seen !== String((body && body.seen) ?? '')) throw conflict('What this payment posts changed after you opened it. Load the page again and look at it first.', 'WHAT_IS_POSTED_CHANGED');
    const numbers = [];
    for (const x of shown.claims) numbers.push(...await postClaim(tx, actor, p, x));
    await repo.payUpdate(p.id, { status: 'posted', decided_by: actor.userId, decided_at: repo.NOW, amount: text(shown.total) }, conn);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'claim_payments', recordId: p.label, changes: [set('status', 'posted', 'waiting'), set('documents', numbers.join(', ').slice(0, 250))] });
    return { id: p.id, documents: numbers };
  });
}

async function reject(rawId, body, actor, user) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const p = await takePayment(tx, rawId, body);
    await refuseOwnPayment(tx, p, actor, user);
    const ids = await repo.payClaimIds(p.id, conn);
    await repo.lockMany(ids, conn);
    await repo.payUpdate(p.id, { status: 'rejected', decided_by: actor.userId, decided_at: repo.NOW, reject_reason: reason }, conn);
    await repo.payItemsFree(p.id, conn);
    await repo.update(ids, { status: 'approved', payment_id: null }, conn);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'claim_payments', recordId: p.label, changes: [set('status', 'rejected', 'waiting'), set('reason', reason)] });
    return { id: p.id };
  });
}

// ---- reversing a paid claim ----

/** body: { version, reason }. */
async function askReversal(rawId, body, actor) {
  const reason = readReason(body && body.reason, 'the reason for the reversal');
  return ledger.transaction(async (tx) => {
    const c = await work.take(tx, rawId, body, 'paid');
    if (c.origin === 'brought') throw conflict('This claim came with the old records and posted nothing here, so there is nothing to reverse.', 'NOT_FROM_HERE');
    if (c.reversal_by) throw conflict('Its reversal already waits for approval.', 'ALREADY_WAITING');
    await repo.update(c.id, { reversal_by: actor.userId, reversal_at: repo.NOW, reversal_reason: reason, reversal_refused_by: null, reversal_refused: null }, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'claims', recordId: c.number, changes: [set('reversal', 'waiting'), set('reason', reason)] });
    return { id: c.id };
  });
}

async function takeReversal(tx, rawId, body, actor, user) {
  const c = await work.take(tx, rawId, body, 'paid');
  if (!c.reversal_by) throw conflict('Nobody has asked for this to be reversed. Load the page again.', 'STATUS_CHANGED');
  work.refuseOwn(c, c.reversal_by, OWN_REVERSAL, actor, user);
  return c;
}

/** body: { version }. Each document is reversed in its fund's open month, never before the document it reverses. */
async function approveReversal(rawId, body, actor, user) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const c = await takeReversal(tx, rawId, body, actor, user);
    const made = [];
    for (const l of (await repo.loansOf([c.id], conn)).filter((x) => !x.unsettled)) {
      const back = await loans.unsettle(tx, actor, { sourceKey: l.source_key, reason: c.reversal_reason, enteredBy: c.reversal_by, enteredAt: c.reversal_at });
      if (back) made.push(back.number);
    }
    await repo.loansUnsettled(c.id, conn);
    for (const d of (await repo.documentsOf([c.id], conn)).filter((x) => !x.reversal_document_id)) {
      const day = await documents.dayInOpenMonth(d.fund_id, conn);
      const r = await documents.createReversal(tx, actor, { fundId: d.fund_id, documentId: d.document_id, date: day < d.document_date ? d.document_date : day, reason: c.reversal_reason, enteredBy: c.reversal_by, enteredAt: c.reversal_at });
      await repo.documentReversed(d.id, r.id, conn);
      made.push(r.number);
    }
    await repo.update(c.id, { status: 'reversed', reversed_by: actor.userId, reversed_at: repo.NOW }, conn);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'claims', recordId: c.number, changes: [set('status', 'reversed', 'paid'), set('documents', made.join(', ').slice(0, 250))] });
    return { id: c.id, documents: made };
  });
}

async function rejectReversal(rawId, body, actor, user) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const c = await takeReversal(tx, rawId, body, actor, user);
    await repo.update(c.id, { reversal_by: null, reversal_at: null, reversal_reason: null, reversal_refused_by: actor.userId, reversal_refused: reason }, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'claims', recordId: c.number, changes: [set('reversal', 'rejected', 'waiting'), set('reason', reason)] });
    return { id: c.id };
  });
}

module.exports = { willPost, postingDate, enter, approve, reject, askReversal, approveReversal, rejectReversal };
