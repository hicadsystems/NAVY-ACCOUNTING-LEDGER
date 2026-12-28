/*
 * Members: the register, and one member's record with their accounts, contributions, loans, claims,
 * beneficiaries and statement in one place. A member's accounts follow the member, not the service number.
 */
const sourcePill = (m) => (m.source === 'ippis' ? pill('IPPIS', 'info') : pill('Navy Payroll', 'neutral'));
const memberState = (m) => (m.left ? pill('Left', 'neutral') : pill('Active', 'success'));
const pendingChange = (m) => BOOK.serviceChanges.find((c) => c.member === m.id && c.status === 'waiting');

function viewMembers() {
  const all = rowsOr(BOOK.members);
  const tab = tabNow('memberTab', [['active', 'Active'], ['left', 'Left'], ['all', 'All']]);
  const cls = state.ui.memberClass || '';
  const source = state.ui.memberSource || '';
  const rows = all.filter((m) => (tab === 'all' || (tab === 'left') === !!m.left) && (!cls || m.cls === Number(cls)) && (!source || m.source === source)
    && matches('members', m.svc, ...m.former.map((x) => x.svc), memberFull(m), rankName(m.rank)))
    .map((m) => ({ ...m, id: String(m.id), m })).sort((a, b2) => a.svc.localeCompare(b2.svc));
  const actions = bIf('members.register', 'add', 'Upload Members', 'outline', 'data-act="member-upload"', 'upload')
    + bIf('members.register', 'edit', 'Change Numbers', 'outline', 'data-act="svc-upload"', 'refresh-cw')
    + bIf('members.register', 'add', 'Add Member', 'primary', 'data-act="member-add"', 'user-plus');
  return pageHeader('Members', 'The register: one record for each person, whatever fund', actions)
    + inTabs('memberTab', [['active', 'Active'], ['left', 'Left', all.filter((m) => m.left).length], ['all', 'All']])
    + filterRow(picker('memberClass', [['', 'All Classes'], ...CLASSES.map((c) => [c.id, c.name])], cls, 'Class') + picker('memberSource', [['', 'All'], ['navy', 'Navy Payroll'], ['ippis', 'IPPIS']], source, 'Paid Through'))
    + toolbar('members', 'Search name or number', rows.length, ['member', 'members'])
    + list('members', {
      rows, act: 'member-open', emptyIcon: 'users', emptyTitle: 'No Members Found', emptyText: all.length ? 'Change the search or the filters.' : 'Add a member or upload a file of members.',
      columns: [['Service No', (r) => `<span class="font-mono text-xs">${esc(r.svc)}</span>`], ['Name', (r) => esc(memberFull(r.m))], ['Rank', (r) => esc(rankName(r.rank))], ['Class', (r) => esc(className(r.cls))], ['Paid Through', (r) => sourcePill(r.m)], ['Status', (r) => `${memberState(r.m)}${pendingChange(r.m) ? ` ${pill('Number Change Waiting', 'warning')}` : ''}`]],
      card: (r) => ({ avatar: avatar(memberName(r.m), 'h-10 w-10 text-xs'), title: memberName(r.m), subtitle: memberLine(r.m), aside: r.left ? memberState(r.m) : '' }),
    });
}

// ---- one member -----------------------------------------------------------------------------------------
const MEMBER_TABS = [['details', 'Details'], ['accounts', 'Accounts'], ['contributions', 'Contributions'], ['loans', 'Loans'], ['claims', 'Claims'], ['beneficiaries', 'Beneficiaries'], ['statement', 'Statement']];
const shareTotal = (m) => m.beneficiaries.reduce((t, x) => t + x.share, 0);

