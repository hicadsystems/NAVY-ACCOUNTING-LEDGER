/*
 * Loans: applications (one, or a file of them), the tests one by one, approval, payment as a posting, the
 * repayment plan, what payroll brought against each loan, reversal, and the reports. A new application never
 * touches a balance.
 */
const loanById = (id) => BOOK.loans.find((l) => l.id === Number(id));
const loanPill = (l) => pill(LOAN_STATUS[l.status].label, LOAN_STATUS[l.status].tone);
const aboutLoan = (l) => l.member === myMember();
const rateText = (rate) => `${rate}%`;
const MONTH_STATE = { matched: ['Matched', 'success'], short: ['Short', 'warning'], over: ['Over', 'info'], missed: ['Missed', 'error'], 'not-yet': ['Not Taken Yet', 'neutral'] };
const monthStatePill = (s) => pill(...MONTH_STATE[s]);

// ---- the register ---------------------------------------------------------------------------------------
function viewLoans() {
  const funds = lendingFunds();
  const fund = fundChoice('lnFund', funds);
  const type = state.ui.lnType || '';
  const mine = rowsOr(BOOK.loans.filter((l) => (!fund || l.fund === fund) && (!type || l.type === type)));
  const groups = { open: ['waiting', 'failed', 'approved', 'paying'], paid: ['paid'], repaid: ['repaid'], closed: ['rejected', 'reversed'] };
  const tabs = [['open', 'Approve Loan'], ['paid', 'Loan Register Progressing'], ['repaid', 'Repaid'], ['closed', 'Rejected or Reversed'], ['all', 'Loan Enquiry']].map(([k, t]) => [k, t, k === 'all' ? 0 : mine.filter((l) => groups[k].includes(l.status)).length]);
  const tab = tabNow('lnTab', tabs);
  const rows = mine.filter((l) => (tab === 'all' || groups[tab].includes(l.status)))
    .map((l) => ({ id: String(l.id), l, m: BOOK.member(l.member), no: applicationNo(BOOK, l), balance: loanBalance(BOOK, l) }))
    .filter((r) => matches('loans', r.no, r.m.svc, memberFull(r.m), r.l.batch))
    .sort((a, c) => c.l.applied.localeCompare(a.l.applied) || c.l.id - a.l.id);
  const owed = sum(mine.filter((l) => l.status === 'paid'), (l) => loanBalance(BOOK, l));
  const actions = bIf('loans.register', 'add', 'Loan Application', 'primary', 'data-act="loan-new"', 'plus')
    + bIf('loans.register', 'add', 'Loan Application Upload', 'outline', 'data-act="loan-upload"', 'upload')
    + (mine.length ? b('Print List', 'blue', 'data-act="loan-list-print"', 'printer') : '');
  return pageHeader('Loan Register', 'Applications and every loan, from the first entry to the last repayment', actions)
    + (mine.length ? tiles([
      tile('Waiting for Approval', String(mine.filter((l) => ['waiting', 'failed'].includes(l.status)).length), { icon: 'users', sub: 'Applications' }),
      tile('Approved, Not Paid', String(mine.filter((l) => ['approved', 'paying'].includes(l.status)).length), { icon: 'hand-coins', tone: 'blue', sub: naira(sum(mine.filter((l) => ['approved', 'paying'].includes(l.status)), (l) => l.amount)), href: 'loans/payments' }),
      tile('Being Repaid', String(mine.filter((l) => l.status === 'paid').length), { icon: 'refresh-cw', tone: 'primary', sub: 'Loans' }),
      tile('Still Owed', naira(owed), { icon: 'database', tone: 'red', sub: 'As the ledger has it', href: 'loans/reports' }),
    ]) : '')
    + inTabs('lnTab', tabs)
    + filterRow(fundPicker('lnFund', funds, fund, 'All Loan Funds') + picker('lnType', [['', 'All Types'], ...LOAN_TYPES.map((t) => [t.code, t.name])], type, 'Loan Type'))
    + toolbar('loans', 'Search name, number or batch', rows.length, ['loan', 'loans'])
    + list('loans', {
      rows, act: 'loan-open', emptyIcon: 'hand-coins', emptyTitle: 'No Loans', emptyText: tab === 'open' ? 'No application is open.' : 'Nothing with this status here.',
      columns: [['Service Number', (r) => mono(r.m.svc)], ['Full Name', (r) => two(memberName(r.m), rankName(r.m.rank))], ['Loan Type', (r) => two(loanType(r.l.type).name, r.l.batch ? `Batch ${r.l.batch}` : r.no)], ['Tenure (Months)', (r) => String(r.l.months), NUM], ['Amount (₦)', (r) => amount(r.l.amount), NUM], ['Remarks', (r) => `<span class="block max-w-[8rem] truncate">${esc(r.l.remarks || 'N/A')}</span>`], ['Status and Date', (r) => `${loanPill(r.l)}<span class="mt-1 block text-xs text-muted-foreground">${dmy(statusDate(r.l))}</span>`], ['Monthly (₦)', (r) => amount(r.l.monthly), NUM], ['Balance (₦)', (r) => amount(r.balance), NUM]],
      card: (r) => ({ title: memberName(r.m), subtitle: `${loanType(r.l.type).name} · ${naira(r.l.amount)}${r.balance ? ` · owes ${naira(r.balance)}` : ''}`, aside: loanPill(r.l) }),
    });
}

const statusDate = (l) => (l.status === 'rejected' ? l.rejectedOn : ['paid', 'repaid', 'reversed'].includes(l.status) ? l.paidOn : l.approvedOn) || l.applied;

