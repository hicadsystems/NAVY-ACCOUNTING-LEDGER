/*
 * The payroll link. Payroll publishes a month for each class; the ledger reads it (never writes to payroll),
 * matches each line to a member and a pay code to a fund, shows what does not agree and what it would post, and
 * posts when a second person approves. A class has one month: each pay code comes from IPPIS or from the Navy, as payroll says,
 * and a line of the other is held out and named.
 */
const batchById = (id) => BOOK.batches.find((x) => x.id === Number(id));
const batchFor = (p, cls) => BOOK.batches.find((x) => x.period === p && x.cls === cls);
const BATCH = { unpublished: ['Not Published', 'neutral'], ready: ['Ready to Take In', 'info'], taken: ['Being Checked', 'warning'], waiting: ['Waiting for Approval', 'warning'], posted: ['Posted', 'success'] };
function batchPill(x) {
  if (x.reversal) return pill('Reversal Waiting', 'warning');
  if (x.withdrawn) return pill('Withdrawn by Payroll', 'error');
  if (x.correction) return pill('Changed by Payroll', 'error');
  return pill(BATCH[x.status][0], BATCH[x.status][1]);
}
const monthName = (x) => `${className(x.cls)}, ${period.label(x.period)}`;
const partsText = ({ navy, ippis }) => `Navy ${naira(navy)} · IPPIS ${naira(ippis)}`;
const HELD = { elsewhere: 'Missing Where It Should Be', ignored: 'Not for the Ledger', both: 'Has the Line That Counts Too' };
const whyHeld = (l) => (l.state === 'both' ? `This code comes from ${l.says ? 'IPPIS' : 'the Navy'}, and this person has it there.` : l.state === 'elsewhere' ? `This code comes from ${l.says ? 'IPPIS, and IPPIS' : 'the Navy, and the Navy'} has no line for this person.` : '');
const batchTotals = (x) => {
  const c = classifyBatch(BOOK, x);
  const of = (...s) => c.lines.filter((l) => s.includes(l.state));
  return { ...c, all: c.lines, total: sum(c.lines, (l) => l.amount), matched: of('matched'), unmatched: of('member'), codes: of('code'), held: Object.keys(HELD).flatMap((s) => of(s)), elsewhere: of('elsewhere'), parts: partsOf(of('matched')), ippis: c.lines.filter((l) => l.from === 'ippis'), matchedTotal: sum(of('matched'), (l) => l.amount), outTotal: sum(c.lines.filter((l) => l.state !== 'matched'), (l) => l.amount), short: c.differences.filter((d) => d.state === 'short'), over: c.differences.filter((d) => d.state === 'over'), twice: c.twice };
};

// ---- the months -----------------------------------------------------------------------------------------
function monthBox(p, c) {
  const x = batchFor(p, c.id);
  const t = !x || x.status === 'unpublished' ? null : batchTotals(x);
  const inner = `<span class="flex w-full flex-wrap items-center justify-between gap-2"><span class="text-sm font-semibold" role="heading" aria-level="3">${esc(c.name)}</span>${x ? batchPill(x) : pill('No One in This Class', 'neutral')}</span>
    ${t ? `<span class="block break-words text-xl font-bold tabular-nums">${naira(t.matchedTotal)}</span><span class="block text-xs text-muted-foreground">${partsText(t.parts)}</span>${t.noIppis ? '<span class="block text-xs font-semibold text-warning">No IPPIS lines yet</span>' : ''}` : ''}
    <span class="block text-xs text-muted-foreground">${t ? `${plural(t.all.length, 'line')} in payroll` : x ? 'Payroll has not published this month.' : ''}</span>`;
  const cls = 'flex h-full w-full min-w-0 flex-col gap-1.5 rounded-card border border-border/70 bg-card px-4 py-3 text-left';
  if (!t) return `<div class="${cls}">${inner}</div>`;
  if (x.status === 'ready') return `<button type="button" data-act="batch-take" data-id="${x.id}" class="${cls} hover:bg-subtle">${inner}<span class="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-secondary">${ic('download')}${can('payroll.months', 'add') ? 'Take In' : 'Look'}</span></button>`;
  return `<a href="#payroll/batch/${x.id}" class="${cls} hover:bg-subtle">${inner}</a>`;
}
function viewMonths() {
  const p = state.ui.payMonth || '202612';
  const months = isEmpty() ? [] : BOOK.batches.filter((x) => x.period === p);
  const n = (...s) => months.filter((x) => s.includes(x.status)).length;
  const summary = months.length ? tiles([
    tile('Ready to Take In', String(n('ready')), { icon: 'download', tone: 'blue' }),
    tile('Being Checked', String(n('taken', 'waiting')), { icon: 'eye', tone: 'red', sub: `${n('waiting')} waiting for approval` }),
    tile('Posted', String(n('posted')), { icon: 'check' }),
    tile('Not Published', String(n('unpublished')), { icon: 'history', tone: 'primary' }),
  ]) : '';
  // before anybody has looked at payroll: said once, over quiet boxes
  const boxes = isEmpty()
    ? `<div class="${CARD} mb-4 flex flex-wrap items-center justify-between gap-3 p-4"><p class="min-w-0 text-sm">Payroll has not been looked at for ${period.label(p)} yet, so what it has is not known.</p>${bIf('payroll.months', 'add', 'Look at Payroll', 'primary', 'data-act="pay-look"', 'refresh-cw')}</div>
      <div class="grid grid-cols-2 gap-3 xl:grid-cols-3 phone:grid-cols-1">${CLASSES.map((c) => `<div class="rounded-card border border-dashed border-border px-4 py-3 text-sm font-semibold text-muted-foreground">${esc(c.name)}</div>`).join('')}</div>`
    : `<div class="grid grid-cols-2 gap-3 xl:grid-cols-3 phone:grid-cols-1">${CLASSES.map((c) => monthBox(p, c)).join('')}</div>`;
  return pageHeader('Payroll Months', `What payroll has published for ${period.label(p)}, and where each stands`)
    + filterRow(picker('payMonth', monthOptions([...MONTHS].reverse()), p, 'Month'))
    + summary + `${boxes}
    <div class="mt-4">${waitingLine('A month posts for every fund its lines belong to, once for each class and month.')}</div>`;
}

