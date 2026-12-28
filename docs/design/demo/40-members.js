/*
 * Members: the register, one member's record with everything that points at them, and the refresh from payroll.
 * Payroll holds the people: nothing here adds, changes or removes one. A member's accounts follow the member,
 * not the service number.
 */
const sourcePill = (m) => (m.source === 'ippis' ? pill('IPPIS', 'info') : pill('Navy Payroll', 'neutral'));
const memberState = (m) => (m.left ? pill('Left', 'neutral') : pill('Active', 'success'));
const toSettle = (m) => BOOK.refresh.settle.some((x) => x.member === m.id && x.status === 'open');
const memberFace = (m, size = 'h-10 w-10 text-xs', extra = '') => avatar(memberName(m), size, extra, m.photo);
const refreshed = () => {
  const link = can('members.refresh') ? `<a href="#members/refresh" class="font-medium text-secondary underline-offset-2 hover:underline">What Changed</a>` : '';
  return `<p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">${ic('refresh-cw', 'icon h-3.5 w-3.5 flex-none')}<span>From payroll, refreshed ${esc(BOOK.refresh.on)}</span>${link}</p>`;
};

function viewMembers() {
  const all = rowsOr(BOOK.members);
  const tab = tabNow('memberTab', [['active', 'Active'], ['left', 'Left'], ['all', 'All']]);
  const cls = state.ui.memberClass || '';
  const source = state.ui.memberSource || '';
  const rows = all.filter((m) => (tab === 'all' || (tab === 'left') === !!m.left) && (!cls || m.cls === Number(cls)) && (!source || m.source === source)
    && matches('members', m.svc, ...m.former.map((x) => x.svc), memberFull(m), rankName(m.rank)))
    .map((m) => ({ ...m, id: String(m.id), m })).sort((a, b2) => a.svc.localeCompare(b2.svc));
  return pageHeader('Members', 'One record for each person, whatever fund')
    + `<div class="-mt-2 mb-4">${refreshed()}</div>`
    + inTabs('memberTab', [['active', 'Active'], ['left', 'Left', all.filter((m) => m.left).length], ['all', 'All']])
    + filterRow(picker('memberClass', [['', 'All Classes'], ...CLASSES.map((c) => [c.id, c.name])], cls, 'Class') + picker('memberSource', [['', 'All'], ['navy', 'Navy Payroll'], ['ippis', 'IPPIS']], source, 'Paid Through'))
    + toolbar('members', 'Search name or number', rows.length, ['member', 'members'])
    + list('members', {
      rows, act: 'member-open', emptyIcon: 'users', emptyTitle: 'No Members Found', emptyText: all.length ? 'Change the search or the filters.' : 'Members arrive from payroll at the next refresh.',
      columns: [['Service No', (r) => `<span class="font-mono text-xs">${esc(r.svc)}</span>`], ['Name', (r) => `<span class="flex items-center gap-2">${memberFace(r.m, 'h-7 w-7 text-2xs', 'ring-0')}<span>${esc(memberFull(r.m))}</span></span>`], ['Rank', (r) => esc(rankName(r.rank))], ['Class', (r) => esc(className(r.cls))], ['Paid Through', (r) => sourcePill(r.m)], ['Status', (r) => `${memberState(r.m)}${toSettle(r.m) ? ` ${pill('Number to Settle', 'warning')}` : ''}`]],
      card: (r) => ({ avatar: memberFace(r.m), title: memberName(r.m), subtitle: memberLine(r.m), aside: r.left ? memberState(r.m) : toSettle(r.m) ? pill('To Settle', 'warning') : '' }),
    });
}

// ---- one member -----------------------------------------------------------------------------------------
const MEMBER_TABS = [['details', 'Details'], ['family', 'Family'], ['accounts', 'Accounts'], ['contributions', 'Contributions'], ['loans', 'Loans'], ['claims', 'Claims'], ['documents', 'Documents'], ['school', 'School'], ['statement', 'Statement'], ['beneficiaries', 'Beneficiaries']];
// a tab of the record only for those who may open what it shows
const memberTabs = () => MEMBER_TABS.filter(([k]) => (k !== 'documents' || can('accounts.documents')) && (k !== 'beneficiaries' || can('members.beneficiaries')));
const shareTotal = (m) => m.beneficiaries.reduce((t, x) => t + x.share, 0);
const userOfMember = (m) => USERS.find((u) => u.member === m.id);
const schoolChildren = (m) => BOOK.students.filter((x) => x.member === m.id);
// every document with a line on one of the member's accounts, or that pays a claim of theirs
const memberDocs = (m) => BOOK.docs.filter((d) => d.lines.some((l) => BOOK.isMemberAcct(l.acct) && l.acct.endsWith(`~${m.id}`)) || BOOK.claims.some((c) => c.member === m.id && c.doc === d.id))
  .sort((a, b2) => b2.date.localeCompare(a.date) || b2.id - a.id);

