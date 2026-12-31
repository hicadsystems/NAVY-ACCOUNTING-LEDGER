/*
 * Members: the register, one member's record with everything that points at them, and the refresh from payroll.
 * Payroll holds the people: nothing here adds, changes or removes one. A member's accounts follow the member,
 * not the service number.
 */
const memberState = (m) => (m.left ? pill('Left', 'neutral') : pill('Active', 'success'));
const unsettled = (x) => x.status === 'open' || x.status === 'proposed';
const toSettle = (m) => BOOK.refresh.settle.some((x) => x.member === m.id && unsettled(x));
const memberFace = (m, size = 'h-10 w-10 text-xs', extra = '') => avatar(memberName(m), size, extra, m.photo);
const refreshed = () => {
  const link = can('members.refresh') ? `<a href="#members/refresh" class="font-medium text-secondary underline-offset-2 hover:underline">What Changed</a>` : '';
  return `<p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">${ic('refresh-cw', 'icon h-3.5 w-3.5 flex-none')}<span>From payroll, refreshed ${esc(BOOK.refresh.on)}</span>${link}</p>`;
};

function viewMembers() {
  const all = rowsOr(BOOK.members);
  const tab = tabNow('memberTab', [['active'], ['left'], ['all']]);
  const cls = state.ui.memberClass || '';
  const rows = all.filter((m) => (tab === 'all' || (tab === 'left') === !!m.left) && (!cls || m.cls === Number(cls))
    && matches('members', m.svc, ...m.former.map((x) => x.svc), memberFull(m), rankName(m.rank)))
    .map((m) => ({ ...m, id: String(m.id), m })).sort((a, b2) => a.svc.localeCompare(b2.svc));
  return pageHeader('Personnel', 'One record for each person, whatever fund')
    + `<div class="-mt-2 mb-4">${refreshed()}</div>`
    + inTabs('memberTab', [['active', 'Active Personnel'], ['left', 'In-Active Personnel', all.filter((m) => m.left).length], ['all', 'All Personnel']])
    + filterRow(picker('memberClass', [['', 'All Classes'], ...CLASSES.map((c) => [c.id, c.name])], cls, 'Class'))
    + toolbar('members', 'Search name or service number', rows.length, ['person', 'personnel'])
    + list('members', {
      rows, act: 'member-open', emptyIcon: 'users', emptyTitle: 'No Personnel Found', emptyText: all.length ? 'Change the search or the filters.' : 'Members arrive from payroll at the next refresh.',
      columns: [['Service Number', (r) => `<span class="font-mono text-xs">${esc(r.svc)}</span>`], ['Full Name', (r) => `<span class="flex items-center gap-2">${memberFace(r.m, 'h-7 w-7 text-2xs', 'ring-0')}<span>${esc(memberFull(r.m))}</span></span>`], ['Rank', (r) => esc(rankName(r.rank))], ['Gender', (r) => esc(r.m.gender || 'N/A')], ['Account Number', (r) => mono(r.m.account || 'N/A')], ['Class', (r) => esc(className(r.cls))], ['Status', (r) => `${memberState(r.m)}${toSettle(r.m) ? ` ${pill('Number to Settle', 'warning')}` : ''}`]],
      card: (r) => ({ avatar: memberFace(r.m), title: memberName(r.m), subtitle: memberLine(r.m), aside: r.left ? memberState(r.m) : toSettle(r.m) ? pill('To Settle', 'warning') : '' }),
    });
}

// ---- one member -----------------------------------------------------------------------------------------
const MEMBER_TABS = [['details', 'Personal Details'], ['family', 'Family'], ['accounts', 'Accounts'], ['contributions', 'Contributions'], ['loans', 'Loans'], ['claims', 'Claims'], ['documents', 'Documents'], ['school', 'School'], ['statement', 'Statement'], ['beneficiaries', 'Beneficiaries']];
// a tab of the record only for those who may open what it shows
const TAB_SCREEN = { documents: 'accounts.documents', beneficiaries: 'members.beneficiaries', loans: 'loans.register', claims: 'claims.register' };
const memberTabs = () => MEMBER_TABS.filter(([k]) => !TAB_SCREEN[k] || can(TAB_SCREEN[k]));
const shareTotal = (m) => m.beneficiaries.reduce((t, x) => t + x.share, 0);
const userOfMember = (m) => USERS.find((u) => u.member === m.id);
const schoolChildren = (m) => childrenOfMember(BOOK, m.id);
// every document with a line on one of the member's accounts, or that pays a claim of theirs
const memberDocs = (m) => BOOK.docs.filter((d) => d.lines.some((l) => BOOK.isMemberAcct(l.acct) && l.acct.endsWith(`~${m.id}`)) || BOOK.payments.some((p) => p.kind === 'claim' && p.docs.includes(d.id) && p.items.some((id) => claimById(id).member === m.id)))
  .sort((a, b2) => b2.date.localeCompare(a.date) || b2.id - a.id);

