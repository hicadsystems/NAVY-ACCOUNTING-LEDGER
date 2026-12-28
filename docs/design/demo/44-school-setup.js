/*
 * School Administration: the old menu's Static Table (School, School Fee, Parent, Guardian), then what is new: parents to
 * link, classes, the termly charge and claim sum from a date, and the accounts the school posts to. Nothing is deleted once used: it is made inactive.
 */
const usedSchool = (id) => BOOK.school.students.some((s) => s.school === id) || BOOK.school.charges.some((c) => c.school === id);
const FEE_CATEGORIES = ['Primary', 'Secondary'];
const PARENT_STATUSES = ['Ratings', 'Officers', 'Civilians'];

// one page for the old menu's Utility and Static Table: [tab, name, what it asks for, how many wait]
const TERM_TABS = ['term', 'session', 'defaulters'];
const schoolAdminTabs = () => [
  ['term', 'Initiate Term'], ['session', 'New Session Processing'], ['defaulters', 'Defaulter for the Year'],
  ['schools', 'School'], ['fees', 'School Fee'], ['parent', 'Parent'], ['guardian', 'Guardian'], ['link', 'To Link', rowsOr(unlinked()).length], ['classes', 'Class'],
  ['amounts', 'Amounts', rowsOr(BOOK.school.settings.filter((x) => x.status === 'waiting')).length], ['accounts', 'Accounts'],
].filter(([k]) => can(TERM_TABS.includes(k) ? 'school.terms' : 'school.setup'));
function viewSchoolAdmin() {
  const tabs = schoolAdminTabs();
  const tab = tabNow('schAdmTab', tabs);
  return TERM_TABS.includes(tab) ? viewSchoolTerms(tab, tabs) : viewSchoolSetup(tab, tabs);
}

function viewSchoolSetup(tab, tabs) {
  const waiting = rowsOr(BOOK.school.settings.filter((x) => x.status === 'waiting'));
  const exports_ = (pdf, excel) => b('Export to PDF', 'blue', `data-act="${pdf}"`, 'printer') + b('Export to Excel', 'outline', `data-act="${excel}"`, 'download');
  const actions = {
    schools: () => bIf('school.setup', 'add', 'Add New School', 'primary', 'data-act="sch-school-edit"', 'plus') + exports_('sch-summary-print', 'sch-summary-excel'),
    fees: () => bIf('school.setup', 'add', 'Add New School Fee', 'primary', 'data-act="sch-fee-edit"', 'plus') + exports_('sch-fees-print', 'sch-fees-excel'),
    parent: () => bIf('school.parents', 'add', 'Add New Parent', 'primary', 'data-act="sch-guardian-edit"', 'user-plus'),
    guardian: () => bIf('school.parents', 'add', 'Add New Guardian', 'primary', 'data-act="sch-guardian-edit"', 'user-plus'),
    classes: () => bIf('school.setup', 'add', 'New Class', 'primary', 'data-act="sch-class-edit"', 'plus'),
    amounts: () => bIf('school.setup', 'add', 'New Amounts', 'primary', 'data-act="sch-amounts-new"', 'plus'),
  }[tab];
  const body = tab === 'parent' || tab === 'guardian' || tab === 'link' ? setupParents(tab) : { schools: setupSchools, classes: setupClasses, fees: setupFees, amounts: setupAmounts, accounts: setupAccounts }[tab](waiting);
  return pageHeader('School Administration', 'Schools, fees, parents, guardians and the sums the scheme works with', actions ? actions() : '') + inTabs('schAdmTab', tabs) + body;
}

