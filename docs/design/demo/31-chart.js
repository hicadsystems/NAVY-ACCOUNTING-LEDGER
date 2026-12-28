/*
 * Chart of accounts: main accounts (four digits; the first gives the class), accounts under them, members'
 * accounts (the control account and the service number) and balance sheet lines. One chart for every fund; each
 * fund has its own balances. A code is never changed, and an account that has been used cannot be deleted.
 */
const CHART_TABS = [['accounts', 'Chart of Account'], ['mains', 'Main Account'], ['members', 'Member Accounts'], ['lines', 'Balance Sheet']];
const ACCOUNT_KINDS = ['GL Account', 'Customers', 'Brokers', 'Bank', 'Insurance Coys', 'Mgt Expenses', 'Tech Expenses', 'Assets', 'Income'];
const bal = (v) => `<span class="tabular-nums">${esc(sided(v))}</span>`;
const usedAccount = (code) => BOOK.docs.some((d) => d.lines.some((l) => l.acct === code));
const mainUnder = (code) => BOOK.accounts.filter((a) => BOOK.mainOf(a.code) === code).length + (BOOK.funds.some((f) => f.contribution === code || f.loan === code) ? BOOK.members.length : 0) + (code === '2310' ? BOOK.school.claims.length : 0);

function viewChart() {
  const f = fundNow();
  const tab = tabNow('chartTab', CHART_TABS);
  const all = balances(BOOK, f.id);
  const add = { accounts: ['Create Chart of Account', 'account-add'], mains: ['Create Main Account', 'main-add'], lines: ['Create Balance Sheet', 'bsline-add'] }[tab];
  const actions = (isEmpty() ? '' : b('Print', 'blue', `data-act="chart-print" data-tab="${tab}"`, 'printer')) + (add ? bIf('accounts.chart', 'add', add[0], 'primary', `data-act="${add[1]}"`, 'plus') : '');
  const lineName = (code) => (BOOK.bsLines.find((l) => l.code === (BOOK.mains.find((m) => m.code === code) || {}).line) || {}).name || '';
  const head = pageHeader('Chart of Account', `One chart for every fund; balances are ${f.name}'s`, actions) + inTabs('chartTab', CHART_TABS);
  if (tab === 'accounts') {
    const rows = rowsOr(BOOK.accounts).filter((a) => matches('chart', a.code, a.name)).map((a) => ({ ...a, id: a.code })).sort((x, y) => x.code.localeCompare(y.code));
    return head + toolbar('chart', 'Search code or name', rows.length, ['account', 'accounts']) + list('chart', {
      rows, act: 'account-open', emptyIcon: 'book-open', emptyTitle: 'No Accounts', emptyText: 'Add the first account under a main account.',
      columns: [['Account Code', (a) => `<span class="font-mono text-xs">${a.code}</span>`], ['Main Account', (a) => `<span class="font-mono text-xs">${BOOK.mainOf(a.code)}</span>`], ['Description', (a) => esc(a.name)], ['Balance Sheet', (a) => esc(lineName(BOOK.mainOf(a.code)) || 'N/A')], ['Sub Type', (a) => esc((BOOK.mains.find((m) => m.code === BOOK.mainOf(a.code)) || {}).kind || 'N/A')], [`Balance, ${f.name}`, (a) => bal(all[a.code] || 0n), NUM], ['Status', (a) => statusPill(a.active)]],
      card: (a) => ({ title: a.name, subtitle: `${a.code} · ${sided(all[a.code] || 0n)}`, aside: statusPill(a.active) }),
    });
  }
  if (tab === 'mains') {
    const rows = rowsOr(BOOK.mains).filter((m) => matches('mains', m.code, m.name, m.short)).map((m) => ({ ...m, id: m.code }));
    return head + toolbar('mains', 'Search code or name', rows.length, ['main account', 'main accounts']) + list('mains', {
      rows, act: 'main-open', emptyIcon: 'book-open', emptyTitle: 'No Main Accounts',
      columns: [['Code', (m) => `<span class="font-mono text-xs">${m.code}</span>`], ['Description', (m) => esc(m.name)], ['Balance Sheet', (m) => esc(lineName(m.code) || 'N/A')], ['Sub Type', (m) => m.kind], ['Type of Account', (m) => BOOK.classOf(m.code)], [`Balance, ${f.name}`, (m) => bal(totalUnder(all, m.code)), NUM]],
      card: (m) => ({ title: m.name, subtitle: `${m.code} · ${BOOK.classOf(m.code)}`, aside: bal(totalUnder(all, m.code)) }),
    });
  }
  if (tab === 'members' && f.id === SCHOOL_FUND) {
    const rows = rowsOr(BOOK.school.claims).filter((c) => all[claimAcct(c.student)] !== undefined).map((c) => ({ id: String(c.student), s: studentById(BOOK, c.student), acct: claimAcct(c.student) }))
      .filter((r) => matches('memberAccounts', `2310-${r.s.reg}`, studentName(r.s)));
    return head + `<p class="mb-3 text-sm text-muted-foreground">${esc(f.name)} keeps no member accounts. Each student on claim has one on <b class="text-foreground">2310 ${esc(BOOK.mains.find((x) => x.code === '2310').name)}</b>: that code and the registration number.</p>`
      + toolbar('memberAccounts', 'Search number or name', rows.length, ['account', 'accounts']) + list('memberAccounts', {
        rows, act: 'student-account', emptyIcon: 'users', emptyTitle: 'No Student Accounts', emptyText: 'A student gets an account when a claim is granted.',
        columns: [['Account', (r) => `<span class="font-mono text-xs">2310-${r.s.reg}</span>`], ['Student', (r) => esc(studentName(r.s))], ['School', (r) => esc(school_(r.s.school).name)], [`Balance, ${f.name}`, (r) => bal(all[r.acct] || 0n), NUM]],
        card: (r) => ({ title: studentName(r.s), subtitle: `2310-${r.s.reg}`, aside: bal(all[r.acct] || 0n) }),
      });
  }
  if (tab === 'members') {
    const control = f.contribution || f.loan;
    const rows = rowsOr(BOOK.members).map((m) => ({ id: String(m.id), m, acct: BOOK.memberAcct(control, m.id) }))
      .filter((r) => (f.contribution ? r.m.joined <= TODAY : all[r.acct] !== undefined))
      .filter((r) => matches('memberAccounts', `${control}-${r.m.svc}`, memberFull(r.m)));
    return head + `<p class="mb-3 text-sm text-muted-foreground">${esc(f.name)}'s member accounts hang on <b class="text-foreground">${control} ${esc((BOOK.mains.find((x) => x.code === control) || {}).name)}</b>: the number is that code and the service number. They are opened with the member, not added here.</p>`
      + toolbar('memberAccounts', 'Search number or name', rows.length, ['account', 'accounts']) + list('memberAccounts', {
      rows, act: 'member-account', emptyIcon: 'users', emptyTitle: 'No Member Accounts', emptyText: 'A member gets an account here with their first posting.',
      columns: [['Account Code', (r) => `<span class="font-mono text-xs">${control}-${r.m.svc}</span>`], ['Name', (r) => esc(memberName(r.m))], ['Rank', (r) => esc(rankName(r.m.rank))], [`Balance, ${f.name}`, (r) => bal(all[r.acct] || 0n), NUM]],
      card: (r) => ({ title: memberName(r.m), subtitle: `${control}-${r.m.svc}`, aside: bal(all[r.acct] || 0n) }),
    });
  }
  const rows = rowsOr(BOOK.bsLines).map((l) => ({ ...l, id: l.code, mains: BOOK.mains.filter((m) => m.line === l.code) }));
  return head + list('bsLines', {
    rows, act: 'bsline-open', emptyIcon: 'book-open', emptyTitle: 'No Balance Sheet Lines',
    columns: [['Code', (l) => `<span class="font-mono text-xs">${l.code}</span>`], ['Description', (l) => esc(l.name)], ['Main Accounts', (l) => `<span class="block max-w-[26rem] truncate">${esc(l.mains.map((m) => m.code).join(', ') || '-')}</span>`], [`Balance, ${f.name}`, (l) => bal(sum(l.mains, (m) => totalUnder(all, m.code))), NUM]],
    card: (l) => ({ title: l.name, subtitle: `${l.code} · ${plural(l.mains.length, 'main account')}`, aside: bal(sum(l.mains, (m) => totalUnder(all, m.code))) }),
  });
}

