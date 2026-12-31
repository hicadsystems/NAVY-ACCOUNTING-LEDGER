/*
 * The sums on loans, claims, NAVIP, investments and the year-end statements. Pure, like 05-books.js: the screens
 * and check-data.js use the same functions. In the app this is the server's work.
 *
 * Every formula marked "waits" is the old system's rule shown as the working value until the accountants answer
 * (docs/reports/WP2B.md lists them with the old code's file and line).
 */

// ---- small arithmetic, in whole kobo -------------------------------------------------------------------
// '6.50' per cent as the factor '0.0650', which money.multiply takes
function percentAsFactor(rate) {
  const [whole, part = ''] = String(rate).split('.');
  const digits = whole.padStart(3, '0');
  return `${digits.slice(0, -2)}.${digits.slice(-2)}${part}`;
}
// total / n, a half kobo to the even kobo (the old schedule's rounding)
function divideEven(total, n) {
  const d = BigInt(n);
  let q = total / d;
  const twice = (total % d) * 2n;
  if (twice > d || (twice === d && q % 2n === 1n)) q += 1n;
  return q;
}
// simple interest on a 365-day year: only ever shown beside what was typed (waits C15)
function simpleInterest(amount, rate, days) {
  const [whole, part = ''] = String(rate).split('.');
  const scaled = BigInt(`${whole}${part.padEnd(4, '0')}`);
  const top = amount * scaled * BigInt(days);
  const bottom = 1000000n * 365n;
  let q = top / bottom;
  const twice = (top % bottom) * 2n;
  if (twice > bottom || (twice === bottom && q % 2n === 1n)) q += 1n;
  return q;
}
const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(4) - +a.slice(4));
const periodOf = (date) => date.slice(0, 4) + date.slice(5, 7);
const least = (...xs) => xs.reduce((a, b) => (b < a ? b : a));
const posting = (acct, debit, credit, memo = '') => ({ acct, dr: debit, cr: credit, memo });

// ---- loan settings -------------------------------------------------------------------------------------
const loanType = (code) => LOAN_TYPES.find((t) => t.code === code);
const latestFrom = (list, date) => list.filter((r) => r.status === 'approved' && r.from <= date).sort((a, b) => b.from.localeCompare(a.from))[0] || null;
// the rate in force on the loan's effective date (waits LN3)
const rateOn = (book, type, date) => latestFrom(book.loanRates.filter((r) => r.type === type), date);
const limitFor = (book, type, rank) => (book.loanLimits.find((l) => l.type === type) || { amounts: {} }).amounts[rank] || 0n;

/** What a loan of this size would be: interest once on the whole amount (waits LN2), months equal (waits LN4). */
function loanTerms(book, typeCode, amount, effective, months) {
  const t = loanType(typeCode);
  const set = rateOn(book, typeCode, effective);
  const rate = set ? set.rate : '0';
  const interest = money.multiply(amount, percentAsFactor(rate), 'half-even');
  const total = money.add(amount, interest);
  const n = months || t.months;
  return { rate, rateFrom: set ? set.from : '', interest, total, monthly: divideEven(total, n), months: n, leftOver: total - divideEven(total, n) * BigInt(n) };
}

const applicationNo = (book, l) => `${book.member(l.member).svc.replace('/', '')}${l.type}${periodOf(l.applied)}`;
const loanAcct = (book, l) => book.memberAcct(loanType(l.type).control, l.member);

/** The plan of repayments: the old schedule's columns, on the amount lent (the old one used the rank limit). */
function loanSchedule(l) {
  const principal = divideEven(l.amount, l.months);
  const interest = divideEven(l.interest, l.months);
  let opening = l.total;
  return Array.from({ length: l.months }, (_, i) => {
    const row = { n: i + 1, month: l.from ? period.parse(l.from).code : '', opening, principal, interest, deduction: l.monthly, outstanding: opening - l.monthly };
    if (l.from) { let p = l.from; for (let j = 0; j < i; j += 1) p = period.next(p); row.month = p; }
    opening = row.outstanding;
    return row;
  });
}

// whether payroll should take this loan's instalment in month p
function loanDue(l, p) {
  if (!l.from || p < l.from || monthsBetween(l.from, p) >= l.months) return false;
  return l.status === 'paid' || (l.status === 'repaid' && p <= l.lastDue);
}

/*
 * What each loan has been repaid, out of the postings on the member's loan account. With more than one loan of a
 * kind, each takes its own instalment first and the rest goes to the oldest (waits LN9).
 */
