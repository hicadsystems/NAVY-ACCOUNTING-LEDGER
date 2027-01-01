'use strict';

/*
 * Receipts, payments and journals.
 *
 *   draft -> waiting -> posted -> reversed        rejected goes back to whoever entered it, to correct or discard
 *
 * A draft may be unfinished; what is sent for approval balances. Approving posts it at once, by a second person: not
 * whoever entered it, not whoever last changed it, and nobody on a document about their own member account. A posted
 * document is never edited: it is reversed by a journal of exactly the opposite lines, approved like any other.
 *
 * Order of the locks: the document (the one being reversed before its reversal), then the ledger's own.
 */
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { parseIsoDate } = require('../../shared/dates');
const { person } = require('../../shared/person');
const { AppError, conflict, forbidden, notFound, validationError } = require('../../shared/errors');
const { toId, searchText, paging, readReason, readMonth, MOST_PRINTED, throwIfTooMany } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const loans = require('../loans/loans.documents');
const repo = require('./documents.repo');

const KINDS = Object.freeze({ receipt: 'Receipt', payment: 'Payment', journal: 'Journal', opening: 'Opening Balances', payroll: 'Payroll', investment: 'Investment', closing: 'Year End', school: 'School', claim: 'Claim' });
const ENTERED = ['receipt', 'payment', 'journal']; // the kinds a person enters here
const STATUSES = ['draft', 'waiting', 'rejected', 'posted', 'reversed'];
const WITH_BANK = ['receipt', 'payment']; // the kinds that move money at the bank; anything else is a journal (A2)
const MAX_LINES = 200; // of a document entered by hand
const LINES_PAGE = 100;
const OWN_TEXT = 'You entered this, so another person must approve it.';
const ABOUT_TEXT = 'This is about your own member record, so another person must approve it.';
const bankText = (kind) => `A ${KINDS[kind].toLowerCase()} needs a bank account of the fund in one of its lines. If no money moved at the bank, enter a journal.`;
const REQUEST_KEY = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// ---- reading ----

function readFilter(fund, query) {
  const month = query.month === 'all' ? '' : readMonth(query.month, fund.period);
  return {
    month,
    kind: KINDS[query.kind] ? query.kind : '',
    status: STATUSES.includes(query.status) ? query.status : '',
    q: searchText(query.q),
  };
}

const row = (d) => ({
  id: d.id, number: d.number, date: d.document_date, kind: d.kind, kindLabel: KINDS[d.kind], narration: d.narration, reference: d.reference, amount: d.total_debit, status: d.status,
});

/** The whole list the filters ask for, for paper. */
async function whole(fund, query) {
  const f = readFilter(fund, query);
  throwIfTooMany(await repo.count(fund.id, f), 'documents', 'Choose a month, a type or a status first.');
  return { ...f, kindLabel: KINDS[f.kind] || '', rows: (await repo.list(fund.id, f, MOST_PRINTED, 0)).map(row) };
}

async function list(fund, query) {
  const f = readFilter(fund, query);
  const p = paging(await repo.count(fund.id, f), query.page);
  return {
    ...p,
    rows: (await repo.list(fund.id, f, p.pageSize, p.offset)).map(row),
    meta: { month: f.month || 'all', counts: await repo.statusCounts(fund.id, f) },
  };
}

const lineShape = (l) => ({ accountId: l.account_id, code: l.code, name: l.name, active: !!l.active, debit: l.debit === '0.00' ? '' : l.debit, credit: l.credit === '0.00' ? '' : l.credit, memo: l.memo || '' });

/** How far the two sides differ, and which is short; null when they agree. */
function differenceOf(debit, credit) {
  const by = money.subtract(money.parse(debit), money.parse(credit));
  if (by === 0n) return null;
  return { amount: money.toDecimal(by < 0n ? -by : by), short: by > 0n ? 'credit' : 'debit' };
}

