/*
 * Proves that the demo's made-up figures agree with each other, everywhere they are shown:
 *   node docs/design/check-data.js
 */
const fs = require('fs');
const path = require('path');
const { loadData, money } = require('./load-data');
const { samples } = require('./printouts/samples');

const D = loadData();
const book = D.buildBook();
const problems = [];
let done = 0;
const check = (ok, message) => { done += 1; if (!ok) problems.push(message); };
const sum = (list, of) => list.reduce((t, x) => t + of(x), 0n);
const show = (v) => money.format(v);
const counted = book.docs.filter((d) => d.status === 'posted' || d.status === 'reversed');

// documents
const numbers = new Set();
book.docs.forEach((d) => {
  const debit = sum(d.lines, (l) => l.dr);
  const credit = sum(d.lines, (l) => l.cr);
  if (d.status !== 'draft') check(debit === credit && debit > 0n, `${d.fund} ${d.no}: debit ${show(debit)}, credit ${show(credit)}`);
  d.lines.forEach((l) => {
    check(l.dr >= 0n && l.cr >= 0n && (l.dr === 0n) !== (l.cr === 0n), `${d.fund} ${d.no}: a line needs one side, above zero`);
    const known = book.isMemberAcct(l.acct) ? book.mains.some((m) => m.code === book.mainOf(l.acct)) && !!book.member(l.acct.split('~')[1])
      : l.acct.includes('#') ? book.mainOf(l.acct) === '2310' && !!D.studentById(book, l.acct.split('#')[1])
        : book.accounts.some((a) => a.code === l.acct);
    check(known, `${d.fund} ${d.no}: unknown account ${l.acct}`);
  });
  check(!numbers.has(`${d.fund}/${d.no}`), `${d.fund} ${d.no}: number used twice`);
  numbers.add(`${d.fund}/${d.no}`);
  if (d.status === 'posted' || d.status === 'reversed') check(d.approvedBy && d.approvedBy !== d.enteredBy, `${d.fund} ${d.no}: posted without a second person`);
});

// reversals are the exact opposite, in the same fund
book.docs.filter((d) => d.reversalOf).forEach((r) => {
  const d = book.docs.find((x) => x.id === r.reversalOf);
  const key = (lines, flip) => lines.map((l) => `${l.acct}:${flip ? l.cr : l.dr}:${flip ? l.dr : l.cr}`).sort().join(',');
  check(d.fund === r.fund && key(d.lines, false) === key(r.lines, true), `${r.fund} ${r.no} is not the opposite of ${d.no}`);
});

// each fund's trial balance is the sum of its postings, and it balances
book.funds.forEach((f) => {
  const own = {};
  counted.filter((d) => d.fund === f.id).forEach((d) => d.lines.forEach((l) => { own[l.acct] = (own[l.acct] || 0n) + l.dr - l.cr; }));
  const all = D.trialBalance(book, f.id, '202612', 'all');
  const main = D.trialBalance(book, f.id, '202612', 'main');
  check(all.debit === all.credit, `${f.id}: trial balance does not balance`);
  check(main.debit === all.debit && main.credit === all.credit, `${f.id}: main account totals differ from all accounts`);
  check(all.rows.length === Object.values(own).filter((v) => v !== 0n).length, `${f.id}: trial balance misses accounts`);
  all.rows.forEach((r) => check(r.debit - r.credit === own[r.acct], `${f.id} ${r.code}: trial balance differs from the postings`));
  const one = D.trialBalance(book, f.id, '202612', 'one', '1010');
  check(sum(one.rows, (r) => r.debit - r.credit) === D.totalUnder(D.balances(book, f.id), '1010'), `${f.id}: one main account differs`);
  Object.keys(own).forEach((acct) => {
    const h = D.history(book, f.id, acct, '202607', '202612');
    check(h.closing === own[acct] && h.opening + h.debit - h.credit === h.closing, `${f.id} ${book.acctCode(acct)}: history differs from balance`);
    const later = D.history(book, f.id, acct, '202610', '202612');
    check(later.closing === own[acct] && later.opening + later.debit - later.credit === own[acct], `${f.id} ${book.acctCode(acct)}: history from October differs`);
  });
});

// a member's statement agrees with their ledger, and a loan is never over-repaid
book.members.forEach((m) => D.memberAccounts(book, m).forEach((a) => {
  const s = D.statement(book, a.fund, m, '202607', '202612');
  const ledger = sum(counted.filter((d) => d.fund === a.fund).flatMap((d) => d.lines).filter((l) => l.acct === a.acct), (l) => l.dr - l.cr);
  check(s.closing === ledger && a.balance === ledger, `${m.svc} ${a.fund}: statement differs from the ledger`);
  if (a.type === 'loan') check(a.balance >= 0n, `${m.svc}: loan repaid more than lent`);
}));