function accountLoans(book, acct) {
  const live = book.loans.filter((l) => loanAcct(book, l) === acct && ['paid', 'repaid'].includes(l.status))
    .sort((a, b) => a.paidOn.localeCompare(b.paidOn) || a.id - b.id);
  const state = new Map(live.map((l) => [l.id, { loan: l, owed: l.opening !== null ? l.opening : l.total, balance: l.opening !== null ? l.opening : l.total, lines: [] }]));
  if (!live.length) return state;
  const fund = loanType(live[0].type).fund;
  postedLines(book, fund).filter((x) => x.acct === acct && x.doc.kind !== 'opening' && !x.doc.payingOut)
    .forEach((x) => {
      let left = x.cr - x.dr;
      const give = (s, amount) => {
        if (amount === 0n) return;
        s.balance -= amount;
        s.lines.push({ period: x.doc.period, date: x.doc.date, amount, doc: x.doc });
        left -= amount;
      };
      if (left < 0n) { give(state.get((live.find((l) => l.id === x.doc.loanId) || live[0]).id), left); return; }
      const list = [...state.values()];
      if (x.doc.kind === 'payroll') list.forEach((s) => { if (loanDue(s.loan, x.doc.period) || s.loan.lastDue >= x.doc.period) give(s, least(left, s.loan.monthly, s.balance)); });
      list.forEach((s) => { if (left > 0n && s.balance > 0n) give(s, least(left, s.balance)); });
      if (left > 0n) give(list[list.length - 1], left); // taken above what is owed: the account is in credit
    });
  return state;
}

/** One loan as it stands: the balance, what was received, and each month against what was due. */
function loanState(book, l) {
  if (!['paid', 'repaid'].includes(l.status)) return { balance: 0n, repaid: 0n, received: [], months: [], monthsPaid: 0, behind: 0 };
  const s = accountLoans(book, loanAcct(book, l)).get(l.id);
  if (l.status === 'repaid' && l.paidOn < '2026-07-01') return { balance: 0n, repaid: l.total, received: [], months: [], monthsPaid: l.months, behind: 0 };
  const m = book.member(l.member);
  const before = l.opening !== null ? (l.total - l.opening) : 0n;
  const open = book.fund(l.fund).openPeriod;
  const months = [];
  let owed = l.opening !== null ? l.opening : l.total;
  for (let p = l.from < FIRST_PERIOD ? FIRST_PERIOD : l.from; p <= open; p = period.next(p)) {
    if (owed <= 0n && !s.lines.some((x) => x.period === p)) break;
    const batch = book.batches.find((b) => b.period === p && b.cls === m.cls);
    const got = s.lines.filter((x) => x.period === p);
    const received = sum(got, (x) => x.amount);
    const taken = (batch && batch.status === 'posted') || got.length > 0;
    const due = monthsBetween(l.from, p) < l.months ? least(l.monthly, owed) : owed;
    const state = !taken ? 'not-yet' : received === 0n ? 'missed' : received < due ? 'short' : received > due ? 'over' : 'matched';
    months.push({ period: p, due, received, state, batch: batch || null, lines: got });
    owed -= received;
  }
  const repaid = l.total - s.balance;
  return {
    balance: s.balance, repaid, before, received: s.lines, months,
    // the old system counts months paid; here it is how many whole instalments the money covers
    monthsPaid: l.monthly > 0n ? least(BigInt(l.months), repaid / l.monthly) : 0n,
    behind: months.filter((x) => x.state === 'short' || x.state === 'missed').length,
  };
}
const loanBalance = (book, l) => loanState(book, l).balance;

/** The tests an application is put to, one by one. `ok` false is a failure; 'note' is shown and stops nothing. */
function loanTests(book, app) {
  const t = loanType(app.type);
  const m = book.member(app.member);
  const limit = limitFor(book, app.type, m.rank);
  const owing = book.loans.filter((l) => l.member === m.id && l.id !== app.id && l.status === 'paid')
    .map((l) => ({ l, balance: loanBalance(book, l) })).filter((x) => x.balance > 0n);
  const same = app.batch ? book.loans.filter((l) => l.member === m.id && l.id !== app.id && l.batch === app.batch && l.type === app.type && l.status !== 'rejected') : [];
  return [
    { key: 'months', title: 'Months are the loan type\'s months', ok: app.months === t.months, detail: `Asked ${app.months}; ${t.name} runs ${t.months} months.` },
    { key: 'limit', title: 'Amount is within the limit for the rank', ok: app.amount <= limit, detail: `Asked ${money.format(app.amount)}; the limit for ${rankName(m.rank)} is ${money.format(limit)}.` },
    { key: 'owing', title: 'Loans still owed', ok: owing.length ? 'note' : true, detail: owing.length ? `${owing.map((x) => `${loanType(x.l.type).name} ${money.format(x.balance)}`).join(', ')}. The old test never worked, so this stops nothing until answered.` : 'Owes on no loan.' },
    { key: 'batch', title: 'Not already in the same batch', ok: same.length === 0, detail: app.batch ? (same.length ? `Already in batch ${app.batch}.` : `Not yet in batch ${app.batch}.`) : 'No batch given.' },
  ];
}
const testsFailed = (tests) => tests.filter((t) => t.ok === false);