/** One document as the person sees it: `own` and `aboutMe` say why they may not approve it. */
async function get(fund, rawId, user) {
  const id = toId(rawId);
  const d = id ? await repo.find(fund.id, id) : null;
  if (!d) throw notFound('That document is not in this fund.');
  const difference = differenceOf(d.total_debit, d.total_credit);
  // what is posted stays as it is; what is not yet cannot be, without a bank account
  const canEdit = ['draft', 'rejected'].includes(d.status) && !d.reverses_id && ENTERED.includes(d.kind);
  // one that may be edited goes to the form with every line it has
  const lines = await repo.lines(id, { limit: canEdit ? MAX_LINES : LINES_PAGE });
  const open = WITH_BANK.includes(d.kind) && ['draft', 'waiting', 'rejected'].includes(d.status);
  const banks = open ? await repo.banksAmong(fund.id, [...new Set((canEdit ? lines : await repo.lines(id)).map((l) => l.account_id))]) : [];
  const bankMissing = open && !banks.length ? bankText(d.kind) : null;
  const reversal = d.reversal_id ? { id: d.reversal_id, number: d.reversal_number, status: d.reversal_status } : null;
  const from = ['receipt', 'payment', 'journal'].includes(d.kind) ? await loans.ofDocument(id) : null;
  return {
    ...row(d),
    fund: fund.name, month: periods.label(d.period), version: d.version,
    debit: d.total_debit, credit: d.total_credit, difference, banks, bankMissing,
    enteredBy: person(d, 'entered_user'), enteredAt: d.entered_at,
    changedBy: d.changed_by === d.entered_by ? null : person(d, 'changed_user'), changedAt: d.changed_at,
    sentBy: person(d, 'sent_user'), sentAt: d.sent_at,
    approvedBy: person(d, 'approved_user'), approvedAt: d.approved_at,
    rejectedBy: person(d, 'rejected_user'), rejectedAt: d.rejected_at, rejectReason: d.reject_reason,
    reverses: d.reverses_id ? { id: d.reverses_id, number: d.original_number, reason: d.reversal_reason } : null,
    reversal,
    own: d.entered_by === user.id || d.changed_by === user.id,
    from: from && { what: from.what, id: from.id, label: from.label }, // the loan, payment or repayment it came from
    aboutMe: user.memberId ? await repo.touchesMember(id, user.memberId) : false,
    canSend: d.status === 'draft' && !difference && !bankMissing && money.parse(d.total_debit) > 0n,
    canEdit,
    canReverse: d.status === 'posted' && !d.reverses_id && !reversal && ENTERED.includes(d.kind) && !from,
    lineCount: await repo.countLines(id),
    lines: lines.map(lineShape),
  };
}

/** More of a long document's lines (a payroll month has thousands): 100 at a time. */
async function moreLines(fund, rawId, rawPage) {
  const id = toId(rawId);
  if (!id || !(await repo.find(fund.id, id))) throw notFound('That document is not in this fund.');
  const p = paging(await repo.countLines(id), rawPage, LINES_PAGE);
  return { ...p, rows: (await repo.lines(id, { limit: LINES_PAGE, offset: p.offset })).map(lineShape) };
}

// ---- what a person sends ----

function readHeader(body, fund) {
  const errors = {};
  const d = parseIsoDate(body && body.date);
  if (!d.valid || !d.value) errors.date = 'Give the date as dd/mm/yyyy.';
  else if (d.value.slice(0, 7).replace('-', '') !== fund.period) {
    errors.date = `${periods.label(fund.period)} is the open month: the date must be in it. A closed month cannot be posted to.`;
  }
  const reference = String((body && body.reference) ?? '').trim();
  const narration = String((body && body.narration) ?? '').trim().replace(/\s+/g, ' ');
  if (!reference) errors.reference = 'Give the reference number.';
  else if (reference.length > 50) errors.reference = 'The reference can be at most 50 characters.';
  if (!narration) errors.narration = 'Give the narration.';
  else if (narration.length > 200) errors.narration = 'The narration can be at most 200 characters.';
  const [first] = Object.values(errors);
  if (first) throw validationError(first, errors);
  return { date: d.value, period: fund.period, reference, narration };
}