// payroll: what is posted is what the matched lines say, once for each fund, class and month, and the same deduction of a member never twice
const keys = new Set();
book.batches.filter((b) => b.status === 'posted').forEach((b) => {
  const posting = D.postingFor(book, b);
  const matched = D.classifyBatch(book, b).lines.filter((l) => l.state === 'matched');
  check(sum(posting, (p) => p.total) === sum(matched, (l) => l.amount), `batch ${b.id}: posting differs from matched lines`);
  check(b.docs.length === posting.length, `batch ${b.id}: one document for each fund`);
  b.docs.forEach((id) => {
    const d = book.docs.find((x) => x.id === id);
    const p = posting.find((x) => x.fund === d.fund);
    check(!!p && sum(d.lines, (l) => l.dr) === p.total, `batch ${b.id}: document ${d.no} differs`);
    check(!keys.has(d.sourceKey), `batch ${b.id}: ${d.sourceKey} posted twice`);
    keys.add(d.sourceKey);
  });
  // with Yes the IPPIS line counts and with No the Navy's: never both, and never one from where payroll says it does not come
  const once = matched.map((l) => `${l.member.id} ${l.code}`);
  check(new Set(once).size === once.length, `batch ${b.id}: a deduction of a member is posted twice`);
  matched.forEach((l) => check(l.from === (D.throughIppis(book.payCodes.find((c) => c.code === l.code), b.cls) ? 'ippis' : 'navy'), `batch ${b.id}: ${l.code} of ${l.svc} comes from the wrong place`));
});

// contributions received and posted agree with the ledger, month by month
['NVP', 'DPF'].forEach((fund) => ['202607', '202608', '202609', '202610', '202611', '202612'].forEach((p) => {
  const month = D.contributionMonth(book, fund, p);
  const control = book.fund(fund).contribution;
  const ledger = sum(counted.filter((d) => d.fund === fund && d.period === p && d.kind === 'payroll').flatMap((d) => d.lines).filter((l) => book.isMemberAcct(l.acct) && book.mainOf(l.acct) === control), (l) => l.cr);
  check(month.posted === ledger, `${fund} ${p}: received and posted ${show(month.posted)}, ledger ${show(ledger)}`);
  check(sum(month.rows, (r) => r.expected) === month.expected, `${fund} ${p}: expected total differs`);
}));

// the dashboard
book.funds.forEach((f) => {
  const d = D.dashboardFigures(book, f.id);
  const tb = D.trialBalance(book, f.id, '202612', 'main');
  const side = (code) => { const r = tb.rows.find((x) => x.code === code); return r ? r.debit - r.credit : 0n; };
  check(d.cash === side('1010') + side('1020'), `${f.id}: dashboard cash differs from the trial balance`);
  if (f.contribution) check(d.contributions === -side(f.contribution), `${f.id}: dashboard contributions differ`);
  check(d.loans === side('1310') + side('1320'), `${f.id}: dashboard loans differ`);
});

