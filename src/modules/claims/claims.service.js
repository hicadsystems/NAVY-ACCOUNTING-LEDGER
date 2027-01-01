'use strict';

/*
 * What the claim pages read: the register and its figures, one claim with its working, a member's claims, the payments, and which claim
 * a document was posted for. The claims are of every fund: a claim type names its fund, and a Discharge is paid from several.
 */
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { parseIsoDate } = require('../../shared/dates');
const { person } = require('../../shared/person');
const { notFound, validationError } = require('../../shared/errors');
const { toId, paging, searchText, throwIfTooMany, MOST_PRINTED } = require('../../shared/request');
const rules = require('./claims.rules');
const repo = require('./claims.repo');
const setupRepo = require('./claims.setup.repo');
const work = require('./claims.work');
const payments = require('./claims.payments');

// ---- shapes ----

const BROUGHT = 'Brought in from the old system'; // as shared/old-records says it, for a claim bring-in.js made
const standingOf = (c) => ({ key: c.status, ...rules.STATUSES[c.status], reversal: c.status === 'paid' && !!c.reversal_by });
function shape(c) {
  return {
    id: c.id, number: c.number, typeId: c.type_id, type: c.type_name, typeCode: c.type_code, calculation: c.calculation, fundId: c.fund_id, fund: c.fund_name || null, memberId: c.member_id, serviceNumber: c.service_number,
    name: c.full_name, rank: c.rank_name, rankCode: c.rank_code || c.rank_name, reason: c.reason, dependant: c.dependant, date: c.claim_date, remarks: c.remarks, batch: c.batch, beneficiary: c.beneficiary, bankId: c.bank_id,
    bank: c.bank_name || null, accountNumber: c.account_number, gross: c.gross, addition: c.addition, deducted: c.deducted, due: c.due, fileAmount: c.file_amount, status: c.status, standing: standingOf(c), origin: c.origin,
    paidOn: c.paid_on, payment: c.payment_id ? { id: c.payment_id, label: c.payment_label, status: c.payment_status, cheque: c.cheque_number, chequeDate: c.cheque_date } : null, version: c.version,
  };
}

function readDate(raw, field) {
  if (!raw) return null;
  const d = parseIsoDate(raw);
  if (!d.valid) throw validationError('Write the date as dd/mm/yyyy.', { [field]: 'Write the date as dd/mm/yyyy.' });
  return d.value;
}

/** The filters of the register, which its printout and Excel file use as they are. */
function readFilter(query) {
  const f = {
    tab: repo.TABS[query.tab] !== undefined ? query.tab : 'open', status: rules.STATUSES[query.status] ? query.status : '', typeId: toId(query.type), memberId: toId(query.member), batch: searchText(query.batch),
    from: readDate(query.from, 'from'), to: readDate(query.to, 'to'), q: searchText(query.q), sort: ['newest', 'oldest', 'rank'].includes(query.sort) ? query.sort : 'newest',
  };
  if (f.from && f.to && f.from > f.to) throw validationError('Start Date is after End Date.', { from: 'This is after End Date.' });
  return f;
}

// ---- the register ----

async function list(query) {
  const f = readFilter(query);
  const { n, due } = await repo.count(f);
  const p = paging(n, query.page);
  return { ...p, rows: (await repo.list(f, p.pageSize, p.offset)).map(shape), meta: { tab: f.tab, due, counts: await repo.counts({ ...f, tab: null }) } };
}

/** Every claim the filters ask for, for paper. */
async function whole(query) {
  const f = readFilter(query);
  const { n } = await repo.count(f);
  throwIfTooMany(n, 'claims', 'Choose a claim type, a status or fewer dates first.');
  const rows = (await repo.list(f, MOST_PRINTED, 0)).map(shape);
  return { f, rows, total: money.toDecimal(rows.reduce((t, r) => t + money.parse(r.due), 0n)) };
}