/**
 * The lines as sent. A draft may be unfinished, but never holds a line without an account or an amount that cannot be
 * read; what is sent for approval is whole. Answers { lines, debit, credit } as decimal text.
 */
function readLines(body, whole) {
  const refuse = (message, line) => { throw validationError(message, { lines: message, ...(line ? { line } : {}) }); };
  const sent = Array.isArray(body && body.lines) ? body.lines : [];
  const used = sent.filter((l) => l && (l.accountId || String(l.debit ?? '').trim() || String(l.credit ?? '').trim()));
  if (used.length > MAX_LINES) refuse(`A document has at most ${MAX_LINES} lines.`);
  const amount = (value, i) => {
    if (value === undefined || value === null || String(value).trim() === '') return 0n;
    let kobo = null;
    try { kobo = money.parse(value); } catch (_) { kobo = null; }
    if (kobo === null || kobo < 0n) refuse('An amount is not a number. Use digits with at most two decimals.', i + 1);
    return kobo;
  };
  const lines = used.map((l, i) => {
    const memo = String(l.memo ?? '').trim();
    if (memo.length > 200) refuse(`Line ${i + 1}: the remarks can be at most 200 characters.`, i + 1);
    return { accountId: toId(l.accountId), debit: amount(l.debit, i), credit: amount(l.credit, i), memo };
  });
  if (whole && lines.length < 2) refuse('Give at least two lines.');
  if (lines.some((l) => !l.accountId)) refuse('Choose the account of every line.');
  if (whole && lines.some((l) => (l.debit > 0n) === (l.credit > 0n))) refuse('Each line has a debit or a credit, not both and not neither.');
  const debit = lines.reduce((t, l) => money.add(t, l.debit), 0n);
  const credit = lines.reduce((t, l) => money.add(t, l.credit), 0n);
  if (whole && debit !== credit) refuse(`Debit and credit differ by ${money.format(debit > credit ? debit - credit : credit - debit)}.`);
  return {
    lines: lines.map((l) => ({ ...l, debit: money.toDecimal(l.debit), credit: money.toDecimal(l.credit) })),
    debit: money.toDecimal(debit),
    credit: money.toDecimal(credit),
  };
}

async function assertAccounts(fund, lines, conn) {
  const ids = [...new Set(lines.map((l) => l.accountId))];
  const ok = new Set((await repo.postable(fund.id, ids, conn)).map((a) => a.id));
  const bad = lines.findIndex((l) => !ok.has(l.accountId));
  if (bad >= 0) {
    const message = `Line ${bad + 1}: this account cannot be used in ${fund.name}. It may be inactive, or another fund's.`;
    throw validationError(message, { lines: message, line: bad + 1 });
  }
}

/** A receipt or a payment always has a bank account of the fund in its lines (the owner's answer A2). */
async function assertBank(fund, kind, lines, conn) {
  if (!WITH_BANK.includes(kind) || (await repo.banksAmong(fund.id, [...new Set(lines.map((l) => l.accountId))], conn)).length) return;
  throw validationError(bankText(kind), { lines: bankText(kind) });
}

/** What the audit trail keeps of a document: the heading and its lines in one field. */
const forAudit = (d, lines) => ({
  status: d.status, date: d.document_date, reference: d.reference, narration: d.narration, debit: d.total_debit, credit: d.total_credit,
  lines: lines.map((l) => `${l.code} ${l.debit !== '0.00' ? `${l.debit} Dr` : ''}${l.credit !== '0.00' ? `${l.credit} Cr` : ''}`.trim()).join('; '),
});
const snapshot = async (id, conn) => forAudit(await repo.raw(id, conn), await repo.lines(id, {}, conn));