function memberDetails(m) {
  return `<div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1">
    ${panel('Person', facts([['Surname', m.surname], ['First Name', m.first], ['Other Names', m.other], ['Gender', m.gender], ['Date of Birth', dmy(m.born)], ['Phone', m.phone], ['E-mail', m.email], ['Address', m.address]]))}
    <div class="min-w-0 space-y-4">${panel('Service', facts([['Service Number', m.svc], ['Former Numbers', m.former.map((x) => `${x.svc} (until ${dmy(x.until)})`).join(', ')], ['Rank', rankName(m.rank)], ['Class', className(m.cls)], ['Paid Through', SOURCES[m.source]], ['Joined the Scheme', dmy(m.joined)], ['Left', dmy(m.left)], ['Dependant Fund', m.dpf ? 'Contributes' : 'Does not contribute']]))}
    ${panel('Bank', facts([['Bank', m.bank], ['Account Number', m.account]]))}</div></div>`;
}
function memberAccountsView(m) {
  const rows = rowsOr(memberAccounts(BOOK, m));
  return lineTable({
    columns: [['Fund', (a) => esc(BOOK.fund(a.fund).name)], ['Account', (a) => `<span class="font-mono text-xs">${a.code}</span>`], ['Kind', (a) => (a.type === 'loan' ? 'Loan' : 'Contribution')], ['Balance (₦)', (a) => sided(a.balance).replace('₦', ''), 'num'], ['', (a) => `<button type="button" data-act="member-statement" data-fund="${a.fund}" class="${btn.ghost}">Statement</button>`, 'text-right']],
    rows, none: 'No account yet: one opens with the first posting.',
    phone: (a) => ({ title: `${BOOK.fund(a.fund).name}: ${a.type === 'loan' ? 'Loan' : 'Contribution'}`, subtitle: a.code, amounts: [['Balance', sided(a.balance)], ['', `<button type="button" data-act="member-statement" data-fund="${a.fund}" class="${btn.ghost}">Statement</button>`]] }),
  });
}
const monthStatus = { matched: ['Matched', 'success'], short: ['Short', 'warning'], over: ['Over', 'info'], missing: ['Missing', 'error'], 'not-taken': ['Not Taken Yet', 'neutral'] };
const monthPill = (s) => pill(monthStatus[s][0], monthStatus[s][1]);
function memberContributions(m) {
  const funds = BOOK.funds.filter((f) => f.contribution && (f.id !== 'DPF' || m.dpf));
  const fund = funds.some((f) => f.id === state.ui.mcFund) ? state.ui.mcFund : funds[0].id;
  const rows = rowsOr([...MONTHS].reverse().map((p) => { const r = contributionMonth(BOOK, fund, p).rows.find((x) => x.member.id === m.id); return r ? { ...r, p } : null; }).filter(Boolean));
  const acct = BOOK.memberAcct(BOOK.fund(fund).contribution, m.id);
  return filterRow(picker('mcFund', funds.map((f) => [f.id, f.name]), fund, 'Fund'))
    + tiles([tile('Contributed to Date', naira(-balanceOf(BOOK, fund, acct)), { icon: 'database', sub: BOOK.fund(fund).name }), tile(`Amount for ${rankName(m.rank)}`, rateFor(fund, m), { icon: 'sliders-horizontal', tone: 'blue', sub: `Each month, ${openMonth(BOOK.fund(fund))}` })], 'grid-cols-2')
    + lineTable({
      columns: [['Month', (r) => period.label(r.p)], ['Expected (₦)', (r) => amount(r.expected), 'num'], ['Received (₦)', (r) => (r.status === 'not-taken' ? '-' : amount(r.received) || '0.00'), 'num'], ['Difference (₦)', (r) => amount(r.difference), 'num'], ['Status', (r) => monthPill(r.status)]],
      rows, none: 'No contribution is expected of this member.',
      phone: (r) => ({ title: period.label(r.p), subtitle: monthStatus[r.status][0], amounts: [['Expected', amount(r.expected)], ['Received', r.status === 'not-taken' ? '' : amount(r.received) || '0.00'], ['Difference', amount(r.difference)]] }),
    });
}
function rateFor(fund, m) {
  const v = BOOK.rateFor(fund, m.rank, BOOK.fund(fund).openPeriod);
  return v === null ? 'Not set' : naira(v);
}
function memberLoans(m) {
  const rows = rowsOr(BOOK.loans.filter((l) => l.member === m.id)).map((l) => {
    const acct = BOOK.memberAcct(BOOK.fund(l.fund).loan, m.id);
    const mine = postedLines(BOOK, l.fund).filter((x) => x.acct === acct);
    return { ...l, repaid: sum(mine, (x) => x.cr), owed: sum(mine, (x) => x.dr - x.cr), acct };
  });
  return (rows.length ? rows.map((l) => panel(`${l.type}, ${naira(l.lent)}`, facts([['Fund', BOOK.fund(l.fund).name], ['Account', BOOK.acctCode(l.acct)], ['Paid Out', l.paidOut ? dmy(l.paidOut) : 'Before 30/06/2026'], ['Monthly Repayment', naira(l.monthly)], ['Repaid Since 30/06/2026', naira(l.repaid)], ['Still Owed', naira(l.owed)]]), { cls: 'mb-4' })).join('')
    : `<div class="${CARD} mb-4">${empty('database', 'No Loans')}</div>`)
    + waitingLine('Applications, approvals, guarantors and interest come with the Loans module.');
}
function memberClaims(m) {
  const rows = rowsOr(BOOK.claims.filter((c) => c.member === m.id));
  return `<div class="mb-4">${lineTable({
    columns: [['Date', (c) => dmy(c.date)], ['Claim', (c) => esc(c.type)], ['Status', (c) => pill(c.status, 'success')], ['Amount (₦)', (c) => amount(c.amount), 'num'], ['', (c) => `<button type="button" data-act="doc-open" data-id="${c.doc}" class="${btn.ghost}">Payment</button>`, 'text-right']],
    rows, none: 'No claims.', phone: (c) => ({ title: c.type, subtitle: `${dmy(c.date)} · ${c.status}`, amounts: [['Amount', naira(c.amount)]] }),
  })}</div>${waitingLine('Making and approving a claim comes with the Claims module.')}`;
}
function memberBeneficiaries(m) {
  const rows = rowsOr(m.beneficiaries.map((x, i) => ({ ...x, i })));
  const total = rows.reduce((t, x) => t + x.share, 0);
  const may = can('members.register', 'edit');
  return `<div class="mb-3 flex flex-wrap items-center gap-2"><p class="min-w-0 flex-1 text-sm text-muted-foreground">Who the member names to receive what is due to them.</p>${may ? b('Add Beneficiary', 'primary', 'data-act="ben-add"', 'plus') : ''}</div>
    ${rows.length && total < 100 ? `<div class="mb-3">${warnLine(`The shares add up to ${total}%: ${100 - total}% is not given to anyone.`)}</div>` : ''}
    <div class="mb-4">${lineTable({
    columns: [['Name', (x) => `<span class="font-medium">${esc(x.name)}</span>`], ['Relationship', (x) => esc(x.relationship)], ['Phone', (x) => esc(x.phone)], ['Share %', (x) => String(x.share), 'num'], ['', (x) => (may ? `<button type="button" data-act="ben-edit" data-i="${x.i}" class="${btn.ghost}">${ic('pencil')}Edit</button>` : ''), 'text-right']],
    rows, none: 'No beneficiary is recorded.', foot: rows.length ? ['Total', '', '', String(total), ''] : null,
    phone: (x) => ({ title: x.name, subtitle: `${x.relationship} · ${x.phone}`, amounts: [['Share %', String(x.share)], ['', may ? `<button type="button" data-act="ben-edit" data-i="${x.i}" class="${btn.ghost}">${ic('pencil')}Edit</button>` : '']] }),
  })}</div>${waitingLine('Shares over 100% are refused. Waiting for an answer: must they add up to exactly 100%?')}`;
}
function statementChoice(m) {
  const accts = memberAccounts(BOOK, m);
  if (!accts.length) return null;
  const fund = accts.some((a) => a.fund === state.ui.stFund) ? state.ui.stFund : (accts.find((a) => a.fund === state.fund) || accts[0]).fund;
  const [from, to] = defaultRange();
  return { accts, fund, from, to };
}
function memberStatement(m) {
  const c = isEmpty() ? null : statementChoice(m);
  if (!c) return `<div class="${CARD}">${empty('file-text', 'Nothing to State', 'This member has no posting yet.')}</div>`;
  const s = statement(BOOK, c.fund, m, c.from, c.to);
  return filterRow(picker('stFund', c.accts.map((a) => [a.fund, `${BOOK.fund(a.fund).name} (${a.type})`]), c.fund, 'Fund', 'w-72') + picker('histFrom', monthOptions(), c.from, 'From', 'w-52') + picker('histTo', monthOptions(), c.to, 'To', 'w-52'),
    b('Print Statement', 'blue', `data-act="statement-print" data-id="${m.id}"`, 'printer'))
    + tiles([tile('Brought Forward', sided(s.opening), { icon: 'arrow-left', tone: 'blue' }), tile(s.type === 'loan' ? 'Balance Owed' : 'Balance Held', sided(s.closing), { icon: 'database', tone: 'primary', sub: `At the end of ${period.label(c.to)}` })], 'grid-cols-2')
    + lineTable({
      columns: [['Date', (r) => dmy(r.doc.date)], ['Document', (r) => `<span class="font-mono text-xs">${r.doc.no}</span>`], ['Details', (r) => esc(r.memo || r.doc.narration), 'break-words'], ['Debit (₦)', (r) => amount(r.dr), 'num'], ['Credit (₦)', (r) => amount(r.cr), 'num'], ['Balance (₦)', (r) => sided(r.balance).replace('₦', ''), 'num']],
      rows: s.rows, none: 'Nothing was posted in these months.',
      foot: ['Total', '', '', amount(s.debit) || '0.00', amount(s.credit) || '0.00', sided(s.closing).replace('₦', '')],
      phone: (r) => ({ title: r.memo || r.doc.narration, subtitle: `${dmy(r.doc.date)} · ${r.doc.no}`, amounts: [['Debit', amount(r.dr)], ['Credit', amount(r.cr)], ['Balance', sided(r.balance)]] }),
    });
}

