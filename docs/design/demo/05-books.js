/*
 * The demo's ledger: balances, trial balance, account history, statements, contributions and month-end checks, all
 * worked out from the posted documents. Pure, like 00-data.js. In the app this is the server's work (the posting
 * engine and its queries); the browser never adds amounts.
 */

// a posted document counts for ever; its reversal is a posted document of its own
const counts = (d) => d.status === 'posted' || d.status === 'reversed';

/** Posted lines of one fund, oldest first, each with its document. */
function postedLines(book, fund, upTo = '999912') {
  const out = [];
  book.docs.filter((d) => d.fund === fund && counts(d) && d.period <= upTo)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .forEach((d) => d.lines.forEach((l) => out.push({ ...l, doc: d })));
  return out;
}

/** { account: debit less credit } as at the end of a month. */
function balances(book, fund, upTo) {
  const out = {};
  postedLines(book, fund, upTo).forEach((l) => { out[l.acct] = (out[l.acct] || 0n) + l.dr - l.cr; });
  return out;
}
const balanceOf = (book, fund, acct, upTo) => balances(book, fund, upTo)[acct] || 0n;
const totalUnder = (all, prefix) => sum(Object.entries(all).filter(([a]) => a.startsWith(prefix)), ([, v]) => v);

/**
 * Trial balance: 'all' every account; 'main' the debit and the credit column added up by main account, as the old
 * system does; 'one' the accounts of one main account.
 */
function trialBalance(book, fund, upTo, mode = 'all', main = '') {
  const all = balances(book, fund, upTo);
  let rows = Object.entries(all).filter(([a, v]) => v !== 0n && (mode !== 'one' || book.mainOf(a) === main))
    .map(([acct, v]) => ({ acct, code: book.acctCode(acct), name: book.acctName(acct), debit: v > 0n ? v : 0n, credit: v < 0n ? -v : 0n }));
  if (mode === 'main') {
    const by = {};
    rows.forEach((r) => {
      const code = book.mainOf(r.acct);
      by[code] = by[code] || { acct: code, code, name: (book.mains.find((m) => m.code === code) || {}).name || code, debit: 0n, credit: 0n };
      by[code].debit += r.debit;
      by[code].credit += r.credit;
    });
    rows = Object.values(by);
  }
  rows.sort((a, b) => a.code.localeCompare(b.code));
  return { rows, debit: sum(rows, (r) => r.debit), credit: sum(rows, (r) => r.credit) };
}

/** One account from a month to a month: what was brought forward, each line with the balance after it. */
function history(book, fund, acct, from, to) {
  const mine = postedLines(book, fund, to).filter((l) => l.acct === acct);
  const opening = sum(mine.filter((l) => l.doc.period < from), (l) => l.dr - l.cr);
  let running = opening;
  const rows = mine.filter((l) => l.doc.period >= from).map((l) => { running += l.dr - l.cr; return { ...l, balance: running }; });
  return { opening, rows, debit: sum(rows, (r) => r.dr), credit: sum(rows, (r) => r.cr), closing: running };
}

/** Income and expenses up to a month, and the surplus (income over expenses). */
function surplus(book, fund, upTo) {
  const all = balances(book, fund, upTo);
  const income = -totalUnder(all, '4');
  const expense = totalUnder(all, '5');
  return { income, expense, surplus: income - expense };
}

/** A balance as it is read: how much, and on which side. */
const sided = (v) => (v === 0n ? money.format(0n) : `${money.format(v < 0n ? -v : v)} ${v < 0n ? 'Cr' : 'Dr'}`);

/** The accounts a member has in any fund, with their balances. A contribution is owed to the member (credit). */
function memberAccounts(book, m) {
  const out = [];
  book.funds.forEach((f) => {
    const all = balances(book, f.id);
    [['contribution', f.contribution], ['loan', f.loan]].forEach(([type, control]) => {
      if (!control) return;
      const acct = book.memberAcct(control, m.id);
      if (all[acct] === undefined) return;
      out.push({ fund: f.id, type, acct, code: book.acctCode(acct), balance: all[acct] });
    });
  });
  return out;
}

/** A member's statement for one fund: their contribution or loan account, month to month. */
function statement(book, fund, m, from, to) {
  const f = book.fund(fund);
  const control = f.contribution || f.loan;
  const acct = book.memberAcct(control, m.id);
  return { acct, type: f.contribution ? 'contribution' : 'loan', ...history(book, fund, acct, from, to) };
}