/** The document, locked, in this fund, at one of the statuses, and as the person last saw it. */
async function take(tx, fund, rawId, statuses, body) {
  const id = toId(rawId);
  const d = id ? await repo.lock(fund.id, id, tx.connection) : null;
  if (!d) throw notFound('That document is not in this fund. It may have been discarded.');
  if (!statuses.includes(d.status)) {
    const now = { draft: 'is a draft', waiting: 'is waiting for approval', rejected: 'was rejected', posted: 'is already approved and posted', reversed: 'is reversed' }[d.status];
    throw conflict(`${d.number} ${now}. Open it again to see it as it is.`, 'STATUS_CHANGED');
  }
  if (toId(body && body.version) !== d.version) {
    throw conflict(`${d.number} was changed by someone else after you opened it. Open it again to see it as it is.`, 'DOCUMENT_CHANGED');
  }
  return d;
}

// ---- entering ----

async function create(fund, body, actor) {
  const kind = body && body.kind;
  if (!ENTERED.includes(kind)) throw validationError('Choose a receipt, a payment or a journal.');
  const send = !!body.send;
  const head = readHeader(body, fund);
  const { lines, debit, credit } = readLines(body, send);
  const requestKey = REQUEST_KEY.test(String(body.requestKey || '')) ? body.requestKey.toLowerCase() : null;
  // the same request again (a double click, a lost answer): the document it made, not another one
  const again = async (conn = null) => {
    const made = requestKey ? await repo.byRequestKey(requestKey, conn) : null;
    if (made && (made.fund_id !== fund.id || made.entered_by !== actor.userId)) throw conflict('This form was already used. Open a new one.', 'FORM_USED');
    return made ? made.id : null;
  };
  const known = await again();
  if (known) return { id: known, repeated: true };
  try {
    return await ledger.transaction(async (tx) => {
      // the month stays open until this is saved, and month-end then counts it
      await ledger.holdOpenPeriod(tx, fund.id, head.period);
      await assertAccounts(fund, lines, tx.connection);
      if (send) await assertBank(fund, kind, lines, tx.connection);
      const number = await ledger.nextNumber(tx, { fundId: fund.id, kind, date: head.date });
      const id = await repo.insert({
        ...head, fundId: fund.id, kind, number, status: send ? 'waiting' : 'draft', debit, credit, enteredBy: actor.userId, sentBy: send ? actor.userId : null, requestKey,
      }, tx.connection);
      await repo.insertLines(id, lines, tx.connection);
      await audit.record(tx, actor, { action: 'INSERT', table: 'documents', recordId: number, after: await snapshot(id, tx.connection) });
      return { id, repeated: false };
    });
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY' && requestKey) {
      const made = await again();
      if (made) return { id: made, repeated: true };
    }
    throw err;
  }
}

async function update(fund, rawId, body, actor) {
  const send = !!(body && body.send);
  const head = readHeader(body, fund);
  const { lines, debit, credit } = readLines(body, send);
  return ledger.transaction(async (tx) => {
    const d = await take(tx, fund, rawId, ['draft', 'rejected'], body);
    if (d.reverses_id) throw conflict('A reversal has exactly the opposite lines, so it is not edited. Discard it and reverse the document again.', 'IS_A_REVERSAL');
    await ledger.holdOpenPeriod(tx, fund.id, head.period);
    await assertAccounts(fund, lines, tx.connection);
    if (send) await assertBank(fund, d.kind, lines, tx.connection);
    const before = await snapshot(d.id, tx.connection);
    await repo.update(d.id, { ...head, debit, credit, status: send ? 'waiting' : 'draft', changedBy: actor.userId, sentBy: send ? actor.userId : null }, tx.connection);
    await repo.deleteLines(d.id, tx.connection);
    await repo.insertLines(d.id, lines, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'documents', recordId: d.number, before, after: await snapshot(d.id, tx.connection) });
    return { id: d.id };
  });
}