function viewMember(id) {
  const m = BOOK.member(id);
  if (!m) return pageHeader('Member Not Found') + `<div class="${CARD}">${empty('users', 'No Such Member')}</div>`;
  const tab = tabNow('mTab', MEMBER_TABS);
  const change = pendingChange(m);
  const actions = bIf('members.register', 'edit', 'Edit', 'primary', `data-act="member-edit" data-id="${m.id}"`, 'pencil')
    + (change ? '' : bIf('members.register', 'edit', 'Change Number', 'outline', `data-act="svc-change" data-id="${m.id}"`, 'refresh-cw'))
    + bIf('members.register', 'edit', m.left ? 'Reinstate' : 'Record Leaving', 'outline', `data-act="${m.left ? 'member-back' : 'member-leave'}" data-id="${m.id}"`, m.left ? 'rotate-ccw' : 'log-out');
  let banner = '';
  if (change) {
    const acts = ownEntry(change) ? b('Approve Change', 'primary', `disabled title="${OWN_TEXT}"`, 'shield-check')
      : can('members.register', 'approve') ? `<button type="button" data-act="svc-reject" data-id="${change.id}" class="${btn.outline} text-destructive">${ic('x')}Reject</button>${b('Approve Change', 'primary', `data-act="svc-approve" data-id="${change.id}"`, 'shield-check')}` : '';
    banner = `<div class="mb-4 space-y-2 rounded-card border border-warning/40 bg-warning-soft p-4"><p class="text-sm font-semibold text-warning">Change of service number waiting: ${esc(change.from)} to ${esc(change.to)}</p><p class="text-sm text-warning">Entered by ${esc(userName(change.enteredBy))} on ${dmy(change.on)}. ${esc(change.reason)}</p>${ownEntry(change) ? `<p class="text-sm text-warning">${OWN_TEXT}</p>` : ''}<div class="flex flex-wrap justify-end gap-2">${acts}</div></div>`;
  }
  const body = { details: memberDetails, accounts: memberAccountsView, contributions: memberContributions, loans: memberLoans, claims: memberClaims, beneficiaries: memberBeneficiaries, statement: memberStatement }[tab](m);
  return `<a href="#members" class="mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:h-tap">${ic('arrow-left')}Members</a>
    <div class="mb-4 flex flex-wrap items-center gap-3">${avatar(memberName(m), 'h-14 w-14 text-lg')}<div class="min-w-0 flex-1"><h1 class="break-words text-2xl font-semibold tracking-tight">${esc(memberFull(m))}</h1><p class="text-sm text-muted-foreground">${esc(memberLine(m))}</p><div class="mt-1 flex flex-wrap gap-1.5">${memberState(m)}${sourcePill(m)}</div></div>
      ${actions ? `<div class="flex flex-wrap gap-2 phone:w-full phone:[&>*]:flex-1">${actions}</div>` : ''}</div>${banner}${inTabs('mTab', MEMBER_TABS)}${body}`;
}

