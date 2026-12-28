/*
 * Month-end and year-end. Month-end is a checklist that says what still stops the fund's open month being
 * closed; closing is asked for by one person and approved by another. Which checks block, what closing posts and
 * what year-end posts are waiting for an answer, and the screen says so.
 */
function checkRow(c) {
  const ok = c.count === 0;
  const tone = ok ? 'bg-success-soft text-success' : c.blocks ? 'bg-error-soft text-error' : 'bg-warning-soft text-warning';
  const inner = `<span class="flex h-8 w-8 flex-none items-center justify-center rounded-full ${tone}">${ic(ok ? 'check' : c.blocks ? 'x' : 'info')}</span>
    <span class="min-w-0 flex-1"><b class="block text-sm font-semibold">${esc(c.title)}${ok ? '' : `: ${c.count}`}</b><span class="block text-xs text-muted-foreground">${esc(ok ? 'Nothing to do.' : c.detail)}</span></span>
    ${ok ? pill('Done', 'success') : pill(c.blocks ? 'Blocks Closing' : 'To Note', c.blocks ? 'error' : 'warning')}`;
  return !ok && c.href ? `<a href="#${c.href}" class="flex items-center gap-3 border-t border-border px-4 py-3 first:border-t-0 hover:bg-subtle">${inner}</a>` : `<div class="flex items-center gap-3 border-t border-border px-4 py-3 first:border-t-0">${inner}</div>`;
}

function viewMonthEnd() {
  const f = fundNow();
  const me = monthEndChecks(BOOK, f.id);
  const req = BOOK.monthEnd[f.id];
  const waiting = req && req.status === 'waiting';
  const closed = BOOK.periods[f.id].slice().reverse();
  let actions = '';
  if (waiting) {
    actions = ownEntry(req) ? b('Approve and Close Month', 'primary', `disabled title="${OWN_TEXT}"`, 'shield-check')
      : can('accounts.monthend', 'approve') ? `<button type="button" data-act="month-reject" class="${btn.outline} text-destructive">${ic('x')}Reject</button>${b('Approve and Close Month', 'primary', 'data-act="month-approve"', 'shield-check')}` : '';
  } else if (can('accounts.monthend', 'add') && !isEmpty()) {
    actions = b(`Send ${period.label(me.period)} for Closing`, 'primary', `data-act="month-send" ${me.blocking.length ? 'disabled' : ''}`, 'check');
  }
  const banner = waiting ? (ownEntry(req) ? ownNote('this request') : warnLine(`${userName(req.enteredBy)} asked for ${period.label(req.period)} to be closed on ${dmy(req.on)}.`))
    : me.blocking.length ? warnLine(`${period.label(me.period)} cannot be closed yet: ${plural(me.blocking.length, 'check stops', 'checks stop')} it.`, 'error')
      : warnLine(`Nothing stops ${period.label(me.period)} from being closed.`, 'success');
  const checks = isEmpty() ? empty('list', 'Nothing to Check', 'The checks appear once the fund has an open month with postings.') : me.checks.map(checkRow).join('');
  return pageHeader(`Month End Processing, ${period.label(me.period)}`, `${f.name}: close the open month and move to ${period.label(period.next(me.period))}`, actions)
    + `<div class="space-y-4">${isEmpty() ? '' : banner}${panel('Before the Month Is Closed', checks, { pad: false })}
      ${waitingLine('Waiting for an answer: exactly which checks stop a month from closing, what closing posts, and whether a closed month can be opened again.')}
      <h2 class="pt-2 text-sm font-semibold">Closed Months</h2>${list('closed', {
        rows: rowsOr(closed).map((p) => ({ ...p, id: p.period })),
        act: 'month-open', emptyIcon: 'history', emptyTitle: 'No Month Closed Yet',
        columns: [['Month', (p) => period.label(p.period)], ['Closed By', (p) => esc(userName(p.closedBy))], ['Approved By', (p) => esc(userName(p.approvedBy))], ['Closed On', (p) => dmy(p.closedOn)]],
        card: (p) => ({ title: period.label(p.period), subtitle: `Closed ${dmy(p.closedOn)} · approved by ${userName(p.approvedBy)}`, aside: pill('Closed', 'neutral') }),
      })}</div>`;
}