// ---- one loan -------------------------------------------------------------------------------------------
function loanActions(l) {
  const print = (what, label) => b(label, 'outline', `data-act="loan-print" data-id="${l.id}" data-what="${what}"`, 'printer');
  let acts = print('application', 'Loan Application') + (l.status === 'waiting' || l.status === 'failed' || l.status === 'rejected' ? '' : print('approval', 'Approval')) + print('schedule', 'Loan Schedule');
  if (l.status === 'waiting' || l.status === 'failed') acts += decide('loans.register', l, aboutLoan(l), `data-act="loan-approve" data-id="${l.id}"`, `data-act="loan-reject" data-id="${l.id}"`, 'Approve Loan');
  if (l.status === 'approved') acts += bIf('loans.payments', 'add', 'Batch Approval', 'primary', `data-act="loan-pay" data-id="${l.id}"`, 'hand-coins');
  if (l.status === 'paid') acts += bIf('loans.repayments', 'add', 'Record a Repayment', 'primary', `data-act="receipt-new" data-id="${l.id}"`, 'plus');
  return acts;
}
function viewLoan(id) {
  const l = loanById(id);
  if (!l) return pageHeader('Loan Enquiry') + `<div class="${CARD}">${empty('hand-coins', 'No Such Loan')}</div>`;
  const m = BOOK.member(l.member);
  const t = loanType(l.type);
  const s = loanState(BOOK, l);
  const terms = loanTerms(BOOK, l.type, l.amount, l.effective, l.months);
  const tests = loanTests(BOOK, l);
  const pay = BOOK.payments.filter((p) => p.kind === 'loan' && p.items.includes(l.id)).slice(-1)[0];
  const tabs = [['summary', 'Loan Application'], ['schedule', 'Loan Schedule'], ['received', 'Loan Repayment', s.received.length], ['history', 'History']];
  const tab = tabNow('loanTab', tabs);
  const notes = [
    l.status === 'failed' ? warnLine('A test was not passed. It may still be approved, as in the old system, until that is answered (LN6).') : '',
    l.status === 'rejected' ? warnLine(`Rejected: ${l.reason}`, 'error') : '',
    ['waiting', 'failed'].includes(l.status) ? decideNote('loans.register', l, aboutLoan(l)) : '',
    l.status === 'paying' && pay ? `<div class="rounded-card bg-warning-soft px-4 py-3 text-sm text-warning" role="note">A payment is waiting for approval: <button type="button" data-act="pay-open" data-id="${pay.id}" class="font-semibold underline underline-offset-2">${esc(pay.label)}</button>.</div>` : '',
    s.behind ? warnLine(`${plural(s.behind, 'month')} short or missed since July 2026.`) : '',
  ].filter(Boolean).join('');
  let body = '';
  if (tab === 'summary') {
    body = `<div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1">
      <div class="min-w-0 space-y-4">${panel('The Loan', facts([['Service Number', m.svc], ['Full Name', { html: memberLink(m) }], ['Loan Type', t.name], ['Tenure (Months)', String(l.months)], ['Batch No', l.batch], ['Remarks', l.remarks], ['Rank', rankName(m.rank)], ['Fund', fundName(l.fund)], ['Application Number', applicationNo(BOOK, l)], ['Entered By', signedAt(l.enteredBy, l.enteredOn)], ['Effective Date', dmy(l.effective)], ['Approved By', signedAt(l.approvedBy, l.approvedOn)], ['Paid Out', l.paidOn && ['paid', 'repaid', 'reversed'].includes(l.status) ? dmy(l.paidOn) : '']]))}
      ${panel('Tests', testLines(tests))}</div>
      <div class="min-w-0 space-y-4">${panel('The Money', facts([['Amount Lent', naira(l.amount)], ['Rate', l.rate === '0' ? '0%' : rateText(l.rate)], ['Interest', naira(l.interest)], ['To Be Repaid', naira(l.total)], ['Tenure (Months)', String(l.months)], ['Each Month', naira(l.monthly)], ['Repaid', ['paid', 'repaid'].includes(l.status) ? naira(s.repaid) : ''], ['Still Owed', ['paid', 'repaid'].includes(l.status) ? naira(s.balance) : '']]))}
      ${openRule('LN2, LN3', `Interest is charged once on the whole amount, at the rate in force on the effective date (${terms.rateFrom ? `from ${dmy(terms.rateFrom)}` : 'none set'}).`)}
      ${terms.leftOver ? openRule('LN4', `Each month is the total divided by ${l.months}, a half kobo to the even kobo. ${naira(terms.leftOver < 0n ? -terms.leftOver : terms.leftOver)} is ${terms.leftOver > 0n ? 'left over after' : 'taken too much by'} the last month: the old system leaves it.`) : openRule('LN4', `Each month is the total divided by ${l.months}; here it divides exactly.`)}</div></div>`;
  } else if (tab === 'schedule') {
    const rows = loanSchedule(l);
    body = panel('Loan Schedule', `${l.from ? '' : `<p class="mb-3 text-sm text-muted-foreground">The months are set when the loan is paid: the first deduction is the month after.</p>`}${lineTable({
      columns: [['Month', (r) => (r.month ? period.label(r.month) : `Month ${r.n}`)], ['Owed Before (₦)', (r) => amount(r.opening), 'num'], ['Principal (₦)', (r) => amount(r.principal), 'num'], ['Interest (₦)', (r) => amount(r.interest) || '0.00', 'num'], ['Deducted (₦)', (r) => amount(r.deduction), 'num'], ['Owed After (₦)', (r) => amount(r.outstanding) || '0.00', 'num']],
      rows, phone: (r) => ({ title: r.month ? period.label(r.month) : `Month ${r.n}`, amounts: [['Deducted', amount(r.deduction)], ['Owed After', amount(r.outstanding) || '0.00']] }),
    })}`, { actions: b('Excel', 'ghost', 'data-act="download" data-what="the schedule as a spreadsheet"', 'download') + b('Print', 'ghost', `data-act="loan-print" data-id="${l.id}" data-what="schedule"`, 'printer') });
  } else if (tab === 'received') {
    const reversalFor = (x) => BOOK.receipts.find((r) => r.kind === 'reversal' && r.loan === l.id && r.against === x.doc.id && r.status !== 'rejected');
    body = `<div class="space-y-4">${panel('Month by Month Since July 2026', lineTable({
      columns: [['Month', (r) => period.label(r.period)], ['Due (₦)', (r) => amount(r.due), 'num'], ['Received (₦)', (r) => (r.state === 'not-yet' ? '-' : amount(r.received) || '0.00'), 'num'], ['Status', (r) => monthStatePill(r.state)]],
      rows: s.months, none: 'Nothing is due yet.', phone: (r) => ({ title: period.label(r.period), subtitle: MONTH_STATE[r.state][0], amounts: [['Due', amount(r.due)], ['Received', r.state === 'not-yet' ? '-' : amount(r.received) || '0.00']] }),
    }))}
    ${panel('Money Received', s.received.length ? s.received.map((x) => {
      const rev = x.amount > 0n ? reversalFor(x) : null;
      const can_ = x.amount > 0n && !rev && can('loans.repayments', 'add');
      return `<div class="flex flex-wrap items-center gap-3 border-b border-border px-4 py-2.5 last:border-0"><span class="min-w-0 flex-1 basis-48"><b class="block text-sm font-semibold">${naira(x.amount < 0n ? -x.amount : x.amount)}${x.amount < 0n ? ' reversed' : ''}</b><span class="block text-xs text-muted-foreground">${dmy(x.date)} · ${esc(x.doc.no)} · ${esc(x.doc.kind === 'payroll' ? `Payroll, ${period.label(x.period)}` : x.doc.narration)}</span></span>${rev ? pill(rev.status === 'waiting' ? 'Reversal Waiting' : 'Reversed', 'warning') : ''}${can_ ? b('Loan Reversal', 'ghost', `data-act="repay-reverse" data-id="${l.id}" data-doc="${x.doc.id}"`, 'rotate-ccw') : ''}</div>`;
    }).join('') : empty('database', 'Nothing Received Yet', 'Payroll deductions and counter payments show here.'), { pad: false, actions: s.received.length ? b('Repayment Card', 'ghost', `data-act="card-print" data-id="${l.id}"`, 'printer') : '' })}
    ${waitingBanner(BOOK.receipts.filter((r) => r.loan === l.id && r.status === 'waiting'))}
    ${openRule('LN9', 'A short month is not added to the next one, and money received goes to this loan’s instalment first. Whether part of a payment goes to interest first is not known.')}</div>`;
  } else {
    const events = [
      [l.applied, 'Application entered', l.enteredBy, `${naira(l.amount)} over ${l.months} months. No balance changes.`],
      l.approvedOn ? [l.approvedOn, 'Application approved', l.approvedBy, ''] : null,
      l.rejectedOn ? [l.rejectedOn, 'Application rejected', l.rejectedBy, l.reason] : null,
      ...BOOK.payments.filter((p) => p.kind === 'loan' && p.items.includes(l.id)).flatMap((p) => [
        [p.enteredOn, `Payment prepared, ${p.label}`, p.enteredBy, p.cheque ? `Cheque ${p.cheque}` : ''],
        p.approvedOn ? [p.approvedOn, p.status === 'rejected' ? 'Payment rejected' : 'Payment approved and posted', p.approvedBy, ''] : null,
        p.reversedOn ? [p.reversedOn, 'Payment reversed', p.reversedBy, p.reason] : null,
      ]),
    ].filter(Boolean).sort((a, c) => a[0].localeCompare(c[0]));
    const docs = BOOK.docs.filter((d) => d.module === 'loans' && d.lines.some((x) => x.acct === loanAcct(BOOK, l)));
    body = `<div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1">${panel('What Happened', `<ol class="space-y-3">${events.map(([on, what, by, note_]) => `<li class="flex gap-3"><span class="mt-1.5 h-2 w-2 flex-none rounded-full bg-brand"></span><span class="min-w-0"><b class="block text-sm font-semibold">${esc(what)}</b><span class="block text-xs text-muted-foreground">${dmy(on)} · ${esc(userName(by))}${note_ ? ` · ${esc(note_)}` : ''}</span></span></li>`).join('')}</ol>`)}
      ${panel('Postings', docs.map((d) => rowLink(rowText(`${d.no} · ${d.narration}`, `${dmy(d.date)} · ${KINDS[d.kind]}`, naira(sum(d.lines, (x) => x.dr))), { act: 'doc-open', id: d.id })).join('') || empty('file-text', 'Nothing Posted', 'An application posts nothing until it is paid.'), { pad: false })}</div>`;
  }
  const reversible = l.status === 'paid' && !s.received.length && pay && pay.status === 'posted' && !pay.reversal;
  return backLink('loans', 'Loan Register')
    + pageHeader(`${t.name} · ${memberName(m)}`, `${m.svc} · ${rankName(m.rank)} · ${naira(l.amount)}`, loanActions(l) + (reversible ? bIf('loans.payments', 'add', 'Reverse Payment', 'outline', `data-act="pay-reverse" data-id="${pay.id}"`, 'rotate-ccw') : ''))
    + `<div class="mb-4 flex flex-wrap items-center gap-2">${loanPill(l)}${l.batch ? pill(`Batch ${l.batch}`, 'neutral') : ''}</div>`
    + (notes ? `<div class="mb-4 space-y-2">${notes}</div>` : '')
    + inTabs('loanTab', tabs) + body;
}