// taking a month in reads it from payroll: a moment of waiting, then the batch
function takeIn(x) {
  const t = batchTotals(x);
  if (!can('payroll.months', 'add')) {
    openDialog({ title: 'Ready to Take In', size: 'sm', body: facts([['Month', monthName(x)], ['Published', dmy(x.published)], ['Lines', String(t.all.length)], ['For the Ledger', naira(t.matchedTotal)], ['From the Navy', naira(t.parts.navy)], ['From IPPIS', t.noIppis ? 'No lines yet' : naira(t.parts.ippis)]]), foot: cancel('Close') });
    return;
  }
  ask('Take In Payroll Month', `<p>Read ${esc(monthName(x))} from payroll? Nothing is posted until it has been checked and approved.</p>${t.noIppis ? warnLine(`No IPPIS lines for ${period.label(x.period)} yet. What comes from IPPIS is not in this month until they come. Wait for them, or take the month in now and add them later.`) : ''}${facts([['Published', dmy(x.published)], ['Package', x.package], ['Lines', String(t.all.length)]])}`, t.noIppis ? 'Take In Without IPPIS' : 'Take In', () => {
    openDialog({ title: 'Taking In', size: 'sm', body: `<div class="flex flex-col items-center gap-3 py-6 text-center" role="status">${ic('loader-circle', 'icon h-8 w-8 animate-spin text-brand')}<p class="text-sm">Reading ${plural(t.all.length, 'line')} from payroll and matching them.</p></div>` });
    setTimeout(() => {
      Object.assign(x, { status: 'taken', takenBy: ME.username, takenOn: TODAY });
      closeDialog();
      state.ui.batchTab = 'matched';
      location.hash = `#payroll/batch/${x.id}`;
      toast(`${plural(t.all.length, 'line')} taken in.`);
    }, 900);
  });
}

// ---- one month taken in ---------------------------------------------------------------------------------
const lineCols = () => [['Service Number', (l) => `<span class="font-mono text-xs">${esc(l.svc)}</span>${l.former ? ` ${pill('Former Number', 'info')}` : ''}`], ['Name in Payroll', (l) => `<span class="block max-w-[16rem] truncate">${esc(l.name)}</span>`], ['Pay Code', (l) => `<span class="font-mono text-xs">${l.code}</span> ${esc((BOOK.payCodes.find((c) => c.code === l.code) || {}).desc || '')}`], ['From', (l) => FROM[l.from]], ['Amount (₦)', (l) => amount(l.amount), NUM]];
const lineRows = (lines, x) => lines.filter((l) => !state.ui.lineFrom || l.from === state.ui.lineFrom).filter((l) => matches('batch', l.svc, l.name, l.code, l.member ? memberFull(l.member) : '')).map((l) => ({ ...l, id: `${x.id}-${l.n}` }));
const lineCard = (aside) => (l) => ({ title: `${l.svc} · ${l.name}`, subtitle: `${l.code} ${(BOOK.payCodes.find((c) => c.code === l.code) || {}).desc || ''} · ${FROM[l.from]} · ${amount(l.amount)}`, aside: aside ? aside(l) : '' });