// one place for everything that points at this member; each row opens its own page
function linkedPanel(m) {
  const accts = memberAccounts(BOOK, m);
  const saved = accts.filter((a) => a.type !== 'loan');
  const owed = accts.filter((a) => a.type === 'loan').reduce((t, a) => t + a.balance, 0n);
  const loans = BOOK.loans.filter((l) => l.member === m.id);
  const claims = BOOK.claims.filter((c) => c.member === m.id);
  const user = userOfMember(m);
  const kids = schoolChildren(m);
  const inNavip = saved.some((a) => a.fund === 'NVP');
  const row = (icon, title, sub, value, attrs) => {
    const inner = `<span class="flex h-9 w-9 flex-none items-center justify-center rounded-ctl bg-brand/10 text-brand">${ic(icon)}</span><span class="min-w-0 flex-1"><b class="block text-sm font-semibold">${esc(title)}</b><span class="block break-words text-xs text-muted-foreground">${esc(sub)}</span></span>${value ? `<span class="whitespace-nowrap text-sm font-medium tabular-nums">${esc(value)}</span>` : ''}`;
    const cls = 'flex min-h-14 w-full items-center gap-3 rounded-card border border-border/70 px-3 py-2 text-left';
    if (!attrs) return `<div class="${cls}">${inner}<span class="w-4 flex-none"></span></div>`;
    const end = `${inner}${ic('chevron-right', 'icon flex-none text-muted-foreground')}`;
    return attrs.href ? `<a href="#${attrs.href}" class="${cls} hover:bg-subtle">${end}</a>` : `<button type="button" ${attrs.act} class="${cls} hover:bg-subtle">${end}</button>`;
  };
  const tab = (k) => ({ act: `data-act="intab" data-key="mTab" data-to="${k}"` });
  return panel('Linked to This Member', `<div class="grid grid-cols-3 gap-2 phone:grid-cols-1">
    ${row('book-open', 'Accounts', accts.length ? plural(accts.length, 'account') : 'No account yet', '', tab('accounts'))}
    ${row('database', 'Contributions', saved.length ? saved.map((a) => BOOK.fund(a.fund).name).join(', ') : 'Nothing contributed yet', saved.length ? naira(-saved.reduce((t, a) => t + a.balance, 0n)) : '', tab('contributions'))}
    ${row('hand-coins', 'Loans', loans.length ? `${plural(loans.length, 'loan')}, still owed` : 'No loan', loans.length ? naira(owed) : '', tab('loans'))}
    ${row('shield-check', 'Claims', claims.length ? `${plural(claims.length, 'claim')} paid` : 'No claim', claims.length ? naira(sum(claims, (c) => c.amount)) : '', tab('claims'))}
    ${row('shield-user', 'NAVIP', inNavip ? 'Contributes to the NAVIP fund' : 'No NAVIP contribution yet', '', { href: 'navip' })}
    ${can('accounts.documents') ? row('file-text', 'Documents', plural(memberDocs(m).length, 'document'), '', tab('documents')) : ''}
    ${row('graduation-cap', 'Children in School', kids.length ? kids.map((k) => k.name.split(' ')[0]).join(', ') : 'None', kids.length ? String(kids.length) : '', tab('school'))}
    ${row('circle-user', 'User Account', user ? `${user.username} · ${user.role}` : 'No user account', '', user && can('admin.users') ? { act: `data-act="linked-user" data-id="${user.username}"` } : null)}
  </div>`, { cls: 'mb-4' });
}

