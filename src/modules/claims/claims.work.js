'use strict';

/*
 * A claim worked out, entered and approved. The server works out every figure again at each step, from the ledger, the loans and the
 * amounts in force: nothing the browser sends is a figure. What the page showed comes back as `seen`; when the working changed meanwhile
 * (a loan repaid, a balance moved, an amount approved) the step is refused and the page shows the new working.
 *
 *   entered (Claim Application) -> approved by a second person (Claim Approval) -> a payment of it approved, which posts it (paid)
 *   rejected with a reason while it waits; a paid claim is reversed whole, and may then be entered again
 *
 * What may not be entered: a second standing claim of a kind (C8: one NAVIP, one Discharge, one Dependant Fund claim for each
 * dependant; a Discharge only when the member has no claim of any kind, and no other claim while a Discharge stands), or one that
 * cannot be worked out. What may be entered but not approved, until it is put right: loans above the claim (C7), beneficiaries whose
 * approved shares are not 100% on a death (M7), a fund with no accounts for claims, no bank account to pay.
 */
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { parseIsoDate } = require('../../shared/dates');
const { AppError, conflict, forbidden, notFound, validationError } = require('../../shared/errors');
const { readFields, readReason, throwIf, toId } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const loans = require('../loans/loans.api');
const rules = require('./claims.rules');
const repo = require('./claims.repo');
const setupRepo = require('./claims.setup.repo');
const setup = require('./claims.setup');
const navip = require('./claims.navip');
const navipRepo = require('./claims.navip.repo');

const OWN = 'You entered this, so another person must approve it.';
const ABOUT_ME = 'This claim is about your own member record, so another person must approve it.';
const CHANGED = 'Someone else changed this after you opened it. Load the page again.';
const ACCOUNT = /^\d{10}$/;
const BATCH = /^[A-Za-z0-9 ./-]{1,30}$/;
const set = (field, to, from = null) => ({ field, from, to });
const text = (kobo) => money.toDecimal(kobo);
const sum = (rows, key = 'amount') => rows.reduce((t, r) => t + r[key], 0n);

/** The place of a standing claim: a member once for a type, or once for each dependant of a Dependant Fund type (C8). */
const oneKeyOf = (type, memberId, dependant) => (type.calculation === 'dependant' ? `${type.id}:${memberId}:${String(dependant || '').trim().toUpperCase().replace(/\s+/g, ' ')}` : `${type.id}:${memberId}`);

// ---- the working ----

/**
 * What a claim comes to now, every figure kept so that it can be shown, and what paying it would post.
 *   input  { type, member, reason, dependant, date, beneficiary, bankId, accountNumber, claimId, used }   type and member are rows
 *          used: Map(fund id -> kobo) of the member's contribution balance that claims paid before it in the same payment take
 *   conn   the transaction's connection, to read the loans and balances with their locks
 */