const eachFund = (of) => BOOK.funds.map((f) => [f.name, sided(of(balances(BOOK, f.id)))]);
const delBtn = (act, id) => `<button type="button" data-act="${act}" data-id="${esc(id)}" class="${btn.outline} text-destructive desk:mr-auto">${ic('trash-2')}Delete</button>`;

function accountDialog(a) {
  const used = usedAccount(a.code);
  openDialog({
    title: 'Chart of Account',
    body: `<div class="space-y-4">${facts([['Account Code', a.code], ['Description', a.name], ['Main Account', `${BOOK.mainOf(a.code)} ${(BOOK.mains.find((m) => m.code === BOOK.mainOf(a.code)) || {}).name}`], ['Class', BOOK.classOf(a.code)], ['Used in Documents', used ? 'Yes' : 'No'], ...eachFund((all) => all[a.code] || 0n)])}</div>`,
    foot: (can('accounts.chart', 'delete') ? delBtn('account-delete', a.code) : '')
      + (can('accounts.history') ? b('History', 'outline', `data-act="account-history" data-id="${a.code}"`, 'history') : '')
      + bIf('accounts.chart', 'edit', 'Edit', 'primary', `data-act="account-edit" data-id="${a.code}"`, 'pencil') || cancel('Close'),
  });
}
function accountForm(a, error = '') {
  const mains = BOOK.mains.filter((m) => !BOOK.funds.some((f) => f.contribution === m.code || f.loan === m.code)).map((m) => [m.code, `${m.code} ${m.name}`]);
  openDialog({
    title: a ? 'Edit Chart of Account' : 'Create Chart of Account',
    body: `<form class="grid gap-4" novalidate>${error ? warnLine(error, 'error') : ''}
      ${a ? facts([['Account Code', a.code]]) : field('Main Account *', optionsSelect('main', mains, '', '-- Select --', 'data-then="next-code"'), { hint: 'The code is the main account and the next free number.' })}
      ${a ? '' : '<div id="next-code" class="text-sm text-muted-foreground">Code: choose a main account</div>'}
      ${field('Description *', input('name', a ? a.name : ''), { hint: a ? 'Only the description can be changed.' : '' })}
      ${a ? field('Status', optionsSelect('active', [['1', 'Active'], ['', 'Inactive']], a.active ? '1' : '', null), { hint: 'An inactive account cannot be chosen in a new document.' }) : ''}</form>`,
    foot: cancel() + b('Save', 'primary', `data-act="account-save" data-id="${a ? a.code : ''}"`, 'check'),
  });
}
const nextAccount = (main) => {
  const top = BOOK.accounts.filter((a) => BOOK.mainOf(a.code) === main).reduce((n, a) => Math.max(n, Number(a.code.slice(5))), 0);
  return `${main}-${String(top + 1).padStart(4, '0')}`;
};
const nextMain = (first) => String(BOOK.mains.filter((m) => m.code[0] === first).reduce((n, m) => Math.max(n, Number(m.code)), Number(`${first}000`)) + 10);
const dlgValue = (name) => (document.querySelector(`#dialog-body [name="${name}"]`) || {}).value?.trim() || '';