// ---- repayments outside payroll, and their reversal, waiting for a second person -------------------------
function waitingBanner(list_) {
  if (!list_.length) return '';
  return panel('Waiting for Approval', list_.map((r) => {
    const l = loanById(r.loan);
    const m = BOOK.member(l.member);
    return `<div class="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 last:border-0"><span class="min-w-0 flex-1 basis-48"><b class="block text-sm font-semibold">${r.kind === 'reversal' ? 'Reverse ' : ''}${naira(r.amount)} · ${esc(memberName(m))}</b><span class="block text-xs text-muted-foreground">${esc(r.ref)} · entered by ${esc(userName(r.enteredBy))} on ${dmy(r.enteredOn)}${r.reason || r.note ? ` · ${esc(r.reason || r.note)}` : ''}</span></span>
      <span class="flex flex-wrap gap-2">${ownEntry(r) ? '<span class="text-xs text-warning">Another person must approve it.</span>' : ''}${decide('loans.repayments', r, aboutLoan(l), `data-act="receipt-approve" data-id="${r.id}"`, `data-act="receipt-reject" data-id="${r.id}"`)}</span></div>`;
  }).join(''), { pad: false });
}

// ---- payments ------------------------------------------------------------------------------------------
const payPill = (p) => pill(...{ waiting: ['Waiting for Approval', 'warning'], posted: ['Posted', 'success'], rejected: ['Rejected', 'error'], reversed: ['Reversed', 'neutral'] }[p.status]);
const payItems = (p) => paymentItems(BOOK, p);
const paySets = (p) => (p.kind === 'loan' ? loanPayLines(BOOK, payItems(p)) : payItems(p).flatMap((c) => claimPostings(BOOK, c)));
const payFunds = (p) => [...new Set((p.docs.length ? p.docs.map((id) => docById(id)) : paySets(p)).map((x) => x.fund))];
const aboutPay = (p) => payItems(p).some((x) => x.member === myMember());
function paymentsList(kind, key, screen) {
  const mine = rowsOr(BOOK.payments.filter((p) => p.kind === kind)).map((p) => ({ id: String(p.id), p, items: payItems(p), amount: paymentAmount(BOOK, p) }));
  const tabs = [['all', 'All'], ['waiting', 'Waiting for Approval'], ['posted', 'Posted'], ['rejected', 'Rejected'], ['reversed', 'Reversed']].map(([k, t]) => [k, t, k === 'all' || k === 'posted' ? 0 : mine.filter((r) => r.p.status === k).length]);
  const tab = tabNow(`${key}Tab`, tabs);
  const rows = mine.filter((r) => (tab === 'all' || r.p.status === tab) && matches(key, r.p.label, r.p.cheque, ...r.items.map((x) => memberFull(BOOK.member(x.member))))).sort((a, c) => c.p.date.localeCompare(a.p.date) || c.p.id - a.p.id);
  const what = (r) => (r.items.length === 1 ? memberName(BOOK.member(r.items[0].member)) : `${r.items.length} ${kind === 'loan' ? 'loans' : 'claims'}`);
  return inTabs(`${key}Tab`, tabs)
    + toolbar(key, 'Search batch, cheque or name', rows.length, ['payment', 'payments'])
    + list(key, {
      rows, act: 'pay-open', emptyIcon: 'hand-coins', emptyTitle: 'No Payments', emptyText: 'Nothing with this status.',
      columns: [['Date', (r) => dmy(r.p.date)], ['Payment', (r) => two(r.p.label, what(r))], ['Cheque No', (r) => mono(r.p.cheque || 'N/A')], ['Entered By', (r) => esc(userName(r.p.enteredBy))], ['Amount (₦)', (r) => amount(r.amount), NUM], ['Status', (r) => payPill(r.p)]],
      card: (r) => ({ title: r.p.label, subtitle: `${what(r)} · ${naira(r.amount)} · ${dmy(r.p.date)}`, aside: payPill(r.p) }),
    });
}
function viewLoanPayments() {
  const approved = rowsOr(BOOK.loans.filter((l) => l.status === 'approved'));
  const head = pageHeader('Batch Approval', 'Cheques and batches paying out approved loans: approving one posts it at once', approved.length ? bIf('loans.payments', 'add', 'Batch Approval', 'primary', 'data-act="loan-pay"', 'hand-coins') : '');
  const toPay = approved.length ? panel('Approved and Not Yet Paid', approved.map((l) => { const m = BOOK.member(l.member); return rowLink(rowText(`${memberName(m)} · ${loanType(l.type).name}`, `${m.svc} · approved ${dmy(l.approvedOn)}`, naira(l.amount)), { act: 'loan-open', id: l.id }); }).join(''), { pad: false, cls: 'mb-4' }) : '';
  return head + toPay + paymentsList('loan', 'lnPays', 'loans.payments');
}