async function workOut(input, conn = null) {
  const { type, member: m } = input;
  const period = rules.periodOf(input.date);
  const funds = await repo.funds(conn);
  const fundOf = (id) => funds.find((f) => f.id === id);
  const memberCode = (code) => `${code}-${m.service_number}`;
  const out = { calculation: type.calculation, period, month: periods.label(period), problem: null, steps: [], notes: [], contributions: [], navip: null };
  let gross = 0n;
  let addition = 0n;
  let sources = [];

  // 1. what the claim is worth
  if (type.calculation === 'navip') {
    const r = await navipRepo.ofMember(m.id, null);
    if (!r) out.problem = `${m.full_name} has no Navip record. Enter the dates of the ranks on Navip first.`;
    else {
      const basis = await navip.basisOf(type, conn);
      const w = await navip.working(basis, navip.heldOf(await navipRepo.ranksOf([r.id], conn)), m.date_left, period, conn);
      out.navip = w;
      if (w.problem) out.problem = w.problem;
      else {
        gross = money.parse(w.total);
        addition = money.parse(w.addition);
        out.steps.push({ title: 'The NAVIP schedule', rows: w.rows.map((x) => [`${x.rank}: ${x.months} months at ${money.format(money.parse(x.each))}`, x.value, `${x.from.split('-').reverse().join('/')} to ${x.to.split('-').reverse().join('/')}${x.none ? ', no amount in force' : ''}`]), label: 'Sum of the schedule', total: w.sum });
        out.steps.push({ title: 'The addition', rows: [[`${rules.percent(w.rate)}% of the sum, in force in ${periods.label(period)}`, w.addition, 'Rounded once, half a kobo upwards']], label: 'Claim', total: w.total });
        if (w.none) out.notes.push('Some months of the schedule had no amount in force, or the rank had none: they count at nothing, as in the old system.');
      }
    }
  } else if (type.calculation === 'dependant') {
    const figures = await setup.inForce(type.id, period, conn);
    const amount = figures ? figures.amountOf(m.rank_id) : 0n;
    if (!String(input.dependant || '').trim()) out.problem = 'Name the dependant the claim is for.';
    else if (!figures) out.problem = `${type.name} has no amounts in force in ${periods.label(period)}. Set them on Claim Type.`;
    else if (!m.rank_id) out.problem = `${m.full_name} has no rank in payroll that is in the Rank table, so no amount can be read.`;
    else if (amount <= 0n) out.problem = `${type.name} has no amount for ${m.rank_name} in ${periods.label(period)}.`;
    else {
      gross = amount;
      out.steps.push({ title: 'The amount for the rank', rows: [[`${m.rank_name}, for one dependant`, text(amount), `${type.name}, in force from ${periods.label(figures.from)}`]], label: 'Claim', total: text(amount) });
    }
  } else {
    for (const f of funds.filter((x) => x.contribution_main_id)) {
      const accountId = await ledger.findMemberAccount({ fundId: f.id, memberId: m.id, type: 'contribution' }, conn);
      if (!accountId) continue;
      const balance = money.parse(await ledger.balance({ fundId: f.id, accountId }, conn));
      if (balance !== 0n) out.contributions.push({ fundId: f.id, fund: f.name, code: memberCode(f.contribution_code), balance: text(balance), available: text(balance < 0n ? -balance : 0n) });
    }
    sources = rules.dischargeSources(out.contributions.map((c) => ({ fundId: c.fundId, balance: money.parse(c.balance) })));
    gross = sum(sources, 'available');
    if (!gross) out.problem = `${m.full_name} has nothing on any contribution account, so there is nothing to pay.`;
    out.tenPercent = text(rules.tenPercent(gross));
    out.steps.push({ title: 'Contributions', rows: out.contributions.map((c) => [c.fund, c.available, money.parse(c.available) > 0n ? c.code : `${c.code}: owes the fund, not counted`]), label: 'Total contributions', total: text(gross) });
  }

  // 2. the member's own loans still owed, one by one, at the ledger's balance (C5)
  const owing = [];
  if (rules.DEDUCTS[type.calculation] && !out.problem) {
    for (const f of await loans.owes(m.id, conn)) {
      for (const l of f.loans) owing.push({ loanId: l.id, number: l.number, type: l.type, fundId: f.fundId, fund: f.fund, owed: money.parse(l.owed) });
    }
    out.steps.push({ title: 'Less the member’s own loans', rows: owing.map((l) => [`${l.type}, ${l.number}`, text(l.owed), l.fund]), label: 'Loans', total: text(sum(owing, 'owed')), none: 'Owes on no loan: nothing is taken off.' });
  }
  const deducted = sum(owing, 'owed');
  const due = gross - deducted;

  // 3. who is paid
  const death = input.reason === rules.DEATH;
  let payees = [];
  let shares = null;
  if (death) {
    const found = await repo.beneficiaries(m.id, conn);
    const s = rules.sharesOf(due > 0n ? due : 0n, found.map((b) => ({ name: b.name, share: b.share, relationship: b.relationship, bankId: b.bank_id, bank: b.bank_name, accountNumber: b.account_number })));
    shares = { total: text(s.total), ready: s.ready, count: found.length };
    payees = s.list.map((b, i) => ({ position: i + 1, name: b.name, relationship: b.relationship, share: b.share, bankId: b.bankId, bank: b.bank, accountNumber: b.accountNumber, amount: b.amount }));
  } else {
    const bank = input.bankId ? await repo.bank(input.bankId, conn) : null;
    payees = [{ position: 1, name: input.beneficiary || m.full_name, relationship: input.beneficiary && input.beneficiary !== m.full_name ? null : 'Member', share: '100.00', bankId: bank ? bank.id : null, bank: bank ? bank.name : null, accountNumber: input.accountNumber || null, amount: due > 0n ? due : 0n }];
  }

  // 4. what paying it posts, fund by fund
  if (type.calculation !== 'discharge' && gross > 0n) sources = [{ fundId: type.fund_id, available: gross }];
  const postings = [];
  let plan = null;
  if (!out.problem && due >= 0n && sources.length) {
    plan = rules.allocate(sources, owing.map((l) => ({ loanId: l.loanId, fundId: l.fundId, owed: l.owed })), payees.filter((p) => p.amount > 0n).map((p) => ({ position: p.position, amount: p.amount })));
    const accounts = await setupRepo.accountsInForce([...new Set([...sources.map((s) => s.fundId), ...owing.map((l) => l.fundId)])], conn);
    const byFund = new Map();
    const lines = (fundId) => { if (!byFund.has(fundId)) byFund.set(fundId, []); return byFund.get(fundId); };
    for (const s of sources) {
      const f = fundOf(s.fundId);
      const a = accounts.get(s.fundId);
      if (type.calculation === 'discharge') {
        lines(s.fundId).push({ kind: 'member', code: memberCode(f.contribution_code), name: m.full_name, debit: s.available, credit: 0n, memo: 'Contributions paid out' });
      } else {
        const accountId = await ledger.findMemberAccount({ fundId: f.id, memberId: m.id, type: 'contribution' }, conn);
        // what an earlier claim of the same payment takes of the balance is not there for this one
        const balance = (accountId ? money.parse(await ledger.balance({ fundId: f.id, accountId }, conn)) : 0n) + ((input.used && input.used.get(f.id)) || 0n);
        const charge = rules.chargeOf(gross, balance);
        out.charged = { fundId: f.id, member: charge.member };
        out.charge = { fund: f.name, balance: text(balance < 0n ? -balance : 0n), member: text(charge.member), cost: text(charge.cost), stays: text(balance < 0n && -balance > gross ? -balance - gross : 0n) };
        if (charge.member > 0n) lines(s.fundId).push({ kind: 'member', code: memberCode(f.contribution_code), name: m.full_name, debit: charge.member, credit: 0n, memo: 'From the member’s own contributions' });
        if (charge.cost > 0n) lines(s.fundId).push({ kind: 'cost', code: a ? a.cost_code : '', name: a ? a.cost_name : 'Claims Paid to Members (not chosen)', debit: charge.cost, credit: 0n, memo: 'Paid above the member’s own contributions' });
      }
    }
    for (const t of plan.taken) {
      const l = owing.find((x) => x.loanId === t.loanId);
      const a = accounts.get(t.fromFundId);
      if (t.loanFundId === t.fromFundId) lines(t.fromFundId).push({ kind: 'loan', code: memberCode(fundOf(t.loanFundId).loan_code), name: m.full_name, debit: 0n, credit: t.amount, memo: `Loan ${l.number}, from a claim` });
      else {
        lines(t.fromFundId).push({ kind: 'bank', code: a ? a.bank_code : '', name: a ? a.bank_name : 'Bank (not chosen)', debit: 0n, credit: t.amount, memo: `To ${l.fund} for a loan deducted` });
        // the loan's fund: posted by loans (loans.api.js settle), shown here so that the whole of it is seen before approval
        lines(t.loanFundId).push({ kind: 'loan-bank', code: '', name: `${l.fund}’s bank`, debit: t.amount, credit: 0n, memo: `From ${fundOf(t.fromFundId).name}, deducted from a claim`, byLoans: true });
        lines(t.loanFundId).push({ kind: 'loan', code: memberCode(fundOf(t.loanFundId).loan_code), name: m.full_name, debit: 0n, credit: t.amount, memo: `Loan ${l.number}, from a claim`, byLoans: true });
      }
    }
    for (const p of plan.paid) {
      const a = accounts.get(p.fromFundId);
      const who = payees.find((x) => x.position === p.position);
      lines(p.fromFundId).push({ kind: 'bank', code: a ? a.bank_code : '', name: a ? a.bank_name : 'Bank (not chosen)', debit: 0n, credit: p.amount, memo: `Paid to ${who.name}` });
    }
    for (const [fundId, ls] of byFund) {
      postings.push({
        fundId, fund: fundOf(fundId).name, fundCode: fundOf(fundId).code, accounts: !!accounts.get(fundId), byLoans: ls.every((x) => x.byLoans),
        lines: ls.map((x) => ({ ...x, debit: text(x.debit), credit: text(x.credit) })),
      });
    }
  }

  // 5. the tests
  const others = (await repo.standing(m.id, conn)).filter((c) => c.id !== input.claimId);
  const clash = type.calculation === 'discharge' ? others
    : others.filter((c) => c.calculation === 'discharge' || (c.type_id === type.id && (type.calculation !== 'dependant' || oneKeyOf(type, m.id, c.dependant) === oneKeyOf(type, m.id, input.dependant))));
  const paying = payees.filter((p) => p.amount > 0n);
  const missing = postings.filter((p) => !p.accounts && !p.byLoans);
  const tests = [
    { key: 'figures', title: 'The claim can be worked out', ok: !out.problem, detail: out.problem || `${money.format(gross)} in ${periods.label(period)}.` },
    {
      key: 'once', title: type.calculation === 'discharge' ? 'No claim of any kind already (C8)' : type.calculation === 'dependant' ? 'No claim for this dependant already (C8)' : 'No claim of this type already (C8)', ok: !clash.length,
      detail: clash.length ? `A claim already exists for this member: ${clash.map((c) => `${c.number} ${c.type_name}${c.dependant ? ` for ${c.dependant}` : ''}`).join(', ')}.` : 'None.',
    },
    { key: 'due', title: 'The loans are not above the claim (C7)', ok: out.problem ? false : due >= 0n, detail: out.problem ? 'Not worked out.' : due >= 0n ? `${money.format(due)} is left to pay.` : `The loans are ${money.format(deducted)}, more than the claim of ${money.format(gross)}. It is not approved until someone settles the loans.` },
    ...(death ? [{ key: 'heirs', title: 'The approved beneficiaries take the whole of it (M7)', ok: !!shares && shares.ready, detail: !shares || !shares.count ? 'No approved beneficiaries: enter them on the member’s Beneficiaries tab, and a second person approves them.' : `${shares.count} approved, ${shares.total}% in all.${shares.ready ? '' : ' It is not paid until they make 100%.'}` }] : []),
    ...(!death && paying.length ? [{ key: 'bank', title: 'Where the money goes', ok: paying.every((p) => p.bankId && p.accountNumber), detail: paying.every((p) => p.bankId && p.accountNumber) ? `${paying[0].bank}, ${paying[0].accountNumber}.` : 'Give the bank and the 10 digits of the account number.' }] : []),
    ...(death && paying.length ? [{ key: 'bank', title: 'Where the money goes', ok: paying.every((p) => p.bankId && p.accountNumber), detail: paying.every((p) => p.bankId && p.accountNumber) ? 'Every beneficiary has a bank and an account.' : `${paying.filter((p) => !p.bankId || !p.accountNumber).map((p) => p.name).join(', ')}: no bank or account. Put it right on the Beneficiaries tab.` }] : []),
    ...(postings.length ? [{ key: 'accounts', title: 'The accounts of each fund are chosen', ok: !missing.length, detail: missing.length ? `${missing.map((p) => p.fund).join(', ')}: no bank or Claims Paid to Members account is chosen for claims on Claim Type, so nothing can be paid from it.` : 'Chosen and approved on Claim Type.' }] : []),
  ];
  out.gross = gross; out.addition = addition; out.deducted = deducted; out.due = due;
  out.loans = owing.map((l) => ({ ...l, owed: text(l.owed) }));
  out.payees = payees.map((p) => ({ ...p, amount: text(p.amount) }));
  out.shares = shares;
  out.postings = postings;
  out.plan = plan;
  out.tests = tests;
  out.blocking = tests.find((t) => !t.ok) || null;
  out.seen = rules.fingerprint({ gross, addition, deducted, due, loans: owing.map((l) => [l.loanId, l.owed]), payees: payees.map((p) => [p.name, p.amount, p.bankId, p.accountNumber]), postings: postings.map((p) => [p.fundId, p.lines.map((l) => [l.code, l.debit, l.credit])]) });
  return out;
}

