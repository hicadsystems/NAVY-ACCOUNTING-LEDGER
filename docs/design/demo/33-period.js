/*
 * Month-end and year-end. Month-end is a checklist that says what still stops the fund's open month being
 * closed; closing is asked for by one person and approved by another. Which checks block is waiting for an answer, and the
 * screen says so. December closes with its year, on the page of the year: one document takes income and expenses to the fund's Surplus Account.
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
  const withYear = f.openPeriod.endsWith('12');
  let actions = '';
  if (withYear) actions = can('accounts.yearend') ? `<a href="#accounts/year-end" class="${btn.primary}">${ic('lock')}Year End Processing</a>` : '';
  else if (waiting) {
    actions = ownEntry(req) ? b('Approve and Close Month', 'primary', `disabled title="${OWN_TEXT}"`, 'shield-check')
      : can('accounts.monthend', 'approve') ? `<button type="button" data-act="month-reject" class="${btn.outline} text-destructive">${ic('x')}Reject</button>${b('Approve and Close Month', 'primary', 'data-act="month-approve"', 'shield-check')}` : '';
  } else if (can('accounts.monthend', 'add') && !isEmpty()) {
    actions = b(`Send ${period.label(me.period)} for Closing`, 'primary', `data-act="month-send" ${me.blocking.length ? 'disabled' : ''}`, 'check');
  }
  const banner = withYear ? warnLine(`${period.label(me.period)} closes with the year, on Year End Processing.`, 'info') : waiting ? (ownEntry(req) ? ownNote('this request') : warnLine(`${userName(req.enteredBy)} asked for ${period.label(req.period)} to be closed on ${dmy(req.on)}.`))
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

// what December's own checks are, and what a year needs more: the month itself, when an earlier one is still open
function yearEndChecks(f) {
  const left = 12 - Number(f.openPeriod.slice(4));
  const own = monthEndChecks(BOOK, f.id).checks;
  return left ? [{ title: `Months before December ${f.openPeriod.slice(0, 4)} still to be closed`, count: left, blocks: true, detail: `${period.label(f.openPeriod)} is the open month.`, href: 'accounts/month-end' }, ...own.filter((c) => c.key === 'waiting' || c.key === 'draft')] : own;
}
const closedYears = (f) => BOOK.periods[f.id].filter((p) => p.yearEnd).reverse();

function viewYearEnd() {
  const f = fundNow();
  const year = f.openPeriod.slice(0, 4);
  const s = surplus(BOOK, f.id, f.openPeriod);
  if (isEmpty()) return pageHeader(`Year End Processing, ${year}`, f.name) + `<div class="${CARD}">${empty('list', 'Nothing to Close', 'The year-end figures appear once the fund has postings.')}</div>`;
  const checks = yearEndChecks(f);
  const stops = checks.filter((c) => c.blocks && c.count > 0).length;
  const { lines, moved } = yearClosing(BOOK, f.id);
  const december = f.openPeriod.endsWith('12');
  const req = BOOK.monthEnd[f.id];
  const waiting = december && req && req.status === 'waiting';
  const side = moved > 0n ? 'Surplus' : moved < 0n ? 'Deficit' : '';
  let actions = '';
  if (waiting) {
    actions = ownEntry(req) ? b('Approve and Close Year', 'primary', `disabled title="${OWN_TEXT}"`, 'shield-check')
      : can('accounts.yearend', 'approve') ? `<button type="button" data-act="year-reject" class="${btn.outline} text-destructive">${ic('x')}Reject</button>${b('Approve and Close Year', 'primary', 'data-act="year-approve"', 'shield-check')}` : '';
  } else if (can('accounts.yearend', 'add')) actions = b('Update Year', 'primary', `data-act="year-send" ${stops ? 'disabled' : ''}`, 'lock');
  const banner = waiting ? (ownEntry(req) ? ownNote('this request') : warnLine(`${userName(req.enteredBy)} asked for ${year} to be closed on ${dmy(req.on)}.`))
    : stops ? warnLine(`${year} cannot be closed yet: ${plural(stops, 'check stops', 'checks stop')} it.`, 'error') : warnLine(`Nothing stops ${year} from being closed.`, 'success');
  const posts = lines.length ? docLines(lines) : empty('list', 'Nothing to Post', 'Nothing stands on the income and expense accounts, so the year closes with no document.');
  const past = closedYears(f);
  return pageHeader(`Year End Processing, ${year}`, `${f.name}: the year's surplus and the close of the year`, actions)
    + tiles([tile(`Income, ${year}`, naira(s.income), { icon: 'plus' }), tile(`Expenses, ${year}`, naira(s.expense), { icon: 'check', tone: 'blue' }), tile(s.surplus < 0n ? 'Deficit' : 'Surplus', naira(s.surplus < 0n ? -s.surplus : s.surplus), { icon: 'database', tone: 'primary', sub: december ? 'Income less expenses of the year' : 'Income less expenses, to date' })], 'grid-cols-3')
    + `<div class="space-y-4">${banner}${december ? '' : waitingLine(`The year closes with December. What is shown below is what would be posted as the books stand in ${period.label(f.openPeriod)}.`)}
      ${panel('Before the Year Is Closed', checks.map(checkRow).join(''), { pad: false })}
      ${panel('What Will Be Posted', `<p class="mb-3 text-sm text-muted-foreground">One document dated 31/12/${year}. ${side ? `The ${side.toLowerCase()} of ${naira(moved < 0n ? -moved : moved)} goes to ${esc(BOOK.acctCode(f.surplus))} ${esc(BOOK.acctName(f.surplus))}.` : ''}</p>${posts}`)}
      ${waitingLine('Closing the year closes December and opens January. Income and expenses start again at nil; every other balance goes on. A closed year is not opened again.')}
      <h2 class="pt-2 text-sm font-semibold">Closed Years</h2>${list('years', {
        rows: rowsOr(past).map((p) => ({ ...p, id: p.period })), act: 'year-open', emptyIcon: 'history', emptyTitle: 'No Year Closed Yet',
        columns: [['Year', (p) => p.period.slice(0, 4)], ['Result', (p) => esc(p.yearEnd.side || 'Neither')], ['Amount (₦)', (p) => amount(p.yearEnd.amount), NUM], ['Document No', (p) => esc(p.yearEnd.no || 'None')], ['Closed On', (p) => dmy(p.closedOn)]],
        card: (p) => ({ title: p.period.slice(0, 4), subtitle: `${p.yearEnd.side || 'Nothing to post'} · closed ${dmy(p.closedOn)}`, aside: pill('Closed', 'neutral') }),
      })}</div>`;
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
  'year-send': () => {
    const f = fundNow();
    const year = f.openPeriod.slice(0, 4);
    ask('Send the Year for Closing', `<p>Ask for ${year} of ${esc(f.name)} to be closed, with December? A second person approves it.</p>`, 'Send', () => {
      BOOK.monthEnd[f.id] = { status: 'waiting', period: f.openPeriod, enteredBy: ME.username, on: TODAY };
      changed('Year-end sent for approval.');
    });
  },
  'year-approve': () => {
    const f = fundNow();
    const req = BOOK.monthEnd[f.id];
    const year = f.openPeriod.slice(0, 4);
    if (monthEndChecks(BOOK, f.id).blocking.length) { toast('Something new stops the year from being closed. See the checks.', 'error'); return; }
    confirmIdentity(`Close ${year} of ${f.name}. Its income and expenses go to the Surplus Account, December is closed and January opens.`, 'Approve and Close', () => {
      const { lines, moved } = yearClosing(BOOK, f.id);
      const d = lines.length ? BOOK.addDoc(f.id, 'closing', `${year}-12-31`, `YEAR ${year}`, `Income and expenses of ${year} closed to ${BOOK.acctCode(f.surplus)} ${BOOK.acctName(f.surplus)}`, lines, { enteredBy: req.enteredBy, enteredOn: req.on, sentOn: req.on, approvedBy: ME.username, approvedOn: TODAY }) : null;
      BOOK.periods[f.id].push({ period: req.period, closedBy: req.enteredBy, approvedBy: ME.username, closedOn: TODAY, yearEnd: { no: d && d.no, doc: d && d.id, side: moved > 0n ? 'Surplus' : moved < 0n ? 'Deficit' : '', amount: moved < 0n ? -moved : moved } });
      f.openPeriod = period.next(req.period);
      delete BOOK.monthEnd[f.id];
      changed(d ? `${year} is closed by ${d.no}. ${openMonth(f)} is now open.` : `${year} is closed. There was nothing to post. ${openMonth(f)} is now open.`);
    });
  },
  'year-reject': () => askReason('Reject Year-End', 'The year and December stay open.', 'Reject', () => { delete BOOK.monthEnd[fundNow().id]; changed('Year-end rejected. The year stays open.', 'info'); }),
  'year-open': (el) => {
    const p = BOOK.periods[fundNow().id].find((x) => x.period === el.dataset.id);
    const d = p.yearEnd.doc && docById(p.yearEnd.doc);
    openDialog({ title: `Year ${p.period.slice(0, 4)}`, size: '2xl', foot: cancel('Close'), body: `<div class="space-y-4">${facts([['Status', 'Closed'], [p.yearEnd.side || 'Result', naira(p.yearEnd.amount)], ['Document No', p.yearEnd.no || 'None: there was nothing to post'], ['Closed By', userName(p.closedBy)], ['Approved By', userName(p.approvedBy)], ['Closed On', dmy(p.closedOn)]])}${d ? docLines(d.lines) : ''}</div>` });
  },
  'month-reject': () => askReason('Reject Month-End', 'The month stays open.', 'Reject', () => { delete BOOK.monthEnd[fundNow().id]; changed('Month-end rejected. The month stays open.', 'info'); }),
  'month-open': (el) => { const p = BOOK.periods[fundNow().id].find((x) => x.period === el.dataset.id); openDialog({ title: period.label(p.period), size: 'sm', body: facts([['Status', 'Closed'], ['Closed By', userName(p.closedBy)], ['Approved By', userName(p.approvedBy)], ['Closed On', dmy(p.closedOn)]]) + `<p class="mt-3 text-sm text-muted-foreground">Nothing can be posted to a closed month. A correction goes to the open month.</p>`, foot: cancel('Close') }); },
});
