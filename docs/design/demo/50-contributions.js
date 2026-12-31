/*
 * Contributions: the amount each rank gives and the month it takes effect, what was expected against what
 * payroll brought, and the differences.
 */
const noContribution = (title) => pageHeader(title) + `<div class="${CARD} overflow-hidden">${empty('database', `${fundNow().name} Takes No Contributions`, 'Choose NAVIP or the Dependant Fund in the top bar.')}<div class="flex justify-center pb-8">${b('Change Fund', 'primary', 'data-act="fund-menu"', 'database')}</div></div>`;
const contribMonth = () => state.ui.conMonth || '202612';

function viewMonthly() {
  const f = fundNow();
  if (!f.contribution) return noContribution('Contribution Generated');
  const p = contribMonth();
  const month = contributionMonth(BOOK, f.id, p);
  const all = rowsOr(month.rows);
  const { year } = month;
  const is = (r, k) => (k === 'twice' ? !!r.twice : r.status === k);
  const tabs = [['all', 'All'], ...(year ? [['twice', 'Collected Twice']] : []), ['matched', 'Matched'], ['short', 'Short'], ['over', 'Over'], ['missing', 'Missing'], ...(year ? [['counted', 'Counts for the Year'], ['alone', 'On Its Own']] : [['not-taken', 'Not Taken Yet']])].map(([k, t]) => [k, t, k === 'all' || k === 'matched' ? 0 : all.filter((r) => is(r, k)).length]);
  const tab = tabNow('conTab', tabs);
  const rows = all.filter((r) => (tab === 'all' || is(r, tab)) && matches('contrib', r.member.svc, memberFull(r.member))).map((r) => ({ ...r, id: String(r.member.id) }));
  const taken = all.filter((r) => r.status !== 'not-taken');
  const actions = bIf('contributions.monthly', 'add', 'Contribution Upload', 'outline', 'data-act="contrib-upload"', 'upload') + (all.length ? b('Print List', 'outline', `data-act="month-print" data-period="${p}"`, 'printer') + b('Print Discrepancy Report', 'blue', `data-act="disc-print" data-period="${p}"`, 'printer') : '');
  return pageHeader('Contribution Generated', `${f.name}: what each member should give and what payroll brought`, actions)
    + filterRow(picker('conMonth', monthOptions([...MONTHS].reverse()), p, 'Month'))
    + (year ? yearSays(f, p, all) : '')
    + (all.length ? tiles([
      tile('Expected', naira(sum(taken, (r) => r.expected)), { icon: 'sliders-horizontal', sub: year ? `Once in ${year}` : `${taken.length} of ${all.length} members taken in` }),
      tile(year ? `Received in ${year}` : 'Received', naira(year ? month.received : sum(taken, (r) => r.received)), { icon: 'download', tone: 'blue', sub: year ? `${naira(month.came)} came in ${period.label(p)}` : 'From payroll' }),
      tile('Difference', sided(sum(taken, (r) => r.difference)).replace(/ (Dr|Cr)$/, (s) => (s === ' Cr' ? ' Short' : ' Over')), { icon: 'triangle-alert', tone: 'red' }),
      tile(year ? 'Posted for the Month' : 'Posted', naira(month.posted), { icon: 'check', tone: 'primary', sub: 'In the books' }),
    ]) : '')
    + inTabs('conTab', tabs)
    + toolbar('contrib', 'Search name or number', rows.length, ['member', 'members'])
    + list('contrib', {
      rows, act: 'contrib-member', emptyIcon: 'users', emptyTitle: 'Nothing Here', emptyText: all.length ? 'No member with this status.' : year ? yearNotes(BOOK, f.id, p)[0] : 'Nothing is expected for this month.',
      columns: [['Service Number', (r) => `<span class="font-mono text-xs">${esc(r.member.svc)}</span>`], ['Name', (r) => `<span class="block max-w-[14rem] truncate">${esc(memberName(r.member))}</span>`], ['Rank', (r) => esc(r.member.rank)], ['Expected (₦)', (r) => amount(r.expected), NUM], ...(year ? [['Came in the Month (₦)', (r) => amount(r.came) || '0.00', NUM]] : []), [year ? `In ${year} (₦)` : 'Received (₦)', (r) => (r.status === 'not-taken' ? '-' : amount(r.received) || '0.00'), NUM], ['Difference (₦)', (r) => amount(r.difference), NUM], ...(year ? [] : [['Last Month (₦)', (r) => amount(r.previous), NUM]]), ['Status', yearPill]],
      card: (r) => ({ title: memberName(r.member), subtitle: `${r.member.svc} · expected ${amount(r.expected)}${r.status === 'not-taken' ? '' : ` · received ${amount(r.received) || '0.00'}`}`, aside: yearPill(r) }),
    });
}
const yearPill = (r) => (r.twice && r.status !== 'twice' ? `<span class="inline-flex flex-wrap gap-1">${monthPill('twice')}${monthPill(r.status)}</span>` : monthPill(r.status));
// a fund collected once a year: whoever was collected from twice first, then when it was collected
const yearSays = (f, p, all) => {
  const again = twiceText(all.filter((r) => r.twice), p);
  return `<div class="mb-4 space-y-3">${again ? warnLine(again, 'error') : ''}${all.length ? yearNotes(BOOK, f.id, p).map((t) => warnLine(t, 'info')).join('') : ''}</div>`;
};