// one place for everything that points at this member; each row opens its own page
function linkedPanel(m) {
  const accts = memberAccounts(BOOK, m);
  const saved = accts.filter((a) => a.type !== 'loan');
  const loans = BOOK.loans.filter((l) => l.member === m.id);
  const claims = BOOK.claims.filter((c) => c.member === m.id);
  const user = userOfMember(m);
  const kids = schoolChildren(m);
  const inNavip = saved.some((a) => a.fund === 'NVP') || !!navipRec(m.id);
  const owed = sum(loans.filter((l) => l.status === 'paid'), (l) => loanBalance(BOOK, l));
  const paidClaims = claims.filter((c) => c.status === 'paid');
  const row = (icon, title, sub, value, attrs) => {
    const inner = `<span class="flex h-9 w-9 flex-none items-center justify-center rounded-ctl bg-brand/10 text-brand">${ic(icon)}</span><span class="min-w-0 flex-1"><b class="block text-sm font-semibold">${esc(title)}</b><span class="block break-words text-xs text-muted-foreground">${esc(sub)}</span></span>${value ? `<span class="whitespace-nowrap text-sm font-medium tabular-nums">${esc(value)}</span>` : ''}`;
    const cls = 'flex min-h-14 w-full items-center gap-3 rounded-card border border-border/70 px-3 py-2 text-left';
    if (!attrs) return `<div class="${cls}">${inner}<span class="w-4 flex-none"></span></div>`;
    const end = `${inner}${ic('chevron-right', 'icon flex-none text-muted-foreground')}`;
    return attrs.href ? `<a href="#${attrs.href}" class="${cls} hover:bg-subtle">${end}</a>` : `<button type="button" ${attrs.act} class="${cls} hover:bg-subtle">${end}</button>`;
  };
  const tab = (k) => ({ act: `data-act="intab" data-key="mTab" data-to="${k}"` });
  return panel('Linked Records', `<div class="grid grid-cols-3 gap-2 phone:grid-cols-1">
    ${row('book-open', 'Accounts', accts.length ? plural(accts.length, 'account') : 'No account yet', '', tab('accounts'))}
    ${row('database', 'Contributions', saved.length ? saved.map((a) => BOOK.fund(a.fund).name).join(', ') : 'Nothing contributed yet', saved.length ? naira(-saved.reduce((t, a) => t + a.balance, 0n)) : '', tab('contributions'))}
    ${can('loans.register') ? row('hand-coins', 'Loans', loans.length ? `${plural(loans.length, 'loan')}${owed ? ', still owed' : ''}` : 'No loan', owed ? naira(owed) : '', tab('loans')) : ''}
    ${can('claims.register') ? row('shield-check', 'Claims', claims.length ? `${plural(claims.length, 'claim')}${paidClaims.length ? `, ${paidClaims.length} paid` : ''}` : 'No claim', paidClaims.length ? naira(sum(paidClaims, (c) => c.calc.due)) : '', tab('claims')) : ''}
    ${can('navip.records') ? row('shield-user', 'Navip', navipRec(m.id) ? 'Dates and schedule' : inNavip ? 'Contributes, no dates entered yet' : 'No NAVIP contribution yet', '', { href: `navip/${m.id}` }) : ''}
    ${can('accounts.documents') ? row('file-text', 'Documents', plural(memberDocs(m).length, 'document'), '', tab('documents')) : ''}
    ${row('graduation-cap', 'Children in School', kids.length ? kids.map((k) => k.first).join(', ') : 'None', kids.length ? String(kids.length) : '', tab('school'))}
    ${row('circle-user', 'User Account', user ? `${user.username} · ${user.role}` : 'No user account', '', user && can('admin.users') ? { act: `data-act="linked-user" data-id="${user.username}"` } : null)}
  </div>`, { cls: 'mb-4' });
}