// ---- schools ------------------------------------------------------------------------------------------------
function setupSchools() {
  const rows = rowsOr(schoolsSorted(BOOK)).filter((s) => matches('schools', s.code, s.name, s.city, s.type)).map((s) => ({ id: String(s.id), s }));
  const students = (s) => BOOK.school.students.filter((x) => x.school === s.id && x.status !== 'inactive').length;
  return toolbar('schools', 'Search name, code or city', rows.length, ['school', 'schools'])
    + list('schools', {
      rows, act: 'sch-school-edit', emptyIcon: 'graduation-cap', emptyTitle: 'No Schools', emptyText: 'Add the first school.',
      columns: [['School Code', (r) => mono(r.s.code)], ['School Name', (r) => esc(r.s.name)], ['School Address', (r) => `<span class="block max-w-[14rem] truncate">${esc(r.s.address)}</span>`], ['School City', (r) => esc(r.s.city)], ['School State', (r) => esc(r.s.state)], ['Level', (r) => r.s.type], ['Strength', (r) => two(String(r.s.strength || 'N/A'), `${students(r.s)} in scheme`), NUM], ['Status', (r) => statusPill(r.s.active)]],
      card: (r) => ({ title: r.s.name, subtitle: `${r.s.code} · ${r.s.type} · ${r.s.city}`, aside: statusPill(r.s.active) }),
    })
    + `<div class="mt-4">${openRule('S11', 'These are the 8 secondary and 9 primary schools the old home page lists in its code. Here they are rows of a table that can be added to.')}</div>`;
}
function schoolForm(id = 0, error = '', typed = null) {
  const s = id ? school_(id) : null;
  // what was typed stays when something is wrong
  const v = typed || (s ? { ...s, strength: String(s.strength) } : { code: '', name: '', type: '', strength: '', address: '', state: '', lga: '', city: '' });
  const locked = !can('school.setup', s ? 'edit' : 'add');
  const text = (label, key, value, opts = {}, extra = '') => field(label, input(`sl-${key}`, value, `${extra} ${locked ? 'disabled' : ''}`), opts);
  openDialog({
    title: s ? s.name : 'Add New School', size: 'lg',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${text('School Code *', 'code', v.code, {}, 'maxlength="8"')}${text('School Name *', 'name', v.name)}
      ${text('School Address *', 'address', v.address, { cls: 'col-span-2 phone:col-span-1' })}
      ${field('School State *', optionsSelect('sl-state', TABLES.states.rows.map((r) => [r[0], r[0]]), v.state, '-- Select --', locked ? 'disabled' : ''))}
      ${text('School City *', 'city', v.city)}
      ${field('Level *', optionsSelect('sl-type', FEE_CATEGORIES.map((x) => [x, x]), v.type, '-- Select --', locked || (s && usedSchool(s.id)) ? 'disabled' : ''), { hint: 'Decides the charge, the claim sum and the fees.' })}
      ${text('Local Government', 'lga', v.lga, { optional: true })}
      ${text('Number of Students', 'strength', v.strength, { optional: true }, 'inputmode="numeric"')}</div>
      ${s && usedSchool(s.id) ? waitingLine('This school has students or charges: it can be made inactive, never deleted, and its level stays.') : ''}</form>`,
    foot: cancel(locked ? 'Close' : 'Cancel') + (s ? bIf('school.setup', 'edit', s.active ? 'Stop Using' : 'Use Again', 'outline', `data-act="sch-school-toggle" data-id="${s.id}"`, s.active ? 'lock' : 'check') : '') + (locked ? '' : b('Save', 'primary', `data-act="sch-school-save" data-id="${id}"`, 'check')),
  });
}

// ---- classes ------------------------------------------------------------------------------------------------
function setupClasses() {
  const rows = rowsOr([...BOOK.school.classes].sort((a, c) => a.type.localeCompare(c.type) || a.order - c.order)).map((c) => ({ id: String(c.id), c, n: BOOK.school.students.filter((s) => s.cls === c.id && s.status !== 'inactive').length }));
  const next = (c) => (classesFor(BOOK, c.type).find((x) => x.order === c.order + 1) || { name: 'Leaves the school' }).name;
  return list('classes', {
    rows, act: 'sch-class-edit', emptyIcon: 'graduation-cap', emptyTitle: 'No Classes',
    columns: [['Order', (r) => String(r.c.order)], ['Class', (r) => esc(r.c.name)], ['Level', (r) => r.c.type], ['At a New Session', (r) => esc(next(r.c))], ['Students', (r) => String(r.n), NUM], ['Status', (r) => statusPill(r.c.active)]],
    card: (r) => ({ title: r.c.name, subtitle: `${r.c.type} · ${countOf(r.n, 'student')} · then ${next(r.c)}`, aside: statusPill(r.c.active) }),
  }) + `<div class="mt-4">${openRule('S7, S13', 'The old system keeps classes (name, level and a “school fee” that nothing reads) with no screen for them. Their order here decides what a new session does.')}</div>`;
}
function classForm(id = 0, error = '', typed = null) {
  const c = id ? classById(BOOK, id) : null;
  const v = typed || (c ? { name: c.name, type: c.type, order: String(c.order) } : { name: '', type: '', order: '' });
  const locked = !can('school.setup', c ? 'edit' : 'add');
  openDialog({
    title: c ? c.name : 'New Class', size: 'sm',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      ${field('Class Name *', input('cl-name', v.name, locked ? 'disabled' : ''))}
      ${field('Level *', optionsSelect('cl-type', FEE_CATEGORIES.map((x) => [x, x]), v.type, '-- Select --', c || locked ? 'disabled' : ''))}
      ${field('Order *', input('cl-order', v.order, `inputmode="numeric" ${locked ? 'disabled' : ''}`), { hint: 'A new session moves each student to the next order.' })}</form>`,
    foot: cancel(locked ? 'Close' : 'Cancel') + (locked ? '' : b('Save', 'primary', `data-act="sch-class-save" data-id="${id}"`, 'check')),
  });
}