// ---- loans, claims, investments and the statements -----------------------------------------------------
// what must hold whatever has been posted; `when` says at what point it was looked at
const PERIODS = ['202607', '202608', '202609', '202610', '202611', '202612'];
function moduleBooks(b, when) {
  const at = (message) => `${when}: ${message}`;
  const posted = b.docs.filter((d) => d.status === 'posted' || d.status === 'reversed');
  const owedOn = (fund, acct) => sum(posted.filter((d) => d.fund === fund).flatMap((d) => d.lines).filter((l) => l.acct === acct), (l) => l.dr - l.cr);
  b.funds.forEach((f) => {
    const t = D.trialBalance(b, f.id, '202612', 'all', '');
    check(t.debit === t.credit, at(`${f.id}: trial balance does not balance`));
  });
  b.docs.forEach((d) => check(d.status === 'draft' || sum(d.lines, (l) => l.dr) === sum(d.lines, (l) => l.cr), at(`${d.fund} ${d.no} does not balance`)));

  // every member's loan account holds what their loans still owe
  const accounts = new Map();
  b.loans.forEach((l) => {
    const acct = D.loanAcct(b, l);
    const balance = D.loanBalance(b, l);
    accounts.set(`${l.fund}/${acct}`, (accounts.get(`${l.fund}/${acct}`) || 0n) + balance);
    check(balance >= 0n, at(`loan ${l.id} is repaid more than lent`));
    if (['waiting', 'failed', 'approved', 'rejected'].includes(l.status)) check(balance === 0n, at(`loan ${l.id} is not paid yet but has a balance`));
  });
  accounts.forEach((balance, key) => {
    const [fund, acct] = key.split('/');
    check(owedOn(fund, acct) === balance, at(`${key}: the loans owe ${show(balance)}, the ledger ${show(owedOn(fund, acct))}`));
  });
  posted.flatMap((d) => d.lines.filter((l) => b.isMemberAcct(l.acct) && ['1310', '1320'].includes(b.mainOf(l.acct))).map((l) => `${d.fund}/${l.acct}`))
    .forEach((key) => check(accounts.has(key), at(`${key} has postings but no loan`)));

  // a claim takes only the member's own loans, and pays exactly what is due
  b.claims.forEach((c) => {
    const k = c.calc;
    check(k.deductions.every((x) => x.loan.member === c.member), at(`${c.no} deducts another member’s loan`));
    check(k.deducted === sum(k.deductions, (x) => x.used) && k.due >= 0n, at(`${c.no}: deductions do not add up`));
    if (k.fromFile === undefined && k.due > 0n) check(k.gross - k.deducted === k.due, at(`${c.no}: claim less loans is not the amount due`));
    const payees = D.claimPayees(b, c);
    if (payees.total === 100) check(sum(payees.list, (x) => x.amount) === k.due, at(`${c.no}: the payees do not add up to the amount due`));
    if (['approved', 'paying'].includes(c.status)) D.claimPostings(b, c).forEach((p) => check(sum(p.lines, (l) => l.dr) === sum(p.lines, (l) => l.cr), at(`${c.no}: its posting in ${p.fund} does not balance`)));
  });

  // the register of investments is the investment accounts
  b.funds.forEach((f) => {
    [['money', '1210-0001'], ['shares', '1210-0002']].forEach(([kind, acct]) => {
      const held = sum(b.investments.filter((i) => i.fund === f.id && i.kind === kind && i.status === 'running'), (i) => i.amount);
      check(held === owedOn(f.id, acct), at(`${f.id}: ${kind} held ${show(held)}, ledger ${show(owedOn(f.id, acct))}`));
    });
  });

  // the balance sheet balances, the surplus on it is the surplus statement's, and every figure is its accounts
  [...b.funds.map((f) => f.id), 'ALL'].forEach((fund) => PERIODS.forEach((p) => {
    const sheet = D.balanceSheet(b, fund, p);
    const year = D.surplusStatement(b, fund, p, 'year');
    [0, 1].forEach((i) => {
      check(sheet.assets[i] === sheet.funded[i], at(`${fund} ${p} column ${i}: assets ${show(sheet.assets[i])}, liabilities and fund ${show(sheet.funded[i])}`));
      check(sheet.surplus[i] === year.surplus[i], at(`${fund} ${p} column ${i}: surplus on the sheet ${show(sheet.surplus[i])}, on the statement ${show(year.surplus[i])}`));
      sheet.groups.flatMap((g) => g.lines).forEach((l) => check(sum(l.accounts, (a) => a.amounts[i]) === l.amounts[i], at(`${fund} ${p} ${l.name}: the accounts do not make the figure`)));
    });
  }));
  b.funds.forEach((f) => {
    const months = sum(PERIODS, (p) => D.surplusStatement(b, f.id, p, 'month').surplus[0]);
    check(months === D.surplusStatement(b, f.id, '202612', 'year').surplus[0], at(`${f.id}: the months do not add up to the year`));
  });
}
moduleBooks(book, 'as the demo opens');

