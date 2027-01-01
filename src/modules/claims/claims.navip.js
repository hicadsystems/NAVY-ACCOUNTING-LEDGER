'use strict';

/*
 * Navip: a member's record of the day each rank was given, who is paid and where, and the batch it is scheduled in; the schedule worked
 * out from it (claims.rules.js navipSchedule); and the schedule of a batch or of the records entered between two dates (Navip Report).
 *
 * One record a member: a change updates it and keeps what it was as history. It moves no money and needs no approval (F6). Every rank
 * of the Rank table can be given a date, in the Rank table's order (C12: R/Adm, V/Adm, Adm); the dates go up with the ranks and none is
 * after today. The record is worked out against the amounts of the NAVIP claim type's fund on Pay Per-Rank, and its addition.
 *
 * The old procedure refuses a first date that is not the employment date, when it checks at all (its @hold is not set the first time).
 * That is not carried: the members' copy has payroll's Date Joined, which is shown beside the first date, and nothing is refused by it.
 */
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { parseIsoDate } = require('../../shared/dates');
const { person } = require('../../shared/person');
const { conflict, notFound, validationError } = require('../../shared/errors');
const { toId, paging, readFields, throwIf, searchText, throwIfTooMany, MOST_PRINTED } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const { howIn } = require('../contributions/contributions.rules');
const rules = require('./claims.rules');
const repo = require('./claims.navip.repo');
const setupRepo = require('./claims.setup.repo');
const setup = require('./claims.setup');

const BATCH = /^[A-Za-z0-9 ./-]{1,30}$/;
const ACCOUNT = /^\d{10}$/;
const set = (field, to, from = null) => ({ field, from, to });

// ---- the type and the amounts it is worked out by ----

/** The approved and active NAVIP claim type (the first, should there be two funds of it): { id, code, name, fund_id } or null. */
async function navipType(conn = null) {
  return (await setupRepo.types(conn)).find((t) => t.calculation === 'navip' && t.status === 'approved' && t.is_active) || null;
}

/** What the schedule of a fund is worked out by, read once for many records. */
async function basisOf(type, conn = null) {
  if (!type) return null;
  const [sets, said] = [await repo.payPerRank(type.fund_id, conn), await repo.collections(type.fund_id, conn)];
  return { type, sets: sets.map((s) => ({ ...s, amounts: new Map([...s.amounts].map(([k, v]) => [k, money.parse(v)])) })), yearlyIn: (period) => howIn(said, period).yearly, figures: new Map() };
}

const text = (kobo) => money.toDecimal(kobo);

/**
 * The schedule of a record, with the addition in force in `period`: { rows, sum, rate, addition, total, problem }. Amounts are text.
 * held: [{ rankId, rank, from }] in the Rank table's order.
 */
async function working(basis, held, left, period, conn = null) {
  if (!basis) return { rows: [], sum: '0.00', rate: null, addition: '0.00', total: '0.00', problem: 'No NAVIP claim type is approved yet, so nothing is worked out. Set one up on Claim Type.' };
  const s = rules.navipSchedule({ held, left, sets: basis.sets, yearlyIn: basis.yearlyIn });
  if (!basis.figures.has(period)) basis.figures.set(period, await setup.inForce(basis.type.id, period, conn)); // read once for a batch
  const figures = basis.figures.get(period);
  const rate = figures && figures.addition !== null && figures.addition !== undefined ? figures.addition : null;
  const addition = rate === null ? 0n : rules.additionOf(s.sum, rate);
  const problem = s.problem || (rate === null ? `${basis.type.name} has no addition in force in ${periods.label(period)}. Set it on Claim Type.` : null);
  return {
    rows: s.rows.map((r) => ({ rankId: r.rankId, rank: r.rank, from: r.from, to: r.to, months: r.months, yearly: r.yearly, each: text(r.each), amount: text(r.amount), value: text(r.value), none: r.none, set: r.set })),
    sum: text(s.sum), rate, addition: text(addition), total: text(s.sum + addition), problem, none: s.rows.some((r) => r.none),
  };
}

const heldOf = (ranks) => ranks.map((r) => ({ rankId: r.rank_id, rank: r.name, code: r.code, from: r.held_from }));

// ---- reading ----

function readFilter(query) {
  const f = { batch: searchText(query.batch), q: searchText(query.q), from: null, to: null };
  for (const k of ['from', 'to']) {
    if (!query[k]) continue;
    const d = parseIsoDate(query[k]);
    if (!d.valid) throw validationError('Write the date as dd/mm/yyyy.', { [k]: 'Write the date as dd/mm/yyyy.' });
    f[k] = d.value;
  }
  if (f.from && f.to && f.from > f.to) throw validationError('Start Date is after End Date.', { from: 'This is after End Date.' });
  return f;
}