function viewDiscrepancies() {
  const f = fundNow();
  if (!f.contribution) return noContribution('Discrepancy');
  const p = contribMonth();
  const rows = rowsOr(discrepancies(BOOK, f.id, p)).filter((r) => matches('disc', r.member.svc, memberFull(r.member))).map((r) => ({ ...r, id: String(r.member.id) }));
  return pageHeader('Discrepancy', `${f.name}, ${period.label(p)}: what does not agree, or changed since the ${f.how === 'year' ? 'collection' : 'month'} before`, rows.length ? b('Print List', 'blue', `data-act="disc-print" data-period="${p}"`, 'printer') : '')
    + filterRow(picker('conMonth', monthOptions([...MONTHS].reverse()), p, 'Month'))
    + (f.how === 'year' ? yearSays(f, p, rows) : '')
    + toolbar('disc', 'Search name or number', rows.length, ['member', 'members'])
    + list('disc', {
      rows, act: 'contrib-member', emptyIcon: 'circle-check', emptyTitle: 'Nothing to Look At', emptyText: 'Everything taken in for this month agrees, or nothing has been taken in yet.',
      columns: [['Service Number', (r) => `<span class="font-mono text-xs">${esc(r.member.svc)}</span>`], ['Name', (r) => `<span class="block max-w-[14rem] truncate">${esc(memberName(r.member))}</span>`], ['Expected (₦)', (r) => amount(r.expected), NUM], ...(f.how === 'year' ? [['Came in the Month (₦)', (r) => amount(r.came) || '0.00', NUM]] : []), [f.how === 'year' ? `In ${p.slice(0, 4)} (₦)` : 'Received (₦)', (r) => amount(r.received) || '0.00', NUM], ...(f.how === 'year' ? [] : [['Last Month (₦)', (r) => amount(r.previous), NUM]]), ['What Is Different', (r) => esc(discNote(r))], ['Status', yearPill]],
      card: (r) => ({ title: memberName(r.member), subtitle: `${r.member.svc} · ${discNote(r)}`, aside: yearPill(r) }),
    });
}