// ---- receivables, summary and position -----------------------------------------------------------------
function receivables(book, { type = '', batch = '', outstanding = false } = {}) {
  return book.loans.filter((l) => ['paid', 'repaid'].includes(l.status) && (!type || l.type === type) && (!batch || l.batch === batch))
    .map((l) => { const s = loanState(book, l); return { loan: l, member: book.member(l.member), principal: l.amount, interest: l.interest, total: l.total, months: l.months, monthly: l.monthly, paid: s.monthsPaid, repaid: s.repaid, left: BigInt(l.months) - BigInt(s.monthsPaid), balance: s.balance }; })
    .filter((r) => !outstanding || r.balance > 0n);
}

function loanSummary(book, year, type = '') {
  const groups = {};
  book.loans.filter((l) => ['paid', 'repaid'].includes(l.status) && (!type || l.type === type) && l.effective <= `${year}-12-31`)
    .forEach((l) => { (groups[l.batch] = groups[l.batch] || []).push(l); });
  return Object.entries(groups).map(([batch, list]) => {
    const first = list[0];
    const elapsed = Math.max(0, Math.min(first.months, monthsBetween(periodOf(first.effective), periodOf(TODAY))));
    const states = list.map((l) => ({ l, s: loanState(book, l) }));
    const total = sum(list, (l) => l.total);
    const paid = sum(states, (x) => x.s.repaid);
    const expected = sum(list, (l) => least(l.total, l.monthly * BigInt(elapsed)));
    return {
      batch, effective: first.effective, months: first.months, elapsed, people: list.length, total, expected,
      year: sum(states, (x) => sum(x.s.received.filter((r) => r.period.slice(0, 4) === year), (r) => r.amount)), paid, difference: expected - paid,
    };
  }).sort((a, b) => a.effective.localeCompare(b.effective));
}