// ---- adding and changing --------------------------------------------------------------------------------
const serviceTaken = (svc) => BOOK.members.some((m) => m.svc === svc || m.former.some((x) => x.svc === svc)) || BOOK.serviceChanges.some((c) => c.status === 'waiting' && c.to === svc);
function memberForm(m, errors = [], v = null) {
  const x = v || (m ? { ...m, born: dmy(m.born), joined: dmy(m.joined), cls: String(m.cls) } : { source: 'navy', joined: dmy(TODAY) });
  openDialog({
    title: m ? 'Edit Member' : 'Add Member', size: 'lg',
    body: `<form class="grid grid-cols-2 gap-4 phone:grid-cols-1" novalidate>${errors.length ? `<div class="col-span-2 phone:col-span-1">${warnLine(errors.join(' '), 'error')}</div>` : ''}
      ${m ? facts([['Service Number', m.svc]]) : field('Service Number *', input('svc', x.svc || '', 'autocapitalize="characters"'), { hint: 'It cannot be typed over later: it is changed with Change Number.' })}
      ${field('Surname *', input('surname', x.surname || ''))}${field('First Name *', input('first', x.first || ''))}${field('Other Names', input('other', x.other || ''), { optional: true })}
      ${field('Rank *', optionsSelect('rank', RANKS.map((r) => [r[1], r[0]]), x.rank || ''))}${field('Class *', optionsSelect('cls', CLASSES.map((c) => [c.id, c.name]), x.cls || ''))}
      ${field('Paid Through *', optionsSelect('source', [['navy', 'Navy Payroll'], ['ippis', 'IPPIS']], x.source, null))}${field('Gender *', optionsSelect('gender', [['Female', 'Female'], ['Male', 'Male']], x.gender || ''))}
      ${field('Date of Birth *', input('born', x.born || '', 'placeholder="dd/mm/yyyy" inputmode="numeric"'))}${field('Joined the Scheme *', input('joined', x.joined || '', 'placeholder="dd/mm/yyyy" inputmode="numeric"'))}
      ${field('Phone', input('phone', x.phone || '', 'type="tel"'), { optional: true })}${field('E-mail', input('email', x.email || '', 'type="email"'), { optional: true })}
      ${field('Address', input('address', x.address || ''), { optional: true, cls: 'col-span-2 phone:col-span-1' })}
      ${field('Bank', optionsSelect('bank', BANKS.map((bk) => [bk[0], bk[0]]), x.bank || ''), { optional: true })}${field('Account Number', input('account', x.account || '', 'inputmode="numeric" maxlength="10"'), { optional: true, hint: '10 digits.' })}</form>`,
    foot: cancel() + b(m ? 'Save' : 'Add Member', 'primary', `data-act="member-save" data-id="${m ? m.id : ''}"`, 'check'),
  });
}
function svcChangeForm(m, error = '') {
  openDialog({
    title: 'Change Service Number',
    body: `<form class="grid gap-4" novalidate>${error ? warnLine(error, 'error') : ''}<p class="text-sm">${esc(memberName(m))}, now ${esc(m.svc)}. The accounts and their history stay with the member, and payroll lines with the old number still match. A second person approves.</p>
      ${field('New Service Number *', input('svc', '', 'autocapitalize="characters"'))}${field('Reason *', input('reason', ''))}</form>`,
    foot: cancel() + b('Send for Approval', 'primary', `data-act="svc-save" data-id="${m.id}"`, 'check'),
  });
}
function benForm(m, i, error = '') {
  const x = i === null ? {} : m.beneficiaries[i];
  openDialog({
    title: i === null ? 'Add Beneficiary' : 'Edit Beneficiary',
    body: `<form class="grid grid-cols-2 gap-4 phone:grid-cols-1" novalidate>${error ? `<div class="col-span-2 phone:col-span-1">${warnLine(error, 'error')}</div>` : ''}
      ${field('Name *', input('name', x.name || ''), { cls: 'col-span-2 phone:col-span-1' })}
      ${field('Relationship *', optionsSelect('relationship', TABLES.relationship.rows.map((r) => [r[0], r[0]]), x.relationship || ''))}
      ${field('Share % *', input('share', x.share ?? '', 'inputmode="numeric"'), { hint: `${100 - shareTotal(m) + (x.share || 0)}% is not yet given.` })}
      ${field('Phone', input('phone', x.phone || '', 'type="tel"'), { optional: true })}${field('Address', input('address', x.address || ''), { optional: true })}</form>`,
    foot: `${i === null ? '' : `<button type="button" data-act="ben-remove" data-i="${i}" class="${btn.outline} text-destructive desk:mr-auto">${ic('trash-2')}Remove</button>`}${cancel()}${b('Save', 'primary', `data-act="ben-save" data-i="${i === null ? '' : i}"`, 'check')}`,
  });
}
const routeMember = () => BOOK.member(route.split('/')[1]);