function viewYearEnd() {
  const f = fundNow();
  const s = surplus(BOOK, f.id, f.openPeriod);
  const docs = BOOK.docs.filter((d) => d.fund === f.id && d.status !== 'posted' && d.status !== 'reversed');
  const closedCount = BOOK.periods[f.id].length;
  const all = balances(BOOK, f.id);
  const list_ = (first) => Object.entries(all).filter(([a, v]) => a[0] === first && v !== 0n).sort().map(([a, v]) => [BOOK.acctName(a), naira(first === '4' ? -v : v)]);
  const checks = [
    { title: 'Months of 2026 still open', count: f.openPeriod <= '202612' ? 1 : 0, blocks: true, detail: `${period.label(f.openPeriod)} is still open (${plural(closedCount, 'month')} closed).`, href: 'accounts/month-end' },
    { title: 'Documents not yet posted', count: docs.length, blocks: true, detail: 'Post or discard them.', href: 'accounts/documents' },
  ];
  if (isEmpty()) return pageHeader('Year End Processing, 2026', f.name) + `<div class="${CARD}">${empty('list', 'Nothing to Close', 'The year-end figures appear once the fund has postings.')}</div>`;
  return pageHeader('Year End Processing, 2026', `${f.name}: the year's surplus and the close of the year`, can('accounts.yearend', 'add') ? b('Update Year', 'primary', 'disabled', 'lock') : '')
    + tiles([tile('Income, 2026', naira(s.income), { icon: 'plus' }), tile('Expenses, 2026', naira(s.expense), { icon: 'check', tone: 'blue' }), tile('Surplus', naira(s.surplus), { icon: 'database', tone: 'primary', sub: 'Income less expenses, to date' })], 'grid-cols-3')
    + `<div class="space-y-4">${waitingLine('The entries year-end makes are still to be confirmed, so the year cannot be closed from this design yet.')}
      ${panel('Before the Year Is Closed', checks.map(checkRow).join(''), { pad: false })}
      <div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1">${panel('Income', list_('4').length ? facts(list_('4')) : empty('list', 'No Income Yet'))}${panel('Expenses', list_('5').length ? facts(list_('5')) : empty('list', 'No Expenses Yet'))}</div></div>`;
}

Object.assign(PART_ACT, {
  'month-send': () => {
    const f = fundNow();
    ask('Send for Closing', `<p>Ask for ${esc(openMonth())} of ${esc(f.name)} to be closed? A second person approves it.</p>`, 'Send', () => {
      BOOK.monthEnd[f.id] = { status: 'waiting', period: f.openPeriod, enteredBy: ME.username, on: TODAY };
      changed('Month-end sent for approval.');
    });
  },
  'month-approve': () => {
    const f = fundNow();
    const req = BOOK.monthEnd[f.id];
    if (monthEndChecks(BOOK, f.id).blocking.length) { toast('Something new stops the month from being closed. See the checks.', 'error'); return; }
    confirmIdentity(`Close ${period.label(req.period)} of ${f.name}. Nothing more can then be posted to it.`, 'Approve and Close', () => {
      BOOK.periods[f.id].push({ period: req.period, closedBy: req.enteredBy, approvedBy: ME.username, closedOn: TODAY });
      f.openPeriod = period.next(req.period);
      delete BOOK.monthEnd[f.id];
      changed(`${period.label(req.period)} is closed. ${openMonth(f)} is now open.`);
    });
  },
  'month-reject': () => askReason('Reject Month-End', 'The month stays open.', 'Reject', () => { delete BOOK.monthEnd[fundNow().id]; changed('Month-end rejected. The month stays open.', 'info'); }),
  'month-open': (el) => { const p = BOOK.periods[fundNow().id].find((x) => x.period === el.dataset.id); openDialog({ title: period.label(p.period), size: 'sm', body: facts([['Status', 'Closed'], ['Closed By', userName(p.closedBy)], ['Approved By', userName(p.approvedBy)], ['Closed On', dmy(p.closedOn)]]) + `<p class="mt-3 text-sm text-muted-foreground">Nothing can be posted to a closed month. A correction goes to the open month.</p>`, foot: cancel('Close') }); },
});