/** The figures of the register's head: what waits, what is approved and not paid, what was paid this year. */
async function overview() {
  const counts = await repo.counts({});
  const year = clock.today().slice(0, 4);
  const paid = await repo.paidInYear(year);
  return { waiting: counts.waiting, toPay: counts.to_pay, reversals: counts.reversals, paidCount: paid.n, paid: paid.due, year };
}

/** What the forms choose from. */
async function start(fund) {
  const types = (await setupRepo.types()).filter((t) => t.status === 'approved' && t.is_active);
  return {
    today: clock.today(), period: fund.period, reasons: rules.REASONS, death: rules.DEATH,
    types: types.map((t) => ({ id: t.id, code: t.code, name: t.name, calculation: t.calculation, fund: t.fund_name || null, deducts: rules.DEDUCTS[t.calculation] })),
    banks: (await repo.banks()).map((b) => ({ id: b.id, code: b.code, name: b.name })),
  };
}

/** What a member may be paid to, for the form: the payroll bank, and the spouse and children named there. */
async function memberFor(rawId) {
  const m = await repo.member(toId(rawId));
  if (!m) throw notFound('That member is not in Personnel.');
  const navipRecord = await require('./claims.navip.repo').ofMember(m.id); // eslint-disable-line global-require
  return {
    id: m.id, serviceNumber: m.service_number, name: m.full_name, rank: m.rank_name, dateLeft: m.date_left, bankId: m.payroll_bank_id, bank: m.payroll_bank_name, accountNumber: /^\d{10}$/.test(String(m.bank_account || '')) ? m.bank_account : null,
    navip: navipRecord ? { beneficiary: navipRecord.beneficiary, bankId: navipRecord.bank_id, accountNumber: navipRecord.account_number, batch: navipRecord.batch } : null,
    dependants: (await repo.dependants(m.id)).map((d) => ({ name: d.name, kind: d.kind, relationship: d.relationship, birthDate: d.birth_date })),
    beneficiaries: (await repo.beneficiaries(m.id)).map((b) => ({ name: b.name, share: b.share, relationship: b.relationship, bank: b.bank_name, accountNumber: b.account_number })),
    claims: (await repo.ofMember(m.id)).map(shape),
  };
}

/** One claim: its record, the working as it stands now (and whether it changed), what it posted, whom it paid, and what may be done. */
async function get(rawId, user) {
  const id = toId(rawId);
  const c = id ? await repo.find(id) : null;
  if (!c) throw notFound('That claim is not in the register.');
  const out = {
    ...shape(c), enteredBy: person(c, 'entered_user'), enteredAt: c.entered_at, approvedBy: person(c, 'approved_user'), approvedAt: c.approved_at, rejectedBy: person(c, 'rejected_user'), rejectedAt: c.rejected_at, rejectReason: c.reject_reason,
    reversal: c.reversal_by ? { by: person(c, 'reversal_user'), at: c.reversal_at, reason: c.reversal_reason } : null, refused: c.reversal_refused_by ? { by: person(c, 'refused_user'), reason: c.reversal_refused } : null,
    reversedBy: person(c, 'reversed_user'), reversedAt: c.reversed_at, origin: c.origin === 'brought' ? BROUGHT : c.origin,
    own: c.entered_by === user.id, aboutMe: !!user.memberId && user.memberId === c.member_id, askedByMe: c.reversal_by === user.id,
  };
  if (['waiting', 'approved', 'paying'].includes(c.status)) {
    const [type, member] = [await setupRepo.type(c.type_id), await repo.member(c.member_id)];
    const w = work.shown(await work.workOut(work.inputOf(c, type, member)));
    out.working = w;
    out.changed = w.seen !== c.seen;
  }
  if (['paid', 'reversed'].includes(c.status) || c.origin === 'brought') {
    out.documents = (await repo.documentsOf([c.id])).map((d) => ({ id: d.document_id, fundId: d.fund_id, number: d.number, date: d.document_date, fund: d.fund_name, amount: d.total_debit, status: d.document_status, reversal: d.reversal_document_id ? { id: d.reversal_document_id, number: d.reversal_number, date: d.reversal_date } : null }));
    out.loans = (await repo.loansOf([c.id])).map((l) => ({ loanId: l.loan_id, number: l.application_number, type: l.type_name, fund: l.loan_fund_name, from: l.fund_name, amount: l.amount, unsettled: !!l.unsettled }));
    out.payees = (await repo.payeesOf([c.id])).map((p) => ({ position: p.position, name: p.name, relationship: p.relationship, share: p.share, bank: p.bank_name, accountNumber: p.account_number, amount: p.amount }));
  }
  return out;
}