// one payment, of loans or of claims: what it pays, what it will post, and the second person
function paymentDialog(p) {
  const screen = p.kind === 'loan' ? 'loans.payments' : 'claims.register';
  const items = payItems(p);
  const cover = p.status === 'waiting' ? paymentCover(BOOK, p) : [];
  const short = cover.filter((c) => c.have < c.need);
  const sets = p.status === 'waiting' ? paySets(p) : [];
  const docs = p.docs.map((id) => docById(id));
  const bankOf = BOOK.accounts.find((a) => a.code === p.bank);
  const rows = items.map((x) => ({ x, m: BOOK.member(x.member) }));
  const notes = [
    p.status === 'rejected' ? warnLine(`Rejected: ${p.reason}`, 'error') : '',
    p.status === 'reversed' ? `<div class="rounded-card bg-info-soft px-4 py-3 text-sm text-info" role="note">Reversed by ${esc(userName(p.reversedBy))} on ${dmy(p.reversedOn)}: ${esc(p.reason)}. Both postings stay in the books.</div>` : '',
    p.reversal ? `<div class="rounded-card bg-warning-soft px-4 py-3 text-sm text-warning" role="note">A reversal is waiting for approval: ${esc(p.reversal.reason)} (${esc(userName(p.reversal.enteredBy))}).</div>` : '',
    p.status === 'waiting' ? decideNote(screen, p, aboutPay(p)) : '',
    short.map((c) => warnLine(`${fundName(c.fund)}’s bank account holds ${naira(c.have)}: ${naira(c.need)} is needed. It cannot be approved until the money is there (LN7).`, 'error')).join(''),
  ].filter(Boolean).join('');
  let acts = p.kind === 'loan' ? b('Batch List', 'blue', `data-act="pay-print" data-id="${p.id}"`, 'printer') + b('File for CPO', 'outline', 'data-act="download" data-what="the batch file for the CPO"', 'download') : b('Voucher', 'blue', `data-act="claim-print" data-id="${p.items[0]}" data-what="voucher"`, 'printer');
  if (p.status === 'waiting') {
    acts += decide(screen, p, aboutPay(p), `data-act="pay-approve" data-id="${p.id}" ${short.length ? 'disabled' : ''}`, `data-act="pay-reject" data-id="${p.id}"`, 'Approve and Post');
  }
  if (p.reversal) acts += decide(screen, p.reversal, aboutPay(p), `data-act="pay-reverse-approve" data-id="${p.id}"`, `data-act="pay-reverse-reject" data-id="${p.id}"`, 'Approve Reversal');
  openDialog({
    title: `Payment · ${p.label}`, size: '2xl',
    body: `<div class="space-y-4"><div class="flex flex-wrap items-center gap-2">${payPill(p)}<span class="text-sm text-muted-foreground">${esc(payFunds(p).map(fundName).join(' and '))}</span></div>${notes}
      <div class="grid grid-cols-2 gap-x-6 phone:grid-cols-1">${facts([['Date', dmy(p.date)], ['Bank Account', bankOf ? bankOf.name : ''], ['Cheque No', p.cheque], ['Cheque Date', dmy(p.chequeDate)]])}${facts([['Entered By', signedAt(p.enteredBy, p.enteredOn)], [p.status === 'rejected' ? 'Rejected By' : 'Approved By', signedAt(p.approvedBy, p.approvedOn)], ['Amount', naira(paymentAmount(BOOK, p))]])}</div>
      ${lineTable({
        columns: [['Full Name', (r) => two(memberName(r.m), r.m.svc)], ['What', (r) => esc(p.kind === 'loan' ? `${loanType(r.x.type).name}, ${r.x.months} months` : claimType(r.x.type).name)], [p.kind === 'loan' ? 'Lent (₦)' : 'Paid (₦)', (r) => amount(p.kind === 'loan' ? r.x.amount : r.x.calc.due), 'num'], ...(p.kind === 'loan' ? [['Interest (₦)', (r) => amount(r.x.interest) || '0.00', 'num']] : [])],
        rows, phone: (r) => ({ title: memberName(r.m), subtitle: r.m.svc, amounts: [[p.kind === 'loan' ? 'Lent' : 'Paid', amount(p.kind === 'loan' ? r.x.amount : r.x.calc.due)]] }),
      })}
      <div class="space-y-3"><h3 class="text-sm font-semibold">${docs.length ? 'Posted' : 'What Approval Posts'}</h3>${docs.length
        ? docs.map((d) => rowLink(rowText(`${d.no} · ${fundName(d.fund)}`, `${dmy(d.date)} · ${DOC_STATUS[d.status][0]}`, naira(sum(d.lines, (x) => x.dr))), { act: 'doc-open', id: d.id })).join('')
        : sets.map((s) => `<p class="text-xs font-semibold text-muted-foreground">${esc(fundName(s.fund))}</p>${docLines(s.lines)}`).join('') || '<p class="text-sm text-muted-foreground">Nothing: it was rejected.</p>'}</div>
      ${p.kind === 'loan' && p.status === 'waiting' ? openRule('LN16', 'The old database script that posts a loan is not in the code. Shown here: the member’s loan account is charged the whole amount to be repaid, the bank pays the amount lent, and the interest is income at once.') : ''}</div>`,
    foot: acts,
  });
}

// preparing a payment: approved loans of one fund, one cheque
function payForm(ids = [], error = '') {
  const approved = BOOK.loans.filter((l) => l.status === 'approved');
  const fund = (approved.find((l) => ids.includes(l.id)) || approved[0]).fund;
  const list_ = approved.filter((l) => l.fund === fund);
  const chosen = ids.length ? ids : list_.map((l) => l.id);
  const f = BOOK.fund(fund);
  openDialog({
    title: 'Batch Approval', size: 'lg',
    body: `<form class="space-y-4" novalidate><div id="pay-error">${error ? warnLine(error, 'error') : ''}</div>
      <p class="text-sm">${esc(f.name)}. One cheque pays the loans ticked. A second person approves it, and it is posted then.</p>
      <ul class="divide-y divide-border rounded-card border border-border/70">${list_.map((l) => { const m = BOOK.member(l.member); return `<li><label class="flex items-center gap-3 px-3 py-2.5 phone:min-h-12"><input type="checkbox" data-pay-item value="${l.id}" ${chosen.includes(l.id) ? 'checked' : ''} class="h-4 w-4" /><span class="min-w-0 flex-1"><b class="block truncate text-sm font-semibold">${esc(memberName(m))} · ${esc(loanType(l.type).name)}</b><span class="block text-xs text-muted-foreground">${esc(m.svc)}</span></span><span class="text-sm font-medium tabular-nums">${naira(l.amount)}</span></label></li>`; }).join('')}</ul>
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">
        ${field('Batch No', input('pay-batch', `${fund === 'CRF' ? 'CR' : 'WL'}-2612B`), { hint: 'Leave as it is for a single loan.' })}
        ${field('Bank', `<input class="${INPUT}" value="${esc(BOOK.acctName(f.bank))}" disabled />`)}
        ${field('Cheque No *', input('pay-cheque', '', 'inputmode="numeric"'))}
        ${field('Cheque Date *', input('pay-date', dmy(TODAY), 'placeholder="dd/mm/yyyy"'))}
      </div></form>`,
    foot: cancel() + b('Send for Approval', 'primary', 'data-act="pay-save"', 'check'),
  });
}