async function rowsOf(records, fund, conn = null) {
  const basis = await basisOf(await navipType(conn), conn);
  const ranks = new Map();
  for (const x of await repo.ranksOf(records.map((r) => r.id), conn)) ranks.set(x.record_id, [...(ranks.get(x.record_id) || []), x]);
  const out = [];
  for (const r of records) {
    const w = await working(basis, heldOf(ranks.get(r.id) || []), r.date_left, fund.period, conn);
    out.push({
      memberId: r.member_id, serviceNumber: r.service_number, name: r.full_name, rank: r.rank_name, rankCode: r.rank_code || r.rank_name, batch: r.batch, beneficiary: r.beneficiary, bank: r.bank_name || null, accountNumber: r.account_number || null,
      joinedOn: r.joined_on, dateLeft: r.date_left, enteredAt: r.entered_at, ranks: w.rows.length ? new Set(w.rows.map((x) => x.rankId)).size : 0, sum: w.sum, addition: w.addition, total: w.total, problem: w.problem,
      remark: `NAVIP Refund For ${r.rank_code || r.rank_name || ''} ${r.full_name} ${r.service_number}`.replace(/\s+/g, ' '),
    });
  }
  return out;
}

/** The records, 25 a page: ?batch=&from=&to=&q=&page= */
async function list(fund, query) {
  const f = readFilter(query);
  const p = paging(await repo.count(f), query.page);
  return { ...p, rows: await rowsOf(await repo.list(f, p.pageSize, p.offset), fund), meta: { batches: (await repo.batches()).map((b) => ({ batch: b.batch, count: b.n })), type: (await navipType()) ? null : 'No NAVIP claim type is approved yet.' } };
}

/** Every record the filters ask for, for the schedule on paper: by batch, or entered between two dates. */
async function whole(fund, query) {
  const f = readFilter(query);
  if (!f.batch && !(f.from && f.to)) throw validationError('Choose a batch, or a start and an end date.', { batch: 'Choose a batch.' });
  throwIfTooMany(await repo.count(f), 'records', 'Choose a batch or fewer days first.');
  const rows = await rowsOf(await repo.list(f, MOST_PRINTED, 0), fund);
  const sum = (k) => text(rows.reduce((t, r) => t + money.parse(r[k]), 0n));
  return { ...f, rows, totals: { sum: sum('sum'), addition: sum('addition'), total: sum('total') }, unworked: rows.filter((r) => r.problem).length };
}

/** One member's record, its schedule and history; with no record, what the form starts from. */
async function get(fund, rawMemberId, user) {
  const memberId = toId(rawMemberId);
  const m = memberId ? await repo.member(memberId) : null;
  if (!m) throw notFound('That member is not in Personnel.');
  const r = await repo.ofMember(memberId);
  const ranks = r ? await repo.ranksOf([r.id]) : [];
  const basis = await basisOf(await navipType());
  const w = await working(basis, heldOf(ranks), m.date_left, fund.period);
  const claims = await require('./claims.repo').ofMember(memberId); // eslint-disable-line global-require
  const navipClaim = claims.find((c) => c.calculation === 'navip' && rules.STANDING.includes(c.status));
  return {
    member: { id: m.member_id, serviceNumber: m.service_number, name: m.full_name, rankId: m.rank_id, rank: m.rank_name, joinedOn: m.joined_on, dateLeft: m.date_left, bankCode: m.bank_code, bankAccount: m.bank_account },
    record: r ? {
      id: r.id, batch: r.batch, beneficiary: r.beneficiary, bankId: r.bank_id, bank: r.bank_name, accountNumber: r.account_number, version: r.version, enteredBy: person(r, 'entered_user'), enteredAt: r.entered_at, changedBy: person(r, 'changed_user'), changedAt: r.changed_at,
      ranks: ranks.map((x) => ({ rankId: x.rank_id, code: x.code, name: x.name, from: x.held_from })),
    } : null,
    working: w, type: basis ? { id: basis.type.id, name: basis.type.name, fund: basis.type.fund_name } : null,
    history: r ? (await repo.history(r.id)).map((h) => ({ version: h.version, batch: h.batch, beneficiary: h.beneficiary, bank: h.bank_name, accountNumber: h.account_number, ranks: h.ranks, wasBy: person(h, 'was_user'), wasAt: h.was_at, replacedBy: person(h, 'replaced_user') })) : [],
    claim: navipClaim ? { id: navipClaim.id, number: navipClaim.number, status: navipClaim.status, standing: rules.STATUSES[navipClaim.status] } : null,
    ranks: (await setupRepo.ranks()).map((k) => ({ id: k.id, code: k.code, name: k.name })), banks: (await repo.banks()).map((b) => ({ id: b.id, code: b.code, name: b.name })),
  };
}