/** A member's claims, for the Claims tab of Personnel. */
async function ofMember(rawId) {
  const id = toId(rawId);
  if (!id) throw notFound('That member is not in Personnel.');
  return (await repo.ofMember(id)).map(shape);
}

/** Which claim a document was posted for, or null. */
async function documentOf(rawId) {
  const found = await repo.ofDocument(toId(rawId));
  return found ? { id: found.claim_id, number: found.number, href: `claims/${found.claim_id}` } : null;
}

// ---- payments ----

const payShape = (p) => ({ id: p.id, label: p.label, batch: p.batch, cheque: p.cheque_number, chequeDate: p.cheque_date, claims: p.claim_count, amount: p.amount, status: p.status, enteredBy: person(p, 'entered_user'), enteredAt: p.entered_at, version: p.version });

async function paymentList(query) {
  const f = { status: ['waiting', 'posted', 'rejected'].includes(query.status) ? query.status : '', q: searchText(query.q) };
  const p = paging(await repo.payCount(f), query.page);
  return { ...p, rows: (await repo.payList(f, p.pageSize, p.offset)).map(payShape), meta: { counts: await repo.payCounts() } };
}

/** The approved claims not yet in a payment, with whether each can be paid now. */
async function toPay() {
  const rows = await repo.list({ status: 'approved', sort: 'rank' }, MOST_PRINTED, 0);
  const out = [];
  for (const c of rows) {
    const [type, member] = [await setupRepo.type(c.type_id), await repo.member(c.member_id)];
    const w = await work.workOut(work.inputOf(c, type, member));
    out.push({ ...shape(c), ready: !w.blocking && w.seen === c.seen, why: w.blocking ? w.blocking.detail : w.seen !== c.seen ? 'Its figures changed since it was approved: look at it again.' : null, nowDue: money.toDecimal(w.due) });
  }
  return out;
}

/** One payment: its claims, and what approving it posts now. */
async function payment(rawId, user) {
  const id = toId(rawId);
  const p = id ? await repo.payFind(id) : null;
  if (!p) throw notFound('That payment is not there.');
  const claims = await repo.payClaims(p.id);
  const out = { ...payShape(p), decidedBy: person(p, 'decided_user'), decidedAt: p.decided_at, rejectReason: p.reject_reason, own: p.entered_by === user.id, claimList: claims.map(shape) };
  if (p.status === 'waiting') {
    const shown = await payments.willPost(p, [...claims].sort((a, b) => a.id - b.id)); // the order approving posts them in
    out.aboutMe = !!user.memberId && claims.some((c) => c.member_id === user.memberId);
    out.willPost = { problem: shown.problem, seen: shown.seen, total: money.toDecimal(shown.total), claims: shown.claims.map((x) => ({ id: x.claim.id, number: x.claim.number, name: x.member.full_name, due: money.toDecimal(x.working.due), postings: x.working.postings, dates: x.dates, changed: x.working.seen !== x.claim.seen })) };
  } else {
    out.documents = (await repo.documentsOf(claims.map((c) => c.id))).map((d) => ({ id: d.document_id, fundId: d.fund_id, number: d.number, fund: d.fund_name, amount: d.total_debit, claimId: d.claim_id, reversal: d.reversal_number || null }));
  }
  return out;
}

module.exports = { shape, readFilter, list, whole, overview, start, memberFor, get, ofMember, documentOf, paymentList, toPay, payment, periods };