async function send(fund, rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    const d = await take(tx, fund, rawId, ['draft'], body);
    await ledger.holdOpenPeriod(tx, fund.id, d.period);
    const lines = await repo.lines(d.id, {}, tx.connection);
    readLines({ lines: lines.map((l) => ({ accountId: l.account_id, debit: l.debit, credit: l.credit })) }, true);
    const used = lines.map((l) => ({ accountId: l.account_id }));
    await assertAccounts(fund, used, tx.connection);
    await assertBank(fund, d.kind, used, tx.connection);
    await repo.markSent(d.id, actor.userId, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'documents', recordId: d.number, changes: [{ field: 'status', from: d.status, to: 'waiting' }] });
    return { id: d.id };
  });
}

/** Discards what was never posted. Its number is not used again. */
async function discard(fund, rawId, body, actor) {
  return ledger.transaction(async (tx) => {
    const d = await take(tx, fund, rawId, ['draft', 'rejected'], body);
    const before = await snapshot(d.id, tx.connection);
    await repo.remove(d.id, tx.connection);
    await audit.record(tx, actor, { action: 'DELETE', table: 'documents', recordId: d.number, before });
    return { number: d.number };
  });
}

// ---- the second person ----

async function reject(fund, rawId, body, actor) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const d = await take(tx, fund, rawId, ['waiting'], body);
    await repo.markRejected(d.id, actor.userId, reason, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'documents', recordId: d.number, changes: [{ field: 'status', from: 'waiting', to: 'rejected' }, { field: 'reason', from: null, to: reason }] });
    return { id: d.id };
  });
}

/** Approve and Post, one step: the document, its entry, the balances and the audit rows are kept together or not at all. */
async function approve(fund, rawId, body, user, actor) {
  return ledger.transaction(async (tx) => {
    const id = toId(rawId);
    // a reversal: the document it reverses is locked first, always in this order
    const originalId = id ? await repo.reversesId(fund.id, id, tx.connection) : null;
    const original = originalId ? await repo.lock(fund.id, originalId, tx.connection) : null;
    const d = await take(tx, fund, rawId, ['waiting'], body);
    if (d.entered_by === user.id || d.changed_by === user.id) throw new AppError(403, 'SAME_PERSON', OWN_TEXT);
    if (user.memberId && await repo.touchesMember(d.id, user.memberId, tx.connection)) throw forbidden(ABOUT_TEXT, 'OWN_RECORD');

    const people = { enteredBy: d.entered_by, changedBy: d.changed_by };
    let done;
    if (original) {
      if (original.status !== 'posted') throw conflict(`${original.number} is not posted any more, so it cannot be reversed.`, 'STATUS_CHANGED');
      done = await ledger.reverse(tx, actor, {
        fundId: fund.id, entryId: original.entry_id, date: d.document_date, number: d.number, reference: d.reference, narration: d.narration, reason: d.reversal_reason, ...people,
      });
    } else {
      const lines = await repo.lines(d.id, {}, tx.connection);
      // one sent before the rule, or whose account is no longer a bank account
      await assertBank(fund, d.kind, lines.map((l) => ({ accountId: l.account_id })), tx.connection);
      done = await ledger.post(tx, actor, {
        fundId: fund.id, date: d.document_date, kind: d.kind, number: d.number, reference: d.reference, narration: d.narration, sourceKey: `document:${d.id}`, ...people,
        lines: lines.map((l) => ({ accountId: l.account_id, debit: l.debit, credit: l.credit, memo: l.memo })),
      });
    }
    if (!done.posted) throw conflict(`This is already posted as ${done.number}.`, 'ALREADY_POSTED');
    await repo.markPosted(d.id, actor.userId, done.entryId, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'documents', recordId: d.number, changes: [{ field: 'status', from: 'waiting', to: 'posted' }] });
    if (original) {
      await repo.markReversed(original.id, tx.connection);
      await audit.record(tx, actor, { action: 'UPDATE', table: 'documents', recordId: original.number, changes: [{ field: 'status', from: 'posted', to: 'reversed' }, { field: 'reversed_by', from: null, to: d.number }] });
    }
    return { id: d.id };
  });
}