// ---- amounts by rank ------------------------------------------------------------------------------------
const fundRateSets = (fund) => BOOK.rates.filter((r) => r.fund === fund).sort((a, b2) => b2.from.localeCompare(a.from));
const currentSet = (f) => fundRateSets(f.id).find((r) => r.status === 'approved' && r.from <= f.openPeriod);
const setState = (s, f) => (s.status === 'waiting' ? pill('Waiting for Approval', 'warning') : s.status === 'rejected' ? pill('Rejected', 'error') : s === currentSet(f) ? pill('In Force', 'success') : s.from > f.openPeriod ? pill('To Come', 'info') : pill('Past', 'neutral'));
function viewRates() {
  const f = fundNow();
  if (!f.contribution) return noContribution('Pay Per-Rank');
  const sets = rowsOr(fundRateSets(f.id));
  const waiting = sets.find((s) => s.status === 'waiting');
  const now = isEmpty() ? null : currentSet(f);
  const ranks = RANKS.filter((r) => now && now.amounts[r[1]] !== undefined);
  let banner = '';
  if (waiting) {
    const acts = ownEntry(waiting) ? b('Approve', 'primary', `disabled title="${OWN_TEXT}"`, 'shield-check')
      : can('contributions.rates', 'approve') ? `<button type="button" data-act="rates-reject" data-id="${waiting.id}" class="${btn.outline} text-destructive">${ic('x')}Reject</button>${b('Approve', 'primary', `data-act="rates-approve" data-id="${waiting.id}"`, 'shield-check')}` : '';
    banner = `<div class="mb-4 space-y-2 rounded-card border border-warning/40 bg-warning-soft p-4"><p class="text-sm font-semibold text-warning">New amounts from ${esc(period.label(waiting.from))} are waiting for approval</p><p class="text-sm text-warning">Entered by ${esc(userName(waiting.enteredBy))} on ${dmy(waiting.enteredOn)}.${ownEntry(waiting) ? ` ${OWN_TEXT}` : ''}</p><div class="flex flex-wrap justify-end gap-2">${b('See Them', 'outline', `data-act="rates-open" data-id="${waiting.id}"`, 'eye')}${acts}</div></div>`;
  }
  const actions = (waiting ? '' : bIf('contributions.rates', 'add', 'Create Pay Per-Rank', 'primary', 'data-act="rates-new"', 'plus')) + (now ? b('Print', 'blue', `data-act="rates-print" data-id="${now.id}"`, 'printer') : '');
  return pageHeader('Pay Per-Rank', `${f.name}: the ${f.how === 'year' ? 'yearly' : 'monthly'} amount of each rank`, actions) + banner
    + `<div class="grid grid-cols-5 items-start gap-4 phone:grid-cols-1"><div class="col-span-3 min-w-0 phone:col-span-1">${panel(now ? `In Force from ${period.label(now.from)}` : 'In Force', lineTable({
      columns: [['Rank', (r) => esc(r[0])], ['Code', (r) => `<span class="font-mono text-xs">${r[1]}</span>`], [f.how === 'year' ? 'Each Year (₦)' : 'Each Month (₦)', (r) => amount(now.amounts[r[1]]), 'num']],
      rows: ranks, none: 'No amounts are in force.', phone: (r) => ({ title: r[0], amounts: [[f.how === 'year' ? 'Each Year' : 'Each Month', naira(now.amounts[r[1]])]] }),
    }))}</div>
      <div class="col-span-2 min-w-0 space-y-4 phone:col-span-1">${panel('All Sets of Amounts', sets.map((s) => rowLink(rowText(`From ${period.label(s.from)}`, `Entered by ${userName(s.enteredBy)}`, '') + setState(s, f), { act: 'rates-open', id: s.id })).join('') || empty('sliders-horizontal', 'No Amounts Yet'), { pad: false })}
      ${waitingLine('Amounts for contract and retired members are not set: waiting for an answer.')}</div></div>`;
}
function ratesDialog(s) {
  const before = fundRateSets(s.fund).find((r) => r.status === 'approved' && r.from < s.from);
  openDialog({
    title: `Amounts from ${period.label(s.from)}`, size: 'lg',
    body: `<div class="space-y-4">${s.status === 'rejected' ? warnLine(`Rejected: ${s.reason}`, 'error') : ''}${facts([['Fund', BOOK.fund(s.fund).name], ['Entered By', signedAt(s.enteredBy, s.enteredOn)], ['Approved By', s.status === 'approved' ? signedAt(s.approvedBy, s.approvedOn) : '']])}
      ${lineTable({ columns: [['Rank', (r) => esc(r[0])], ['Before (₦)', (r) => (before ? amount(before.amounts[r[1]]) : ''), 'num'], ['From Then (₦)', (r) => amount(s.amounts[r[1]]), 'num']], rows: RANKS.filter((r) => s.amounts[r[1]] !== undefined), phone: (r) => ({ title: r[0], amounts: [['Before', before ? amount(before.amounts[r[1]]) : ''], ['From Then', amount(s.amounts[r[1]])]] }) })}</div>`,
    foot: cancel('Close'),
  });
}
function ratesForm(error = '', values = null, from = '202701') {
  const f = fundNow();
  const now = currentSet(f);
  openDialog({
    title: 'Create Pay Per-Rank', size: 'lg',
    body: `<form class="space-y-4" novalidate>${error ? warnLine(error, 'error') : ''}<p class="text-sm">The amounts take effect from the month chosen, once a second person approves them.</p>
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${field('Fund Type', `<input class="${INPUT}" value="${esc(f.name)}" disabled />`)}
      ${field('Takes Effect From *', optionsSelect('from', monthOptions(['202612', '202701', '202702', '202703', '202704']), from, null))}</div>
      <div class="grid grid-cols-3 gap-3 phone:grid-cols-2">${RANKS.filter((r) => now.amounts[r[1]] !== undefined).map((r) => field(r[0], input(`r-${r[1]}`, values ? values[r[1]] : money.toDecimal(now.amounts[r[1]]), 'inputmode="decimal" data-rate'))).join('')}</div></form>`,
    foot: cancel() + b('Send for Approval', 'primary', 'data-act="rates-save"', 'check'),
  });
}
function rateListData(s) {
  return ['static-table-list', {
    title: 'CONTRIBUTION PAYABLE AND ACCRUING', subtitle: `${BOOK.fund(s.fund).name}  |  from ${period.label(s.from)}`,
    facts: [{ label: 'Fund', value: BOOK.fund(s.fund).name }, { label: 'Takes Effect', value: period.label(s.from) }, { label: 'Approved By', value: userName(s.approvedBy) }],
    table: { columns: [{ label: 'No', kind: 'index', w: '6%' }, { label: 'Rank/Rate', key: 'rank', kind: 'name' }, { label: `${BOOK.fund(s.fund).how === 'year' ? 'Yearly' : 'Monthly'} Contributor ${s.from.slice(0, 4)}`, key: 'amount', kind: 'money' }, { label: 'Code', key: 'code', kind: 'code' }], rows: RANKS.filter((r) => s.amounts[r[1]] !== undefined).map((r) => ({ rank: r[0], code: r[1], amount: money.toDecimal(s.amounts[r[1]]) })) },
  }];
}

