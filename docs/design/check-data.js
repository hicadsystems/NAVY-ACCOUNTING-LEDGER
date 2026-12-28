/*
 * Proves that the demo's made-up figures agree with each other, everywhere they are shown:
 *   node docs/design/check-data.js
 */
const fs = require('fs');
const path = require('path');
const { loadData, money } = require('./load-data');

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
    const known = book.isMemberAcct(l.acct) ? book.mains.some((m) => m.code === book.mainOf(l.acct)) && !!book.member(l.acct.split('~')[1]) : book.accounts.some((a) => a.code === l.acct);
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

// payroll: what is posted is what the matched lines say, once for each fund, class, source and month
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

// the sample data beside each printout says what the books say
const fresh = D.buildBook();
const doc = (ref) => fresh.docs.find((d) => d.ref === ref && d.fund === 'NVP');
const samples = [
  D.voucherData(fresh, doc('BA-NVP-12')), D.voucherData(fresh, doc('VCH-1020')), D.voucherData(fresh, doc('Reversal of VCH-1015')),
  D.trialData(fresh, 'NVP', '202612', 'all', ''), D.historyData(fresh, 'NVP', '1010-0001', '202607', '202612'), D.statementData(fresh, fresh.member(2), 'NVP', '202607', '202612'),
  D.payrollData(fresh, fresh.batches.find((x) => x.period === '202612' && x.cls === 3 && x.source === 'navy')), D.discrepancyData(fresh, 'NVP', '202612'),
];
samples.forEach(([name, data]) => {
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