// ---- saving ----

/** body: { version, batch, beneficiary, bankId, accountNumber, dates: { rankId: 'YYYY-MM-DD' } }. Makes the record, or changes it. */
async function save(rawMemberId, body, actor) {
  const memberId = toId(rawMemberId);
  const m = memberId ? await repo.member(memberId) : null;
  if (!m) throw notFound('That member is not in Personnel.');
  const { values, errors } = readFields(body, { batch: ['The batch', 30, true], beneficiary: ['The beneficiary', 150, true], accountNumber: ['The account number', 10, false] });
  if (values.batch && !errors.batch && !BATCH.test(values.batch)) errors.batch = 'Use letters, digits, spaces and . / - only.';
  if (values.accountNumber && !ACCOUNT.test(values.accountNumber)) errors.accountNumber = 'An account number has 10 digits.';
  const bankId = toId(body && body.bankId);
  const bank = bankId ? await repo.bank(bankId) : null;
  if (bankId && !bank) errors.bankId = 'Choose the bank from the list.';
  if (values.accountNumber && !bank) errors.bankId = 'Choose the bank of the account.';
  const ranks = await setupRepo.ranks();
  const given = (body && body.dates) || {};
  const today = clock.today();
  const held = [];
  for (const k of ranks) {
    const raw = given[k.id];
    if (raw === undefined || raw === null || String(raw).trim() === '') continue;
    const d = parseIsoDate(String(raw).trim());
    if (!d.valid || !d.value) { errors[`rank-${k.id}`] = `${k.name}: write the date as dd/mm/yyyy.`; continue; }
    if (d.value > today) { errors[`rank-${k.id}`] = `${k.name}: the date is after today.`; continue; }
    held.push({ rankId: k.id, rank: k.name, from: d.value, order: k.sort_order });
  }
  if (!held.length && !Object.keys(errors).length) errors.dates = 'Give the date of at least one rank.';
  for (let i = 1; i < held.length; i += 1) if (held[i].from < held[i - 1].from) errors[`rank-${held[i].rankId}`] = `${held[i].rank} is dated before ${held[i - 1].rank}, a lower rank.`;
  if (m.rank_id && held.length) {
    const present = ranks.find((k) => k.id === m.rank_id);
    if (present && !held.some((h) => h.rankId === m.rank_id)) errors[`rank-${m.rank_id}`] = `Give the date of the present rank, ${present.name}.`;
    const above = present && held.find((h) => h.order > present.sort_order);
    if (above) errors[`rank-${above.rankId}`] = `${above.rank} is above the member’s present rank, ${present.name}.`;
  }
  if (m.date_left && held.some((h) => h.from > m.date_left)) errors.dates = 'A rank is dated after the member’s date left.';
  throwIf(errors);
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const r = await repo.ofMember(memberId, conn);
    const values_ = { batch: values.batch, beneficiary: values.beneficiary, bank_id: bank ? bank.id : null, account_number: values.accountNumber || null };
    const datesText = held.map((h) => `${h.rank} ${h.from.split('-').reverse().join('/')}`).join('; ');
    if (!r) {
      const id = await repo.insert({ member_id: memberId, ...values_, entered_by: actor.userId }, conn);
      await repo.putRanks(id, held, conn);
      await audit.record(tx, actor, { action: 'INSERT', table: 'navip_records', recordId: m.service_number, changes: [set('batch', values.batch), set('beneficiary', values.beneficiary), set('ranks', datesText)] });
      return { id, memberId };
    }
    if (toId(body && body.version) !== r.version) throw conflict('Someone else changed this record after you opened it. Load the page again.', 'STATUS_CHANGED');
    const before = await repo.ranksOf([r.id], conn);
    const beforeText = before.map((x) => `${x.name} ${String(x.held_from).split('-').reverse().join('/')}`).join('; ');
    await repo.insertHistory({ record_id: r.id, version: r.version, batch: r.batch, beneficiary: r.beneficiary, bank_id: r.bank_id, account_number: r.account_number, ranks: beforeText, was_by: r.changed_by || r.entered_by, was_at: r.changed_at || r.entered_at, replaced_by: actor.userId }, conn);
    await repo.update(r.id, { ...values_, changed_by: actor.userId }, conn);
    await repo.putRanks(r.id, held, conn);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'navip_records', recordId: m.service_number, changes: [set('batch', values.batch, r.batch), set('beneficiary', values.beneficiary, r.beneficiary), set('account', values.accountNumber || null, r.account_number), set('ranks', datesText, beforeText)] });
    return { id: r.id, memberId };
  });
}

module.exports = { navipType, basisOf, working, heldOf, list, whole, get, save };