// ---- school fees --------------------------------------------------------------------------------------------
const feeSessions = () => [...new Set([...BOOK.school.terms.map((t) => t.session), ...BOOK.school.fees.map((f) => f.session), termAfter({ session: currentTerm(BOOK).session, term: TERM_NAMES[2] }).session])].sort().reverse();
function setupFees() {
  const cur = currentTerm(BOOK);
  const session = feeSessions().includes(state.ui.schFeeSession) ? state.ui.schFeeSession : cur.session;
  const term = TERM_NAMES.includes(state.ui.schFeeTerm) ? state.ui.schFeeTerm : cur.term;
  const cell = (category, ps, boarding) => {
    const f = feeRow(BOOK, session, term, category, ps, boarding);
    if (!f) return can('school.setup', 'add') ? `<button type="button" data-act="sch-fee-edit" data-category="${category}" data-parent="${ps}" data-boarding="${boarding}" class="${btn.ghost}">${ic('plus')}Add</button>` : '<span class="text-muted-foreground">Not set</span>';
    return `<button type="button" data-act="sch-fee-edit" data-id="${f.id}" class="font-medium text-secondary underline underline-offset-2" aria-label="${category} ${ps} ${boarding} fee">${amount(f.amount)}</button>`;
  };
  const rows = isEmpty() ? [] : FEE_CATEGORIES.flatMap((category) => PARENT_STATUSES.flatMap((ps) => ['Day', 'Boarding'].map((boarding) => ({ category, ps, boarding }))));
  const missing = missingFees(BOOK, session, term);
  return filterRow(picker('schFeeSession', feeSessions().map((x) => [x, x]), session, 'School Session') + picker('schFeeTerm', TERM_NAMES.map((x) => [x, x]), term, 'Term'))
    + (missing.length && !isEmpty() ? `<div class="mb-3">${warnLine(`${countOf(missing.length, 'group has', 'groups have')} no fee for ${term} ${session}. A fee deduction or a new term needs every one.`)}</div>` : '')
    + lineTable({
      columns: [['School Session', () => esc(session)], ['School Type', (r) => r.boarding], ['Parent Status', (r) => r.ps], ['Category', (r) => r.category], ['Amount (₦)', (r) => cell(r.category, r.ps, r.boarding), 'num'], ['Term', () => term]],
      rows, none: 'No school fee yet.', phone: (r) => ({ title: `${r.category} · ${r.ps} · ${r.boarding}`, subtitle: `${term} ${session}`, amounts: [['Amount', cell(r.category, r.ps, r.boarding)]] }),
    })
    + `<div class="mt-4">${openRule('S1', 'The fee table of the old system is read by none of its code; it is taken to give the “School Fee” shown against each claim. The old form has no day or boarding choice on a student: one is added so a fee can be found.')}</div>`;
}
function feeForm(id = 0, preset = {}, error = '') {
  const f = id ? BOOK.school.fees.find((x) => x.id === id) : null;
  const cur = currentTerm(BOOK);
  const v = f || { session: state.ui.schFeeSession || cur.session, term: state.ui.schFeeTerm || cur.term, category: '', parentStatus: '', boarding: '', amount: 0n, ...preset };
  const locked = !can('school.setup', f ? 'edit' : 'add');
  const sel = (label, key, options) => field(label, optionsSelect(`fe-${key}`, options.map((x) => [x, x]), v[key], '-- Select --', f || locked ? 'disabled' : ''));
  openDialog({
    title: f ? 'School Fee' : 'Add New School Fee', size: 'md',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${sel('School Session *', 'session', feeSessions())}${sel('Term *', 'term', TERM_NAMES)}
      ${field('School Fee (₦) *', input('fe-amount', v.amount ? money.toDecimal(v.amount) : '', `inputmode="decimal" ${locked ? 'disabled' : ''}`))}
      ${sel('Class Category *', 'category', FEE_CATEGORIES)}${sel('Parental Status *', 'parentStatus', PARENT_STATUSES)}${sel('Type *', 'boarding', ['Day', 'Boarding'])}</div>
      ${f ? '<p class="text-xs text-muted-foreground">A fee already taken from a claim keeps the amount that was taken.</p>' : ''}</form>`,
    foot: cancel(locked ? 'Close' : 'Cancel') + (locked ? '' : b('Save', 'primary', `data-act="sch-fee-save" data-id="${id}"`, 'check')),
  });
}

// ---- the termly charge and the claim sum -------------------------------------------------------------------
const SETTING_NAME = { charge: 'Termly Charge', claim: 'Claim Sum' };
function setupAmounts(waiting) {
  const inForce = (x) => x === settingOn(BOOK, x.kind, TODAY);
  const state_ = (x) => (x.status === 'waiting' ? pill('Waiting for Approval', 'warning') : x.status === 'rejected' ? pill('Rejected', 'error') : inForce(x) ? pill('In Force', 'success') : x.from > TODAY ? pill('To Come', 'info') : pill('Past', 'neutral'));
  const rows = rowsOr(BOOK.school.settings).slice().sort((a, c) => a.kind.localeCompare(c.kind) || c.from.localeCompare(a.from));
  return waiting.map((x) => waitingBox('school.setup', `A new ${SETTING_NAME[x.kind].toLowerCase()} from ${dmy(x.from)}: primary ${naira(x.primary)}, secondary ${naira(x.secondary)}`, x, [], `data-act="sch-amounts-approve" data-id="${x.id}"`, `data-act="sch-amounts-reject" data-id="${x.id}"`)).join('')
    + lineTable({
      columns: [['What', (x) => SETTING_NAME[x.kind]], ['From', (x) => dmy(x.from)], ['Primary (₦)', (x) => amount(x.primary), 'num'], ['Secondary (₦)', (x) => amount(x.secondary), 'num'], ['Entered By', (x) => esc(userName(x.enteredBy))], ['Status', state_]],
      rows, none: 'No amounts set.', phone: (x) => ({ title: `${SETTING_NAME[x.kind]} from ${dmy(x.from)}`, subtitle: userName(x.enteredBy), amounts: [['Primary', amount(x.primary)], ['Secondary', amount(x.secondary)], ['Status', state_(x)]] }),
    })
    + `<div class="mt-4">${openRule('S1', 'The old code holds 500 (primary) and 1,000 (secondary) a term, and 200,000 and 400,000 a claim. Whether they are current, and whether parent status or boarding changes them, is not known.')}</div>`;
}
function schoolAmountsForm(error = '', v = {}) {
  openDialog({
    title: 'New Amounts', size: 'sm',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      ${field('What *', optionsSelect('am-kind', Object.entries(SETTING_NAME), v.kind || ''))}
      ${field('Takes Effect From *', input('am-from', v.from || '01/01/2027', 'placeholder="dd/mm/yyyy"'))}
      ${field('Primary (₦) *', input('am-primary', v.primary || '', 'inputmode="decimal"'))}
      ${field('Secondary (₦) *', input('am-secondary', v.secondary || '', 'inputmode="decimal"'))}
      <p class="text-xs text-muted-foreground">A second person approves it before it applies. Terms already charged and claims already granted keep their amounts.</p></form>`,
    foot: cancel() + b('Send for Approval', 'primary', 'data-act="sch-amounts-save"', 'check'),
  });
}