function batchList(x, t, tab) {
  const open = x.status === 'taken' && can('payroll.months', 'add');
  const tool = (rows) => filterRow(picker('lineFrom', [['', 'Navy and IPPIS'], ['navy', 'Navy'], ['ippis', 'IPPIS']], state.ui.lineFrom || '', 'From')) + toolbar('batch', 'Search number, name or code', rows.length, ['line', 'lines']);
  if (tab === 'matched') {
    const rows = lineRows(t.matched, x);
    return tool(rows) + list('batch', { rows, act: 'line-open', emptyIcon: 'list', emptyTitle: 'No Matched Lines', columns: [...lineCols(), ['Fund', (l) => esc(BOOK.fund(l.map.fund).name)], ['', (l) => (l.former ? '' : l.manual ? pill('Matched by Hand', 'info') : ''), 'text-right']], card: lineCard((l) => (l.former ? pill('Former Number', 'info') : '')) });
  }
  if (tab === 'unmatched') {
    const rows = lineRows(t.unmatched, x);
    return `<p class="mb-3 text-sm text-muted-foreground">Payroll lines whose service number is no member’s. ${open ? 'Match each to a member, or leave it: a line left unmatched is not posted.' : 'A line left unmatched is not posted.'}</p>${tool(rows)}`
      + list('batch', { rows, act: 'line-open', emptyIcon: 'circle-check', emptyTitle: 'Every Line Is Matched', columns: [...lineCols(), ['', () => (open ? `<span class="${btn.ghost}">${ic('user')}Match</span>` : ''), 'text-right']], card: lineCard(() => pill('No Member', 'error')) })
      + `<div class="mt-3">${waitingLine('Waiting for an answer: what happens to money payroll deducted for someone who is not a member.')}</div>`;
  }
  if (tab === 'codes') {
    const rows = lineRows(t.codes, x);
    return `<p class="mb-3 text-sm text-muted-foreground">Lines whose pay code is not matched to a fund yet. <a class="font-semibold text-secondary underline underline-offset-2" href="#payroll/codes">Match the codes</a> and they move to Matched.</p>${tool(rows)}`
      + list('batch', { rows, act: 'line-open', emptyIcon: 'circle-check', emptyTitle: 'Every Code Is Matched', columns: [...lineCols(), ['', () => pill('Code Not Matched', 'warning'), 'text-right']], card: lineCard(() => pill('Code', 'warning')) });
  }
  if (tab === 'short' || tab === 'over') {
    const rows = t[tab].filter((d) => matches('batch', d.member.svc, memberFull(d.member), d.code)).map((d, i) => ({ ...d, id: String(d.member.id), i }));
    return `<p class="mb-3 text-sm text-muted-foreground">${tab === 'short' ? 'Members payroll took less from than expected, or nothing.' : 'Members payroll took more from than expected.'} What was taken is what posts.</p>`
      + toolbar('batch', 'Search number, name or code', rows.length, ['member', 'members'])
      + list('batch', { rows, act: 'contrib-member', emptyIcon: 'circle-check', emptyTitle: tab === 'short' ? 'Nothing Is Short' : 'Nothing Is Over', columns: [['Service Number', (d) => `<span class="font-mono text-xs">${esc(d.member.svc)}</span>`], ['Full Name', (d) => esc(memberName(d.member))], ['Pay Code', (d) => `<span class="font-mono text-xs">${d.code}</span>`], ['Expected (₦)', (d) => amount(d.expected), NUM], ['Received (₦)', (d) => amount(d.received) || '0.00', NUM], [tab === 'short' ? 'Short By (₦)' : 'Over By (₦)', (d) => amount(d.difference < 0n ? -d.difference : d.difference), NUM]], card: (d) => ({ title: memberName(d.member), subtitle: `${d.member.svc} · ${d.code} · expected ${amount(d.expected)}, received ${amount(d.received) || '0.00'}`, aside: `<span class="whitespace-nowrap text-sm font-semibold tabular-nums">${amount(d.difference < 0n ? -d.difference : d.difference)}</span>` }) })
      + `<div class="mt-3">${waitingLine('Waiting for an answer: whether an amount that is short or over is made good in a later month.')}</div>`;
  }
  if (tab === 'twice') {
    const rows = t.twice.filter((d) => matches('batch', d.member.svc, memberFull(d.member), d.code)).map((d) => ({ ...d, id: String(d.member.id) }));
    const where = (d) => inWords(d.others.map((x) => period.label(x)));
    return '<p class="mb-3 text-sm text-muted-foreground">Members something came from in this month and in another month of the year. Payroll deducted it, so it is posted; what is wrong is put right in payroll.</p>'
      + toolbar('batch', 'Search number, name or code', rows.length, ['member', 'members'])
      + list('batch', { rows, act: 'contrib-member', emptyIcon: 'circle-check', emptyTitle: 'Nobody Is Collected Twice', columns: [['Service Number', (d) => `<span class="font-mono text-xs">${esc(d.member.svc)}</span>`], ['Full Name', (d) => esc(memberName(d.member))], ['Fund', (d) => esc(BOOK.fund(d.fund).name)], ['Collected in', where], ['Now (₦)', (d) => amount(d.came), NUM], ['In the Year (₦)', (d) => amount(d.received), NUM]], card: (d) => ({ title: memberName(d.member), subtitle: `${d.member.svc} · ${BOOK.fund(d.fund).name} · ${where(d)}`, aside: amount(d.came) }) });
  }
  if (tab === 'left') {
    const rows = lineRows(t.held, x);
    const tone = (l) => pill(HELD[l.state], l.state === 'ignored' || l.state === 'both' ? 'neutral' : 'warning');
    return `<p class="mb-3 text-sm text-muted-foreground">Lines that are not posted, each with why.</p>${tool(rows)}`
      + list('batch', { rows, act: 'line-open', emptyIcon: 'list', emptyTitle: 'Nothing Left Out', columns: [...lineCols(), ['Why', tone]], card: lineCard(tone) });
  }
  return postingView(x, t);
}