function memberDetails(m) {
  return `${linkedPanel(m)}<div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1">
    ${panel('Personal Details', facts([['Service Number', m.svc], ['Rank', rankName(m.rank)], ['Date of Birth', dmy(m.born)], ['Surname', m.surname], ['First Name', m.first], ['Middle Name', m.other], ['Sex', m.gender], ['Address', m.address], ['Phone Number', m.phone], ['Email', m.email], ['Bank Name', m.bank], ['Account Number', m.account], ['Date Joined', dmy(m.joined)], ['Date Left', dmy(m.left)]]))}
    ${panel('Other Details', facts([['Former Service Numbers', m.former.map((x) => `${x.svc} (until ${dmy(x.until)})`).join(', ')], ['Class', className(m.cls)], ['Dependant Fund', m.dpf ? 'Contributes' : 'Does not contribute']]))}</div>`;
}
function memberFamily(m) {
  const spouse = isEmpty() ? null : m.spouse;
  const inSchool = (c) => (schoolChildren(m).some((x) => x.name === c.name) ? pill('In School', 'info') : '');
  return `<div class="space-y-4">
    ${panel('Spouse', spouse ? facts([['Name', spouse.name], ['Phone', spouse.phone]]) : `<p class="text-sm text-muted-foreground">Payroll has no spouse for this member.</p>`)}
    ${panel('Children', lineTable({
    columns: [['Name', (c) => `<span class="font-medium">${esc(c.name)}</span>`], ['Gender', (c) => c.gender || 'N/A'], ['Date of Birth', (c) => dmy(c.born) || 'N/A'], ['School Scheme', (c) => inSchool(c) || '-']],
    rows: rowsOr(m.children), none: 'Payroll has no children for this member.', phone: (c) => ({ title: c.name, subtitle: `${c.gender || 'N/A'} · born ${dmy(c.born) || 'N/A'}`, amounts: [['School Scheme', inSchool(c)]] }),
  }))}
    ${panel('Next of Kin', lineTable({
    columns: [['Name', (x) => `<span class="font-medium">${esc(x.name)}</span>`], ['Relationship', (x) => esc(x.relationship)], ['Phone', (x) => esc(x.phone || 'N/A')], ['Address', (x) => esc(x.address || 'N/A')]],
    rows: rowsOr(m.kin), none: 'Payroll has no next of kin for this member.', phone: (x) => ({ title: x.name, subtitle: x.relationship, amounts: [['Phone', esc(x.phone || 'N/A')], ['Address', esc(x.address || 'N/A')]] }),
  }))}
    ${waitingLine('Family details come from payroll. A mistake is corrected in payroll, and the next refresh brings it here.')}</div>`;
}
function memberDocuments(m) {
  const onMember = (d) => sum(d.lines.filter((l) => BOOK.isMemberAcct(l.acct) && l.acct.endsWith(`~${m.id}`)), (l) => l.dr - l.cr);
  const open = (d) => `<button type="button" data-act="doc-open" data-id="${d.id}" class="${btn.ghost}">Open</button>`;
  return lineTable({
    columns: [['Date', (d) => dmy(d.date)], ['Document No', (d) => `<span class="font-mono text-xs">${d.no}</span>`], ['Remarks', (d) => esc(d.narration), 'break-words'], ['Fund', (d) => esc(BOOK.fund(d.fund).name)], ['Amount (₦)', (d) => (onMember(d) ? sided(onMember(d)).replace('₦', '') : '-'), 'num'], ['Status', docPill], ['', open, 'text-right']],
    rows: rowsOr(memberDocs(m)), none: 'No document names this member.',
    phone: (d) => ({ title: d.narration, subtitle: `${dmy(d.date)} · ${d.no} · ${BOOK.fund(d.fund).name}`, amounts: [['Amount', onMember(d) ? sided(onMember(d)) : ''], ['', `${docPill(d)} ${open(d)}`]] }),
  });
}
function memberSchool(m) {
  const rows = rowsOr(schoolChildren(m));
  const spare = isEmpty() ? [] : childrenToPick(m, 0);
  const open = (x) => (can('school.students') ? `<a href="#school/students/${x.id}" class="${btn.ghost}" aria-label="Open ${esc(studentName(x))}">Open</a>` : '');
  const from = (x) => pill(x.source === 'payroll' ? 'From Payroll' : 'Entered Here', x.source === 'payroll' ? 'neutral' : 'info');
  const add = ({ i, c }) => (can('school.students', 'add') ? `<button type="button" data-act="sch-student-new" data-member="${m.id}" data-child="${i}" class="${btn.ghost}" aria-label="Add ${esc(c.name)} to School">Add to School</button>` : '-');
  return `<div class="mb-3 flex flex-wrap items-center gap-2"><p class="min-w-0 flex-1 text-sm text-muted-foreground">This member’s children in the school scheme, and payroll’s list beside them.</p>${bIf('school.students', 'add', 'New Student', 'primary', `data-act="sch-student-new" data-member="${m.id}"`, 'plus')}</div>
    <div class="grid grid-cols-5 items-start gap-4 phone:grid-cols-1"><div class="col-span-3 min-w-0 phone:col-span-1">${panel('Children in the School', lineTable({
    columns: [['Child', (x) => two(studentName(x), x.reg)], ['School', (x) => two(school_(x.school).name, gradeName(x.cls)), 'break-words'], ['Status', (x) => `${studentPill(x)}<span class="mt-1 block">${from(x)}</span>`], ['', open, 'text-right']],
    rows, none: 'No child of this member is in the school scheme.', phone: (x) => ({ title: studentName(x), subtitle: `${school_(x.school).name} · ${gradeName(x.cls)} · ${x.reg}`, amounts: [['Status', studentPill(x)], ['Details', from(x)], ['', open(x)]] }),
  }))}</div>
    <div class="col-span-2 min-w-0 phone:col-span-1">${panel('Payroll’s Children Not in School', lineTable({
    columns: [['Name', (x) => two(x.c.name, `${x.c.gender || 'N/A'} · born ${dmy(x.c.born) || 'N/A'}`)], ['', add, 'text-right']],
    rows: spare, none: m.children.length ? 'Every child payroll has is in the school.' : 'Payroll has no children for this member.', phone: (x) => ({ title: x.c.name, subtitle: `${x.c.gender || 'N/A'} · born ${dmy(x.c.born) || 'N/A'}`, amounts: [['', add(x)]] }),
  }))}</div></div>`;
}
function memberAccountsView(m) {
  const rows = rowsOr(memberAccounts(BOOK, m));
  return lineTable({
    columns: [['Fund', (a) => esc(BOOK.fund(a.fund).name)], ['Account', (a) => `<span class="font-mono text-xs">${a.code}</span>`], ['Kind', (a) => (a.type === 'loan' ? 'Loan' : 'Contribution')], ['Balance (₦)', (a) => sided(a.balance).replace('₦', ''), 'num'], ['', (a) => `<button type="button" data-act="member-statement" data-fund="${a.fund}" class="${btn.ghost}">Statement</button>`, 'text-right']],
    rows, none: 'No account yet: one opens with the first posting.',
    phone: (a) => ({ title: `${BOOK.fund(a.fund).name}: ${a.type === 'loan' ? 'Loan' : 'Contribution'}`, subtitle: a.code, amounts: [['Balance', sided(a.balance)], ['', `<button type="button" data-act="member-statement" data-fund="${a.fund}" class="${btn.ghost}">Statement</button>`]] }),
  });
}
const monthStatus = { twice: ['Collected Twice', 'error'], counted: ['Counts for the Year', 'info'], alone: ['On Its Own', 'warning'], matched: ['Matched', 'success'], short: ['Short', 'warning'], over: ['Over', 'info'], missing: ['Missing', 'error'], 'not-taken': ['Not Taken Yet', 'neutral'] };
const monthPill = (s) => pill(monthStatus[s][0], monthStatus[s][1]);
function memberContributions(m) {
  const funds = BOOK.funds.filter((f) => f.contribution && (f.id !== 'DPF' || m.dpf));
  const fund = funds.some((f) => f.id === state.ui.mcFund) ? state.ui.mcFund : funds[0].id;
  const rows = rowsOr([...MONTHS].reverse().map((p) => { const r = contributionMonth(BOOK, fund, p).rows.find((x) => x.member.id === m.id); return r ? { ...r, p } : null; }).filter(Boolean));
  const acct = BOOK.memberAcct(BOOK.fund(fund).contribution, m.id);
  const year = BOOK.fund(fund).how === 'year';
  return filterRow(picker('mcFund', funds.map((f) => [f.id, f.name]), fund, 'Fund'))
    + tiles([tile('Contributed to Date', naira(-balanceOf(BOOK, fund, acct)), { icon: 'database', sub: BOOK.fund(fund).name }), tile(`Amount for ${rankName(m.rank)}`, rateFor(fund, m), { icon: 'sliders-horizontal', tone: 'blue', sub: year ? 'Once a year' : `Each month, ${openMonth(BOOK.fund(fund))}` })], 'grid-cols-2')
    + lineTable({
      columns: [['Month', (r) => period.label(r.p)], ['Expected (₦)', (r) => amount(r.expected), 'num'], ...(year ? [['Came in It (₦)', (r) => amount(r.came) || '0.00', 'num']] : []), [year ? 'In the Year (₦)' : 'Received (₦)', (r) => (r.status === 'not-taken' ? '-' : amount(r.received) || '0.00'), 'num'], ['Difference (₦)', (r) => amount(r.difference), 'num'], ['Status', (r) => monthPill(r.status)]],
      rows, none: year ? 'Nothing has been collected of this member yet.' : 'No contribution is expected of this member.',
      phone: (r) => ({ title: period.label(r.p), subtitle: monthStatus[r.status][0], amounts: [['Expected', amount(r.expected)], ...(year ? [['Came in It', amount(r.came) || '0.00']] : []), [year ? 'In the Year' : 'Received', r.status === 'not-taken' ? '' : amount(r.received) || '0.00'], ['Difference', amount(r.difference)]] }),
    });
}
function rateFor(fund, m) {
  const v = BOOK.rateFor(fund, m.rank, BOOK.fund(fund).openPeriod);
  return v === null ? 'Not set' : naira(v);
}
function memberLoans(m) {
  const rows = rowsOr(BOOK.loans.filter((l) => l.member === m.id)).map((l) => ({ id: String(l.id), l, balance: loanBalance(BOOK, l) })).sort((a, c) => c.l.applied.localeCompare(a.l.applied));
  return `<div class="mb-3 flex flex-wrap items-center gap-2"><p class="min-w-0 flex-1 text-sm text-muted-foreground">This member’s applications and loans.</p>${bIf('loans.register', 'add', 'Loan Application', 'primary', `data-act="loan-new" data-member="${m.id}"`, 'plus')}</div>`
    + list('memberLoans', {
      rows, act: 'loan-open', emptyIcon: 'hand-coins', emptyTitle: 'No Loans', emptyText: 'No application has been made.',
      columns: [['Application', (r) => mono(applicationNo(BOOK, r.l))], ['Loan', (r) => esc(loanType(r.l.type).name)], ['Entered', (r) => dmy(r.l.applied)], ['Amount (₦)', (r) => amount(r.l.amount), NUM], ['Monthly (₦)', (r) => amount(r.l.monthly), NUM], ['Still Owed (₦)', (r) => amount(r.balance) || (r.l.status === 'repaid' ? '0.00' : ''), NUM], ['Status', (r) => loanPill(r.l)]],
      card: (r) => ({ title: loanType(r.l.type).name, subtitle: `${naira(r.l.amount)}${r.balance ? ` · owes ${naira(r.balance)}` : ''} · ${dmy(r.l.applied)}`, aside: loanPill(r.l) }),
    });
}
function memberClaims(m) {
  const rows = rowsOr(BOOK.claims.filter((c) => c.member === m.id)).map((c) => ({ id: String(c.id), c }));
  return `<div class="mb-3 flex flex-wrap items-center gap-2"><p class="min-w-0 flex-1 text-sm text-muted-foreground">Claims made on the funds for this member.</p>${bIf('claims.register', 'add', 'Claim Application', 'primary', `data-act="claim-new" data-member="${m.id}"`, 'plus')}</div>`
    + list('memberClaims', {
      rows, act: 'claim-open', emptyIcon: 'file-text', emptyTitle: 'No Claims', emptyText: 'No claim has been made.',
      columns: [['Claim', (r) => mono(r.c.no)], ['Type', (r) => two(claimType(r.c.type).name, r.c.reason)], ['Date', (r) => dmy(r.c.date)], ['Claim (₦)', (r) => amount(r.c.calc.gross), NUM], ['Deducted (₦)', (r) => amount(r.c.calc.deducted) || '0.00', NUM], ['Due (₦)', (r) => amount(r.c.calc.due) || '0.00', NUM], ['Status', (r) => claimPill(r.c)]],
      card: (r) => ({ title: claimType(r.c.type).name, subtitle: `${naira(r.c.calc.due)} · ${dmy(r.c.date)}`, aside: claimPill(r.c) }),
    });
}
// ---- beneficiaries: entered here, and in force once a second person approves; next of kin beside, from payroll
const benChange = (m) => BOOK.benChanges.find((x) => x.member === m.id && x.status === 'waiting');
const benWorking = (m) => (benChange(m) ? benChange(m).list : m.beneficiaries);
const benTotal = (list_) => list_.reduce((t, x) => t + x.share, 0);
const payrollPeople = (m) => [...m.kin.map((x) => ({ name: x.name, relationship: x.relationship, phone: x.phone || '', address: x.address || '', from: 'Next of kin' })),
  ...(m.spouse ? [{ name: m.spouse.name, relationship: 'Spouse', phone: m.spouse.phone || '', address: m.address, from: 'Spouse' }] : []),
  ...m.children.map((c) => ({ name: c.name, relationship: c.gender === 'Female' ? 'Daughter' : 'Son', phone: '', address: m.address, from: 'Child' }))]
  .filter((x, i, all) => all.findIndex((y) => y.name === x.name) === i);