// ---- entering an application ----------------------------------------------------------------------------
let applying = null;
function loanForm(error = '') {
  const a = applying;
  const t = a.type ? loanType(a.type) : null;
  const m = a.member ? BOOK.member(a.member) : null;
  const ready = m && t && safeKobo(a.amount) > 0n;
  const draft = ready ? { id: 0, type: t.code, fund: t.fund, member: m.id, amount: safeKobo(a.amount), months: Number.parseInt(a.months, 10) || t.months, batch: a.batch.trim(), effective: dmyToIso(a.effective) || TODAY, applied: TODAY } : null;
  const terms = draft ? loanTerms(BOOK, draft.type, draft.amount, draft.effective, draft.months) : null;
  const tests = draft ? loanTests(BOOK, draft) : [];
  const failed = testsFailed(tests);
  openDialog({
    title: 'Loan Application', size: 'lg',
    body: `<form id="loan-form" class="space-y-4" novalidate>${error ? warnLine(error, 'error') : ''}
      <p class="text-sm text-muted-foreground">An application changes no balance. It is approved by a second person, then paid.</p>
      ${field('Service Number *', searchSelect('la-member', 'member', a.member ? `m:${a.member}` : '', { then: 'loan-check' }))}
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">
        ${field('Loan Type *', optionsSelect('la-type', LOAN_TYPES.filter((x) => x.active).map((x) => [x.code, `${x.name} (${fundName(x.fund)})`]), a.type, '-- Select --', 'data-then="loan-check"'))}
        ${field('Tenure (Months) *', input('la-months', a.months || (t ? String(t.months) : ''), 'inputmode="numeric"'), { hint: t ? `${t.name} runs ${t.months} months.` : '' })}
        ${field('Amount (₦) *', input('la-amount', a.amount, 'inputmode="decimal"'))}
        ${field('Batch No', input('la-batch', a.batch), { optional: true })}
        ${field('Remarks', input('la-remarks', a.remarks), { optional: true })}
        ${field('Effective Date *', input('la-effective', a.effective, 'placeholder="dd/mm/yyyy"'), { hint: 'The rate in force on this date applies.' })}
      </div>
      <div>${b('Check the Application', 'outline', 'data-act="loan-check"', 'check')}</div>
      ${draft ? `<div class="space-y-3 rounded-card bg-subtle/70 p-3"><div class="grid grid-cols-4 gap-3 phone:grid-cols-2">${[['Rate', rateText(terms.rate)], ['Interest', naira(terms.interest)], ['To Be Repaid', naira(terms.total)], ['Each Month', naira(terms.monthly)]].map(([k, v]) => `<div class="min-w-0"><div class="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">${k}</div><div class="break-words text-base font-bold tabular-nums">${v}</div></div>`).join('')}</div>${testLines(tests)}${failed.length ? warnLine('It does not pass every test. It can still be sent, marked as not passed, as the old system does (LN6).') : ''}</div>` : ''}</form>`,
    foot: cancel() + b(failed.length ? 'Send as Not Passed' : 'Send for Approval', 'primary', `data-act="loan-save" ${draft ? '' : 'disabled'}`, 'check'),
  });
}
const readLoanForm = () => Object.assign(applying, {
  member: Number(dlgValue('la-member').slice(2)) || 0, type: dlgValue('la-type'), amount: dlgValue('la-amount'), months: dlgValue('la-months'), effective: dlgValue('la-effective'), batch: dlgValue('la-batch'), remarks: dlgValue('la-remarks'),
});

