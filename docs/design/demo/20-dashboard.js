/* Dashboard: the fund's figures, what waits for a second person, this month's payroll and the latest postings. */
const touchesFund = (bt, fund) => classifyBatch(BOOK, bt).lines.some((l) => l.state === 'matched' && l.map.fund === fund);

// everything in this fund that waits for a second person
function waitingItems(fund) {
  const items = [];
  BOOK.docs.filter((d) => d.fund === fund && d.status === 'waiting').forEach((d) => items.push({ title: `${KINDS[d.kind]} ${d.no}`, sub: aboutMe(d) ? `About you: ${d.narration}` : d.narration, value: naira(sum(d.lines, (l) => l.dr)), by: d.enteredBy, act: 'doc-open', id: d.id }));
  BOOK.batches.filter((x) => x.status === 'waiting' && touchesFund(x, fund)).forEach((x) => items.push({ title: `Payroll · ${className(x.cls)}`, sub: `${period.label(x.period)} payroll month`, value: naira(sum(postingFor(BOOK, x).filter((p) => p.fund === fund), (p) => p.total)), by: x.takenBy, href: `payroll/batch/${x.id}` }));
  BOOK.rates.filter((r) => r.fund === fund && r.status === 'waiting').forEach((r) => items.push({ title: 'Contribution amounts', sub: `From ${period.label(r.from)}`, value: '', by: r.enteredBy, href: 'contributions/rates' }));
  const me = BOOK.monthEnd[fund];
  if (me && me.status === 'waiting') items.push(me.period.endsWith('12') ? { title: 'Year End Processing', sub: `Close ${me.period.slice(0, 4)}`, value: '', by: me.enteredBy, href: 'accounts/year-end' } : { title: 'Month End Processing', sub: `Close ${period.label(me.period)}`, value: '', by: me.enteredBy, href: 'accounts/month-end' });
  const op = BOOK.openings[fund];
  if (op && op.status === 'waiting') items.push({ title: 'Open Balance', sub: op.file, value: '', by: op.enteredBy, href: 'accounts/opening' });
  if (fund === SCHOOL_FUND) schoolWaiting().forEach((w) => items.push({ ...w, act: 'sch-waiting', id: w.href, href: '' }));
  return items.concat(benefitsWaiting(fund));
}

const rowLink = (inner, { act, id, href }) => {
  const cls = 'flex w-full items-center gap-3 border-t border-border px-4 py-2.5 text-left first:border-t-0 hover:bg-subtle';
  return href ? `<a href="#${href}" class="${cls}">${inner}${ic('chevron-right', 'icon flex-none text-muted-foreground')}</a>` : `<button type="button" data-act="${act}" data-id="${id}" class="${cls}">${inner}${ic('chevron-right', 'icon flex-none text-muted-foreground')}</button>`;
};
const rowText = (title, sub, value, face = '') => `${face}<span class="min-w-0 flex-1"><b class="block truncate text-sm font-semibold">${esc(title)}</b><span class="block truncate text-xs text-muted-foreground">${esc(sub)}</span></span>${value ? `<span class="whitespace-nowrap text-sm font-medium tabular-nums">${esc(value)}</span>` : ''}`;