function benTable(rows, edit) {
  const button = (x) => (edit ? `<button type="button" data-act="ben-edit" data-i="${x.i}" class="${btn.ghost}">${ic('pencil')}Edit</button>` : '');
  return lineTable({
    columns: [['Name', (x) => `<span class="block font-medium">${esc(x.name)}</span><span class="block text-xs text-muted-foreground">${esc(x.phone || 'No phone')}</span>`], ['Relationship', (x) => esc(x.relationship)], ['Bank Account', (x) => (x.account ? mono(`${x.bank} ${x.account}`) : 'N/A')], ['Share %', (x) => String(x.share), 'num'], ['', button, 'text-right']],
    rows, none: 'No beneficiary is recorded.', foot: rows.length ? ['Total', '', '', String(benTotal(rows)), ''] : null,
    phone: (x) => ({ title: x.name, subtitle: `${x.relationship} · ${x.phone || 'No phone'}${x.account ? ` · ${x.bank} ${x.account}` : ''}`, amounts: [['Share %', String(x.share)], ['', button(x)]] }),
  });
}
function memberBeneficiaries(m) {
  const change = isEmpty() ? null : benChange(m);
  const rows = rowsOr(m.beneficiaries.map((x, i) => ({ ...x, i })));
  const proposed = change ? change.list.map((x, i) => ({ ...x, i })) : [];
  const total = benTotal(rows);
  const may = can('members.beneficiaries', 'edit');
  const about = m.id === myMember();
  const people = isEmpty() ? [] : payrollPeople(m);
  const banner = change ? `<div class="mb-4 space-y-3 rounded-card border border-warning/40 bg-warning-soft p-3">
      <p class="text-sm font-semibold text-warning">A change is waiting for approval</p>
      <p class="text-sm text-warning">Entered by ${esc(userName(change.enteredBy))} on ${dmy(change.enteredOn)}. The list below this one stays in force until it is approved.</p>
      ${benTable(proposed, may)}
      <div class="flex flex-wrap justify-end gap-2">${ownEntry(change) ? '<span class="self-center text-xs text-warning">Another person must approve it.</span>' : ''}${decide('members.beneficiaries', change, about, `data-act="ben-approve" data-id="${change.id}"`, `data-act="ben-reject" data-id="${change.id}"`)}</div></div>` : '';
  return `<div class="mb-3 flex flex-wrap items-center gap-2"><p class="min-w-0 flex-1 text-sm text-muted-foreground">Who receives what is due to the member. A change counts once a second person approves it.</p>${bIf('members.beneficiaries', 'add', 'Add Beneficiary', 'primary', 'data-act="ben-add"', 'plus')}</div>
    ${banner}
    <div class="grid grid-cols-3 items-start gap-4 phone:grid-cols-1">
      <div class="col-span-2 min-w-0 space-y-3 phone:col-span-1"><h3 class="text-sm font-semibold">In Force</h3>
        ${rows.length && total < 100 ? warnLine(`The shares add up to ${total}%: ${100 - total}% is not given to anyone.`) : ''}
        ${benTable(rows, may && !change)}
        ${openRule('M7', 'Shares over 100% are refused. Must they add up to exactly 100%? A death claim is not paid until they do.')}</div>
      <div class="min-w-0">${panel('From Payroll', people.length ? people.map((x, i) => `<div class="flex items-center gap-2 border-b border-border px-3 py-2 last:border-0"><span class="min-w-0 flex-1"><b class="block truncate text-sm font-semibold">${esc(x.name)}</b><span class="block truncate text-xs text-muted-foreground">${esc(x.from)} · ${esc(x.relationship)}</span></span>${bIf('members.beneficiaries', 'add', 'Use', 'ghost', `data-act="ben-add" data-kin="${i}"`, 'plus')}</div>`).join('') : '<p class="px-3 py-3 text-sm text-muted-foreground">Payroll has no next of kin, spouse or child for this member.</p>', { pad: false })}<p class="mt-2 text-xs text-muted-foreground">Read from payroll. Nothing here changes it.</p></div>
    </div>`;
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
      columns: [['Date', (r) => dmy(r.doc.date)], ['Document No', (r) => `<span class="font-mono text-xs">${r.doc.no}</span>`], ['Remarks', (r) => esc(r.memo || r.doc.narration), 'break-words'], ['Debit (₦)', (r) => amount(r.dr), 'num'], ['Credit (₦)', (r) => amount(r.cr), 'num'], ['Balance (₦)', (r) => sided(r.balance).replace('₦', ''), 'num']],
      rows: s.rows, none: 'Nothing was posted in these months.',
      foot: ['Total', '', '', amount(s.debit) || '0.00', amount(s.credit) || '0.00', sided(s.closing).replace('₦', '')],
      phone: (r) => ({ title: r.memo || r.doc.narration, subtitle: `${dmy(r.doc.date)} · ${r.doc.no}`, amounts: [['Debit', amount(r.dr)], ['Credit', amount(r.cr)], ['Balance', sided(r.balance)]] }),
    });
}