/** The working as the page shows it: amounts as text. */
function shown(w) {
  return {
    calculation: w.calculation, month: w.month, period: w.period, problem: w.problem, steps: w.steps, notes: w.notes, navip: w.navip, contributions: w.contributions, tenPercent: w.tenPercent || null, charge: w.charge || null,
    gross: text(w.gross), addition: text(w.addition), deducted: text(w.deducted), due: text(w.due), loans: w.loans, payees: w.payees, shares: w.shares, postings: w.postings, tests: w.tests, ready: !w.blocking, seen: w.seen,
  };
}

// ---- what the forms send ----

async function readClaim(body, { upload = false } = {}) {
  const { values, errors } = readFields(body, { reason: ['The reason', 40, false], dependant: ['The dependant', 150, false], remarks: ['The remarks', 255, false], beneficiary: ['The beneficiary', 150, false], accountNumber: ['The account number', 10, false], batch: ['The batch', 30, false] });
  const type = await setupRepo.type(toId(body && body.typeId));
  if (!type || type.status !== 'approved' || !type.is_active) errors.typeId = 'Choose an approved claim type.';
  const member = await repo.member(toId(body && body.memberId));
  if (!member) errors.memberId = 'Choose the member by service number or name.';
  if (!upload && !rules.REASONS.includes(values.reason)) errors.reason = 'Choose the reason from the list.';
  if (type && type.calculation === 'dependant' && !values.dependant) errors.dependant = 'Name the dependant the claim is for.';
  if (type && type.calculation !== 'dependant' && values.dependant) values.dependant = '';
  const date = parseIsoDate(body && body.date);
  if (!date.valid || !date.value) errors.date = 'Write the claim date as dd/mm/yyyy.';
  else if (date.value > clock.today()) errors.date = 'The claim date is after today.';
  if (values.accountNumber && !ACCOUNT.test(values.accountNumber)) errors.accountNumber = 'An account number has 10 digits.';
  const bankId = toId(body && body.bankId);
  if (bankId && !(await repo.bank(bankId))) errors.bankId = 'Choose the bank from the list.';
  if (values.batch && !BATCH.test(values.batch)) errors.batch = 'Use letters, digits, spaces and . / - only.';
  throwIf(errors);
  return { ...values, type, member, date: date.value, bankId };
}