// ---- contributions: what was expected against what came from payroll ------------------------------------
function contributionMonth(book, fund, p) {
  const code = (book.payCodes.find((c) => c.map && c.map !== 'ignore' && c.map.fund === fund && c.map.type === 'contribution') || {}).code;
  if (!code) return { rows: [], code: '', expected: 0n, received: 0n, previous: 0n };
  const takenFor = (m, month) => {
    const b = book.batches.find((x) => x.period === month && x.cls === m.cls && x.source === m.source);
    if (!b || b.status === 'ready' || b.status === 'unpublished') return { b, taken: false, amount: 0n };
    const lines = classifyBatch(book, b).lines.filter((l) => l.state === 'matched' && l.code === code && l.member.id === m.id);
    return { b, taken: true, amount: sum(lines, (l) => l.amount) };
  };
  const before = period.previous(p);
  const rows = [];
  book.members.forEach((m) => {
    const expected = book.expectedFor(m, p)[code] || 0n;
    const now = takenFor(m, p);
    const last = before >= FIRST_PERIOD ? takenFor(m, before) : { amount: 0n, taken: false };
    if (expected === 0n && now.amount === 0n) return;
    const difference = now.amount - expected;
    const status = !now.taken ? 'not-taken' : now.amount === 0n ? 'missing' : difference < 0n ? 'short' : difference > 0n ? 'over' : 'matched';
    rows.push({ member: m, expected, received: now.amount, difference: now.taken ? difference : 0n, previous: last.amount, change: now.taken && last.taken ? now.amount - last.amount : 0n, status, batch: now.b || null });
  });
  const taken = rows.filter((r) => r.status !== 'not-taken');
  return {
    code, rows,
    expected: sum(rows, (r) => r.expected),
    expectedTaken: sum(taken, (r) => r.expected),
    received: sum(rows, (r) => r.received),
    previous: sum(rows, (r) => r.previous),
    posted: sum(rows.filter((r) => r.batch && r.batch.status === 'posted'), (r) => r.received),
  };
}
const discrepancies = (book, fund, p) => contributionMonth(book, fund, p).rows.filter((r) => r.status === 'short' || r.status === 'over' || r.status === 'missing' || (r.status === 'matched' && r.change !== 0n));

// ---- month-end: what has to be looked at before the open month is closed ----------------------------------
function monthEndChecks(book, fund) {
  const f = book.fund(fund);
  const p = f.openPeriod;
  const docs = book.docs.filter((d) => d.fund === fund && d.period === p);
  const n = (status) => docs.filter((d) => d.status === status).length;
  const touches = (b) => classifyBatch(book, b).lines.some((l) => l.state === 'matched' && l.map.fund === fund);
  const months = book.batches.filter((b) => b.period === p);
  const waitingBatches = months.filter((b) => (b.status === 'waiting' || b.status === 'taken') && touches(b));
  const readyBatches = months.filter((b) => b.status === 'ready' && touches(b));
  const unmatched = months.filter((b) => b.status !== 'ready' && b.status !== 'unpublished').flatMap((b) => classifyBatch(book, b).lines.filter((l) => l.state === 'member' || l.state === 'code'));
  const tb = trialBalance(book, fund, p);
  const checks = [
    { key: 'waiting', title: 'Documents waiting for approval', count: n('waiting'), blocks: true, detail: 'Approve or reject them.', href: 'accounts/documents' },
    { key: 'draft', title: 'Drafts and rejected documents', count: n('draft') + n('rejected'), blocks: true, detail: 'Send them for approval or discard them.', href: 'accounts/documents' },
    { key: 'batches', title: 'Payroll months taken in but not posted', count: waitingBatches.length, blocks: true, detail: 'Finish and approve them in Payroll.', href: 'payroll/months' },
    { key: 'balance', title: 'Trial balance debits equal credits', count: tb.debit === tb.credit ? 0 : 1, blocks: true, detail: 'The difference must be found first.', href: 'accounts/trial-balance' },
    { key: 'rebuild', title: 'Balances agree with the journal', count: 0, blocks: true, detail: 'Every balance is worked out again from the postings.', href: '' },
    { key: 'ready', title: 'Published payroll months not yet taken in', count: readyBatches.length, blocks: false, detail: 'Once the month is closed they post into the next month.', href: 'payroll/months' },
    { key: 'unmatched', title: 'Payroll lines not matched', count: unmatched.length, blocks: false, detail: 'They are not posted and stay listed on their payroll month.', href: 'payroll/months' },
  ];
  return { period: p, checks, blocking: checks.filter((c) => c.blocks && c.count > 0) };
}

// ---- the dashboard's figures, for one fund ---------------------------------------------------------------
function dashboardFigures(book, fund) {
  const f = book.fund(fund);
  const all = balances(book, fund);
  const open = f.openPeriod;
  const months = book.batches.filter((b) => b.period === open);
  return {
    cash: totalUnder(all, '1010') + totalUnder(all, '1020'),
    contributions: f.contribution ? -totalUnder(all, f.contribution) : 0n,
    loans: totalUnder(all, '1310') + totalUnder(all, '1320'),
    surplus: surplus(book, fund, open).surplus,
    waiting: book.docs.filter((d) => d.fund === fund && d.status === 'waiting').length,
    unmatchedCodes: [...new Set(months.filter((b) => b.status !== 'ready' && b.status !== 'unpublished').flatMap((b) => classifyBatch(book, b).lines.filter((l) => l.state === 'code').map((l) => l.code)))],
    months: ['ready', 'taken', 'waiting', 'posted', 'unpublished'].reduce((o, s) => ({ ...o, [s]: months.filter((b) => b.status === s).length }), {}),
  };
}