// one line for each loan account that is not nil (the old printout dropped the opening balance and the sign)
function loanPosition(book, control) {
  const t = LOAN_TYPES.find((x) => x.control === control);
  const all = balances(book, t.fund);
  return Object.entries(all).filter(([a, v]) => a.startsWith(`${control}~`) && v !== 0n)
    .map(([acct, balance]) => ({ acct, code: book.acctCode(acct), name: book.acctName(acct), balance }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

// ---- paying: the posting a payment writes when it is approved ---------------------------------------------
// one balanced posting for each fund: what each member now owes, what leaves the bank, and the interest (waits LN16)
function loanPayLines(book, loans) {
  return [...new Set(loans.map((l) => l.fund))].map((fund) => {
    const mine = loans.filter((l) => l.fund === fund);
    const f = book.fund(fund);
    const interest = sum(mine, (l) => l.interest);
    const lines = mine.map((l) => posting(loanAcct(book, l), l.total, 0n, `${loanType(l.type).name} paid out`));
    lines.push(posting(f.bank, 0n, sum(mine, (l) => l.amount), 'Paid out'));
    if (interest > 0n) lines.push(posting(loanType(mine[0].type).income, 0n, interest, 'Interest charged once'));
    return { fund, lines };
  });
}

// ---- claims --------------------------------------------------------------------------------------------
const claimType = (code) => CLAIM_TYPES.find((t) => t.code === code);
const claimAmountFor = (book, type, rank, date) => { const set = latestFrom(book.claimAmounts.filter((s) => s.type === type), periodOf(date)) || null; return { set, amount: set ? set.amounts[rank] || 0n : 0n }; };

// this member's own loans still owed, one by one (never anyone else's)
function loanDeductions(book, member, rule) {
  return book.loans.filter((l) => l.member === member && l.status === 'paid').map((l) => {
    const s = loanState(book, l);
    if (s.balance <= 0n) return null;
    // the old claim-by-rank rule: the whole interest again, plus the months not paid (waits C5)
    const months = BigInt(l.months);
    const notPaid = months - BigInt(s.monthsPaid);
    const top = l.amount * notPaid;
    const old = l.interest + (top / months) + ((top % months) * 2n >= months ? 1n : 0n);
    return { loan: l, balance: s.balance, old, used: rule === 'old' ? old : s.balance, monthsPaid: s.monthsPaid };
  }).filter(Boolean);
}

/** How much a claim comes to, every figure kept so that it can be shown. */
function claimCalc(book, { type, member, date }) {
  const t = claimType(type);
  const m = book.member(member);
  if (t.basis === 'balance') {
    const contributions = book.funds.filter((f) => f.contribution).map((f) => ({ fund: f.id, name: f.name, acct: book.memberAcct(f.contribution, m.id), amount: -(balances(book, f.id)[book.memberAcct(f.contribution, m.id)] || 0n) })).filter((c) => c.amount !== 0n);
    const gross = sum(contributions, (c) => c.amount);
    const deductions = loanDeductions(book, m.id, 'ledger');
    const deducted = sum(deductions, (d) => d.used);
    // the old discharge screen shows 10% and leaves it out of the total (waits C3)
    return { contributions, gross, tenPercent: money.multiply(gross, '0.10', 'half-up'), bonus: 0n, deductions, deducted, due: gross - deducted };
  }
  const { set, amount } = claimAmountFor(book, type, m.rank, date);
  const bonus = t.bonus ? money.multiply(amount, t.bonus, 'half-up') : 0n;
  const deductions = t.deducts ? loanDeductions(book, m.id, 'old') : [];
  const deducted = sum(deductions, (d) => d.used);
  return { set, amount, bonus, gross: amount + bonus, deductions, deducted, due: amount + bonus - deducted };
}

/** Who the money goes to: the member, or for a death the member's approved beneficiaries by their shares. */
function claimPayees(book, claim) {
  const m = book.member(claim.member);
  if (claim.reason !== 'Death of the member') return { total: 100, list: [{ name: `${m.surname} ${m.first}`, relationship: 'Member', bank: m.bank, account: m.account, share: 100, amount: claim.calc.due }] };
  const list = m.beneficiaries.map((b) => ({ name: b.name, relationship: b.relationship, bank: b.bank || '', account: b.account || '', share: b.share, amount: money.multiply(claim.calc.due, percentAsFactor(String(b.share)), 'down') }));
  const total = list.reduce((s, b) => s + b.share, 0);
  if (total === 100 && list.length) list[0].amount += claim.calc.due - sum(list, (b) => b.amount);
  return { total, list };
}

/*
 * What paying a claim writes. Each fund's posting balances by itself: where a loan of another fund is deducted,
 * the claim's fund sends that money to the loan's fund (waits C5).
 */
function claimPostings(book, claim) {
  const t = claimType(claim.type);
  const byFund = {};
  const add = (fund, line) => { (byFund[fund] = byFund[fund] || []).push(line); };
  const sources = [];
  if (t.basis === 'balance') {
    claim.calc.contributions.forEach((c) => { add(c.fund, posting(c.acct, c.amount, 0n, 'Contributions returned')); sources.push({ fund: c.fund, left: c.amount }); });
  } else {
    add(t.fund, posting('5030-0001', claim.calc.gross, 0n, book.member(claim.member).svc));
    sources.push({ fund: t.fund, left: claim.calc.gross });
  }
  claim.calc.deductions.forEach((d) => {
    const l = d.loan;
    let toSend = d.used;
    const credit = least(d.used, d.balance);
    const name = loanType(l.type).name;
    sources.forEach((s) => {
      const part = least(s.left, toSend);
      if (part <= 0n) return;
      s.left -= part;
      toSend -= part;
      if (s.fund !== l.fund) {
        add(s.fund, posting(book.fund(s.fund).bank, 0n, part, `To ${book.fund(l.fund).name} for a loan deducted`));
        add(l.fund, posting(book.fund(l.fund).bank, part, 0n, `From ${book.fund(s.fund).name}, deducted from a claim`));
      }
    });
    add(l.fund, posting(loanAcct(book, l), 0n, credit - toSend, `${name} deducted from a claim`));
    if (d.used > credit) add(l.fund, posting(loanType(l.type).income, 0n, d.used - credit, 'Interest the old rule charges again'));
  });
  claimPayees(book, claim).list.forEach((p) => {
    let toPay = p.amount;
    sources.forEach((s) => {
      const part = least(s.left, toPay);
      if (part <= 0n) return;
      s.left -= part;
      toPay -= part;
      add(s.fund, posting(book.fund(s.fund).bank, 0n, part, `Paid to ${p.name}`));
    });
  });
  return Object.entries(byFund).map(([fund, lines]) => ({ fund, lines: lines.filter((x) => x.dr !== 0n || x.cr !== 0n) }));
}

// the tests a new claim is put to
function claimTests(book, claim) {
  const t = claimType(claim.type);
  const m = book.member(claim.member);
  const others = book.claims.filter((c) => c.member === m.id && c.id !== claim.id && !['rejected', 'reversed'].includes(c.status));
  const same = others.filter((c) => c.type === claim.type);
  const clash = t.basis === 'balance' ? others : same;
  const calc = claim.calc || claimCalc(book, claim);
  const payees = claimPayees(book, { ...claim, calc });
  return [
    { key: 'once', title: t.basis === 'balance' ? 'No claim of any kind already (waits C8)' : 'No claim of this type already (waits C8)', ok: clash.length === 0, detail: clash.length ? `${clash.map((c) => `${c.no} ${claimType(c.type).name}`).join(', ')}.` : 'None.' },
    { key: 'due', title: 'Something is left to pay (waits C7)', ok: calc.due > 0n, detail: calc.due > 0n ? money.format(calc.due) : `The loans are ${money.format(calc.deducted)}, more than the claim.` },
    ...(claim.reason === 'Death of the member' ? [{ key: 'heirs', title: 'Approved beneficiaries take the whole of it', ok: payees.total === 100 && payees.list.length > 0, detail: payees.list.length ? `${payees.list.length} approved, ${payees.total}% in all.` : 'No approved beneficiaries: enter and approve them first.' }] : []),
  ];
}

// ---- what waits for a second person becomes a posting --------------------------------------------------
function paymentItems(book, pay) {
  return pay.items.map((id) => (pay.kind === 'loan' ? book.loans : book.claims).find((x) => x.id === id));
}
const paymentAmount = (book, pay) => sum(paymentItems(book, pay), (x) => (pay.kind === 'loan' ? x.amount : x.calc.due));

// what the bank of each fund must hold for this payment (waits LN7)
function paymentCover(book, pay) {
  const items = paymentItems(book, pay);
  const postings = pay.kind === 'loan' ? loanPayLines(book, items) : items.flatMap((c) => claimPostings(book, c));
  const need = {};
  postings.forEach((p) => {
    const bank = book.fund(p.fund).bank;
    const out = sum(p.lines.filter((l) => l.acct === bank), (l) => l.cr - l.dr);
    need[p.fund] = (need[p.fund] || 0n) + out;
  });
  return Object.entries(need).filter(([, v]) => v > 0n).map(([fund, out]) => ({ fund, need: out, have: balances(book, fund)[book.fund(fund).bank] || 0n }));
}

/** Approval of a payment posts it at once. */
function postPayment(book, pay, approver, on) {
  const items = paymentItems(book, pay);
  const ref = pay.cheque ? `Cheque ${pay.cheque}` : pay.label;
  const sets = pay.kind === 'loan' ? loanPayLines(book, items) : items.flatMap((c) => claimPostings(book, c).map((p) => ({ ...p, claim: c })));
  pay.docs = sets.map((p) => {
    const narration = pay.kind === 'loan' ? `Loans paid out, ${pay.label}` : `${claimType(p.claim.type).name} ${p.claim.no} paid`;
    return book.addDoc(p.fund, 'payment', on, ref, narration, p.lines, { enteredBy: pay.enteredBy, enteredOn: pay.enteredOn, sentOn: pay.enteredOn, approvedBy: approver, approvedOn: on, module: pay.kind === 'loan' ? 'loans' : 'claims', payingOut: pay.kind === 'loan', payment: pay.id, sourceKey: `${p.fund} · PAYMENT ${pay.id}${p.claim ? ` · ${p.claim.no}` : ''}` }).id;
  });
  Object.assign(pay, { status: 'posted', approvedBy: approver, approvedOn: on });
  items.forEach((x) => {
    x.status = 'paid';
    x.paidOn = on;
    // the first deduction is the month after the payment
    if (pay.kind === 'loan') x.from = x.from || period.next(periodOf(on));
  });
  if (pay.kind === 'claim') markRepaid(book);
}

// a loan whose balance has come to nothing is repaid
function markRepaid(book) {
  book.loans.filter((l) => l.status === 'paid').forEach((l) => {
    const s = loanState(book, l);
    if (s.balance <= 0n) Object.assign(l, { status: 'repaid', lastDue: s.received.length ? s.received[s.received.length - 1].period : l.from });
  });
}

// the linked, opposite posting of each document of a payment: once only
function reversePayment(book, pay, by, approver, on, reason) {
  pay.docs.forEach((id) => {
    const d = book.docs.find((x) => x.id === id);
    if (d.reversedBy) return;
    const r = book.addDoc(d.fund, 'journal', on, `Reversal of ${d.no}`, `Reversal of ${d.narration}`, d.lines.map((l) => posting(l.acct, l.cr, l.dr, l.memo)), { enteredBy: by, enteredOn: on, sentOn: on, approvedBy: approver, approvedOn: on, reversalOf: d.id, reason, module: d.module, payingOut: d.payingOut, payment: pay.id });
    d.status = 'reversed';
    d.reversedBy = r.id;
  });
  Object.assign(pay, { status: 'reversed', reversedBy: approver, reversedOn: on, reason });
  paymentItems(book, pay).forEach((x) => { x.status = 'reversed'; });
  book.loans.filter((l) => l.status === 'repaid' && loanState(book, l).balance > 0n).forEach((l) => { l.status = 'paid'; });
}

// a repayment taken outside payroll, or the reversal of one
function postReceipt(book, r, approver, on) {
  const l = book.loans.find((x) => x.id === r.loan);
  const f = book.fund(l.fund);
  const reversal = r.kind === 'reversal';
  const from = r.payroll ? f.trustee : f.bank;
  const lines = reversal
    ? [posting(loanAcct(book, l), r.amount, 0n, 'Repayment reversed'), posting(from, 0n, r.amount, '')]
    : [posting(from, r.amount, 0n, ''), posting(loanAcct(book, l), 0n, r.amount, 'Loan repayment')];
  const d = book.addDoc(l.fund, reversal ? 'journal' : 'receipt', on, r.ref, reversal ? `Reversal of a repayment, ${applicationNo(book, l)}` : `Loan repayment, ${applicationNo(book, l)}`, lines, { enteredBy: r.enteredBy, enteredOn: r.enteredOn, sentOn: r.enteredOn, approvedBy: approver, approvedOn: on, module: 'loans', loanId: l.id, reason: r.reason || '' });
  Object.assign(r, { status: 'posted', approvedBy: approver, approvedOn: on, doc: d.id });
  if (reversal && l.status === 'repaid') l.status = 'paid';
  markRepaid(book);
}

// ---- investments ---------------------------------------------------------------------------------------
const investAcct = (inv) => (inv.kind === 'shares' ? '1210-0002' : '1210-0001');
const running = (book, fund) => book.investments.filter((i) => i.status === 'running' && (!fund || i.fund === fund));
const daysTo = (date) => Math.round((Date.parse(date) - Date.parse(TODAY)) / 86400000);
// deposits that are due within 30 days, or past due
const dueSoon = (book, fund) => running(book, fund).filter((i) => i.due && daysTo(i.due) <= 30).sort((a, b) => a.due.localeCompare(b.due));

function placeInvestment(book, inv, approver, on) {
  const f = book.fund(inv.fund);
  const d = book.addDoc(inv.fund, 'journal', on, inv.voucher, inv.kind === 'shares' ? `Shares bought: ${(STOCKS.find((s) => s.code === inv.company) || {}).name}` : `Money market placement, ${inv.days} days, ${inv.bank}`,
    [posting(investAcct(inv), inv.amount, 0n, inv.voucher), posting(f.bank, 0n, inv.amount, '')], { enteredBy: inv.enteredBy, enteredOn: inv.enteredOn, sentOn: inv.enteredOn, approvedBy: approver, approvedOn: on, module: 'investments' });
  Object.assign(inv, { status: 'running', approvedBy: approver, approvedOn: on, doc: d.id });
}

/*
 * What happens to a deposit: interest received, taken back, rolled over, or a dividend on shares. The old system
 * records none of these and posts nothing (waits C14 and C16).
 */
function investLines(book, e) {
  const inv = book.investments.find((i) => i.id === e.investment);
  const f = book.fund(inv.fund);
  const income = e.kind === 'dividend' ? '4010-0002' : '4010-0001';
  if (e.kind === 'interest' || e.kind === 'dividend') return [posting(f.bank, e.interest, 0n, ''), posting(income, 0n, e.interest, inv.voucher)];
  if (e.kind === 'withdraw') return [posting(f.bank, inv.amount + e.interest, 0n, ''), posting(investAcct(inv), 0n, inv.amount, inv.voucher), ...(e.interest ? [posting(income, 0n, e.interest, inv.voucher)] : [])];
  // rolled over: the interest is either added to the new deposit or paid into the bank
  if (!e.interest) return [];
  return [posting(e.addInterest ? investAcct(inv) : f.bank, e.interest, 0n, inv.voucher), posting(income, 0n, e.interest, inv.voucher)];
}

function postInvestEvent(book, e, approver, on) {
  const inv = book.investments.find((i) => i.id === e.investment);
  const lines = investLines(book, e);
  const title = { interest: 'Interest received', dividend: 'Dividend received', withdraw: 'Deposit taken back', rollover: 'Deposit rolled over' }[e.kind];
  if (lines.length) e.doc = book.addDoc(inv.fund, 'journal', on, e.ref, `${title}, ${inv.voucher}`, lines, { enteredBy: e.enteredBy, enteredOn: e.enteredOn, sentOn: e.enteredOn, approvedBy: approver, approvedOn: on, module: 'investments' }).id;
  Object.assign(e, { status: 'posted', approvedBy: approver, approvedOn: on });
  if (e.kind === 'withdraw') Object.assign(inv, { status: 'withdrawn', closedOn: on, interest: e.interest, matured: inv.amount + e.interest });
  if (e.kind === 'rollover') {
    Object.assign(inv, { status: 'rolled', closedOn: on, interest: e.interest, matured: inv.amount + e.interest });
    const amount = e.addInterest ? inv.amount + e.interest : inv.amount;
    book.investments.push({ ...inv, id: book.investments.length + 1, date: on, days: e.days, rate: e.rate, due: addDays(on, e.days), amount, interest: null, matured: null, status: 'running', closedOn: '', voucher: e.ref, remark: `Rolled over from ${inv.voucher}`, rolledFrom: inv.id, enteredBy: e.enteredBy, enteredOn: e.enteredOn, approvedBy: approver, approvedOn: on, opening: false });
  }
}

// ---- NAVIP ---------------------------------------------------------------------------------------------
const NAVIP_ORDER = ['OS', 'SM', 'AB', 'LS', 'PO', 'WO', 'MWO', 'NWO', 'MID', 'SLT', 'LT', 'LCDR', 'CDR', 'CAPT', 'CDRE', 'RADM', 'VADM', 'ADM'];
const navipSet = (book, date) => latestFrom(book.rates.filter((r) => r.fund === 'NVP'), periodOf(date));
/*
 * The schedule of one record. How the old database works out a rank's premium value is not in its code: the value
 * here is a stand-in, months held times that rank's monthly amount now, until it is answered (waits C12).
 * The 12% on the total is the old report's.
 */
function navipSchedule(book, rec) {
  const m = book.member(rec.member);
  const set = navipSet(book, TODAY);
  const until = m.left || TODAY;
  const held = NAVIP_ORDER.filter((r) => rec.dates[r]).map((rank) => ({ rank, from: rec.dates[rank] })).sort((a, b) => a.from.localeCompare(b.from));
  const rows = held.map((h, i) => {
    const to = i + 1 < held.length ? held[i + 1].from : until;
    const months = Math.max(0, monthsBetween(periodOf(h.from), periodOf(to)));
    const amount = (set && set.amounts[h.rank]) || 0n;
    return { rank: h.rank, from: h.from, to, months, amount, value: amount * BigInt(months) };
  });
  const total = sum(rows, (r) => r.value);
  const added = money.multiply(total, '0.12', 'half-up');
  return { rows, total, added, grand: total + added, set };
}

// ---- the balance sheet, and the surplus or deficit -------------------------------------------------------
// member accounts are added up under their main account
const byHead = (all) => Object.entries(all).reduce((out, [a, v]) => { const k = /[~#]/.test(a) ? a.slice(0, 4) : a; out[k] = (out[k] || 0n) + v; return out; }, {});
const fundsFor = (book, fund) => (fund === 'ALL' ? book.funds.map((f) => f.id) : [fund]);
/** Balances at the end of a month: this year from the journal, the year before from the old books' figures. */
function headsAt(book, fund, p, { withoutClosing = false } = {}) {
  return fundsFor(book, fund).reduce((out, f) => {
    const mine = p >= FIRST_PERIOD ? byHead(balances(withoutClosing ? { ...book, docs: book.docs.filter((d) => d.kind !== 'closing') } : book, f, p)) : (book.prior[f] || {})[p] || {};
    Object.entries(mine).forEach(([k, v]) => { out[k] = (out[k] || 0n) + v; });
    return out;
  }, {});
}
const yearBefore = (p) => `${+p.slice(0, 4) - 1}${p.slice(4)}`;

const SHEET = [['Assets', ['B10', 'B20', 'B30', 'B40'], 1n], ['Liabilities', ['L10', 'L20'], -1n], ['Accumulated Fund and Surplus', ['C10'], -1n]];

function balanceSheet(book, fund, p) {
  const columns = [headsAt(book, fund, p), headsAt(book, fund, yearBefore(p))];
  const keys = [...new Set(columns.flatMap((c) => Object.keys(c)))].sort();
  const lineOf = (k) => (book.mains.find((m) => m.code === k.slice(0, 4)) || {}).line;
  const groups = SHEET.map(([title, codes, sign]) => {
    const lines = codes.map((code) => {
      const accounts = keys.filter((k) => lineOf(k) === code).map((k) => ({ acct: k, name: k.length === 4 ? book.mains.find((m) => m.code === k).name : book.acctName(k), amounts: columns.map((c) => (c[k] || 0n) * sign) }));
      return { code, name: book.bsLines.find((l) => l.code === code).name, accounts, amounts: [0, 1].map((i) => sum(accounts, (a) => a.amounts[i])) };
    }).filter((l) => l.accounts.some((a) => a.amounts.some((v) => v !== 0n)));
    return { title, lines };
  });
  // income less expenses since the books were last closed
  const results = keys.filter((k) => k[0] === '4' || k[0] === '5');
  const surplusAt = columns.map((c) => -sum(results, (k) => c[k] || 0n));
  groups[2].lines.push({ code: 'SUR', name: 'Surplus / (Deficit) for the Year', accounts: results.map((k) => ({ acct: k, name: k.length === 4 ? book.mains.find((m) => m.code === k).name : book.acctName(k), amounts: columns.map((c) => -(c[k] || 0n)) })), amounts: surplusAt });
  groups.forEach((g) => { g.amounts = [0, 1].map((i) => sum(g.lines, (l) => l.amounts[i])); });
  return { groups, assets: groups[0].amounts, funded: [0, 1].map((i) => groups[1].amounts[i] + groups[2].amounts[i]), surplus: surplusAt, periods: [p, yearBefore(p)] };
}

/** Income and expenses of a month ('month') or of the year to that month ('year'), with the same a year before. */
function surplusStatement(book, fund, p, mode) {
  const column = (at) => {
    // a closed year still shows what it earned and spent: what closed it is left out
    const now = headsAt(book, fund, at, { withoutClosing: true });
    const start = mode === 'month' ? period.previous(at) : `${+at.slice(0, 4) - 1}12`;
    if (start < FIRST_PERIOD) return now;
    const before = headsAt(book, fund, start, { withoutClosing: true });
    return [...new Set([...Object.keys(now), ...Object.keys(before)])].reduce((o, k) => ({ ...o, [k]: (now[k] || 0n) - (before[k] || 0n) }), {});
  };
  const columns = [column(p), column(yearBefore(p))];
  const keys = [...new Set(columns.flatMap((c) => Object.keys(c)))].sort();
  const side = (first, sign) => book.mains.filter((m) => m.code[0] === first).map((m) => {
    const accounts = keys.filter((k) => k.slice(0, 4) === m.code).map((k) => ({ acct: k, name: k.length === 4 ? m.name : book.acctName(k), amounts: columns.map((c) => (c[k] || 0n) * sign) }));
    return { code: m.code, name: m.name, accounts, amounts: [0, 1].map((i) => sum(accounts, (a) => a.amounts[i])) };
  }).filter((l) => l.amounts.some((v) => v !== 0n));
  const income = side('4', -1n);
  const expenses = side('5', 1n);
  const total = (list) => [0, 1].map((i) => sum(list, (l) => l.amounts[i]));
  return { income, expenses, incomeTotal: total(income), expenseTotal: total(expenses), surplus: [0, 1].map((i) => total(income)[i] - total(expenses)[i]), periods: [p, yearBefore(p)] };
}

/*
 * The year before, as the old books would give it: made-up month-end balances for 2025, worked back from the
 * balances brought in, the accumulated fund taking the difference so that each month balances.
 */
function priorYear(book) {
  const thousand = 100000n;
  const round = (v) => (v / thousand) * thousand;
  const monthly = { NVP: { '4010-0001': -K('91500.00'), '5010-0001': K('2500.00'), '5020-0001': K('8400.00') }, DPF: { '4010-0001': -K('19800.00'), '5030-0001': K('12500.00') }, WLF: { '4020-0001': -K('6200.00'), '5010-0001': K('1200.00') } };
  return Object.fromEntries(Object.entries(monthly).map(([fund, results]) => {
    const opening = byHead(book.docs.find((d) => d.fund === fund && d.kind === 'opening').lines.reduce((o, l) => ({ ...o, [l.acct]: (o[l.acct] || 0n) + l.dr - l.cr }), {}));
    const months = {};
    for (let n = 1; n <= 12; n += 1) {
      const set = {};
      Object.entries(opening).filter(([k]) => k !== '3010-0001').forEach(([k, v]) => { set[k] = k.startsWith('1210') ? v : round((v * BigInt(76 + n)) / 100n); });
      Object.entries(results).forEach(([k, v]) => { set[k] = v * BigInt(n); });
      set['3010-0001'] = -sum(Object.values(set));
      months[`2025${String(n).padStart(2, '0')}`] = set;
    }
    return [fund, months];
  }));
}