function memberDetails(m) {
  return `${linkedPanel(m)}<div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1">
    ${panel('Person', facts([['Surname', m.surname], ['First Name', m.first], ['Other Names', m.other], ['Gender', m.gender], ['Date of Birth', dmy(m.born)], ['Phone', m.phone], ['E-mail', m.email], ['Address', m.address]]))}
    <div class="min-w-0 space-y-4">${panel('Service', facts([['Service Number', m.svc], ['Former Numbers', m.former.map((x) => `${x.svc} (until ${dmy(x.until)})`).join(', ')], ['Rank', rankName(m.rank)], ['Class', className(m.cls)], ['Paid Through', SOURCES[m.source]], ['Joined the Scheme', dmy(m.joined)], ['Left', dmy(m.left)], ['Dependant Fund', m.dpf ? 'Contributes' : 'Does not contribute']]))}
    ${panel('Bank', facts([['Bank', m.bank], ['Account Number', m.account]]))}</div></div>`;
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
    columns: [['Date', (d) => dmy(d.date)], ['Document', (d) => `<span class="font-mono text-xs">${d.no}</span>`], ['Fund', (d) => esc(BOOK.fund(d.fund).name)], ['Details', (d) => esc(d.narration), 'break-words'], ['On This Member (₦)', (d) => (onMember(d) ? sided(onMember(d)).replace('₦', '') : '-'), 'num'], ['Status', docPill], ['', open, 'text-right']],
    rows: rowsOr(memberDocs(m)), none: 'No document names this member.',
    phone: (d) => ({ title: d.narration, subtitle: `${dmy(d.date)} · ${d.no} · ${BOOK.fund(d.fund).name}`, amounts: [['On This Member', onMember(d) ? sided(onMember(d)) : ''], ['', `${docPill(d)} ${open(d)}`]] }),
  });
}
function memberSchool(m) {
  const rows = rowsOr(schoolChildren(m));
  const from = (x) => pill(x.source === 'payroll' ? 'From Payroll' : 'Entered Here', x.source === 'payroll' ? 'neutral' : 'info');
  return `<div class="mb-3 flex flex-wrap items-center gap-2"><p class="min-w-0 flex-1 text-sm text-muted-foreground">This member’s children in the school scheme.</p>${bIf('school.students', 'add', 'Add Child to School', 'primary', `data-act="parent-picker" data-id="${m.id}"`, 'plus')}</div>
    <div class="mb-4">${lineTable({
    columns: [['Child', (x) => `<span class="font-medium">${esc(x.name)}</span>`], ['Gender', (x) => x.gender || 'N/A'], ['Date of Birth', (x) => dmy(x.born) || 'N/A'], ['Details', from], ['', () => `<a href="#school" class="${btn.ghost}">Open</a>`, 'text-right']],
    rows, none: 'No child of this member is in the school scheme.', phone: (x) => ({ title: x.name, subtitle: `${x.gender || 'N/A'} · born ${dmy(x.born) || 'N/A'}`, amounts: [['Details', from(x)], ['', `<a href="#school" class="${btn.ghost}">Open</a>`]] }),
  })}</div>${waitingLine('Schools, fees, payments and claims come with the School module.')}`;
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
  const may = can('members.beneficiaries', 'edit');
  return `<div class="mb-3 flex flex-wrap items-center gap-2"><p class="min-w-0 flex-1 text-sm text-muted-foreground">Who the member names to receive what is due to them.</p>${bIf('members.beneficiaries', 'add', 'Add Beneficiary', 'primary', 'data-act="ben-add"', 'plus')}</div>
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
  const tabs = memberTabs();
  const tab = tabNow('mTab', tabs);
  const mine = userOfMember(m) && userOfMember(m).username === ME.username;
  const body = { details: memberDetails, family: memberFamily, accounts: memberAccountsView, contributions: memberContributions, loans: memberLoans, claims: memberClaims, documents: memberDocuments, school: memberSchool, statement: memberStatement, beneficiaries: memberBeneficiaries }[tab](m);
  return `<a href="#members" class="mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:h-tap">${ic('arrow-left')}Members</a>
    <div class="mb-3 flex items-center gap-4 phone:gap-3">${memberFace(m, 'h-20 w-20 text-2xl phone:h-16 phone:w-16 phone:text-xl')}<div class="min-w-0 flex-1"><h1 class="break-words text-2xl font-semibold tracking-tight">${esc(memberFull(m))}</h1><p class="text-sm text-muted-foreground">${esc(memberLine(m))}</p><div class="mt-1 flex flex-wrap gap-1.5">${memberState(m)}${sourcePill(m)}${toSettle(m) ? pill('Number to Settle', 'warning') : ''}</div></div></div>
    <div class="mb-4">${refreshed()}</div>
    ${mine ? `<div class="mb-4">${waitingLine('This is your own member record. You can read it, but you cannot approve anything about yourself.')}</div>` : ''}
    ${inTabs('mTab', tabs)}${body}`;
}

// ---- the refresh from payroll ---------------------------------------------------------------------------
const openSettle = () => BOOK.refresh.settle.filter((x) => x.status === 'open');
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
    settle: () => (rowsOr(openSettle()).length ? `<div class="space-y-3">${r.settle.map((x, i) => (x.status === 'open' ? settleCard(x, i) : '')).join('')}</div>` : `<div class="${CARD}">${empty('circle-check', 'Nothing to Settle')}</div>`),
    changed: () => table(of('changed'), [['Member', (x) => who(x.member)], ['What', (x) => esc(x.what)], ['Was', (x) => esc(x.was || 'N/A')], ['Now', (x) => esc(x.now || 'N/A')]],
      (x) => ({ title: memberName(BOOK.member(x.member)), subtitle: x.what, amounts: [['Was', esc(x.was || 'N/A')], ['Now', esc(x.now || 'N/A')]] }), 'Nothing changed.'),
    added: () => table(of('added'), [['Service No', (x) => mono(BOOK.member(x.member).svc)], ['Member', (x) => who(x.member)], ['Rank', (x) => esc(rankName(BOOK.member(x.member).rank))], ['Class', (x) => esc(className(BOOK.member(x.member).cls))]],
      (x) => { const m = BOOK.member(x.member); return { title: memberName(m), subtitle: memberLine(m), amounts: [] }; }, 'Nobody was added.'),
    left: () => table(of('left'), [['Service No', (x) => mono(BOOK.member(x.member).svc)], ['Member', (x) => who(x.member)], ['Date Left', (x) => dmy(x.date)]],
      (x) => ({ title: memberName(BOOK.member(x.member)), subtitle: BOOK.member(x.member).svc, amounts: [['Date Left', dmy(x.date)]] }), 'Nobody left.'),
    renumbered: () => table(of('renumbered'), [['Member', (x) => who(x.member)], ['Old Number', (x) => mono(x.from)], ['New Number', (x) => mono(x.to)]],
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
  const outcome = x.status === 'open'
    ? (can('members.refresh', 'add') ? `<div class="flex justify-end">${b('Settle', 'primary', `data-act="settle-open" data-i="${i}"`, 'check')}</div>` : waitingLine('Waiting for someone who may settle it.'))
    : waitingLine(x.status === 'same' ? `Settled by ${x.by} on ${dmy(TODAY)}: the same person. ${x.reason}` : `Settled by ${x.by} on ${dmy(TODAY)}: not the same person. Payroll has to correct its records. ${x.reason}`);
  return panel(`${old} is no longer in payroll`, `<div class="space-y-3"><p class="text-sm">A record new to payroll, ${esc(x.record.svc)}, may be the same person. Nothing is guessed: until it is settled, the member stays as they were.</p>
    <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${side('Member Here', [['Service Number', old], ['Name', memberName(m)], ['Date of Birth', dmy(m.born)], ['Rank', rankName(m.rank)]])}${side('New in Payroll', [['Service Number', x.record.svc], ['Name', `${x.record.surname} ${x.record.first}`], ['Date of Birth', dmy(x.record.born)], ['Rank', rankName(x.record.rank)]])}</div>${outcome}</div>`);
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
      ${field('Reason *', input('reason', ''))}</form>`,
    foot: cancel() + b('Settle', 'primary', `data-act="settle-go" data-i="${i}"`, 'check'),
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
    const x = BOOK.refresh.settle[i];
    const m = BOOK.member(x.member);
    const done = () => {
      if (pickd.value === 'same') { m.former.push({ svc: m.svc, until: TODAY }); m.svc = x.record.svc; }
      Object.assign(x, { status: pickd.value, by: ME.fullName, reason });
      changed(pickd.value === 'same' ? `${memberName(m)} is now ${m.svc}.` : 'Left for payroll to correct.');
    };
    confirmIdentity(pickd.value === 'same' ? `Settle ${m.svc} and ${x.record.svc} as one person.` : `Settle ${m.svc} and ${x.record.svc} as two people.`, 'Settle', done);
  },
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