// ---- a file of applications: the old layout, every mistake listed before anything is saved ----------------
const LOAN_FILES = {
  good: ['loan-applications-december.xlsx', [['NN/9036', 'Welfare Loan', '150000', '24', 'WL-2612C', '28/12/2026'], ['NN/9027', 'Emergency Loan', '90000', '12', 'WL-2612C', '28/12/2026'], ['NN/9044', 'Welfare Loan', '160000', '24', 'WL-2612C', '28/12/2026']]],
  bad: ['loan-applications-with-mistakes.xlsx', [['NN/9036', 'Welfare Loan', '150000', '24', 'WL-2612C', '28/12/2026'], ['NN/9999', 'Welfare Loan', '100000', '24', 'WL-2612C', '28/12/2026'], ['NN/9027', 'Holiday Loan', '90000', '12', 'WL-2612C', '28/12/2026'], ['NN/9036', 'Welfare Loan', '50000', '24', 'WL-2612C', '28/12/2026'], ['NN/9044', 'Welfare Loan', '', '24', 'WL-2612C', '31/02/2026']]],
};
function readLoanFile(key) {
  const [name, rows] = LOAN_FILES[key];
  const seen = new Set();
  const out = rows.map(([svc, typeName, amountText, months, batch, effective], i) => {
    const errors = [];
    const m = BOOK.memberBySvc(svc);
    const t = LOAN_TYPES.find((x) => x.name === typeName);
    const value = safeKobo(amountText);
    const iso = dmyToIso(effective);
    if (!m) errors.push('No member has this service number. Nothing is added to the register from here.');
    if (!t) errors.push(`"${typeName}" is not a loan type.`);
    if (!(value > 0n)) errors.push('The amount is missing or not an amount.');
    if (!iso || Number.isNaN(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso) errors.push(`"${effective}" is not a date.`);
    if (m && t && seen.has(`${m.id}/${batch}`)) errors.push(`The same member is already in batch ${batch} in this file.`);
    if (m && t) seen.add(`${m.id}/${batch}`);
    const row = { line: i + 2, svc, name: m ? memberName(m) : '', typeName, amountText, months, batch, errors, tests: [] };
    if (!errors.length) {
      row.app = { id: 0, type: t.code, fund: t.fund, member: m.id, amount: value, months: Number.parseInt(months, 10), batch, effective: iso, applied: TODAY };
      row.tests = loanTests(BOOK, row.app);
      if (row.tests.find((x) => x.key === 'batch' && x.ok === false)) errors.push('Already in this batch.');
    }
    return row;
  });
  return { key, name, rows: out, bad: out.filter((r) => r.errors.length) };
}
function loanUploadDialog(result = null) {
  const body = !result
    ? `<p class="text-sm text-muted-foreground">One row for each application, in the columns of the old file: service number, rank, surname, other names, loan type, amount, months, status, months paid, batch, effective date.</p>
      ${dropZone('Excel file, sheet Sheet1')}<div>${b('Download the Empty File', 'outline', 'data-act="download" data-what="the empty application file"', 'download')}</div>
      ${demoFiles('loan-file', [['good', LOAN_FILES.good[0], '3 applications'], ['bad', LOAN_FILES.bad[0], '5 rows with mistakes']])}`
    : `<p class="text-sm"><b>${esc(result.name)}</b> · ${plural(result.rows.length, 'row')}</p>
      ${result.bad.length ? warnLine(`${plural(result.bad.length, 'row')} with mistakes. Nothing is saved: correct the file and choose it again.`, 'error') : warnLine('No mistakes. Every row will be saved, or none.', 'success')}
      ${lineTable({
        columns: [['Row', (r) => String(r.line)], ['Full Name', (r) => two(r.name || r.svc, r.name ? r.svc : 'Not found')], ['Loan', (r) => two(r.typeName, `Batch ${r.batch}`)], ['Amount (₦)', (r) => (safeKobo(r.amountText) > 0n ? amount(safeKobo(r.amountText)) : ''), 'num'], ['Result', (r) => (r.errors.length ? `<span class="text-error">${esc(r.errors.join(' '))}</span>` : testsFailed(r.tests).length ? `${pill('Will Not Pass', 'warning')} <span class="block text-xs text-muted-foreground">${esc(testsFailed(r.tests).map((t) => t.title).join('; '))}</span>` : pill('Ready', 'success'))]],
        rows: result.rows, phone: (r) => ({ title: `Row ${r.line} · ${r.name || r.svc}`, subtitle: r.errors.length ? r.errors.join(' ') : testsFailed(r.tests).length ? 'Will not pass a test' : 'Ready', amounts: [['Amount', safeKobo(r.amountText) > 0n ? amount(safeKobo(r.amountText)) : '']] }),
      })}
      ${result.bad.length ? openRule('LN12', 'The old upload adds a person it cannot find, with name and rank only. Members come from payroll, so here the row is listed instead.') : ''}`;
  openDialog({
    title: 'Loan Application Upload', size: result ? '2xl' : 'md',
    body: `<div class="space-y-4">${body}</div>`,
    foot: result ? b('Choose Another File', 'outline', 'data-act="loan-upload"', 'upload') + (result.bad.length ? '' : b(`Save ${plural(result.rows.length, 'Application')}`, 'primary', `data-act="loan-load" data-file="${result.key}"`, 'check')) : cancel(),
  });
}

// ---- repayments, month by month ------------------------------------------------------------------------
function repaymentRows(p, fund) {
  return BOOK.loans.filter((l) => ['paid', 'repaid'].includes(l.status) && (!fund || l.fund === fund)).map((l) => {
    const month = loanState(BOOK, l).months.find((x) => x.period === p);
    return month ? { id: String(l.id), l, m: BOOK.member(l.member), ...month } : null;
  }).filter(Boolean);
}
function viewRepayments() {
  const funds = lendingFunds();
  const fund = fundChoice('lnFund', funds);
  const p = state.ui.lnMonth || '202612';
  const all = rowsOr(repaymentRows(p, fund));
  // the old Loan Discrepancy: every loan the month did not take exactly
  const inTab = (r, k) => k === 'all' || (k === 'discrepancy' ? ['short', 'missed', 'over'].includes(r.state) : r.state === k);
  const tabs = [['all', 'All'], ['discrepancy', 'Loan Discrepancy'], ['short', 'Short'], ['missed', 'Missed'], ['over', 'Over'], ['matched', 'Matched'], ['not-yet', 'Not Taken Yet']].map(([k, t]) => [k, t, k === 'all' || k === 'matched' ? 0 : all.filter((r) => inTab(r, k)).length]);
  const tab = tabNow('rpTab', tabs);
  const rows = all.filter((r) => inTab(r, tab) && matches('repay', r.m.svc, memberFull(r.m)));
  const taken = all.filter((r) => r.state !== 'not-yet');
  const actions = bIf('loans.repayments', 'add', 'Record a Repayment', 'primary', 'data-act="receipt-new"', 'plus')
    + bIf('loans.repayments', 'add', 'Loan Repayment Upload', 'outline', 'data-act="receipt-upload"', 'upload')
    + (all.length ? b('Print List', 'blue', `data-act="repay-print" data-period="${p}"`, 'printer') : '');
  const waiting = isEmpty() ? [] : BOOK.receipts.filter((r) => r.status === 'waiting' && (!fund || loanById(r.loan).fund === fund));
  return pageHeader('Loan Repayment', 'What payroll brought against each loan: approving a payroll month updates the loans', actions)
    + filterRow(picker('lnMonth', monthOptions([...MONTHS].reverse()), p, 'Period') + fundPicker('lnFund', funds, fund, 'All Loan Funds'))
    + (all.length ? tiles([
      tile('Due', naira(sum(taken, (r) => r.due)), { icon: 'sliders-horizontal', sub: `${taken.length} of ${all.length} loans taken in` }),
      tile('Received', naira(sum(taken, (r) => r.received)), { icon: 'download', tone: 'blue', sub: 'Payroll and counter' }),
      tile('Short or Missed', String(all.filter((r) => r.state === 'short' || r.state === 'missed').length), { icon: 'triangle-alert', tone: 'red', sub: 'Loans' }),
    ], 'grid-cols-3') : '')
    + (waiting.length ? `<div class="mb-4">${waitingBanner(waiting)}</div>` : '')
    + inTabs('rpTab', tabs)
    + toolbar('repay', 'Search name or number', rows.length, ['loan', 'loans'])
    + list('repay', {
      rows, act: 'loan-repayments', emptyIcon: 'database', emptyTitle: 'Nothing Here', emptyText: 'No loan has this status for the month.',
      columns: [['Service Number', (r) => mono(r.m.svc)], ['Full Name', (r) => esc(memberName(r.m))], ['Loan Type', (r) => esc(loanType(r.l.type).name)], ['Comes From', (r) => (r.batch ? (throughIppis(BOOK.payCodes.find((c) => c.map && c.map.fund === r.l.fund && c.map.type === 'loan'), r.batch.cls) ? FROM.ippis : FROM.navy) : 'N/A')], ['Due (₦)', (r) => amount(r.due), NUM], ['Received (₦)', (r) => (r.state === 'not-yet' ? '-' : amount(r.received) || '0.00'), NUM], ['Status', (r) => monthStatePill(r.state)]],
      card: (r) => ({ title: memberName(r.m), subtitle: `${r.m.svc} · due ${amount(r.due)}${r.state === 'not-yet' ? '' : ` · received ${amount(r.received) || '0.00'}`}`, aside: monthStatePill(r.state) }),
    })
    + `<div class="mt-4">${openRule('LN8', 'The old system also adds a repayment row by hand, loads outside figures from a file, and lists variances and differences. Here the payroll link brings the deductions; counter payments are recorded or uploaded; short, over and missed show above.')}</div>`;
}

// a repayment taken at the counter
function receiptForm(id = 0, error = '') {
  const open = BOOK.loans.filter((l) => l.status === 'paid');
  openDialog({
    title: 'Record a Repayment', size: 'md',
    body: `<form class="space-y-4" novalidate><div id="rc-error">${error ? warnLine(error, 'error') : ''}</div>
      ${field('Service Number and Loan *', optionsSelect('rc-loan', open.map((l) => { const m = BOOK.member(l.member); return [String(l.id), `${m.svc} ${memberName(m)} · ${loanType(l.type).name} · owes ${naira(loanBalance(BOOK, l))}`]; }), String(id || ''), '-- Select --'))}
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${field('Amount (₦) *', input('rc-amount', '', 'inputmode="decimal"'))}${field('Teller or Receipt No *', input('rc-ref'))}</div>
      ${field('Note', input('rc-note'), { optional: true })}
      <p class="text-xs text-muted-foreground">It posts to the books when a second person approves it.</p></form>`,
    foot: cancel() + b('Send for Approval', 'primary', 'data-act="receipt-save"', 'check'),
  });
}
const RECEIPT_FILES = {
  good: ['loan-repayments-december.xlsx', [['NN/9020', '2500.00'], ['NN/9023', '10000.00']]],
  bad: ['loan-repayments-with-mistakes.xlsx', [['NN/9020', '2500.00'], ['NN/9999', '4000.00'], ['NN/9047', '1000.00'], ['NN/9023', 'ten thousand']]],
};
function receiptUpload(key = '') {
  const result = key ? RECEIPT_FILES[key][1].map(([svc, text], i) => {
    const m = BOOK.memberBySvc(svc);
    const l = m && BOOK.loans.find((x) => x.member === m.id && x.status === 'paid');
    const value = safeKobo(text);
    const error = !m ? 'No member has this service number.' : !l ? 'This member has no loan being repaid.' : !(value > 0n) ? `"${text}" is not an amount.` : '';
    return { line: i + 2, svc, name: m ? memberName(m) : '', loan: l, value, error };
  }) : null;
  const bad = result && result.some((r) => r.error);
  openDialog({
    title: 'Loan Repayment Upload', size: result ? 'lg' : 'md',
    body: `<div class="space-y-4">${!result ? `<p class="text-sm text-muted-foreground">Money received outside payroll, as the old file has it: service number and amount.</p>${dropZone('Excel file, sheet Sheet1')}${demoFiles('receipt-file', [['good', RECEIPT_FILES.good[0], '2 repayments'], ['bad', RECEIPT_FILES.bad[0], '4 rows with mistakes']])}`
      : `${bad ? warnLine('Some rows cannot be taken. Nothing is saved until the whole file is right.', 'error') : warnLine('No mistakes. Each goes to the member’s loan, waiting for approval.', 'success')}
        ${lineTable({ columns: [['Row', (r) => String(r.line)], ['Full Name', (r) => two(r.name || r.svc, r.name ? r.svc : 'Not found')], ['Amount (₦)', (r) => (r.value > 0n ? amount(r.value) : ''), 'num'], ['Result', (r) => (r.error ? `<span class="text-error">${esc(r.error)}</span>` : pill('Ready', 'success'))]], rows: result, phone: (r) => ({ title: `Row ${r.line} · ${r.name || r.svc}`, subtitle: r.error || 'Ready', amounts: [['Amount', r.value > 0n ? amount(r.value) : '']] }) })}`}</div>`,
    foot: result ? b('Choose Another File', 'outline', 'data-act="receipt-upload"', 'upload') + (bad ? '' : b('Send for Approval', 'primary', `data-act="receipt-load" data-file="${key}"`, 'check')) : cancel(),
  });
}
const addReceipt = (more) => BOOK.receipts.push({ id: BOOK.receipts.length + 1, kind: 'receipt', status: 'waiting', date: TODAY, enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '', ...more });

Object.assign(PART_ACT, {
  'loan-print': (el) => {
    const l = loanById(el.dataset.id);
    const [title, data] = { application: ['Loan Application', loanApplicationData], approval: ['Loan Approval', loanApprovalData], schedule: ['Repayment Schedule', scheduleData] }[el.dataset.what];
    showPdf(title, ...data(BOOK, l));
  },
  // the old repayment card listed rows of the schedule; this one lists what was received
  'card-print': (el) => {
    const l = loanById(el.dataset.id);
    const m = BOOK.member(l.member);
    const s = loanState(BOOK, l);
    let owed = l.opening !== null ? l.opening : l.total;
    const rows = s.received.map((x) => { owed -= x.amount; return [dmy(x.date), period.label(x.period), x.doc.no, amount(x.amount), amount(owed) || '0.00']; });
    printList('Repayment Card', [['Date'], ['Month'], ['Document', 'code'], ['Received', 'num'], ['Owed After', 'num']], rows, [
      { label: 'Name', value: memberFull(m) }, { label: 'Service Number', value: m.svc }, { label: 'Loan Type', value: loanType(l.type).name }, { label: 'Application', value: applicationNo(BOOK, l) },
      { label: 'To Be Repaid', value: naira(l.total) }, ...(l.opening !== null ? [{ label: 'Owed at 30/06/2026', value: naira(l.opening) }] : []), { label: 'Still Owed', value: naira(s.balance) },
    ]);
  },
  'loan-list-print': () => printList('Loan Register', [['Service No', 'code'], ['Full Name'], ['Loan Type'], ['Tenure', 'num'], ['Amount', 'num'], ['Remarks'], ['Status']], BOOK.loans.map((l) => { const m = BOOK.member(l.member); return [m.svc, memberName(m), loanType(l.type).name, String(l.months), amount(l.amount), l.remarks, LOAN_STATUS[l.status].label]; })),
  'repay-print': (el) => {
    const p = el.dataset.period;
    printList(`Loan Repayment, ${period.label(p)}`, [['Service No', 'code'], ['Full Name'], ['Loan Type'], ['Due', 'num'], ['Received', 'num'], ['Status']], repaymentRows(p, fundChoice('lnFund', lendingFunds())).map((r) => [r.m.svc, memberName(r.m), loanType(r.l.type).name, amount(r.due), r.state === 'not-yet' ? '-' : amount(r.received) || '0.00', MONTH_STATE[r.state][0]]), [{ label: 'Month', value: period.label(p) }]);
  },
  'pay-print': (el) => {
    const p = BOOK.payments.find((x) => x.id === Number(el.dataset.id));
    const items = payItems(p);
    printList(`Batch Approval, ${p.label}`, [['Service No', 'code'], ['Full Name'], ['Loan Type'], ['Amount', 'num']], items.map((l) => { const m = BOOK.member(l.member); return [m.svc, memberName(m), loanType(l.type).name, amount(l.amount)]; }), [{ label: 'Payment', value: p.label }, { label: 'Cheque No', value: p.cheque }, { label: 'Cheque Date', value: dmy(p.chequeDate) }, { label: 'Total', value: naira(paymentAmount(BOOK, p)) }]);
  },
  'loan-open': (el) => { delete state.ui.loanTab; closeDialog(); location.hash = `#loans/${el.dataset.id}`; },
  'loan-repayments': (el) => { state.ui.loanTab = 'received'; location.hash = `#loans/${el.dataset.id}`; },
  'loan-new': (el) => { applying = { member: Number(el.dataset.member) || 0, type: '', amount: '', months: '', effective: dmy(TODAY), batch: '', remarks: '' }; loanForm(); },
  'loan-check': () => {
    if (!applying || !document.getElementById('loan-form')) return;
    const before = applying.type;
    readLoanForm();
    if (applying.type !== before) applying.months = applying.type ? String(loanType(applying.type).months) : '';
    const top = document.getElementById('dialog-body').scrollTop;
    const error = applying.amount && !(safeKobo(applying.amount) > 0n) ? 'The amount is not an amount above zero.' : !dmyToIso(applying.effective) ? 'Give the effective date as dd/mm/yyyy.' : '';
    loanForm(error);
    document.getElementById('dialog-body').scrollTop = top;
  },
  'loan-save': () => {
    const before = JSON.stringify(applying);
    readLoanForm();
    const a = applying;
    const t = a.type && loanType(a.type);
    const value = safeKobo(a.amount);
    const months = /^\d{1,3}$/.test(a.months) ? Number.parseInt(a.months, 10) : 0;
    const error = !a.member ? 'Choose the member.' : !t ? 'Choose the loan type.' : !(value > 0n) ? 'Give an amount above zero.' : !months ? 'Give the tenure in months.' : !dmyToIso(a.effective) ? 'Give the effective date as dd/mm/yyyy.' : '';
    if (error) { loanForm(error); return; }
    // a change since the last check is checked again before it is sent
    if (JSON.stringify(applying) !== before) { loanForm(); return; }
    const effective = dmyToIso(a.effective);
    const terms = loanTerms(BOOK, t.code, value, effective, months);
    const l = { id: BOOK.loans.length + 1, type: t.code, fund: t.fund, member: a.member, months, amount: value, rate: terms.rate, interest: terms.interest, total: terms.total, monthly: terms.monthly, effective, applied: TODAY, from: '', opening: null, status: 'waiting', batch: a.batch.trim(), remarks: a.remarks.trim(), enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '', rejectedBy: '', rejectedOn: '', reason: '', paidOn: '', lastDue: '' };
    if (testsFailed(loanTests(BOOK, l)).length) l.status = 'failed';
    BOOK.loans.push(l);
    applying = null;
    changed(l.status === 'failed' ? 'Saved as not passed. No balance changed.' : 'Application sent for approval. No balance changed.');
  },
  'loan-upload': () => loanUploadDialog(),
  'loan-file': (el) => loanUploadDialog(readLoanFile(el.dataset.file)),
  'loan-load': (el) => {
    const result = readLoanFile(el.dataset.file);
    if (result.bad.length) return;
    result.rows.forEach((r) => {
      const terms = loanTerms(BOOK, r.app.type, r.app.amount, r.app.effective, r.app.months);
      BOOK.loans.push({ ...r.app, id: BOOK.loans.length + 1, rate: terms.rate, interest: terms.interest, total: terms.total, monthly: terms.monthly, from: '', opening: null, status: testsFailed(r.tests).length ? 'failed' : 'waiting', remarks: `From ${result.name}`, enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '', rejectedBy: '', rejectedOn: '', reason: '', paidOn: '', lastDue: '' });
    });
    changed(`${plural(result.rows.length, 'application')} saved, waiting for approval.`);
  },
  'loan-approve': (el) => {
    const l = loanById(el.dataset.id);
    const m = BOOK.member(l.member);
    const failed = testsFailed(loanTests(BOOK, l));
    confirmIdentity(`Approve the ${loanType(l.type).name} of ${naira(l.amount)} for ${memberFull(m)}.${failed.length ? ` It did not pass: ${failed.map((t) => t.title).join('; ')}.` : ''} Nothing is posted until it is paid.`, 'Approve', () => {
      Object.assign(l, { status: 'approved', approvedBy: ME.username, approvedOn: TODAY });
      changed('Loan approved. It can now be paid.');
    });
  },
  'loan-reject': (el) => { const l = loanById(el.dataset.id); askReason('Reject Application', 'The application stays on record with your reason.', 'Reject', (reason) => { Object.assign(l, { status: 'rejected', rejectedBy: ME.username, rejectedOn: TODAY, reason }); changed('Application rejected.', 'info'); }); },
  'loan-pay': (el) => payForm(el.dataset.id ? [Number(el.dataset.id)] : []),
  'pay-save': () => {
    const items = [...document.querySelectorAll('[data-pay-item]')].filter((x) => x.checked).map((x) => Number(x.value));
    const cheque = dlgValue('pay-cheque');
    const date = dmyToIso(dlgValue('pay-date'));
    const batch = dlgValue('pay-batch');
    const error = !items.length ? 'Tick at least one loan.' : !/^\d{6}$/.test(cheque) ? 'Give the 6 digits of the cheque number.' : BOOK.payments.some((p) => p.cheque === cheque && p.status !== 'rejected') ? 'That cheque number is already on another payment.' : !date ? 'Give the cheque date as dd/mm/yyyy.' : items.length > 1 && !batch ? 'Give the batch a name.' : '';
    if (error) { dialogError('pay-error', error); return; }
    const loans = items.map(loanById);
    const single = loans.length === 1;
    const label = single ? applicationNo(BOOK, loans[0]) : `batch ${batch}`;
    loans.forEach((l) => { l.status = 'paying'; if (!single) l.batch = batch; });
    BOOK.payments.push({ id: BOOK.payments.length + 1, kind: 'loan', items, label, bank: BOOK.fund(loans[0].fund).bank, cheque, chequeDate: date, date: TODAY, docs: [], status: 'waiting', enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '' });
    changed('Payment sent for approval.');
  },
  'pay-open': (el) => paymentDialog(BOOK.payments.find((p) => p.id === Number(el.dataset.id))),
  'pay-approve': (el) => {
    const p = BOOK.payments.find((x) => x.id === Number(el.dataset.id));
    confirmIdentity(`Approve and post ${p.label}: ${naira(paymentAmount(BOOK, p))}.`, 'Approve and Post', () => {
      postPayment(BOOK, p, ME.username, TODAY);
      changed(`Approved and posted: ${p.label}.`);
    });
  },
  'pay-reject': (el) => {
    const p = BOOK.payments.find((x) => x.id === Number(el.dataset.id));
    askReason('Reject Payment', 'Nothing is posted. What it pays stays approved and can be paid again.', 'Reject', (reason) => {
      Object.assign(p, { status: 'rejected', reason, approvedBy: ME.username, approvedOn: TODAY });
      payItems(p).forEach((x) => { x.status = 'approved'; });
      changed('Payment rejected.', 'info');
    });
  },
  'pay-reverse': (el) => {
    const p = BOOK.payments.find((x) => x.id === Number(el.dataset.id));
    askReason(p.kind === 'claim' ? 'Claim Reversal' : 'Reverse Payment', 'A posting of exactly the opposite lines is made once a second person approves. The first stays in the books.', 'Send for Approval', (reason) => {
      p.reversal = { enteredBy: ME.username, enteredOn: TODAY, reason };
      changed('Reversal sent for approval.');
    }, { variant: 'primary', icon: 'rotate-ccw' });
  },
  'pay-reverse-approve': (el) => {
    const p = BOOK.payments.find((x) => x.id === Number(el.dataset.id));
    confirmIdentity(`Approve the reversal of ${p.label} and post it.`, 'Approve and Post', () => {
      const { enteredBy, reason } = p.reversal;
      delete p.reversal;
      reversePayment(BOOK, p, enteredBy, ME.username, TODAY, reason);
      changed('Reversal approved and posted.');
    });
  },
  'pay-reverse-reject': (el) => { delete BOOK.payments.find((x) => x.id === Number(el.dataset.id)).reversal; changed('Reversal rejected.', 'info'); },
  'receipt-new': (el) => receiptForm(Number(el.dataset.id) || 0),
  'receipt-save': () => {
    const l = loanById(dlgValue('rc-loan'));
    const value = safeKobo(dlgValue('rc-amount'));
    const ref = dlgValue('rc-ref');
    const error = !l ? 'Choose the loan.' : !(value > 0n) ? 'Give an amount above zero.' : value > loanBalance(BOOK, l) ? `The loan owes ${naira(loanBalance(BOOK, l))}: more than that cannot be taken.` : !ref ? 'Give the teller or receipt number.' : BOOK.receipts.some((r) => r.ref === ref && r.status !== 'rejected') ? 'That number is already recorded.' : '';
    if (error) { dialogError('rc-error', error); return; }
    addReceipt({ loan: l.id, amount: value, ref, note: dlgValue('rc-note') });
    changed('Repayment sent for approval.');
  },
  'receipt-upload': () => receiptUpload(),
  'receipt-file': (el) => receiptUpload(el.dataset.file),
  'receipt-load': (el) => {
    RECEIPT_FILES[el.dataset.file][1].forEach(([svc, text], i) => {
      const m = BOOK.memberBySvc(svc);
      addReceipt({ loan: BOOK.loans.find((x) => x.member === m.id && x.status === 'paid').id, amount: safeKobo(text), ref: `FILE-1228-${i + 1}`, note: `From ${RECEIPT_FILES[el.dataset.file][0]}` });
    });
    changed('Repayments sent for approval.');
  },
  'receipt-approve': (el) => {
    const r = BOOK.receipts.find((x) => x.id === Number(el.dataset.id));
    confirmIdentity(`Approve and post ${r.kind === 'reversal' ? 'the reversal of ' : ''}${naira(r.amount)}.`, 'Approve and Post', () => { postReceipt(BOOK, r, ME.username, TODAY); changed('Approved and posted.'); });
  },
  'receipt-reject': (el) => { const r = BOOK.receipts.find((x) => x.id === Number(el.dataset.id)); askReason('Reject', 'Nothing is posted.', 'Reject', (reason) => { Object.assign(r, { status: 'rejected', reason }); changed('Rejected.', 'info'); }); },
  'repay-reverse': (el) => {
    const l = loanById(el.dataset.id);
    const x = loanState(BOOK, l).received.find((r) => r.doc.id === Number(el.dataset.doc));
    askReason('Loan Reversal', `${naira(x.amount)} received on ${dmy(x.date)} (${x.doc.no}). The opposite line is posted once a second person approves, and only once.`, 'Send for Approval', (reason) => {
      addReceipt({ kind: 'reversal', loan: l.id, amount: x.amount, ref: `REV-${x.doc.no}-${l.id}`, against: x.doc.id, payroll: x.doc.kind === 'payroll', reason });
      changed('Reversal sent for approval.');
    }, { variant: 'primary', icon: 'rotate-ccw' });
  },
});