/** Makes the reversal of a posted document and sends it for approval: a journal of exactly the opposite lines. */
async function reverse(fund, rawId, body, actor) {
  const reason = readReason(body && body.reason, 'the reason for the reversal');
  const date = parseIsoDate(body && body.date);
  if (!date.valid || !date.value || date.value.slice(0, 7).replace('-', '') !== fund.period) {
    const message = `Give a date in ${periods.label(fund.period)}, the open month.`;
    throw validationError(message, { date: message });
  }
  try {
    return await ledger.transaction(async (tx) => {
      const d = await take(tx, fund, rawId, ['posted'], body);
      if (d.reverses_id) throw conflict('A reversal is not itself reversed. Enter a new document instead.', 'IS_A_REVERSAL');
      if (d.kind === 'closing') throw conflict(`${d.number} closed the year ${d.document_date.slice(0, 4)}, so it is not reversed. A correction goes to the open month.`, 'NOT_FROM_HERE');
      if (!ENTERED.includes(d.kind)) throw conflict(`${KINDS[d.kind]} are not reversed from here.`, 'NOT_FROM_HERE');
      if (await loans.ofDocument(d.id, tx.connection)) throw conflict('This came from loans, so it is reversed there: Batch Approval for what was paid out, the loan’s own page for a repayment, Loan Refund for a refund.', 'NOT_FROM_HERE');
      if (date.value < d.document_date) throw validationError('A reversal is not dated before the document it reverses.', { date: 'Not before the date of the document.' });
      await ledger.holdOpenPeriod(tx, fund.id, fund.period);
      const number = await ledger.nextNumber(tx, { fundId: fund.id, kind: 'journal', date: date.value });
      const id = await repo.insert({
        fundId: fund.id, kind: 'journal', number, period: fund.period, date: date.value, reference: `Reversal of ${d.number}`, narration: `Reversal of ${d.narration}`.slice(0, 200),
        status: 'waiting', debit: d.total_credit, credit: d.total_debit, enteredBy: actor.userId, sentBy: actor.userId, reversesId: d.id, reversalReason: reason,
      }, tx.connection);
      const lines = await repo.lines(d.id, {}, tx.connection);
      await repo.insertLines(id, lines.map((l) => ({ accountId: l.account_id, debit: l.credit, credit: l.debit, memo: l.memo })), tx.connection);
      await audit.record(tx, actor, { action: 'INSERT', table: 'documents', recordId: number, after: { ...(await snapshot(id, tx.connection)), reverses: d.number, reason } });
      return { id, number };
    });
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw conflict('A reversal of this document is already waiting. Approve it, or reject and discard it first.', 'REVERSAL_EXISTS');
    throw err;
  }
}

// ---- for other modules ----

/**
 * Makes a document and posts it in the caller's transaction, for work a second person has just approved elsewhere
 * (opening balances, a payroll month, a year's close): { id, number, entryId }. `actor` approves. Throws when the source key stands,
 * and for a receipt or payment without a bank account of the fund.
 */
async function createPosted(tx, actor, d) {
  const total = (side) => money.toDecimal(d.lines.reduce((t, l) => money.add(t, money.parse(l[side])), 0n));
  await assertBank({ id: d.fundId }, d.kind, d.lines, tx.connection);
  const number = await ledger.nextNumber(tx, d);
  const done = await ledger.post(tx, actor, { ...d, number });
  if (!done.posted) throw conflict(`This is already posted as ${done.number}.`, 'ALREADY_POSTED');
  const id = await repo.insert({
    ...d, number, period: d.date.slice(0, 7).replace('-', ''), status: 'waiting', debit: total('debit'), credit: total('credit'), sentBy: d.enteredBy,
  }, tx.connection);
  await repo.insertLines(id, d.lines, tx.connection);
  await repo.markPosted(id, actor.userId, done.entryId, tx.connection);
  await audit.record(tx, actor, {
    action: 'INSERT', table: 'documents', recordId: number,
    changes: [{ field: 'kind', from: null, to: KINDS[d.kind] }, { field: 'status', from: null, to: 'posted' }, { field: 'amount', from: null, to: total('debit') }, { field: 'lines', from: null, to: d.lines.length }],
  });
  return { id, number, entryId: done.entryId };
}