const inputOf = (c, type, member) => ({ type, member, reason: c.reason, dependant: c.dependant, date: c.claim_date, beneficiary: c.beneficiary, bankId: c.bank_id, accountNumber: c.account_number, claimId: c.id });

/** The working of a claim not yet entered, keeping nothing. */
async function check(body) {
  const v = await readClaim(body);
  return shown(await workOut({ type: v.type, member: v.member, reason: v.reason, dependant: v.dependant, date: v.date, beneficiary: v.beneficiary, bankId: v.bankId, accountNumber: v.accountNumber }));
}

async function once(work) {
  try {
    return await work();
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY' && /uq_claims_one/.test(err.sqlMessage || err.message)) throw conflict('A claim already exists for this member.', 'CLAIM_EXISTS');
    throw err;
  }
}

/**
 * Keeps a claim, waiting for approval, inside the caller's transaction or its own: { id }. Refused when it cannot be worked out, or a
 * claim of its kind stands. `origin`: entered or upload.
 */
async function enter(tx, actor, v, { origin = 'entered', uploadId = null, fileAmount = null } = {}) {
  const conn = tx.connection;
  await repo.standing(v.member.id, conn); // the member's claims, locked, so that two entries of one kind wait for each other
  const w = await workOut({ type: v.type, member: v.member, reason: v.reason || null, dependant: v.dependant, date: v.date, beneficiary: v.beneficiary, bankId: v.bankId, accountNumber: v.accountNumber }, conn);
  const refused = w.tests.find((t) => ['figures', 'once'].includes(t.key) && !t.ok);
  if (refused) throw conflict(refused.detail, refused.key === 'once' ? 'CLAIM_EXISTS' : 'NOT_WORKED_OUT');
  const id = await repo.insert({
    type_id: v.type.id, fund_id: v.type.fund_id, member_id: v.member.id, reason: v.reason || null, dependant: v.dependant || null, claim_date: v.date, remarks: v.remarks || null, batch: v.batch || null,
    beneficiary: v.beneficiary || v.member.full_name, bank_id: v.bankId || null, account_number: v.accountNumber || null, gross: text(w.gross), addition: text(w.addition), deducted: text(w.deducted > w.gross ? w.gross : w.deducted), due: text(w.due > 0n ? w.due : 0n),
    file_amount: fileAmount, seen: w.seen, origin, upload_id: uploadId, one_key: oneKeyOf(v.type, v.member.id, v.dependant), entered_by: actor.userId,
  }, conn);
  await audit.record(tx, actor, { action: 'INSERT', table: 'claims', recordId: id, changes: [set('type', v.type.name), set('member', v.member.service_number), set('reason', v.reason || null), ...(v.dependant ? [set('dependant', v.dependant)] : []), set('claim date', v.date), set('due', text(w.due)), set('status', 'waiting')] });
  return { id, working: w };
}