function mainForm(m, error = '') {
  openDialog({
    title: m ? 'Edit Main Account' : 'Create Main Account',
    body: `<form class="grid gap-4" novalidate>${error ? warnLine(error, 'error') : ''}
      ${m ? facts([['Type of Account', BOOK.classOf(m.code)]]) : field('Type of Account *', optionsSelect('class', [['1', 'Assets'], ['2', 'Liabilities'], ['3', 'Capital and Reserves'], ['4', 'Income'], ['5', 'Expenses']], '', '-- Select --', 'data-then="next-main"'), { hint: 'The code is the next free one of the type; its first digit is the type.' })}
      ${field('Description *', input('name', m ? m.name : ''))}
      ${field('Short Name', input('short', m ? m.short : ''), { optional: true })}
      ${field('Sub Type *', optionsSelect('kind', ACCOUNT_KINDS.map((k) => [k, k]), m ? m.kind : ''))}
      ${field('Balance Sheet *', optionsSelect('line', BOOK.bsLines.map((l) => [l.code, `${l.code} ${l.name}`]), m ? m.line : ''))}
      ${m ? facts([['Preferred Code', m.code]]) : '<div id="next-main" class="text-sm text-muted-foreground">Preferred Code: choose a type of account</div>'}</form>`,
    foot: (m && can('accounts.chart', 'delete') ? delBtn('main-delete', m.code) : '') + cancel() + b('Save', 'primary', `data-act="main-save" data-id="${m ? m.code : ''}"`, 'check'),
  });
}
function lineForm(l, error = '') {
  openDialog({
    title: l ? 'Edit Balance Sheet' : 'Create Balance Sheet', size: 'sm',
    body: `<form class="grid gap-4" novalidate>${error ? warnLine(error, 'error') : ''}${l ? facts([['Balance Sheet Code', l.code]]) : field('Balance Sheet Code *', input('code', ''))}${field('Description *', input('name', l ? l.name : ''))}
      ${waitingLine('Where each line falls on the balance sheet is set up with the reports.')}</form>`,
    foot: (l && can('accounts.chart', 'delete') ? delBtn('bsline-delete', l.code) : '') + cancel() + b('Save', 'primary', `data-act="bsline-save" data-id="${l ? l.code : ''}"`, 'check'),
  });
}
const refuseDelete = (what, why) => openDialog({ title: `Cannot Delete ${what}`, size: 'sm', body: warnLine(why), foot: cancel('Close') });