function postingView(x, t) {
  const posted = x.status === 'posted';
  const docs = posted ? x.docs.map(docById) : postingFor(BOOK, x);
  if (!docs.length) return `<div class="${CARD}">${posted ? empty('file-text', 'Nothing Was Posted', 'No line of this month was for the ledger.') : empty('file-text', 'Nothing to Post', 'No line is matched yet.')}</div>`;
  return `<p class="mb-3 text-sm text-muted-foreground">${posted ? 'What was posted: one document for each fund.' : 'What approving will post: one balanced document for each fund, all of them or none.'}</p>
    ${docs.map((d) => panel(`${BOOK.fund(d.fund).name}${posted ? `, ${d.no}` : ''}`, `${docLines(d.lines)}`, { cls: 'mb-4', actions: posted ? `<button type="button" data-act="doc-open" data-id="${d.id}" class="${btn.ghost}">${ic('eye')}Open</button>` : pill('Not Posted Yet', 'neutral') })).join('')}
    ${posted ? '' : waitingLine('Waiting for an answer: the accounts a payroll month posts to. This design debits the fund’s NHQ trustee account and credits each member’s account.')}`;
}

function ippisPanel(x, t) {
  if (!t.ippis.length) return ''; // no total is asked for when there is no IPPIS line
  const ours = sum(t.ippis, (l) => l.amount);
  const gap = x.ippisTotal === null ? null : x.ippisTotal - ours;
  const may = x.status === 'taken' && can('payroll.months', 'add');
  const figure = (k, v) => `<div class="min-w-0"><div class="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">${k}</div><div class="break-words text-xl font-bold tabular-nums">${v}</div></div>`;
  return panel('IPPIS Total', `<div class="grid grid-cols-3 gap-4 phone:grid-cols-1">${figure('On the IPPIS Schedule', x.ippisTotal === null ? 'Not Entered' : naira(x.ippisTotal))}${figure('Total of the IPPIS Lines', naira(ours))}${figure('Gap', gap === null ? '-' : naira(gap < 0n ? -gap : gap))}</div>
    <div class="mt-3">${gap === null ? warnLine('Enter the total on the IPPIS schedule, so it can be compared with the IPPIS lines.') : gap === 0n ? warnLine('The total on the schedule agrees with the IPPIS lines.', 'success') : warnLine(`The schedule is ${naira(gap < 0n ? -gap : gap)} ${gap > 0n ? 'more' : 'less'} than the IPPIS lines. Find out why before approving.`, 'error')}</div>
    ${gap !== null && gap !== 0n ? `<div class="mt-2">${waitingLine('Waiting for an answer: whether a gap stops the month from being posted.')}</div>` : ''}`,
  { cls: 'mb-4', actions: may ? b(x.ippisTotal === null ? 'Enter Total' : 'Change', 'ghost', `data-act="ippis-total" data-id="${x.id}"`, 'pencil') : '' });
}

function changePanel(x) {
  if (!x.correction && !x.withdrawn && !x.reversal) return '';
  let body = '';
  if (x.correction) {
    body = `${warnLine(`Payroll changed this month on ${dmy(x.correction.on)}, after it was posted. The books still show what was posted.`, 'error')}<div class="mt-3">${lineTable({
      columns: [['Service Number', (c) => `<span class="font-mono text-xs">${c.svc}</span>`], ['Full Name', (c) => esc(c.name)], ['Code', (c) => `<span class="font-mono text-xs">${c.code}</span>`], ['Posted (₦)', (c) => amount(c.was), 'num'], ['Now in Payroll (₦)', (c) => amount(c.now) || '0.00', 'num']],
      rows: x.correction.changes, phone: (c) => ({ title: `${c.svc} · ${c.name}`, subtitle: c.code, amounts: [['Posted', amount(c.was)], ['Now in Payroll', amount(c.now) || '0.00']] }),
    })}</div>`;
  } else if (x.withdrawn) {
    body = warnLine(`Payroll withdrew this month on ${dmy(x.withdrawn.on)}. ${x.withdrawn.reason} The books still show what was posted.`, 'error');
  }
  let acts = '';
  if (x.reversal) {
    const own = ownEntry(x.reversal);
    body += `<div class="mt-3">${own ? ownNote('this reversal') : warnLine(`${userName(x.reversal.enteredBy)} asked for this month to be reversed. Reason: ${x.reversal.reason}`)}</div>`;
    acts = own ? b('Approve Reversal', 'primary', `disabled title="${OWN_TEXT}"`, 'shield-check')
      : can('payroll.months', 'approve') ? `<button type="button" data-act="batch-rev-reject" data-id="${x.id}" class="${btn.outline} text-destructive">${ic('x')}Reject</button>${b('Approve Reversal', 'primary', `data-act="batch-rev-approve" data-id="${x.id}"`, 'shield-check')}` : '';
  } else if (can('payroll.months', 'add')) {
    acts = b('Reverse This Month', 'primary', `data-act="batch-reverse" data-id="${x.id}"`, 'rotate-ccw');
  }
  return panel(x.correction ? 'Changed by Payroll' : x.withdrawn ? 'Withdrawn by Payroll' : 'Reversal', `${body}<div class="mt-3">${waitingLine('Waiting for an answer: how a change payroll makes after posting is put right. This design reverses the month into the open month and takes it in again.')}</div>${acts ? `<div class="mt-3 flex flex-wrap justify-end gap-2">${acts}</div>` : ''}`, { cls: 'mb-4' });
}