/** Claim Application: body { typeId, memberId, reason, dependant, date, remarks, beneficiary, bankId, accountNumber }. */
async function apply(body, actor) {
  const v = await readClaim(body);
  return once(() => ledger.transaction(async (tx) => ({ id: (await enter(tx, actor, v)).id })));
}

// ---- the second person ----

async function take(tx, rawId, body, status) {
  const id = toId(rawId);
  const c = id ? await repo.lock(id, tx.connection) : null;
  if (!c) throw notFound('That claim is not in the register.');
  if (![].concat(status).includes(c.status)) throw conflict(`This claim is ${rules.STATUSES[c.status].label.toLowerCase()} now. Load the page again.`, 'STATUS_CHANGED');
  if (toId(body && body.version) !== c.version) throw conflict(CHANGED, 'STATUS_CHANGED');
  return c;
}
function refuseOwn(c, by, text_, actor, user) {
  if (by === actor.userId) throw new AppError(403, 'SAME_PERSON', text_);
  if (user && user.memberId && user.memberId === c.member_id) throw forbidden(ABOUT_ME, 'OWN_RECORD');
}

/** Claim Approval: body { version, seen }. The working is done again; it must be what the approver saw, and pass every test. */
async function approve(rawId, body, actor, user) {
  return ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const c = await take(tx, rawId, body, 'waiting');
    refuseOwn(c, c.entered_by, OWN, actor, user);
    const [type, member] = [await setupRepo.type(c.type_id, conn), await repo.member(c.member_id, conn)];
    const w = await workOut(inputOf(c, type, member), conn);
    if (w.seen !== String((body && body.seen) ?? '')) throw conflict('What this claim comes to changed after you opened it. Load the page again and look at it first.', 'WHAT_IS_POSTED_CHANGED');
    if (w.blocking) throw conflict(w.blocking.detail, 'NOT_READY');
    await repo.update(c.id, { status: 'approved', approved_by: actor.userId, approved_at: repo.NOW, gross: text(w.gross), addition: text(w.addition), deducted: text(w.deducted), due: text(w.due), seen: w.seen }, conn);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'claims', recordId: c.number, changes: [set('status', 'approved', 'waiting'), set('due', text(w.due), c.due)] });
    return { id: c.id };
  });
}

async function reject(rawId, body, actor, user) {
  const reason = readReason(body && body.reason);
  return ledger.transaction(async (tx) => {
    const c = await take(tx, rawId, body, ['waiting', 'approved']); // an approved claim not yet in a payment may still be turned down
    refuseOwn(c, c.entered_by, OWN, actor, user);
    await repo.update(c.id, { status: 'rejected', rejected_by: actor.userId, rejected_at: repo.NOW, reject_reason: reason }, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'claims', recordId: c.number, changes: [set('status', 'rejected', c.status), set('reason', reason)] });
    return { id: c.id };
  });
}

module.exports = { workOut, shown, check, apply, enter, approve, reject, readClaim, inputOf, oneKeyOf, once, take, refuseOwn, OWN, ABOUT_ME, CHANGED };