Object.assign(PART_ACT, {
  'account-open': (el) => accountDialog(BOOK.accounts.find((a) => a.code === el.dataset.id)),
  'account-add': () => accountForm(null),
  'account-edit': (el) => accountForm(BOOK.accounts.find((a) => a.code === el.dataset.id)),
  'next-code': (el) => { document.getElementById('next-code').textContent = el.value ? `Code: ${nextAccount(el.value)}` : 'Code: choose a main account'; },
  'next-main': (el) => { document.getElementById('next-main').textContent = el.value ? `Preferred Code: ${nextMain(el.value)}` : 'Preferred Code: choose a type of account'; },
  'account-save': (el) => {
    const a = BOOK.accounts.find((x) => x.code === el.dataset.id);
    const name = dlgValue('name');
    const main = dlgValue('main');
    if (!name || (!a && !main)) { accountForm(a, 'Give the main account and the description.'); return; }
    if (a) { Object.assign(a, { name, active: !!dlgValue('active') }); changed(`${a.code} saved.`); return; }
    const code = nextAccount(main);
    BOOK.accounts.push({ code, name, active: true });
    changed(`Account ${code} added.`);
  },
  'account-delete': (el) => {
    const a = BOOK.accounts.find((x) => x.code === el.dataset.id);
    if (usedAccount(a.code) || BOOK.funds.some((f) => [f.bank, f.trustee, f.income, f.interest, f.surplus].includes(a.code))) {
      refuseDelete('Account', `${a.code} ${a.name} is used by ${usedAccount(a.code) ? 'posted or waiting documents' : 'a fund'}. Make it inactive instead.`);
      return;
    }
    ask('Delete Account', `<p>Delete ${esc(a.code)} ${esc(a.name)}? It has never been used.</p>`, 'Delete', () => { BOOK.accounts.splice(BOOK.accounts.indexOf(a), 1); changed(`${a.code} deleted.`); }, { variant: 'danger', icon: 'trash-2' });
  },
  'account-history': (el) => { state.ui.histAcct = el.dataset.id; closeDialog(); location.hash = '#accounts/history'; },
  'main-open': (el) => {
    const m = BOOK.mains.find((x) => x.code === el.dataset.id);
    if (can('accounts.chart', 'edit')) { mainForm(m); return; }
    openDialog({ title: 'Main Account', body: facts([['Code', m.code], ['Description', m.name], ['Type of Account', BOOK.classOf(m.code)], ['Sub Type', m.kind], ...eachFund((all) => totalUnder(all, m.code))]), foot: cancel('Close') });
  },
  'main-add': () => mainForm(null),
  'main-save': (el) => {
    const m = BOOK.mains.find((x) => x.code === el.dataset.id);
    const head = { name: dlgValue('name'), line: dlgValue('line'), kind: dlgValue('kind'), short: dlgValue('short') };
    const cls = dlgValue('class');
    if (!head.name || !head.line || !head.kind || (!m && !cls)) { mainForm(m, 'Fill in every field marked *.'); return; }
    if (m) Object.assign(m, head);
    else BOOK.mains.push({ code: nextMain(cls), active: true, ...head });
    BOOK.mains.sort((a, b2) => a.code.localeCompare(b2.code));
    changed('Main account saved.');
  },
  'main-delete': (el) => {
    const m = BOOK.mains.find((x) => x.code === el.dataset.id);
    if (mainUnder(m.code)) { refuseDelete('Main Account', `${m.code} ${m.name} has accounts under it.`); return; }
    ask('Delete Main Account', `<p>Delete ${esc(m.code)} ${esc(m.name)}?</p>`, 'Delete', () => { BOOK.mains.splice(BOOK.mains.indexOf(m), 1); changed(`${m.code} deleted.`); }, { variant: 'danger', icon: 'trash-2' });
  },
  'student-account': (el) => { state.ui.histAcct = claimAcct(el.dataset.id); location.hash = '#accounts/history'; },
  'member-account': (el) => { const f = fundNow(); state.ui.histAcct = BOOK.memberAcct(f.contribution || f.loan, el.dataset.id); location.hash = '#accounts/history'; },
  'bsline-open': (el) => { const l = BOOK.bsLines.find((x) => x.code === el.dataset.id); if (can('accounts.chart', 'edit')) lineForm(l); else openDialog({ title: 'Balance Sheet', body: facts([['Balance Sheet Code', l.code], ['Description', l.name], ['Main Accounts', BOOK.mains.filter((m) => m.line === l.code).map((m) => `${m.code} ${m.name}`).join(', ')]]), foot: cancel('Close') }); },
  'bsline-add': () => lineForm(null),
  'bsline-save': (el) => {
    const l = BOOK.bsLines.find((x) => x.code === el.dataset.id);
    const code = l ? l.code : dlgValue('code').toUpperCase();
    const name = dlgValue('name');
    if (!code || !name) { lineForm(l, 'Give the code and the description.'); return; }
    if (!l && BOOK.bsLines.some((x) => x.code === code)) { lineForm(null, `${code} is already a line.`); return; }
    if (l) l.name = name; else BOOK.bsLines.push({ code, name });
    changed('Balance sheet line saved.');
  },
  'bsline-delete': (el) => {
    const l = BOOK.bsLines.find((x) => x.code === el.dataset.id);
    if (BOOK.mains.some((m) => m.line === l.code)) { refuseDelete('Line', `${l.code} ${l.name} has main accounts on it.`); return; }
    ask('Delete Balance Sheet', `<p>Delete ${esc(l.code)} ${esc(l.name)}?</p>`, 'Delete', () => { BOOK.bsLines.splice(BOOK.bsLines.indexOf(l), 1); changed(`${l.code} deleted.`); }, { variant: 'danger', icon: 'trash-2' });
  },
});