// whoever is collected from a second time in the year, fund by fund: said on the page, and to the person who approves
const twiceIn = (x, t) => BOOK.funds.map((f) => ({ f, rows: t.twice.filter((d) => d.fund === f.id) })).filter((y) => y.rows.length).map(({ f, rows }) => `${f.name}: ${twiceText(rows, x.period)}`);

function viewBatch(id) {
  const x = isEmpty() ? null : batchById(id);
  if (!x || x.status === 'ready' || x.status === 'unpublished') {
    return pageHeader('Payroll Month') + `<div class="${CARD} overflow-hidden">${empty('download', 'Nothing Taken In', 'Take the month in from the list of payroll months.')}<div class="flex justify-center pb-8"><a href="#payroll/months" class="${btn.primary}">Payroll Months</a></div></div>`;
  }
  const t = batchTotals(x);
  const again = twiceIn(x, t);
  const tabs = [...(t.twice.length ? [['twice', 'Collected Twice', t.twice.length]] : []), ['matched', 'Matched', t.matched.length], ['unmatched', 'Unmatched', t.unmatched.length], ['short', 'Short', t.short.length], ['over', 'Over', t.over.length], ['codes', 'Unknown Codes', t.codes.length], ['left', 'Left Out', t.held.length], ['posting', 'Posting', 0]];
  const tab = tabNow('batchTab', tabs);
  let actions = '';
  if (x.status === 'taken' && can('payroll.months', 'add')) {
    actions = `<button type="button" data-act="batch-discard" data-id="${x.id}" class="${btn.outline}">${ic('x')}Discard</button>` + b('Send for Approval', 'primary', `data-act="batch-send" data-id="${x.id}" ${t.matched.length ? '' : 'disabled'}`, 'check');
  } else if (x.status === 'waiting') {
    actions = ownEntry({ enteredBy: x.takenBy }) ? b('Approve and Post', 'primary', `disabled title="${OWN_TEXT}"`, 'shield-check')
      : can('payroll.months', 'approve') ? `<button type="button" data-act="batch-reject" data-id="${x.id}" class="${btn.outline} text-destructive">${ic('x')}Reject</button>${b('Approve and Post', 'primary', `data-act="batch-approve" data-id="${x.id}"`, 'shield-check')}` : '';
  }
  actions += b('Print Summary', 'blue', `data-act="batch-print" data-id="${x.id}"`, 'printer');
  const banner = x.status === 'waiting' && x.takenBy === ME.username ? `<div class="mb-4">${ownNote('this month')}</div>`
    : x.status === 'taken' && x.rejected ? `<div class="mb-4">${warnLine(`Rejected by ${userName(x.rejected.by)}: ${x.rejected.reason}`, 'error')}</div>` : '';
  const info = panel('From Payroll', `<div class="grid grid-cols-2 gap-x-6 phone:grid-cols-1">${facts([['Published', dmy(x.published)], ['Package', x.package], ['From the Navy', `${plural(t.all.length - t.ippis.length, 'line')}`], ['From IPPIS', plural(t.ippis.length, 'line')]])}${facts([['Taken In By', signedAt(x.takenBy, x.takenOn)], ['Sent for Approval', dmy(x.sentOn)], ['Approved and Posted By', x.status === 'posted' ? signedAt(x.approvedBy, x.approvedOn) : '']])}</div>`, { cls: 'mb-4' });
  return `<a href="#payroll/months" class="mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:h-tap">${ic('arrow-left')}Payroll Months</a>`
    + pageHeader(monthName(x), '', actions)
    + `<div class="-mt-2 mb-4">${batchPill(x)}</div>` + banner
    + again.map((s) => `<div class="mb-4">${warnLine(`${s} It is not held out: payroll deducted it.`, 'error')}</div>`).join('')
    + (t.noIppis ? `<div class="mb-4">${warnLine(`This month was taken in before payroll had any IPPIS lines for ${period.label(x.period)}. When they come, the new lines are taken in and posted as a supplement.`)}</div>` : '')
    + (t.elsewhere.length ? `<div class="mb-4">${warnLine(`${plural(t.elsewhere.length, 'line is', 'lines are')} missing where payroll says the code comes from. Nothing is posted for ${t.elsewhere.length === 1 ? 'it' : 'them'}: see Left Out.`)}</div>` : '')
    + changePanel(x)
    + tiles([
      tile('Lines', String(t.all.length), { icon: 'list', tone: 'blue', sub: `${t.all.length - t.ippis.length} from the Navy, ${t.ippis.length} from IPPIS` }),
      tile(x.status === 'posted' ? 'Posted' : 'To Be Posted', naira(t.matchedTotal), { icon: 'check', sub: partsText(t.parts) }),
      tile('Not Posted', naira(t.outTotal), { icon: 'triangle-alert', tone: 'red', sub: plural(t.all.length - t.matched.length, 'line') }),
      tile('Short and Over', String(t.short.length + t.over.length), { icon: 'sliders-horizontal', tone: 'primary', sub: `${t.short.length} short, ${t.over.length} over` }),
    ])
    + ippisPanel(x, t) + info + inTabs('batchTab', tabs) + batchList(x, t, tab);
}