/** The day something is posted elsewhere (a payroll month, a balance moved): today, or the nearest day of the fund's open month. */
async function dayInOpenMonth(fundId, conn = null) {
  const open = await ledger.openPeriod(fundId, conn);
  if (!open) throw conflict('A fund this belongs to has no open month, so nothing can be posted in it.', 'PERIOD_NOT_OPEN');
  const today = clock.today();
  const [first, last] = [periods.firstDay(open), periods.lastDay(open)];
  return today < first ? first : today > last ? last : today;
}

/**
 * Reverses a document createPosted made, in the caller's transaction, for a reversal a second person has just approved
 * elsewhere: a journal of exactly the opposite lines, posted at once: { id, number }. `actor` approves.
 *   { fundId, documentId, date, reason, enteredBy, enteredAt }   enteredBy: who asked for it
 */
async function createReversal(tx, actor, { fundId, documentId, date, reason, enteredBy, enteredAt }) {
  const d = await repo.lock(fundId, documentId, tx.connection);
  if (!d || d.status !== 'posted') throw conflict('A document to reverse is not posted any more. Load the page again.', 'STATUS_CHANGED');
  const number = await ledger.nextNumber(tx, { fundId, kind: 'journal', date });
  const head = { fundId, date, number, reference: `Reversal of ${d.number}`, narration: `Reversal of ${d.narration}`.slice(0, 200), enteredBy };
  const done = await ledger.reverse(tx, actor, { ...head, entryId: d.entry_id, reason });
  if (!done.posted) throw conflict(`This is already reversed as ${done.number}.`, 'ALREADY_POSTED');
  const id = await repo.insert({
    ...head, kind: 'journal', period: date.slice(0, 7).replace('-', ''), status: 'waiting', debit: d.total_credit, credit: d.total_debit, enteredAt, sentBy: enteredBy, reversesId: d.id, reversalReason: reason,
  }, tx.connection);
  await repo.insertOpposite(id, d.id, tx.connection);
  await repo.markPosted(id, actor.userId, done.entryId, tx.connection);
  await repo.markReversed(d.id, tx.connection);
  await audit.record(tx, actor, { action: 'INSERT', table: 'documents', recordId: number, changes: [{ field: 'reverses', from: null, to: d.number }, { field: 'reason', from: null, to: reason }, { field: 'status', from: null, to: 'posted' }] });
  await audit.record(tx, actor, { action: 'UPDATE', table: 'documents', recordId: d.number, changes: [{ field: 'status', from: 'posted', to: 'reversed' }, { field: 'reversed_by', from: null, to: number }] });
  return { id, number };
}

// ---- the account box ----

const OPTIONS_PAGE = 10;

/** Ten accounts at a time by code or name: { rows: [{ id, code, name, active }], more }. */
async function accountOptions(fund, { q, page, usable }) {
  const at = toId(page) || 1;
  const rows = await repo.accountOptions(fund.id, { q: searchText(q), usable: usable === '1', limit: OPTIONS_PAGE + 1, offset: (at - 1) * OPTIONS_PAGE });
  return { rows: rows.slice(0, OPTIONS_PAGE).map((a) => ({ ...a, active: !!a.active, bank: !!a.bank })), more: rows.length > OPTIONS_PAGE };
}

/** What a new document starts from: the open month, and the bank account put on the first line of a receipt or payment. */
async function start(fund) {
  return { period: fund.period, month: periods.label(fund.period), bank: await repo.fundBank(fund.id) };
}

module.exports = { whole,
  KINDS, OWN_TEXT, ABOUT_TEXT, list, get, moreLines, create, update, send, discard, reject, approve, reverse, createPosted, createReversal, dayInOpenMonth, accountOptions, start, row,
};