// the list of the tab in view, on paper
function chartPrint(tab) {
  const f = fundNow();
  const all = balances(BOOK, f.id);
  const facts = [{ label: 'Fund', value: f.name }, { label: 'Balances', value: 'To date' }];
  const balance = ['Balance', 'num'];
  if (tab === 'accounts') printList('Chart of Account', [['Account Code', 'code'], ['Main Account', 'code'], ['Description'], ['Type of Account'], balance], [...BOOK.accounts].sort((x, y) => x.code.localeCompare(y.code)).map((a) => [a.code, BOOK.mainOf(a.code), a.name, BOOK.classOf(a.code), sided(all[a.code] || 0n)]), facts);
  if (tab === 'mains') printList('Main Account', [['Code', 'code'], ['Description'], ['Sub Type'], ['Type of Account'], balance], BOOK.mains.map((m) => [m.code, m.name, m.kind, BOOK.classOf(m.code), sided(totalUnder(all, m.code))]), facts);
  if (tab === 'lines') printList('Balance Sheet List', [['Code', 'code'], ['Description'], ['Main Accounts'], balance], BOOK.bsLines.map((l) => { const under = BOOK.mains.filter((m) => m.line === l.code); return [l.code, l.name, under.map((m) => m.code).join(', ') || '-', sided(sum(under, (m) => totalUnder(all, m.code)))]; }), facts);
  if (tab === 'members' && f.id === SCHOOL_FUND) {
    const rows = BOOK.school.claims.filter((c) => all[claimAcct(c.student)] !== undefined).map((c) => [studentById(BOOK, c.student), all[claimAcct(c.student)]]);
    printList('Student Accounts', [['Account', 'code'], ['Student'], ['School'], balance], rows.map(([s, v]) => [`2310-${s.reg}`, studentName(s), school_(s.school).name, sided(v)]), facts);
  } else if (tab === 'members') {
    const control = f.contribution || f.loan;
    const rows = BOOK.members.map((m) => [m, BOOK.memberAcct(control, m.id)]).filter(([, acct]) => all[acct] !== undefined);
    printList('Member Accounts', [['Account Code', 'code'], ['Name'], ['Rank'], balance], rows.map(([m, acct]) => [`${control}-${m.svc}`, memberName(m), rankName(m.rank), sided(all[acct])]), facts);
  }
}
PART_ACT['chart-print'] = (el) => chartPrint(el.dataset.tab);