// ---- uploads: all or nothing ----------------------------------------------------------------------------
const NEW_MEMBERS = [['NN/9101', 'Effiong', 'Mercy', 'OS', 6], ['NN/9102', 'Lawson', 'Peter', 'SM', 5], ['NN/9103', 'Ibrahim', 'Sani', 'LS', 3]];
const uploadDialog = (title, hint, act, files) => openDialog({ title, size: 'lg', body: `<div class="space-y-4">${b('Download Template', 'outline', 'data-act="download" data-what="the template file"', 'download')}${dropZone(hint)}${demoFiles(act, files)}</div>`, foot: cancel() });
const rowsTable = (columns, rows, phone) => lineTable({ columns, rows, phone });
const errorTable = (errors) => rowsTable([['Row', (r) => r[0]], ['Value', (r) => `<span class="font-mono text-xs">${esc(r[1])}</span>`], ['What Is Wrong', (r) => esc(r[2])]], errors, (r) => ({ title: r[2], subtitle: `Row ${r[0]} · ${r[1]}`, amounts: [] }));
const badResult = (title, errors, again) => openDialog({ title, size: 'lg', body: `<div class="space-y-4">${warnLine(`${plural(errors.length, 'mistake')} in the file, so nothing was changed. Correct it and upload it again.`, 'error')}${errorTable(errors)}</div>`, foot: cancel('Close') + b('Upload Again', 'primary', `data-act="${again}"`, 'upload') });
function uploadResult(kind) {
  if (kind === 'bad') { badResult('Check Result', [['2', 'NN/9004', 'This service number is already a member’s.'], ['3', 'Sargent', 'This rank is not in the list of ranks.'], ['5', '31/02/1990', 'This is not a date.'], ['6', 'NN/9101', 'The number is also on row 4.']], 'member-upload'); return; }
  const fresh = NEW_MEMBERS.filter(([svc]) => !serviceTaken(svc));
  openDialog({
    title: 'Check Result', size: 'lg',
    body: `<div class="space-y-4">${fresh.length ? warnLine(`${plural(fresh.length, 'new member')}, no mistakes. All are added together.`, 'success') : warnLine('Every number in this file is already a member’s.', 'error')}${rowsTable([['Service No', (r) => `<span class="font-mono text-xs">${r[0]}</span>`], ['Name', (r) => esc(`${r[1]} ${r[2]}`)], ['Rank', (r) => esc(rankName(r[3]))], ['Class', (r) => esc(className(r[4]))]], fresh, (r) => ({ title: `${r[1]} ${r[2]}`, subtitle: `${r[0]} · ${rankName(r[3])} · ${className(r[4])}`, amounts: [] }))}</div>`,
    foot: cancel() + (fresh.length ? b(`Add ${plural(fresh.length, 'Member')}`, 'primary', 'data-act="member-load"', 'check') : ''),
  });
}
const NEW_NUMBERS = [['NN/9016', 'NN/8716'], ['NN/9024', 'NN/8724']];
function svcResult(kind) {
  if (kind === 'bad') { badResult('Check Result', [['2', 'NN/7777', 'No member has this old number.'], ['3', 'NN/9005', 'The new number is already another member’s.']], 'svc-upload'); return; }
  openDialog({
    title: 'Check Result', size: 'lg',
    body: `<div class="space-y-4">${warnLine(`${plural(NEW_NUMBERS.length, 'change')}, no mistakes. A second person approves them on each member.`, 'success')}${rowsTable([['Old Number', (r) => `<span class="font-mono text-xs">${r[0]}</span>`], ['Member', (r) => esc(memberName(BOOK.memberBySvc(r[0])))], ['New Number', (r) => `<span class="font-mono text-xs">${r[1]}</span>`]], NEW_NUMBERS, (r) => ({ title: memberName(BOOK.memberBySvc(r[0])), subtitle: `${r[0]} to ${r[1]}`, amounts: [] }))}</div>`,
    foot: cancel() + b('Send for Approval', 'primary', 'data-act="svc-load"', 'check'),
  });
}