function viewDashboard() {
  const f = fundNow();
  if (isEmpty()) return pageHeader('Dashboard') + `<div class="${CARD} overflow-hidden">${empty('layout-dashboard', 'Nothing to Show Yet', 'Figures appear here once the accounting modules are in use.')}</div>`;
  const fig = dashboardFigures(BOOK, f.id);
  const canSee = can('accounts.documents');
  const head = pageHeader('Dashboard', `${f.name} · open month ${openMonth()}`);
  if (!canSee && can('school.home')) {
    const items = schoolWaiting();
    return pageHeader('Dashboard', `${SCHEME_NAME} · ${termLabel(currentTerm(BOOK))}`) + schoolTiles()
      + panel('Waiting for Approval', items.length ? waitingList(items) : empty('circle-check', 'Nothing Is Waiting'), { pad: false });
  }
  if (!canSee) return head + `<div class="${CARD} overflow-hidden">${empty('layout-dashboard', 'Nothing for Your Role Yet', 'The figures of your own module appear here when it is built.')}</div>`;
  const noBooks = !BOOK.docs.some((d) => d.fund === f.id);
  const t = tiles([
    tile('Cash at Bank and Trustee', naira(fig.cash), { icon: 'database', sub: `${f.name}, to date`, href: 'accounts/trial-balance' }),
    f.id === SCHOOL_FUND ? tile('Premiums Owed', naira(totalUnder(balances(BOOK, f.id), '1420')), { icon: 'graduation-cap', tone: 'blue', sub: 'Charged, not yet received', href: can('school.payments') ? 'school/payments' : 'accounts/trial-balance' }) : f.contribution ? tile("Members' Contributions", naira(fig.contributions), { icon: 'users', tone: 'blue', sub: 'Held for members', href: 'contributions/monthly' }) : tile('Loans to Members', naira(fig.loans), { icon: 'users', tone: 'blue', sub: 'Still to be repaid', href: 'members' }),
    tile('Surplus This Year', naira(fig.surplus), { icon: 'sliders-horizontal', tone: 'primary', sub: 'Income less expenses, 2026', href: 'accounts/year-end' }),
    tile('Waiting for Approval', String(waitingItems(f.id).length), { icon: 'shield-check', tone: 'red', sub: 'Needs a second person' }),
  ]);
  const said = f.contribution && yearLine(BOOK, f.id) ? `<div class="mb-4">${warnLine(yearLine(BOOK, f.id), 'info')}</div>` : '';
  if (noBooks) {
    return head + t + said + `<div class="${CARD} overflow-hidden">${empty('upload', 'Open Balance Is Not Loaded', `${f.name} has no balances yet. Load them before anything is posted.`)}<div class="flex justify-center pb-8"><a href="#accounts/opening" class="${btn.primary}">${ic('upload')}Opening Balances</a></div></div>`;
  }
  const waiting = waitingItems(f.id);
  const waitingPanel = panel('Waiting for Approval', waiting.length
    ? waiting.map((w) => rowLink(rowText(`${w.title}`, `${w.sub} · entered by ${w.by === ME.username ? 'you' : userName(w.by)}`, w.value, avatar(userName(w.by), 'h-8 w-8 text-2xs', 'ring-0', userPhoto(USERS.find((u) => u.username === w.by)))), w)).join('')
    : empty('circle-check', 'Nothing Is Waiting'), { pad: false });
  const months = BOOK.batches.filter((x) => x.period === f.openPeriod);
  const count_ = (...s) => months.filter((x) => s.includes(x.status)).length;
  const payrollPanel = panel(`Payroll, ${openMonth()}`, `<div class="grid grid-cols-2 gap-3 p-4">${[['Ready to Take In', count_('ready'), 'info'], ['Being Checked', count_('taken', 'waiting'), 'warning'], ['Posted', count_('posted'), 'success'], ['Not Published', count_('unpublished'), 'neutral']].map(([k, v, tone]) => `<div class="rounded-card border border-border/70 p-3"><div class="text-2xl font-bold tabular-nums">${v}</div>${pill(k, tone)}</div>`).join('')}</div>
    ${fig.unmatchedCodes.length ? `<a href="#payroll/codes" class="flex items-center gap-2 border-t border-border bg-warning-soft px-4 py-2.5 text-sm text-warning">${ic('triangle-alert', 'icon flex-none')}<span class="min-w-0 flex-1">${plural(fig.unmatchedCodes.length, 'pay code is', 'pay codes are')} not matched yet: ${esc(fig.unmatchedCodes.join(', '))}</span>${ic('chevron-right', 'icon flex-none')}</a>` : ''}`,
  { pad: false, actions: can('payroll.months') ? `<a href="#payroll/months" class="${btn.ghost}">Open</a>` : '' });
  const schoolTerm = currentTerm(BOOK);
  const charges = chargeFigures(BOOK, { session: schoolTerm.session, term: schoolTerm.term });
  const schoolPanel = panel(`School, ${termLabel(schoolTerm)}`, facts([['Charge Due', naira(charges.due)], ['Received', naira(charges.received)], ['Still Owed', naira(charges.owed)], ['Students Charged', String(charges.count)]]), { actions: can('school.home') ? `<a href="#school" class="${btn.ghost}">Open</a>` : '' });
  const recent = BOOK.docs.filter((d) => d.fund === f.id && (d.status === 'posted' || d.status === 'reversed')).sort((a, b2) => b2.date.localeCompare(a.date) || b2.id - a.id).slice(0, 6);
  const recentPanel = panel('Latest Postings', recent.map((d) => rowLink(rowText(`${d.no} · ${d.narration}`, `${dmy(d.date)} · ${KINDS[d.kind]}`, naira(sum(d.lines, (l) => l.dr))), { act: 'doc-open', id: d.id })).join(''), { pad: false, actions: `<a href="#accounts/documents" class="${btn.ghost}">All Documents</a>` });
  const me = monthEndChecks(BOOK, f.id);
  const closePanel = panel(`Month End Processing, ${openMonth()}`, `<p class="text-sm">${me.blocking.length ? `${plural(me.blocking.length, 'check still stops', 'checks still stop')} the month from being closed.` : 'Nothing stops the month from being closed.'}</p>
    <ul class="mt-2 space-y-1.5 text-sm">${me.blocking.map((c) => `<li class="flex items-start gap-2">${ic('circle-alert', 'icon mt-0.5 flex-none text-warning')}<span>${esc(c.title)}: ${c.count}</span></li>`).join('')}</ul>`, { actions: can('accounts.monthend') ? `<a href="#accounts/month-end" class="${btn.ghost}">Open</a>` : '' });
  return head + t + said + `<div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1"><div class="min-w-0 space-y-4">${waitingPanel}${closePanel}</div><div class="min-w-0 space-y-4">${f.id === SCHOOL_FUND ? schoolPanel : payrollPanel}${recentPanel}</div></div>`;
}