function viewMember(id) {
  const m = BOOK.member(id);
  if (!m) return pageHeader('Personnel Not Found') + `<div class="${CARD}">${empty('users', 'No Such Person')}</div>`;
  const tabs = memberTabs();
  const tab = tabNow('mTab', tabs);
  const mine = userOfMember(m) && userOfMember(m).username === ME.username;
  const body = { details: memberDetails, family: memberFamily, accounts: memberAccountsView, contributions: memberContributions, loans: memberLoans, claims: memberClaims, documents: memberDocuments, school: memberSchool, statement: memberStatement, beneficiaries: memberBeneficiaries }[tab](m);
  return `<a href="#members" class="mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:h-tap">${ic('arrow-left')}Personnel</a>
    <div class="mb-3 flex items-center gap-4 phone:gap-3">${memberFace(m, 'h-20 w-20 text-2xl phone:h-16 phone:w-16 phone:text-xl')}<div class="min-w-0 flex-1"><h1 class="break-words text-2xl font-semibold tracking-tight">${esc(memberFull(m))}</h1><p class="text-sm text-muted-foreground">${esc(memberLine(m))}</p><div class="mt-1 flex flex-wrap gap-1.5">${memberState(m)}${toSettle(m) ? pill('Number to Settle', 'warning') : ''}</div></div></div>
    <div class="mb-4">${refreshed()}</div>
    ${mine ? `<div class="mb-4">${waitingLine('This is your own member record. You can read it, but you cannot approve anything about yourself.')}</div>` : ''}
    ${inTabs('mTab', tabs)}${body}`;
}