function lineDialog(x, l) {
  const open = x.status === 'taken' && can('payroll.months', 'add') && (l.state === 'member' || l.manual);
  const code = BOOK.payCodes.find((c) => c.code === l.code) || {};
  const goes = l.state === 'matched' ? `${BOOK.fund(l.map.fund).name}, ${l.map.type === 'loan' ? 'loan repayment' : 'contribution'}` : l.state === 'ignored' ? 'Not for the ledger' : 'Not posted';
  openDialog({
    title: 'Payroll Line', size: 'md',
    body: `<div class="space-y-4">${facts([['Service Number in Payroll', l.svc], ['Name in Payroll', l.name], ['Pay Code', `${l.code} ${code.desc || ''}`], ['Amount', naira(l.amount)], ['From', FROM[l.from]], ['Personnel', l.member ? `${l.member.svc} · ${memberName(l.member)}` : ''], ['Goes To', goes]])}
      ${l.former ? warnLine(`Payroll used a former number. It matched ${l.member.svc}.`, 'success') : ''}
      ${whyHeld(l) ? warnLine(whyHeld(l)) : ''}
      ${l.manual ? `<p class="text-sm text-muted-foreground">Matched by hand by ${esc(userName(l.manual.by))}.</p>` : ''}
      ${open && l.state === 'member' ? field('Match to Personnel', searchSelect('line-member', 'member', ''), { hint: 'This line only. To change the number for good, use Change Number on the member.' }) : ''}</div>`,
    foot: open ? (l.manual ? cancel('Close') + b('Undo the Match', 'primary', `data-act="line-unmatch" data-id="${x.id}" data-n="${l.n}"`, 'rotate-ccw') : cancel() + b('Match', 'primary', `data-act="line-match" data-id="${x.id}" data-n="${l.n}"`, 'check')) : cancel('Close'),
  });
}

// ---- pay codes ------------------------------------------------------------------------------------------
const says = (v) => (v ? 'Yes' : 'No');
const codeSays = (c) => (c.ippisIn ? 'By Class' : says(c.ippis));
const codeSaysAll = (c) => (c.ippisIn ? { html: CLASSES.map((k) => `${esc(k.name)}: ${says(throughIppis(c, k.id))}`).join('<br>') } : says(c.ippis));
const codeTarget = (c) => (c.map === 'ignore' ? 'Not for the ledger' : c.map ? `${BOOK.fund(c.map.fund).name}: ${c.map.type === 'loan' ? 'Loan Repayment' : c.map.arrears ? 'Contribution (arrears)' : 'Contribution'}` : 'Not Matched');
function viewCodes() {
  const inMonth = (code) => BOOK.batches.filter((x) => x.period === '202612' && x.status !== 'unpublished').flatMap((x) => x.lines).filter((l) => l.code === code);
  // those in use, matched, or with money in the month; the others when they are asked for
  const rows = rowsOr(BOOK.payCodes).filter((c) => !c.inactive || c.map || inMonth(c.code).length || state.ui.inactiveCodes).filter((c) => matches('codes', c.code, c.desc, codeTarget(c))).map((c) => ({ ...c, id: c.code, lines: inMonth(c.code) }))
    .sort((a, b2) => (a.map ? 1 : 0) - (b2.map ? 1 : 0) || a.code.localeCompare(b2.code));
  const open = rows.filter((r) => !r.map && (!r.inactive || r.lines.length)).length;
  const pillFor = (c) => (c.map === 'ignore' ? pill('Left Out', 'neutral') : c.map ? pill('Matched', 'success') : pill('Not Matched', 'error'));
  return pageHeader('Pay Codes', 'Which payroll deduction belongs to which fund')
    + (open ? `<div class="mb-4">${warnLine(`${plural(open, 'pay code is', 'pay codes are')} not matched. Their lines are not posted until they are.`)}</div>` : '')
    + toolbar('codes', 'Search code or description', rows.length, ['pay code', 'pay codes'], b(state.ui.inactiveCodes ? 'Hide Inactive Codes' : 'Show Inactive Codes', 'outline', 'data-act="codes-inactive"', 'eye'))
    + list('codes', {
      rows, act: 'code-open', emptyIcon: 'list', emptyTitle: 'No Pay Codes', emptyText: 'Codes appear here once payroll publishes a month that has them.',
      columns: [['Code', (c) => `<span class="font-mono text-xs">${c.code}</span>`], ['Description in Payroll', (c) => `${esc(c.desc)}${c.inactive ? '<span class="block text-xs text-muted-foreground">Inactive in payroll now</span>' : ''}`], ['Belongs To', (c) => (c.map ? esc(codeTarget(c)) : `<span class="font-semibold text-error">Not Matched</span>`)], ['From IPPIS', codeSays], ['Lines, December', (c) => String(c.lines.length), NUM], ['Amount, December (₦)', (c) => amount(sum(c.lines, (l) => l.amount)) || '0.00', NUM], ['Status', pillFor]],
      card: (c) => ({ title: `${c.code} · ${c.desc}`, subtitle: `${codeTarget(c)} · From IPPIS: ${codeSays(c)} · ${plural(c.lines.length, 'line')} in December${c.inactive ? ' · Inactive in payroll now' : ''}`, aside: pillFor(c) }),
    });
}
function codeDialog(c, error = '') {
  const may = can('payroll.codes', 'edit');
  if (!may) { openDialog({ title: `Pay Code ${c.code}`, size: 'sm', body: facts([['Description', c.desc], ['Belongs To', codeTarget(c)], ['From IPPIS', codeSaysAll(c)], ['In Payroll Now', c.inactive ? 'Inactive' : 'Active']]), foot: cancel('Close') }); return; }
  const kind = c.map === 'ignore' ? 'ignore' : c.map ? c.map.type : '';
  openDialog({
    title: `Pay Code ${c.code}`,
    body: `<form class="grid gap-4" novalidate>${error ? warnLine(error, 'error') : ''}<p class="text-sm">${esc(c.desc)}. Posted months keep what they were posted with.</p>
      ${facts([['From IPPIS', codeSaysAll(c)], ['In Payroll Now', c.inactive ? 'Inactive' : 'Active']])}<p class="text-xs text-muted-foreground">With Yes in payroll the amount is taken from IPPIS. Every other code comes from the Navy. It is changed in payroll, not here.</p>
      ${field('What Is It? *', optionsSelect('kind', [['contribution', 'A Contribution'], ['loan', 'A Loan Repayment'], ['ignore', 'Not for the Ledger']], kind))}
      ${field('Fund', optionsSelect('codefund', BOOK.funds.map((f) => [f.id, f.name]), c.map && c.map.fund ? c.map.fund : ''), { hint: 'Needed unless it is not for the ledger.' })}
      ${field('Is It Arrears?', optionsSelect('arrears', [['', 'No, the contribution itself'], ['1', 'Yes, arrears of earlier ones']], (c.map && c.map !== 'ignore' ? c.map.arrears : /ARREARS|ARRS/.test(c.desc)) ? '1' : '', null), { hint: 'For a contribution. Arrears are posted and shown. They are not set against the amount due, and are never the month a fund was collected in.' })}</form>`,
    foot: (c.map ? `<button type="button" data-act="code-clear" data-id="${c.code}" class="${btn.outline} desk:mr-auto">${ic('rotate-ccw')}Unmatch</button>` : '') + cancel() + b('Save', 'primary', `data-act="code-save" data-id="${c.code}"`, 'check'),
  });
}