// ---- the School ------------------------------------------------------------------------------------------
// what must hold whatever has been posted there
function schoolBooks(b, when) {
  const at = (message) => `${when}: ${message}`;
  const tb = D.trialBalance(b, D.SCHOOL_FUND, '202612', 'all');
  check(tb.debit === tb.credit, at('SCH: trial balance does not balance'));
  const all = D.balances(b, D.SCHOOL_FUND);
  const bal = (acct) => all[acct] || 0n;
  const data = b.school;

  // charges due less received is what is owed: school by school against the ledger, and in all
  data.schools.forEach((school) => {
    const f = D.chargeFigures(b, { school: school.id });
    check(f.due - f.received === f.owed, at(`${school.name}: due less received is not what is owed`));
    check(bal(school.account) === f.owed, at(`${school.name}: the charges owe ${show(f.owed)}, the ledger ${show(bal(school.account))}`));
  });
  const total = D.chargeFigures(b);
  check(total.due - total.received === total.owed, at('School: due less received is not what is owed in all'));
  check(sum(data.schools, (x) => bal(x.account)) === total.owed, at('School: the premiums due accounts differ from the charges'));
  data.charges.forEach((c) => check(c.paid >= 0n && c.paid <= c.amount, at(`charge ${c.id}: paid more than charged`)));
  const once = new Set(data.charges.map((c) => `${c.student}|${c.session}|${c.term}`));
  check(once.size === data.charges.length, at('a student is charged twice for one term'));

  // money received and not applied is kept apart
  check(-bal(D.SCH_ACCT.held) === D.heldTotal(b), at(`money held ${show(D.heldTotal(b))}, the ledger ${show(-bal(D.SCH_ACCT.held))}`));
  data.batches.filter((x) => x.status === 'posted').forEach((x) => {
    const f = D.batchFigures(b, x);
    check(!f.open.length, at(`${x.no}: posted with a difference not settled`));
    const doc = x.docs.length ? b.docs.find((d) => d.id === x.docs[0]) : null;
    check((doc ? sum(doc.lines.filter((l) => l.acct === D.SCH_ACCT.bank), (l) => l.dr) : 0n) === f.applied + f.held, at(`${x.no}: the bank does not have what was applied and held`));
  });

  // each claim's sum less the fees paid from it is what is left, and the ledger holds the same
  const left = {};
  data.claims.forEach((c) => {
    check(c.status !== 'approved' || (D.claimLeft(b, c) >= 0n && c.amount - D.claimPaidOut(b, c) === D.claimLeft(b, c)), at(`${c.no}: more is paid than was claimed`));
    check(D.claimFree(b, c) >= 0n, at(`${c.no}: what waits would take more than is left`));
    left[c.student] = (left[c.student] || 0n) + D.claimLeft(b, c);
  });
  data.students.forEach((s) => check(-bal(D.claimAcct(s.id)) === (left[s.id] || 0n), at(`${s.reg}: claims leave ${show(left[s.id] || 0n)}, the ledger ${show(-bal(D.claimAcct(s.id)))}`)));
  const inUse = data.claims.filter((c) => !['rejected', 'reversed'].includes(c.status)).map((c) => c.student);
  check(new Set(inUse).size === inUse.length, at('a student has two claims'));
  data.students.filter((s) => s.status === 'onclaim').forEach((s) => check(data.claims.some((c) => c.student === s.id && c.status === 'approved'), at(`${s.reg} is on claim without a claim`)));
}
schoolBooks(book, 'as the demo opens');

// settle and approve everything that waits, start the next term, then reverse: the same must still hold
{
  const b = D.buildBook();
  const by = 'approver';
  const on = '2026-12-28';
  b.school.batches.filter((x) => ['draft', 'waiting'].includes(x.status)).forEach((x) => {
    D.batchFigures(b, x).open.forEach((l) => { x.actions[l.key] = { kind: l.state === 'over' || l.state === 'unknown' ? 'hold' : 'defaulter', reason: 'check', by: 'school', on }; });
    D.approveBatch(b, x, by, on);
  });
  b.school.claims.filter((c) => c.status === 'waiting').forEach((c) => D.approveClaim(b, c, by, on));
  b.school.deductions.filter((d) => d.status === 'waiting').forEach((d) => D.approveDeduction(b, d, by, on));
  schoolBooks(b, 'School, after approving all that waits');
  D.chargesWhere(b, { session: '2026/2027', term: 'First Term' }).filter((c) => D.owedOn(c) > 0n && !c.defaulter).forEach((c) => { c.defaulter = { on, batch: 0, reason: 'check', by: 'school' }; });
  const plan = D.movePlan(b, '2027-01-11');
  check(plan.checks.every((c) => c.ok), `School: the move to the next term is stopped: ${plan.checks.filter((c) => !c.ok).map((c) => c.title).join('; ')}`);
  const move = () => ({ kind: plan.to.kind, session: plan.to.session, term: plan.to.term, starts: '2027-01-11', enteredBy: 'school', enteredOn: on });
  b.school.move = move();
  check(D.approveMove(b, by, on) === true && D.currentTerm(b).term === 'Second Term', 'School: the next term starts');
  // the same move sent again does nothing
  b.school.move = move();
  const charges = b.school.charges.length;
  check(D.approveMove(b, by, on) === false && b.school.charges.length === charges, 'School: a term can be started twice');
  b.school.move = null;
  const second = D.chargesWhere(b, { session: '2026/2027', term: 'Second Term' });
  check(second.length === b.school.students.filter((s) => s.status === 'active').length, 'School: every active student is charged for the new term');
  schoolBooks(b, 'School, after the new term');
  b.school.deductions.filter((d) => d.status === 'posted').forEach((d) => { d.reversal = { enteredBy: 'school', reason: 'check' }; D.reverseDeduction(b, d, by, on); });
  b.school.batches.filter((x) => x.status === 'posted').forEach((x) => { x.reversal = { enteredBy: 'school', reason: 'check' }; D.reverseUpload(b, x, by, on); });
  const granted = b.school.claims.find((c) => c.doc);
  granted.reversal = { enteredBy: 'school', reason: 'check' };
  D.reverseClaim(b, granted, by, on);
  schoolBooks(b, 'School, after reversing');
  moduleBooks(b, 'School, after reversing');
}