// ---- the accounts the school posts to ------------------------------------------------------------------------
function setupAccounts() {
  const acct = (code) => `${code} · ${BOOK.acctName(code)}`;
  const due = '1420 · School Premiums Due (one account for each school)';
  const claimed = '2310 · Students’ Claim Balances (one account for each student)';
  const rows = [
    { what: 'Initiate Term or New Session Processing', dr: due, cr: acct(SCH_ACCT.premiums), q: 'Q12' },
    { what: 'Payment Update', dr: acct(SCH_ACCT.bank), cr: due, q: 'Q12' },
    { what: 'Money received that no charge takes', dr: acct(SCH_ACCT.bank), cr: acct(SCH_ACCT.held), q: 'Q12, S5' },
    { what: 'Initiate Claim or Claim Upload', dr: acct(SCH_ACCT.claims), cr: claimed, q: 'Q12, S2' },
    { what: 'Claim School Reimbursement or Reimbursement Upload', dr: claimed, cr: acct(SCH_ACCT.bank), q: 'Q12, S3' },
  ];
  return `<div class="mb-3">${waitingLine('No fund or account is named anywhere in the old school code. The fund “School Scheme Fund” and every account below are made up for this demo.')}</div>`
    + lineTable({
      columns: [['When', (r) => `<span class="font-medium">${esc(r.what)}</span>`, 'break-words'], ['Debit', (r) => esc(r.dr), 'break-words'], ['Credit', (r) => esc(r.cr), 'break-words'], ['Waiting For', (r) => pill(r.q, 'warning')]],
      rows: isEmpty() ? [] : rows, phone: (r) => ({ title: r.what, subtitle: `Waiting for ${r.q}`, amounts: [['Debit', esc(r.dr)], ['Credit', esc(r.cr)]] }),
    })
    + `<div class="mt-4 space-y-2">${openRule('Q12', 'Which fund the scheme belongs to and which accounts it uses. Also whether a premium is owed from the day a term starts, as here, or is income only when it is paid.')}${openRule('S2', 'Whether a claim is a cost and a debt of the scheme from the day it is granted, as here, or only as each term’s fee is paid.')}</div>`;
}