Object.assign(PART_ACT, {
  'contrib-member': (el) => { state.ui.mTab = 'contributions'; state.ui.mcFund = state.fund; location.hash = `#members/${el.dataset.id}`; },
  'disc-print': (el) => showPdf('Discrepancy Report', ...discrepancyData(BOOK, fundNow().id, el.dataset.period)),
  'contrib-upload': () => openDialog({
    title: 'Contribution Upload', size: 'lg',
    body: `<div class="space-y-4">${waitingLine('Waiting for an answer: whether contributions still come in as a file now that payroll is linked, and what the file changes. Nothing is loaded here yet.')}${dropZone('Excel file: service number and amount')}</div>`,
    foot: cancel('Close'),
  }),
  'rates-open': (el) => ratesDialog(BOOK.rates.find((r) => r.id === Number(el.dataset.id))),
  'rates-new': () => ratesForm(),
  'rates-save': () => {
    const f = fundNow();
    const now = currentSet(f);
    const codes = RANKS.map((r) => r[1]).filter((c) => now.amounts[c] !== undefined);
    const values = Object.fromEntries(codes.map((c) => [c, dlgValue(`r-${c}`)]));
    const from = dlgValue('from');
    if (codes.some((c) => !(safeKobo(values[c]) > 0n))) { ratesForm('Every rank needs an amount above zero.', values, from); return; }
    if (from < f.openPeriod) { ratesForm('The month cannot be one already closed.', values, from); return; }
    BOOK.rates.push({ id: BOOK.rates.length + 1, fund: f.id, from, amounts: Object.fromEntries(codes.map((c) => [c, safeKobo(values[c])])), status: 'waiting', enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '' });
    changed('New amounts sent for approval.');
  },
  'rates-approve': (el) => {
    const s = BOOK.rates.find((r) => r.id === Number(el.dataset.id));
    confirmIdentity(`Approve the new contribution amounts of ${BOOK.fund(s.fund).name} from ${period.label(s.from)}.`, 'Approve', () => {
      Object.assign(s, { status: 'approved', approvedBy: ME.username, approvedOn: TODAY });
      changed('New amounts approved.');
    });
  },
  'rates-reject': (el) => { const s = BOOK.rates.find((r) => r.id === Number(el.dataset.id)); askReason('Reject Amounts', 'The amounts in force stay.', 'Reject', (reason) => { Object.assign(s, { status: 'rejected', reason }); changed('Amounts rejected.', 'info'); }); },
  'rates-print': (el) => showPdf('Pay Per-Rank', ...rateListData(BOOK.rates.find((r) => r.id === Number(el.dataset.id)))),
});

// everyone's month on paper, as the screen has it
PART_ACT['month-print'] = (el) => {
  const f = fundNow();
  const { rows } = contributionMonth(BOOK, f.id, el.dataset.period);
  const text = { twice: 'Collected Twice', counted: 'Counts for the Year', alone: 'On Its Own', matched: 'Matched', short: 'Short', over: 'Over', missing: 'Missing', 'not-taken': 'Not Taken Yet' };
  // the old list's columns first: Account, Name, Amount
  printList('Contribution Generated', [['Account', 'code'], ['Name'], ['Amount', 'num'], ['Service No', 'code'], ['Rank'], ['Amount Received', 'num'], ['Status']],
    rows.map((r) => [BOOK.acctCode(BOOK.memberAcct(f.contribution, r.member.id)), memberName(r.member), amount(r.expected), r.member.svc, r.member.rank, r.status === 'not-taken' ? '-' : amount(r.received) || '0.00', text[r.status]]),
    [{ label: 'Fund', value: f.name }, { label: 'Month', value: period.label(el.dataset.period) }]);
};