// a rank on a NAVIP record cannot start before the member joined
book.navip.forEach((r) => {
  const m = book.member(r.member);
  if (!m.joined) return;
  Object.entries(r.dates).filter(([, date]) => date).forEach(([rank, date]) => check(date >= m.joined, `NAVIP ${m.svc}: ${rank} starts ${date}, before the member joined on ${m.joined}`));
});

// the plan of repayment takes what it says it takes
book.loans.forEach((l) => {
  const rows = D.loanSchedule(l);
  check(rows.length === l.months && sum(rows, (r) => r.deduction) === l.monthly * BigInt(l.months), `loan ${l.id}: the schedule differs from the monthly figure`);
});

// approve everything that waits, then reverse what can be reversed: the same must still hold
{
  const b = D.buildBook();
  const by = 'approver';
  const on = '2026-12-28';
  const pay = (kind, items) => {
    const p = { id: b.payments.length + 1, kind, items, label: `check ${b.payments.length + 1}`, bank: '1010-0001', cheque: '', chequeDate: on, date: on, docs: [], status: 'waiting', enteredBy: 'accountant', enteredOn: on };
    b.payments.push(p);
    D.postPayment(b, p, by, on);
    return p;
  };
  b.payments.filter((p) => p.status === 'waiting').forEach((p) => D.postPayment(b, p, by, on));
  b.receipts.filter((r) => r.status === 'waiting').forEach((r) => D.postReceipt(b, r, by, on));
  b.investments.filter((i) => i.status === 'waiting').forEach((i) => D.placeInvestment(b, i, by, on));
  b.investEvents.filter((e) => e.status === 'waiting').forEach((e) => D.postInvestEvent(b, e, by, on));
  b.claims.filter((c) => ['waiting', 'approved'].includes(c.status)).forEach((c) => {
    c.calc = D.claimCalc(b, c);
    c.status = 'approved';
    if (c.calc.due > 0n) pay('claim', [c.id]);
  });
  const loans = b.loans.filter((l) => ['waiting', 'failed', 'approved'].includes(l.status));
  loans.forEach((l) => { l.status = 'approved'; });
  const made = loans.map((l) => pay('loan', [l.id]));
  check(made.length > 3, 'the second pass found loans to pay');
  moduleBooks(b, 'after approving all that waits');
  made.forEach((p) => D.reversePayment(b, p, 'accountant', by, on, 'check'));
  moduleBooks(b, 'after reversing the loan payments');
  loans.forEach((l) => check(D.loanBalance(b, l) === 0n, `loan ${l.id}: a reversed payment leaves a balance`));
}

// the sample data beside each printout says what the books say
samples(D, D.buildBook()).forEach(([name, data]) => {
  const file = path.join(__dirname, 'printouts', `${name}.sample.json`);
  const kept = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const same = Object.entries(JSON.parse(JSON.stringify(data))).every(([k, v]) => JSON.stringify(kept[k]) === JSON.stringify(v));
  check(same, `printouts/${name}.sample.json differs from the books: run node docs/design/printouts/make-samples.js`);
});

const counts = `${book.members.length} members, ${book.docs.length} documents, ${book.batches.length} payroll months`;
console.log(`check-data: ${done} checks on ${counts}`);
book.funds.forEach((f) => {
  const t = D.trialBalance(book, f.id, '202612');
  console.log(`  ${f.id}: trial balance ${show(t.debit)} debit, ${show(t.credit)} credit, ${t.rows.length} accounts`);
});
if (problems.length) {
  problems.slice(0, 40).forEach((p) => console.error(`  FAIL ${p}`));
  console.error(`check-data: ${problems.length} problem(s)`);
  process.exit(1);
}
console.log('check-data: every figure agrees');