const reverseBatch = (x) => {
  x.docs.forEach((docId) => {
    const d = docById(docId);
    const r = BOOK.addDoc(d.fund, 'journal', TODAY, `Reversal of ${d.no}`, `Reversal of ${d.narration}`, d.lines.map((l) => ({ ...l, dr: l.cr, cr: l.dr })), { enteredBy: x.reversal.enteredBy, enteredOn: x.reversal.on, sentOn: x.reversal.on, approvedBy: ME.username, approvedOn: TODAY, reversalOf: d.id, reason: x.reversal.reason, batch: x.id });
    Object.assign(d, { status: 'reversed', reversedBy: r.id });
  });
  if (x.correction) {
    x.correction.changes.forEach((c) => {
      const at_ = x.lines.findIndex((l) => l.svc === c.svc && l.code === c.code);
      if (c.now === 0n) x.lines.splice(at_, 1); else x.lines[at_] = { ...x.lines[at_], amount: c.now };
    });
  }
  Object.assign(x, { status: x.withdrawn ? 'unpublished' : 'ready', package: x.correction ? x.correction.package : '', published: x.withdrawn ? '' : x.correction.on, docs: [], snapshot: null, correction: null, withdrawn: null, reversal: null, takenBy: '', takenOn: '', sentOn: '', approvedBy: '', approvedOn: '' });
};