Object.assign(PART_ACT, {
  'sch-school-edit': (el) => schoolForm(Number(el.dataset.id || 0)),
  'sch-school-toggle': (el) => { const s = school_(el.dataset.id); s.active = !s.active; changed(s.active ? `${s.name} is in use again.` : `${s.name} is no longer offered. Its records stay.`); },
  'sch-school-save': (el) => {
    const id = Number(el.dataset.id || 0);
    const s = id ? school_(id) : null;
    const [code, name, strength, address, lga, city] = ['code', 'name', 'strength', 'address', 'lga', 'city'].map((k) => dlgValue(`sl-${k}`));
    const type = dlgValue('sl-type') || (s ? s.type : '');
    const where = dlgValue('sl-state');
    const same = BOOK.school.schools.find((x) => x.id !== id && (x.code.toLowerCase() === code.toLowerCase() || x.name.toLowerCase() === name.toLowerCase()));
    const error = !code || !name || !type || !address || !where || !city ? 'Give the code, name, level, address, state and city.' : same ? `${same.name} already has that code or name.` : strength && !/^\d{1,6}$/.test(strength) ? 'The number of students is a whole number.' : '';
    if (error) { schoolForm(id, error, { code, name, type, strength, address, state: where, lga, city }); return; }
    const value = { code, name, type, address, state: where, lga, city, strength: Number.parseInt(strength || '0', 10) };
    if (s) Object.assign(s, value);
    else {
      const next = BOOK.school.schools.length + 1;
      const account = `1420-${String(next).padStart(4, '0')}`;
      BOOK.school.schools.push({ id: next, account, active: true, ...value });
      BOOK.accounts.push({ code: account, name: `Premiums Due: ${name}`, active: true });
    }
    changed(`${name} saved.`);
  },
  'sch-fees-excel': () => excelNote('School Fees', ['School_Session', 'Term', 'School_Type', 'Parent_Status', 'Category', 'Amount']),
  'sch-class-edit': (el) => classForm(Number(el.dataset.id || 0)),
  'sch-class-save': (el) => {
    const id = Number(el.dataset.id || 0);
    const c = id ? classById(BOOK, id) : null;
    const name = dlgValue('cl-name');
    const type = c ? c.type : dlgValue('cl-type');
    const order = dlgValue('cl-order');
    const same = BOOK.school.classes.find((x) => x.id !== id && x.type === type && (x.name.toLowerCase() === name.toLowerCase() || String(x.order) === order));
    const error = !name || !type || !/^\d{1,2}$/.test(order) ? 'Give the name, level and order.' : same ? `${same.name} already has that name or order.` : '';
    if (error) { classForm(id, error, { name, type, order }); return; }
    if (c) Object.assign(c, { name, order: Number.parseInt(order, 10) });
    else BOOK.school.classes.push({ id: BOOK.school.classes.length + 1, name, type, order: Number.parseInt(order, 10), active: true });
    changed(`${name} saved.`);
  },
  'sch-fee-edit': (el) => feeForm(Number(el.dataset.id || 0), el.dataset.category ? { category: el.dataset.category, parentStatus: el.dataset.parent, boarding: el.dataset.boarding } : {}),
  'sch-fee-save': (el) => {
    const id = Number(el.dataset.id || 0);
    const f = id ? BOOK.school.fees.find((x) => x.id === id) : null;
    const v = f ? { ...f } : Object.fromEntries(['session', 'term', 'category', 'parentStatus', 'boarding'].map((k) => [k, dlgValue(`fe-${k}`)]));
    const value = safeKobo(dlgValue('fe-amount'));
    const keep = { ...v, amount: value > 0n ? value : 0n };
    if (!v.session || !v.term || !v.category || !v.parentStatus || !v.boarding || !(value > 0n)) { feeForm(id, keep, 'Choose every field and give an amount above zero.'); return; }
    if (!f && feeRow(BOOK, v.session, v.term, v.category, v.parentStatus, v.boarding)) { feeForm(id, keep, 'There is already a fee for this session, term, category, parent status and type.'); return; }
    if (f) f.amount = value;
    else BOOK.school.fees.push({ id: BOOK.school.fees.length + 1, ...v, amount: value, enteredBy: ME.username, enteredOn: TODAY });
    changed('School fee saved.');
  },
  'sch-fees-print': () => printIt('School Fees', schoolFeesData(BOOK, state.ui.schFeeSession || currentTerm(BOOK).session)),
  'sch-amounts-new': () => schoolAmountsForm(),
  'sch-amounts-save': () => {
    const v = Object.fromEntries(['kind', 'from', 'primary', 'secondary'].map((k) => [k, dlgValue(`am-${k}`)]));
    const from = dmyToIso(v.from);
    const primary = safeKobo(v.primary);
    const secondary = safeKobo(v.secondary);
    const error = !v.kind || !from || !(primary > 0n) || !(secondary > 0n) ? 'Choose what, and give the date and both amounts.' : from <= TODAY ? 'The new amounts must take effect after today.' : BOOK.school.settings.some((x) => x.kind === v.kind && x.from === from && x.status !== 'rejected') ? 'There are already amounts from that date.' : '';
    if (error) { schoolAmountsForm(error, v); return; }
    BOOK.school.settings.push({ id: BOOK.school.settings.length + 1, kind: v.kind, from, primary, secondary, status: 'waiting', enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '' });
    changed('Sent for approval.');
  },
  'sch-amounts-approve': (el) => {
    const x = BOOK.school.settings.find((r) => r.id === Number(el.dataset.id));
    confirmIdentity(`Approve the ${SETTING_NAME[x.kind].toLowerCase()} from ${dmy(x.from)}.`, 'Approve', () => { Object.assign(x, { status: 'approved', approvedBy: ME.username, approvedOn: TODAY }); changed('Approved.'); });
  },
  'sch-amounts-reject': (el) => { const x = BOOK.school.settings.find((r) => r.id === Number(el.dataset.id)); askReason('Reject Amounts', 'They stay on record with your reason.', 'Reject', (reason) => { Object.assign(x, { status: 'rejected', reason }); changed('Rejected.', 'info'); }); },
});