// ---- the refresh from payroll ---------------------------------------------------------------------------
const openSettle = () => BOOK.refresh.settle.filter(unsettled);
function viewRefresh() {
  const r = BOOK.refresh;
  const of = (key) => rowsOr(r[key]);
  const counts = { added: of('added').length, changed: of('changed').length, left: of('left').length, renumbered: of('renumbered').length, settle: rowsOr(openSettle()).length };
  const head = pageHeader('Refresh From Payroll', 'Members are copied from payroll every day, and whenever asked', bIf('members.refresh', 'add', 'Refresh Now', 'primary', 'data-act="refresh-now"', 'refresh-cw'));
  if (isEmpty()) return head + `<div class="${CARD} overflow-hidden">${empty('refresh-cw', 'Not Refreshed Yet', 'No member has been read from payroll.')}</div>`;
  const tabs = [['settle', 'To Settle', counts.settle], ['changed', 'Changed'], ['added', 'Added'], ['left', 'Left'], ['renumbered', 'Renumbered'], ['runs', 'Earlier Runs']];
  const tab = tabNow('rfTab', tabs);
  const who = (id) => { const m = BOOK.member(id); return `<span class="flex items-center gap-2">${memberFace(m, 'h-7 w-7 text-2xs', 'ring-0')}<a href="#members/${m.id}" class="min-w-0 font-medium text-secondary hover:underline">${esc(memberName(m))}</a></span>`; };
  const mono = (v) => `<span class="font-mono text-xs">${esc(v)}</span>`;
  const table = (rows, columns, phone, none) => lineTable({ columns, rows, phone, none });
  const bodies = {
    settle: () => (r.settle.length ? `<div class="space-y-3">${r.settle.map(settleCard).join('')}</div>` : `<div class="${CARD}">${empty('circle-check', 'Nothing to Settle')}</div>`),
    changed: () => table(of('changed'), [['Full Name', (x) => who(x.member)], ['What', (x) => esc(x.what)], ['Was', (x) => esc(x.was || 'N/A')], ['Now', (x) => esc(x.now || 'N/A')]],
      (x) => ({ title: memberName(BOOK.member(x.member)), subtitle: x.what, amounts: [['Was', esc(x.was || 'N/A')], ['Now', esc(x.now || 'N/A')]] }), 'Nothing changed.'),
    added: () => table(of('added'), [['Service Number', (x) => mono(BOOK.member(x.member).svc)], ['Full Name', (x) => who(x.member)], ['Rank', (x) => esc(rankName(BOOK.member(x.member).rank))], ['Class', (x) => esc(className(BOOK.member(x.member).cls))]],
      (x) => { const m = BOOK.member(x.member); return { title: memberName(m), subtitle: memberLine(m), amounts: [] }; }, 'Nobody was added.'),
    left: () => table(of('left'), [['Service Number', (x) => mono(BOOK.member(x.member).svc)], ['Full Name', (x) => who(x.member)], ['Date Left', (x) => dmy(x.date)]],
      (x) => ({ title: memberName(BOOK.member(x.member)), subtitle: BOOK.member(x.member).svc, amounts: [['Date Left', dmy(x.date)]] }), 'Nobody left.'),
    renumbered: () => table(of('renumbered'), [['Full Name', (x) => who(x.member)], ['Old Number', (x) => mono(x.from)], ['New Number', (x) => mono(x.to)]],
      (x) => ({ title: memberName(BOOK.member(x.member)), subtitle: `${x.from} to ${x.to}`, amounts: [] }), 'No number changed.'),
    runs: () => table(rowsOr(r.runs), [['Run', (x) => esc(x[0])], ['Started By', (x) => esc(x[1])], ['Added', (x) => String(x[2]), 'num'], ['Changed', (x) => String(x[3]), 'num'], ['Left', (x) => String(x[4]), 'num'], ['Renumbered', (x) => String(x[5]), 'num'], ['To Settle', (x) => String(x[6]), 'num'], ['Problem', (x) => (x[7] ? `<span class="text-error">${esc(x[7])}</span>` : '-')]],
      (x) => ({ title: x[0], subtitle: x[7] || x[1], amounts: [['Added', String(x[2])], ['Changed', String(x[3])], ['Left', String(x[4])], ['Renumbered', String(x[5])], ['To Settle', String(x[6])]] }), 'No run yet.'),
  };
  const stat = (label, n, icon, tone) => tile(label, String(n), { icon, tone });
  return head + `<p class="mb-3 text-sm">Last run ${esc(r.on)}, started by ${esc(r.by === 'Daily job' ? 'the daily job' : r.by)}.</p>`
    + `<div class="mb-4 grid grid-cols-5 gap-3 phone:grid-cols-2">${[stat('Added', counts.added, 'user-plus', 'brand'), stat('Changed', counts.changed, 'pencil', 'blue'), stat('Left', counts.left, 'log-out', 'primary'), stat('Renumbered', counts.renumbered, 'refresh-cw', 'blue'), stat('To Settle', counts.settle, 'triangle-alert', 'red')].join('')}</div>`
    + inTabs('rfTab', tabs) + bodies[tab]();
}
function settleCard(x, i) {
  const m = BOOK.member(x.member);
  const old = x.status === 'same' ? m.former[m.former.length - 1].svc : m.svc;
  const side = (title, rows) => `<div class="min-w-0 rounded-card border border-border/70 p-3"><p class="mb-1 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">${title}</p>${facts(rows)}</div>`;
  const said = x.choice === 'same' ? 'the same person' : 'not the same person';
  const about = m.id === myMember();
  const outcome = x.status === 'open'
    ? `${x.refused ? warnLine(`Not approved by ${userName(x.refusedBy)}: ${x.refused}`, 'error') : ''}${can('members.refresh', 'add') ? `<div class="flex justify-end">${b('Settle', 'primary', `data-act="settle-open" data-i="${i}"`, 'check')}</div>` : waitingLine('Waiting for someone who may settle it.')}`
    : x.status === 'proposed'
      ? `<div class="space-y-2 rounded-card bg-warning-soft px-4 py-3 text-sm text-warning" role="note"><p><b>Proposed: ${said}.</b> ${esc(x.reason)} (${esc(userName(x.enteredBy))}, ${dmy(x.enteredOn)}). Nothing changes until a second person approves.</p>
        <div class="flex flex-wrap justify-end gap-2">${ownEntry(x) ? '<span class="self-center text-xs">Another person must approve it.</span>' : ''}${decide('members.refresh', x, about, `data-act="settle-approve" data-i="${i}"`, `data-act="settle-refuse" data-i="${i}"`)}</div></div>`
      : waitingLine(`${x.status === 'same' ? 'Settled as the same person' : 'Settled as two people: payroll has to correct its records'}. Proposed by ${userName(x.enteredBy)}, approved by ${userName(x.approvedBy)} on ${dmy(x.approvedOn)}. ${x.reason}`);
  return panel(`${old} is no longer in payroll`, `<div class="space-y-3"><p class="text-sm">A record new to payroll, ${esc(x.record.svc)}, may be the same person. Nothing is guessed: until it is settled, the member stays as they were.</p>
    <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${side('Here', [['Service Number', old], ['Name', memberName(m)], ['Date of Birth', dmy(m.born)], ['Rank', rankName(m.rank)]])}${side('New in Payroll', [['Service Number', x.record.svc], ['Name', `${x.record.surname} ${x.record.first}`], ['Date of Birth', dmy(x.record.born)], ['Rank', rankName(x.record.rank)]])}</div>${outcome}</div>`);
}
function settleForm(i, error = '') {
  const x = BOOK.refresh.settle[i];
  const m = BOOK.member(x.member);
  const choice = (v, title, sub) => `<label class="flex cursor-pointer items-start gap-3 rounded-card border border-border p-3 hover:bg-subtle"><input type="radio" name="settle" value="${v}" class="mt-1 accent-primary" /><span class="min-w-0"><b class="block text-sm font-semibold">${esc(title)}</b><span class="block text-xs text-muted-foreground">${esc(sub)}</span></span></label>`;
  openDialog({
    title: 'Settle a Number',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}<p class="text-sm">${esc(memberName(m))}, ${esc(m.svc)}, and payroll’s new record ${esc(x.record.svc)}.</p>
      ${choice('same', 'The same person', `The member takes ${x.record.svc} and keeps ${m.svc} as a former number. Accounts and history stay with the member.`)}
      ${choice('not', 'Not the same person', 'Both stay as they are, for payroll to correct.')}
      ${field('Reason *', input('reason', ''))}<p class="text-xs text-muted-foreground">A second person approves it: an Approving Officer, or another Administrator.</p></form>`,
    foot: cancel() + b('Send for Approval', 'primary', `data-act="settle-go" data-i="${i}"`, 'check'),
  });
}
function benForm(m, i, error = '', given = null) {
  const list_ = benWorking(m);
  const x = given || (i === null ? {} : list_[i]);
  const own = i === null ? 0 : list_[i].share;
  openDialog({
    title: i === null ? 'Add Beneficiary' : 'Edit Beneficiary',
    body: `<form class="grid grid-cols-2 gap-4 phone:grid-cols-1" novalidate>${error ? `<div class="col-span-2 phone:col-span-1">${warnLine(error, 'error')}</div>` : ''}
      ${i === null && payrollPeople(m).length ? field('Pick From Payroll', optionsSelect('ben-kin', payrollPeople(m).map((p, k) => [String(k), `${p.name} (${p.from})`]), given && given.kin !== undefined ? String(given.kin) : '', 'Type it in', 'data-then="ben-pick"'), { optional: true, cls: 'col-span-2 phone:col-span-1' }) : ''}
      ${field('Name *', input('name', x.name || ''), { cls: 'col-span-2 phone:col-span-1' })}
      ${field('Relationship *', optionsSelect('relationship', TABLES.relationship.rows.map((r) => [r[0], r[0]]), x.relationship || ''))}
      ${field('Share % *', input('share', x.share ?? '', 'inputmode="numeric"'), { hint: `${100 - benTotal(list_) + own}% is not yet given.` })}
      ${field('Phone', input('phone', x.phone || '', 'type="tel"'), { optional: true })}${field('Address', input('address', x.address || ''), { optional: true })}
      ${field('Bank', optionsSelect('bank', BANKS.map((r) => [r[0], r[0]]), x.bank || ''), { optional: true })}${field('Account Number', input('account', x.account || '', 'inputmode="numeric" maxlength="10"'), { optional: true })}</form>`,
    foot: `${i === null ? '' : `<button type="button" data-act="ben-remove" data-i="${i}" class="${btn.outline} text-destructive desk:mr-auto">${ic('trash-2')}Remove</button>`}${cancel()}${b('Send for Approval', 'primary', `data-act="ben-save" data-i="${i === null ? '' : i}"`, 'check')}`,
  });
}
// the change waiting for a second person: one for each member, and the last person to touch it entered it
function proposeBen(m, list_) {
  let x = benChange(m);
  if (!x) { x = { id: BOOK.benChanges.length + 1, member: m.id, status: 'waiting' }; BOOK.benChanges.push(x); }
  Object.assign(x, { list: list_, enteredBy: ME.username, enteredOn: TODAY });
}
const routeMember = () => BOOK.member(route.split('/')[1]);

Object.assign(PART_ACT, {
  'member-open': (el) => { state.ui.mTab = 'details'; location.hash = `#members/${el.dataset.id}`; },
  'linked-user': (el) => { location.hash = '#admin/users'; setTimeout(() => ACT['user-open']({ dataset: { id: el.dataset.id } }), 60); },
  'refresh-now': () => ask('Refresh From Payroll', '<p>Read the members from payroll now? Payroll is only read; nothing is written to it.</p>', 'Refresh Now', () => {
    const r = BOOK.refresh;
    Object.assign(r, { on: NOW_TEXT, by: ME.fullName, added: [], changed: [], left: [], renumbered: [] });
    r.runs.unshift([NOW_TEXT, ME.fullName, 0, 0, 0, 0, openSettle().length, '']);
    changed('Refreshed. Nothing has changed since the last run.');
  }, { icon: 'refresh-cw' }),
  'settle-open': (el) => settleForm(Number(el.dataset.i)),
  'settle-go': (el) => {
    const i = Number(el.dataset.i);
    const pickd = document.querySelector('#dialog-body [name="settle"]:checked');
    const reason = dlgValue('reason');
    if (!pickd || !reason) { settleForm(i, 'Choose one and give the reason.'); return; }
    Object.assign(BOOK.refresh.settle[i], { status: 'proposed', choice: pickd.value, reason, refused: '', enteredBy: ME.username, enteredOn: TODAY });
    changed('Sent for approval. Nothing has changed yet.');
  },
  'settle-approve': (el) => {
    const x = BOOK.refresh.settle[Number(el.dataset.i)];
    const m = BOOK.member(x.member);
    confirmIdentity(x.choice === 'same' ? `Settle ${m.svc} and ${x.record.svc} as one person.` : `Settle ${m.svc} and ${x.record.svc} as two people.`, 'Approve', () => {
      if (x.choice === 'same') { m.former.push({ svc: m.svc, until: TODAY }); m.svc = x.record.svc; }
      Object.assign(x, { status: x.choice, approvedBy: ME.username, approvedOn: TODAY });
      changed(x.choice === 'same' ? `${memberName(m)} is now ${m.svc}.` : 'Left for payroll to correct.');
    });
  },
  'settle-refuse': (el) => {
    const x = BOOK.refresh.settle[Number(el.dataset.i)];
    askReason('Refuse the Proposal', 'The number stays to be settled.', 'Refuse', (reason) => { Object.assign(x, { status: 'open', refused: reason, refusedBy: ME.username }); changed('Proposal refused.', 'info'); });
  },
  'ben-add': (el) => {
    const m = routeMember();
    const k = el.dataset.kin;
    benForm(m, null, '', k === undefined ? null : { ...payrollPeople(m)[Number(k)], kin: Number(k) });
  },
  'ben-pick': (el) => { const m = routeMember(); benForm(m, null, '', el.value === '' ? null : { ...payrollPeople(m)[Number(el.value)], kin: Number(el.value) }); },
  'ben-edit': (el) => benForm(routeMember(), Number(el.dataset.i)),
  'ben-save': (el) => {
    const m = routeMember();
    const i = el.dataset.i === '' ? null : Number(el.dataset.i);
    const list_ = benWorking(m).map((x) => ({ ...x }));
    const share = Number.parseInt(dlgValue('share'), 10);
    const row = { name: dlgValue('name'), relationship: dlgValue('relationship'), phone: dlgValue('phone'), address: dlgValue('address'), bank: dlgValue('bank'), account: dlgValue('account'), share };
    const others = benTotal(list_) - (i === null ? 0 : list_[i].share);
    const error = !row.name || !row.relationship || !/^\d{1,3}$/.test(dlgValue('share')) || share < 1 ? 'Give the name, the relationship and a share of 1 or more.' : row.account && !/^\d{10}$/.test(row.account) ? 'An account number has 10 digits.' : others + share > 100 ? `The shares would add up to ${others + share}%. They cannot be over 100%.` : '';
    if (error) { benForm(m, i, error, row); return; }
    if (i === null) list_.push(row); else list_[i] = row;
    proposeBen(m, list_);
    changed('Sent for approval.');
  },
  'ben-remove': (el) => {
    const m = routeMember();
    const x = benWorking(m)[Number(el.dataset.i)];
    ask('Remove Beneficiary', `<p>Remove ${esc(x.name)}? The removal counts once a second person approves it.</p>`, 'Send for Approval', () => { proposeBen(m, benWorking(m).filter((y) => y !== x)); changed('Sent for approval.'); }, { variant: 'danger', icon: 'trash-2' });
  },
  'ben-approve': (el) => {
    const c = BOOK.benChanges.find((x) => x.id === Number(el.dataset.id));
    const m = BOOK.member(c.member);
    confirmIdentity(`Approve the beneficiaries of ${memberFull(m)}.`, 'Approve', () => { m.beneficiaries = c.list.map((x) => ({ ...x })); Object.assign(c, { status: 'approved', approvedBy: ME.username, approvedOn: TODAY }); changed('Beneficiaries approved.'); });
  },
  'ben-reject': (el) => { const c = BOOK.benChanges.find((x) => x.id === Number(el.dataset.id)); askReason('Reject the Change', 'The list in force stays.', 'Reject', (reason) => { Object.assign(c, { status: 'rejected', reason }); changed('Change rejected.', 'info'); }); },
  'member-statement': (el) => { state.ui.stFund = el.dataset.fund; state.ui.mTab = 'statement'; render(); },
  'statement-print': (el) => { const m = BOOK.member(el.dataset.id); const c = statementChoice(m); showPdf('Member Statement', ...statementData(BOOK, m, c.fund, c.from, c.to)); },
});