Object.assign(PART_ACT, {
  'member-open': (el) => { state.ui.mTab = 'details'; location.hash = `#members/${el.dataset.id}`; },
  'member-add': () => memberForm(null),
  'member-edit': (el) => memberForm(BOOK.member(el.dataset.id)),
  'member-save': (el) => {
    const m = el.dataset.id ? BOOK.member(el.dataset.id) : null;
    const keys = ['svc', 'surname', 'first', 'other', 'rank', 'cls', 'source', 'gender', 'born', 'joined', 'phone', 'email', 'address', 'bank', 'account'];
    const v = Object.fromEntries(keys.map((k) => [k, dlgValue(k)]));
    v.svc = v.svc.toUpperCase();
    const errors = [];
    if ((!m && !v.svc) || !v.surname || !v.first || !v.rank || !v.cls || !v.gender) errors.push('Fill in every field marked *.');
    if (!m && v.svc && serviceTaken(v.svc)) errors.push(`${v.svc} already belongs to a member.`);
    if (!dmyToIso(v.born) || !dmyToIso(v.joined)) errors.push('Give each date as dd/mm/yyyy.');
    if (v.account && !/^\d{10}$/.test(v.account)) errors.push('The account number is 10 digits.');
    if (errors.length) { memberForm(m, errors, v); document.getElementById('dialog-body').scrollTop = 0; return; }
    const head = { ...v, cls: Number(v.cls), born: dmyToIso(v.born), joined: dmyToIso(v.joined) };
    delete head.svc;
    if (m) { Object.assign(m, head); changed(`${memberName(m)} saved.`); return; }
    const added = { id: BOOK.members.length + 1, svc: v.svc, former: [], left: '', dpf: true, beneficiaries: [], ...head };
    BOOK.members.push(added);
    changed(`${memberName(added)} added.`);
    state.ui.mTab = 'details';
    location.hash = `#members/${added.id}`;
  },
  'member-leave': (el) => {
    const m = BOOK.member(el.dataset.id);
    openDialog({ title: 'Record Leaving', size: 'sm', body: `<form class="grid gap-4" novalidate><p id="leave-error" class="hidden text-xs font-medium text-error" role="alert">Give the date as dd/mm/yyyy.</p><p class="text-sm">No contribution is expected after this date. The balances stay until a claim pays them.</p>${field('Date Left *', input('left', dmy(TODAY), 'inputmode="numeric"'))}</form>`, foot: cancel() + b('Record Leaving', 'primary', `data-act="member-leave-go" data-id="${m.id}"`, 'check') });
  },
  'member-leave-go': (el) => {
    const m = BOOK.member(el.dataset.id);
    const iso = dmyToIso(dlgValue('left'));
    if (!iso) { document.getElementById('leave-error').classList.remove('hidden'); return; }
    m.left = iso;
    changed(`${memberName(m)} recorded as left.`);
  },
  'member-back': (el) => { const m = BOOK.member(el.dataset.id); ask('Reinstate Member', `<p>Make ${esc(memberName(m))} active again? Contributions are expected from them again.</p>`, 'Reinstate', () => { m.left = ''; changed(`${memberName(m)} is active.`); }); },
  'member-upload': () => uploadDialog('Upload Members', 'Excel file in the template’s layout: one member on each row', 'member-file', [['good', 'new-members.xlsx', 'Three new members'], ['bad', 'members-draft.xlsx', 'A file with mistakes']]),
  'member-file': (el) => uploadResult(el.dataset.file),
  'member-load': () => {
    const fresh = NEW_MEMBERS.filter(([svc]) => !serviceTaken(svc));
    fresh.forEach(([svc, surname, first, rank, cls]) => BOOK.members.push({ id: BOOK.members.length + 1, svc, former: [], surname, first, other: '', rank, cls, source: 'navy', gender: first === 'Mercy' ? 'Female' : 'Male', born: '2000-01-15', joined: TODAY, left: '', phone: '', email: '', address: '', bank: '', account: '', dpf: true, beneficiaries: [] }));
    changed(`${plural(fresh.length, 'member')} added.`);
  },
  'svc-change': (el) => svcChangeForm(BOOK.member(el.dataset.id)),
  'svc-save': (el) => {
    const m = BOOK.member(el.dataset.id);
    const svc = dlgValue('svc').toUpperCase();
    const reason = dlgValue('reason');
    if (!svc || !reason) { svcChangeForm(m, 'Give the new number and the reason.'); return; }
    if (serviceTaken(svc)) { svcChangeForm(m, `${svc} already belongs to a member.`); return; }
    BOOK.serviceChanges.push({ id: BOOK.serviceChanges.length + 1, member: m.id, from: m.svc, to: svc, reason, status: 'waiting', enteredBy: ME.username, on: TODAY });
    changed('Change sent for approval.');
  },
  'svc-upload': () => uploadDialog('Change Service Numbers', 'Excel file: old number and new number on each row', 'svc-file', [['good', 'new-numbers.xlsx', 'Two changes'], ['bad', 'numbers-draft.xlsx', 'A file with mistakes']]),
  'svc-file': (el) => svcResult(el.dataset.file),
  'svc-load': () => {
    NEW_NUMBERS.forEach(([from, to]) => { const m = BOOK.memberBySvc(from); if (m && !pendingChange(m) && !serviceTaken(to)) BOOK.serviceChanges.push({ id: BOOK.serviceChanges.length + 1, member: m.id, from, to, reason: 'From the file of new numbers.', status: 'waiting', enteredBy: ME.username, on: TODAY }); });
    changed('Changes sent for approval.');
  },
  'svc-approve': (el) => {
    const c = BOOK.serviceChanges.find((x) => x.id === Number(el.dataset.id));
    const m = BOOK.member(c.member);
    confirmIdentity(`Change the service number of ${memberName(m)} from ${c.from} to ${c.to}.`, 'Approve Change', () => {
      m.former.push({ svc: m.svc, until: TODAY, by: c.enteredBy, approvedBy: ME.username });
      m.svc = c.to;
      c.status = 'approved';
      changed(`${memberName(m)} is now ${c.to}.`);
    });
  },
  'svc-reject': (el) => { const c = BOOK.serviceChanges.find((x) => x.id === Number(el.dataset.id)); askReason('Reject Change', 'The service number stays as it is.', 'Reject', () => { c.status = 'rejected'; changed('Change rejected.', 'info'); }); },
  'ben-add': () => benForm(routeMember(), null),
  'ben-edit': (el) => benForm(routeMember(), Number(el.dataset.i)),
  'ben-save': (el) => {
    const m = routeMember();
    const i = el.dataset.i === '' ? null : Number(el.dataset.i);
    const share = Number.parseInt(dlgValue('share'), 10);
    const row = { name: dlgValue('name'), relationship: dlgValue('relationship'), phone: dlgValue('phone'), address: dlgValue('address'), share };
    if (!row.name || !row.relationship || !/^\d{1,3}$/.test(dlgValue('share')) || share < 1) { benForm(m, i, 'Give the name, the relationship and a share of 1 or more.'); return; }
    const others = shareTotal(m) - (i === null ? 0 : m.beneficiaries[i].share);
    if (others + share > 100) { benForm(m, i, `The shares would add up to ${others + share}%. They cannot be over 100%.`); return; }
    if (i === null) m.beneficiaries.push(row); else m.beneficiaries[i] = row;
    changed('Beneficiary saved.');
  },
  'ben-remove': (el) => { const m = routeMember(); const x = m.beneficiaries[Number(el.dataset.i)]; ask('Remove Beneficiary', `<p>Remove ${esc(x.name)}?</p>`, 'Remove', () => { m.beneficiaries.splice(Number(el.dataset.i), 1); changed(`${x.name} removed.`); }, { variant: 'danger', icon: 'trash-2' }); },
  'member-statement': (el) => { state.ui.stFund = el.dataset.fund; state.ui.mTab = 'statement'; render(); },
  'statement-print': (el) => { const m = BOOK.member(el.dataset.id); const c = statementChoice(m); showPdf('Member Statement', ...statementData(BOOK, m, c.fund, c.from, c.to)); },
});