Object.assign(PART_ACT, {
  'pay-look': () => toast('Payroll has published nothing yet.', 'info'),
  'batch-take': (el) => takeIn(batchById(el.dataset.id)),
  'line-open': (el) => {
    const [id, n] = el.dataset.id.split('-').map(Number);
    const x = batchById(id);
    lineDialog(x, classifyBatch(BOOK, x).lines.find((l) => l.n === n));
  },
  'line-match': (el) => {
    const x = batchById(el.dataset.id);
    const value = dlgValue('line-member');
    if (!value) { toast('Choose the member first.', 'error'); return; }
    x.matched[el.dataset.n] = { member: Number(value.slice(2)), by: ME.username };
    changed('Line matched.');
  },
  'line-unmatch': (el) => { const x = batchById(el.dataset.id); delete x.matched[el.dataset.n]; changed('Match undone.'); },
  'ippis-total': (el) => {
    const x = batchById(el.dataset.id);
    openDialog({ title: 'IPPIS Total', size: 'sm', body: `<form class="grid gap-3" novalidate><p id="ippis-error" class="hidden text-xs font-medium text-error" role="alert">Enter an amount with at most two decimals.</p>${field('Total on the IPPIS Schedule (₦) *', input('ippis', x.ippisTotal === null ? '' : money.toDecimal(x.ippisTotal), 'inputmode="decimal"'), { hint: `${monthName(x)}` })}</form>`, foot: cancel() + b('Save', 'primary', `data-act="ippis-save" data-id="${x.id}"`, 'check') });
  },
  'ippis-save': (el) => {
    const x = batchById(el.dataset.id);
    const v = dlgValue('ippis');
    const kobo = v ? safeKobo(v) : null;
    if (kobo === null) { document.getElementById('ippis-error').classList.remove('hidden'); return; }
    x.ippisTotal = kobo;
    changed('IPPIS total saved.');
  },
  'batch-send': (el) => {
    const x = batchById(el.dataset.id);
    const t = batchTotals(x);
    const out = t.unmatched.length + t.codes.length;
    ask('Send for Approval', `<p>${naira(t.matchedTotal)} on ${plural(t.matched.length, 'line')} will be posted once a second person approves.</p>${out ? warnLine(`${plural(out, 'line')} not matched: ${out === 1 ? 'it is' : 'they are'} not posted.`) : ''}`, 'Send', () => {
      Object.assign(x, { status: 'waiting', sentOn: TODAY, rejected: null });
      changed('Sent for approval.');
    });
  },
  'batch-discard': (el) => { const x = batchById(el.dataset.id); ask('Discard What Was Taken In', '<p>Nothing was posted. The month stays in payroll and can be taken in again.</p>', 'Discard', () => { Object.assign(x, { status: 'ready', takenBy: '', takenOn: '', matched: {}, ippisTotal: null }); location.hash = '#payroll/months'; toast('Discarded.', 'info'); closeDialog(); }, { variant: 'danger', icon: 'trash-2' }); },
  'batch-reject': (el) => { const x = batchById(el.dataset.id); askReason('Reject Payroll Month', `It goes back to ${userName(x.takenBy)} with your reason. Nothing is posted.`, 'Reject', (reason) => { Object.assign(x, { status: 'taken', sentOn: '', rejected: { by: ME.username, reason } }); changed('Rejected.', 'info'); }); },
  'batch-approve': (el) => {
    const x = batchById(el.dataset.id);
    const posting = postingFor(BOOK, x);
    confirmIdentity(`${twiceIn(x, batchTotals(x)).map((s) => `${s} `).join('')}Approve and post ${monthName(x)}: ${naira(sum(posting, (p) => p.total))} into ${plural(posting.length, 'fund')}. All of it posts, or none.`, 'Approve and Post', () => {
      postBatch(BOOK, x, ME.username, TODAY);
      state.ui.batchTab = 'posting';
      changed('Posted.');
    });
  },
  'batch-reverse': (el) => {
    const x = batchById(el.dataset.id);
    askReason('Reverse Payroll Month', `Every posting of ${monthName(x)} is reversed in ${openMonth(fundNow())}, the open month, once a second person approves.`, 'Send for Approval', (reason) => {
      confirmIdentity(`Ask for ${monthName(x)} to be reversed.`, 'Send Reversal', () => {
        x.reversal = { enteredBy: ME.username, on: TODAY, reason };
        changed('Reversal sent for approval.');
      });
    }, { variant: 'primary', icon: 'rotate-ccw' });
  },
  'batch-rev-approve': (el) => {
    const x = batchById(el.dataset.id);
    confirmIdentity(`Reverse ${monthName(x)}. The reversal posts into the open month.`, 'Approve Reversal', () => {
      reverseBatch(x);
      state.ui.payMonth = x.period; // the list opens on the month just reversed
      location.hash = '#payroll/months';
      toast('Reversed. The month can be taken in again once payroll has published it.');
    });
  },
  'batch-rev-reject': (el) => { const x = batchById(el.dataset.id); askReason('Reject Reversal', 'The posting stays.', 'Reject', () => { x.reversal = null; changed('Reversal rejected.', 'info'); }); },
  'batch-print': (el) => showPdf('Payroll Posting Summary', ...payrollData(BOOK, batchById(el.dataset.id))),
  'codes-inactive': () => { state.ui.inactiveCodes = !state.ui.inactiveCodes; render(); },
  'code-open': (el) => codeDialog(BOOK.payCodes.find((c) => c.code === el.dataset.id)),
  'code-clear': (el) => { BOOK.payCodes.find((c) => c.code === el.dataset.id).map = null; changed('Pay code unmatched.', 'info'); },
  'code-save': (el) => {
    const c = BOOK.payCodes.find((x) => x.code === el.dataset.id);
    const kind = dlgValue('kind');
    const fund = dlgValue('codefund');
    if (!kind || (kind !== 'ignore' && !fund)) { codeDialog(c, 'Say what the code is, and its fund.'); return; }
    const f = fund && BOOK.fund(fund);
    if (kind === 'contribution' && !f.contribution) { codeDialog(c, `${f.name} takes no contributions.`); return; }
    if (kind === 'loan' && !f.loan) { codeDialog(c, `${f.name} makes no loans.`); return; }
    c.map = kind === 'ignore' ? 'ignore' : { fund, type: kind, ...(kind === 'contribution' && dlgValue('arrears') ? { arrears: true } : {}) };
    changed('Pay code saved.');
  },
});
