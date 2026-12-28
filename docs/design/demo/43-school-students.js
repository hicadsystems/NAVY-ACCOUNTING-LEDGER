/*
 * School: Student Records (existing, former and on claim), one student's page, the form, the upload, status changes,
 * and the parents and guardians. Names, fields and columns are the old system's, in its
 * order; what is new follows. A parent who is a member is picked from the member register and their details are payroll's; a civilian
 * parent is entered here. Parents the old records hold by name only are matched by a person, never by themselves.
 */
const parentCell = (s) => { const p = parentOf(BOOK, s); return p.kind === 'old' ? `<span class="text-warning">${esc(p.name)}</span> ${pill('Name Only', 'warning')}` : p.kind === 'none' ? pill('No Parent Linked', 'warning') : esc(p.name); };

// ---- the lists ------------------------------------------------------------------------------------------
const ST_TABS = [['current', ''], ['former', ''], ['claim', ''], ['parent', ''], ['guardian', ''], ['link', '']];
function studentRows() {
  const tab = tabNow('schStTab', ST_TABS);
  const school = Number(state.ui.schStSchool || 0);
  const status = tab === 'former' ? 'inactive' : state.ui.schStStatus || '';
  return rowsOr(BOOK.school.students)
    .filter((s) => (tab === 'former' ? s.status === 'inactive' : s.status !== 'inactive' && (!status || s.status === status)) && (!school || s.school === school))
    .filter((s) => matches('students', s.reg, studentName(s), parentOf(BOOK, s).name, school_(s.school).name))
    .sort((a, b2) => studentName(a).localeCompare(studentName(b2)))
    .map((s) => ({ id: String(s.id), s }));
}
// Parent and Guardian were under Static Table in the old menu; To Link is new
const PARENT_TABS = { parent: 'Add New Parent', guardian: 'Add New Guardian', link: '' };
function viewStudents() {
  const all = rowsOr(BOOK.school.students);
  const tabs = [['current', 'Existing Students', all.filter((s) => s.status !== 'inactive').length], ['former', 'Former Students', all.filter((s) => s.status === 'inactive').length], ['claim', 'Student on Claim', all.filter((s) => s.status === 'onclaim').length],
    ...(can('school.parents') ? [['parent', 'Parent'], ['guardian', 'Guardian'], ['link', 'To Link', rowsOr(unlinked()).length]] : [])];
  const tab = tabNow('schStTab', tabs);
  const printing = tab === 'claim' ? claimExports() : all.length ? b('Print List', 'blue', 'data-act="sch-students-print"', 'printer') : '';
  const actions = tab in PARENT_TABS ? (PARENT_TABS[tab] ? bIf('school.parents', 'add', PARENT_TABS[tab], 'primary', 'data-act="sch-guardian-edit"', 'user-plus') : '')
    : bIf('school.students', 'add', 'New Student', 'primary', 'data-act="sch-student-new"', 'plus')
      + bIf('school.students', 'add', 'New Student Upload', 'outline', 'data-act="sch-students-upload"', 'upload') + printing;
  const head = pageHeader('Student Records', 'Every child in the school scheme, those who have left, and their parents and guardians', actions) + inTabs('schStTab', tabs);
  if (tab === 'claim') return head + studentsOnClaim();
  if (tab in PARENT_TABS) return head + setupParents(tab);
  const rows = studentRows();
  return head
    + filterRow(schoolFilter('schStSchool') + (tab === 'current' ? picker('schStStatus', [['', 'Active and On Claim'], ['active', 'Active'], ['onclaim', 'On Claim']], state.ui.schStStatus || '', 'Status') : ''))
    + toolbar('students', 'Student Number / Name', rows.length, ['student', 'students'])
    + list('students', {
      rows, act: 'sch-student-open', emptyIcon: 'graduation-cap', emptyTitle: 'No Students', emptyText: tab === 'former' ? 'Nobody has left.' : 'Change the search or the filters.',
      columns: [['Registration Number', (r) => mono(r.s.reg)], ['Full Name', (r) => esc(studentName(r.s))], ['Parent Name', (r) => `<span class="block max-w-[13rem] truncate">${parentCell(r.s)}</span>`], ['Gender', (r) => esc(r.s.gender || 'N/A')], ['Age', (r) => String(ageOf(r.s) || 'N/A'), NUM], ['Class', (r) => esc(gradeName(r.s.cls))], ['School', (r) => esc(school_(r.s.school).name)], tab === 'former' ? ['Left', (r) => two(r.s.exitReason, dmy(r.s.exit))] : ['Status', (r) => studentPill(r.s)]],
      card: (r) => ({ title: studentName(r.s), subtitle: `${school_(r.s.school).name} · ${gradeName(r.s.cls)} · ${r.s.reg}`, aside: tab === 'former' ? pill(r.s.exitReason, 'neutral') : studentPill(r.s) }),
    });
}

// ---- one student ---------------------------------------------------------------------------------------
function viewStudent(id) {
  const s = student_(id);
  if (!s || isEmpty()) return pageHeader('Student') + `<div class="${CARD}">${empty('graduation-cap', 'No Such Student')}</div>`;
  const p = parentOf(BOOK, s);
  const g = s.guardian ? civilianById(BOOK, s.guardian) : null;
  const record = studentRecord(BOOK, s);
  const claim = record.claim;
  const tabs = [['details', 'Details'], ['payments', 'Payments', record.charges.length], ['claim', 'Claim', claim ? 1 : 0], ['history', 'History']];
  const tab = tabNow('schOneTab', tabs);
  const actions = bIf('school.students', 'edit', 'Edit', 'primary', `data-act="sch-student-edit" data-id="${s.id}"`, 'pencil')
    + bIf('school.students', 'edit', 'Change Status', 'outline', `data-act="sch-status" data-id="${s.id}"`, 'refresh-cw')
    + (!claim && s.status === 'active' ? bIf('school.claims', 'add', 'Initiate Claim', 'outline', `data-act="sch-claim-new" data-id="${s.id}"`, 'hand-coins') : '')
    + b('Students Fin Record', 'blue', `data-act="sch-record-print" data-id="${s.id}"`, 'printer');
  const notes = [
    p.kind === 'old' || p.kind === 'none' ? `<div class="rounded-card bg-warning-soft px-4 py-3 text-sm text-warning" role="note">${p.kind === 'old' ? `The old record holds the parent’s name only: <b>${esc(p.name)}</b>.` : 'No parent is linked to this student.'} ${can('school.parents', 'edit') ? `<button type="button" data-act="sch-match" data-id="${s.id}" class="font-semibold underline underline-offset-2">Link the parent</button>` : ''}</div>` : '',
    claim && claim.status === 'waiting' ? `<div class="rounded-card bg-warning-soft px-4 py-3 text-sm text-warning" role="note">A claim of ${esc(naira(claim.amount))} is waiting for approval: <a href="#school/claims/${claim.id}" class="font-semibold underline underline-offset-2">${esc(claim.no)}</a>.</div>` : '',
  ].filter(Boolean).join('');
  let body = '';
  if (tab === 'details') {
    body = `<div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1">${panel('Student', facts([['Registration Number', s.reg], ['Surname', s.surname], ['First Name', s.first], ['Middle Name', s.other], ['Parent Name', p.member ? { html: memberLink(p.member) } : p.name], ['Parental Status', p.status], ['Guardian Name', g ? civilianName(g) : s.guardianOld || ''], ['Age', ageOf(s)], ['Sex', s.gender], ['Email', s.email], ['Phone Number', s.phone], ['Class', gradeName(s.cls)], ['School', school_(s.school).name], ['Class Category', s.category], ['Status', { html: studentPill(s) }], ['Enrolment Date', dmy(s.enrolled)], ['Date of Birth', dmy(s.born)], ['Day or Boarding', s.boarding], ['Exit Date', dmy(s.exit)], ['Exit Reason', s.exitReason]]))}
      <div class="min-w-0 space-y-4">${panel('Parent', `${facts([['Name', p.member ? { html: memberLink(p.member) } : p.name], ['Is', p.kind === 'member' ? 'A member' : p.kind === 'civilian' ? 'A civilian' : ''], ['Parent Status', p.status], ['Service No', p.member ? p.member.svc : ''], ['Rank', p.member ? rankName(p.member.rank) : ''], ['Phone', p.phone], ['Email', p.email], ['Address', p.address]])}${p.kind === 'member' ? `<p class="mt-3 text-xs text-muted-foreground">${s.source === 'payroll' ? 'Picked from payroll’s list of this member’s children. ' : ''}The parent’s details come from payroll and cannot be changed here.</p>` : ''}`)}
      ${panel('Guardian', facts([['Name', g ? civilianName(g) : s.guardianOld || ''], ['Relationship', g ? g.relationship : ''], ['Phone', g ? g.phone : ''], ['Address', g ? g.address : '']]))}</div></div>`;
  } else if (tab === 'payments') {
    const act = (c) => (c.defaulter && owedOn(c) > 0n ? bIf('school.payments', 'add', 'Record Payment', 'ghost', `data-act="sch-late" data-id="${c.id}"`, 'plus') : '');
    const what = (c) => (owedOn(c) === 0n ? pill('Paid', 'success') : c.defaulter ? pill('Defaulter', 'error') : pill('Owed', 'warning'));
    body = panel('Charges and Payments', lineTable({
      columns: [['Term', (c) => `${esc(termLabel(c))}${c.defaulter && owedOn(c) > 0n ? `<span class="block text-xs text-muted-foreground">${esc(c.defaulter.reason)}</span>` : ''}`, 'break-words'], ['Charged (₦)', (c) => amount(c.amount), 'num'], ['Paid (₦)', (c) => amount(c.paid) || '-', 'num'], ['Owed (₦)', (c) => amount(owedOn(c)) || '-', 'num'], ['', (c) => `${what(c)} ${act(c)}`, 'text-right']],
      rows: record.charges, none: 'No term has been charged for this student.',
      phone: (c) => ({ title: termLabel(c), subtitle: c.defaulter && owedOn(c) > 0n ? c.defaulter.reason : '', amounts: [['Charged', amount(c.amount)], ['Paid', amount(c.paid)], ['Owed', amount(owedOn(c))], ['', `${what(c)} ${act(c)}`]] }),
      foot: record.charges.length ? ['Total', amount(record.charged), amount(record.paid) || '-', amount(record.owed) || '-', ''] : null,
    }));
  } else if (tab === 'claim') {
    const paid = claim && claim.status === 'approved' ? claimLines(BOOK, claim) : [];
    body = !claim ? `<div class="${CARD}">${empty('hand-coins', 'Not on Claim', 'No claim has been granted to this student.')}</div>`
      : `<div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1">${panel('Claim', `${facts([['Claim No', { html: `<a href="#school/claims/${claim.id}" class="font-semibold text-secondary underline underline-offset-2">${esc(claim.no)}</a>` }], ['Status', claim.status === 'approved' ? 'Granted' : 'Waiting for Approval'], ['Granted', dmy(claim.approvedOn)], ['Claim Amount', naira(claim.amount)], ['Fees Paid From It', naira(record.feesPaid)], ['Left', naira(record.left)], ['Why', claim.reason]])}`)}
        ${panel('School Fees Paid From the Claim', lineTable({
          columns: [['Voucher', (r) => mono(r.voucher)], ['Term', (r) => esc(r.session ? termLabel(r) : r.term), 'break-words'], ['Amount (₦)', (r) => amount(r.amount), 'num']],
          rows: paid, none: 'Nothing has been paid from the claim yet.', phone: (r) => ({ title: r.voucher, subtitle: r.session ? termLabel(r) : r.term, amounts: [['Amount', amount(r.amount)]] }),
          foot: paid.length ? ['Total', '', amount(record.feesPaid)] : null,
        }))}</div>`;
  } else {
    body = panel('History', lineTable({
      columns: [['Date', (h) => dmy(h.on)], ['What', (h) => esc(h.what), 'break-words'], ['Reason', (h) => esc(h.reason || '-'), 'break-words'], ['By', (h) => esc(userName(h.by))]],
      rows: [...s.history].sort((a, b2) => b2.on.localeCompare(a.on)), phone: (h) => ({ title: h.what, subtitle: `${dmy(h.on)} · ${userName(h.by)}`, amounts: [['Reason', esc(h.reason)]] }),
    }));
  }
  return backLink('school/students', 'Student Records')
    + pageHeader(studentName(s), `${s.reg} · ${school_(s.school).name} · ${gradeName(s.cls)}`, actions)
    + (notes ? `<div class="mb-4 space-y-2">${notes}</div>` : '')
    + inTabs('schOneTab', tabs) + body;
}

// ---- new, and edit ---------------------------------------------------------------------------------------
let sForm = null;
const SF_TEXT = ['reg', 'surname', 'first', 'other', 'gender', 'age', 'email', 'phone', 'school', 'cls', 'category', 'boarding', 'enrolled', 'p-surname', 'p-others', 'p-relationship', 'p-phone', 'p-address', 'guardian', 'g-surname', 'g-others', 'g-relationship', 'g-phone', 'civilian'];
function startStudentForm(s, preset = {}) {
  const v = { reg: '', surname: '', first: '', other: '', gender: '', age: '', email: '', phone: '', school: '', cls: '', category: '', boarding: 'Day', enrolled: dmy(TODAY), civilian: '', 'p-surname': '', 'p-others': '', 'p-relationship': '', 'p-phone': '', 'p-address': '', guardian: '', 'g-surname': '', 'g-others': '', 'g-relationship': '', 'g-phone': '' };
  if (s) Object.assign(v, { reg: s.reg, surname: s.surname, first: s.first, other: s.other, gender: s.gender, age: ageOf(s), email: s.email, phone: s.phone, school: String(s.school), cls: String(s.cls), category: s.category, boarding: s.boarding, enrolled: dmy(s.enrolled), civilian: s.civilian ? String(s.civilian) : '', guardian: s.guardian ? String(s.guardian) : '' });
  sForm = { id: s ? s.id : 0, kind: s && !s.member && s.civilian ? 'civilian' : 'member', member: s ? s.member : 0, child: '', v, born: s ? s.born : '', source: s ? s.source : 'entered', ...preset };
  if (sForm.member && !s) sForm.v.surname = BOOK.member(sForm.member).surname;
}
function readStudentForm() {
  if (!document.querySelector('#dialog-body [name="sf-school"]')) return;
  SF_TEXT.forEach((k) => { const el = document.querySelector(`#dialog-body [name="sf-${k}"]`); if (el) sForm.v[k] = el.value.trim(); });
}
// the children payroll holds for the member who are not yet in the scheme
const childrenToPick = (m, studentId) => m.children.map((c, i) => ({ c, i })).filter(({ c }) => !BOOK.school.students.some((x) => x.member === m.id && x.name === c.name && x.id !== studentId));
const guardianChoices = () => BOOK.school.guardians.map((g) => [g.id, `${civilianName(g)} · ${g.relationship} · ${g.phone}`]).sort((a, b2) => a[1].localeCompare(b2[1]));

function studentForm(error = '') {
  const { v } = sForm;
  const s = sForm.id ? student_(sForm.id) : null;
  const m = sForm.kind === 'member' && sForm.member ? BOOK.member(sForm.member) : null;
  const fromPayroll = !!m && typeof sForm.child === 'number';
  const locked = fromPayroll || (s && s.source === 'payroll' && sForm.member === s.member);
  const seg = (k, t) => `<button type="button" data-act="sch-form-kind" data-to="${k}" aria-pressed="${sForm.kind === k}" class="flex-1 rounded-md px-3 py-1.5 text-sm font-medium phone:h-tap ${sForm.kind === k ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}">${t}</button>`;
  const text = (label, key, extra = '', opts = {}) => field(label, input(`sf-${key}`, v[key], extra), opts);
  const sel = (label, key, options, extra = '', opts = {}) => field(label, optionsSelect(`sf-${key}`, options, v[key], '-- Select --', extra), opts);
  const grid = (inner) => `<div class="grid grid-cols-3 gap-3 phone:grid-cols-1">${inner}</div>`;
  const choice = (value, title, sub) => `<label class="flex cursor-pointer items-start gap-3 rounded-card border border-border p-3 hover:bg-subtle"><input type="radio" name="sf-child" value="${value}" data-then="sch-form-child" class="mt-1 accent-primary"${String(sForm.child) === String(value) ? ' checked' : ''} /><span class="min-w-0"><b class="block text-sm font-semibold">${esc(title)}</b><span class="block text-xs text-muted-foreground">${esc(sub)}</span></span></label>`;
  const childChoice = !m || (s && s.member === m.id) ? '' : `<div class="grid grid-cols-2 gap-2 phone:grid-cols-1">${childrenToPick(m, sForm.id).map(({ c, i }) => choice(i, c.name, `From payroll · born ${dmy(c.born) || 'N/A'}`)).join('')}${choice('new', 'A child payroll does not have', 'Enter the child’s names, sex and age in this form.')}</div>`;
  const parent = sForm.kind === 'member'
    ? `${field('Parent Name *', searchSelect('sf-member', 'member', m ? `m:${m.id}` : '', { then: 'sch-form-member' }), { cls: 'max-w-md' })}
       ${m ? `<p class="text-sm text-muted-foreground">${esc(memberFull(m))} · ${esc(rankName(m.rank))}. Their details come from payroll and cannot be changed here.</p>` : ''}${childChoice}`
    : `${field('Parent Name *', optionsSelect('sf-civilian', [['new', 'A new parent, entered below'], ...guardianChoices()], v.civilian, '-- Select --', 'data-then="sch-form-civilian"'), { cls: 'max-w-md' })}
       ${v.civilian === 'new' ? grid(text('Surname *', 'p-surname') + text('Other Names *', 'p-others') + sel('Relationship *', 'p-relationship', TABLES.relationship.rows.map((r) => [r[0], r[0]])) + text('Phone Number *', 'p-phone', 'type="tel"') + text('Address', 'p-address', '', { optional: true, cls: 'col-span-2 phone:col-span-1' })) : ''}`;
  const lockedAttr = locked ? 'disabled' : '';
  const classes = [...BOOK.school.classes].sort((a, c) => a.type.localeCompare(c.type) || a.order - c.order);
  const level = v.cls ? classById(BOOK, v.cls).type : '';
  const parentStatus = sForm.kind === 'civilian' ? 'Civilians' : m ? memberParentStatus(m) : '';
  const body = `<form class="space-y-5" novalidate>${error ? warnLine(error, 'error') : ''}
    ${grid(text('Registration Number *', 'reg', s ? 'disabled' : '') + text('Surname *', 'surname') + text('First Name *', 'first', lockedAttr) + text('Middle Name', 'other', '', { optional: true }))}
    <fieldset class="space-y-3 rounded-card border border-border p-3"><legend class="px-1 text-sm font-semibold">Parent</legend><div class="flex max-w-md gap-1 rounded-ctl bg-muted p-1">${seg('member', 'A Member')}${seg('civilian', 'A Civilian')}</div>${parent}</fieldset>
    ${grid(
      field('Parental Status', input('sf-parent-status', parentStatus, 'disabled'), { hint: 'A member’s comes from payroll.' })
      + field('Guardian Name *', optionsSelect('sf-guardian', [['new', 'A new guardian, entered below'], ...guardianChoices()], v.guardian, '-- Select --', 'data-then="sch-form-guardian"'))
      + (sForm.born ? field('Age', input('sf-born', ageOf({ born: sForm.born }), 'disabled'), { hint: `From payroll: born ${dmy(sForm.born)}.` }) : text('Age *', 'age', 'inputmode="numeric"'))
      + sel('Sex *', 'gender', [['Female', 'Female'], ['Male', 'Male']], lockedAttr)
      + text('Email', 'email', 'type="email"', { optional: true }) + text('Phone Number', 'phone', 'type="tel"', { optional: true })
      + sel('Class *', 'cls', classes.map((c) => [c.id, c.name]), 'data-then="sch-form-class"')
      + sel('School *', 'school', schoolChoices().filter(([id]) => !level || school_(id).type === level))
      + text('Class Category', 'category', '', { optional: true })
      + field('Status', input('sf-status', s ? STUDENT_STATUS[s.status][0] : 'Active', 'disabled'), { hint: s ? 'Changed with Change Status, with a date and reason.' : '' })
      + text('Enrolment Date *', 'enrolled', 'placeholder="dd/mm/yyyy" inputmode="numeric"')
      + sel('Day or Boarding *', 'boarding', [['Day', 'Day'], ['Boarding', 'Boarding']]),
    )}
    ${v.guardian === 'new' ? `<fieldset class="space-y-3"><legend class="mb-1 text-sm font-semibold">New Guardian</legend>${grid(text('Surname *', 'g-surname') + text('Other Names *', 'g-others') + sel('Relationship *', 'g-relationship', TABLES.relationship.rows.map((r) => [r[0], r[0]])) + text('Phone Number *', 'g-phone', 'type="tel"'))}</fieldset>` : ''}
    ${openRule('S9, S16', 'As in the old form: a guardian is required, and the age is typed. A child picked from payroll has a date of birth, which gives the age.')}
  </form>`;
  openDialog({ title: s ? `Edit ${studentName(s)}` : 'New Student', size: '2xl', body, foot: cancel() + b(s ? 'Save Changes' : 'Save Student', 'primary', 'data-act="sch-form-save"', 'check') });
}

const FIELD_NAMES = { surname: 'Surname', first: 'First Name', other: 'Middle Name', member: 'Parent Name (member)', civilian: 'Parent Name', guardian: 'Guardian Name', age: 'Age', gender: 'Sex', email: 'Email', phone: 'Phone Number', cls: 'Class', school: 'School', category: 'Class Category', enrolled: 'Enrolment Date', boarding: 'Day or Boarding' };
function saveStudent() {
  readStudentForm();
  const { v } = sForm;
  const s = sForm.id ? student_(sForm.id) : null;
  const member = sForm.kind === 'member' ? sForm.member : 0;
  const enrolled = dmyToIso(v.enrolled);
  const fail = (text) => { studentForm(text); document.getElementById('dialog-body').scrollTop = 0; };
  if (sForm.kind === 'member' && !member) return fail('Choose the member who is the parent.');
  if (member && !(s && s.member === member) && sForm.child === '') return fail('Choose the child: one payroll has, or one it does not.');
  if (sForm.kind === 'civilian' && !v.civilian) return fail('Choose the parent, or enter a new one.');
  if (v.civilian === 'new' && sForm.kind === 'civilian' && !(v['p-surname'] && v['p-others'] && v['p-relationship'] && v['p-phone'])) return fail('Give the parent’s surname, other names, relationship and phone.');
  if (!v.reg || !v.surname || !v.first || !v.gender || !(sForm.born || /^\d{1,2}$/.test(v.age))) return fail('Give the registration number, surname, first name, gender and age.');
  if (!s && studentByReg(BOOK, v.reg)) return fail(`Registration number ${v.reg} is already used.`);
  if (!v.school || !v.cls || classById(BOOK, v.cls).type !== school_(v.school).type) return fail('Choose the school and a class of its level.');
  if (!enrolled || enrolled > TODAY) return fail('Give the enrolment date as dd/mm/yyyy, not later than today.');
  if (!v.guardian || (v.guardian === 'new' && !(v['g-surname'] && v['g-others'] && v['g-relationship'] && v['g-phone']))) return fail('Choose the guardian, or enter a new one with a phone number.');
  const add = (surname, others, relationship, phone, address = '') => { BOOK.school.guardians.push({ id: BOOK.school.guardians.length + 1, surname, others, relationship, phone, email: '', address }); return BOOK.school.guardians.length; };
  const civilian = sForm.kind !== 'civilian' ? 0 : v.civilian === 'new' ? add(v['p-surname'], v['p-others'], v['p-relationship'], v['p-phone'], v['p-address']) : Number(v.civilian);
  const guardian = v.guardian === 'new' ? add(v['g-surname'], v['g-others'], v['g-relationship'], v['g-phone']) : Number(v.guardian);
  const payrollChild = member && typeof sForm.child === 'number' ? BOOK.member(member).children[sForm.child] : null;
  const next = {
    surname: v.surname, first: v.first, other: v.other, gender: v.gender, age: sForm.born ? '' : v.age, born: sForm.born, email: v.email, phone: v.phone, school: Number(v.school), cls: Number(v.cls), category: v.category, boarding: v.boarding, enrolled, member, civilian, guardian, oldParent: '',
    ...(payrollChild ? { source: 'payroll', name: payrollChild.name } : member && !(s && s.member === member) ? { source: 'entered', name: `${v.first} ${v.surname}` } : {}),
  };
  if (!s) {
    const made = { id: BOOK.school.students.length + 1, reg: v.reg, status: 'active', exit: '', exitReason: '', oldStatus: '', source: 'entered', name: `${v.first} ${v.surname}`, history: [{ on: TODAY, by: ME.username, what: 'Enrolled', reason: '' }], ...next };
    BOOK.school.students.push(made);
    closeDialog();
    location.hash = `#school/students/${made.id}`;
    toast(`${studentName(made)} saved.`);
    return undefined;
  }
  const show = (k, value) => (k === 'school' ? school_(value).name : k === 'cls' ? gradeName(value) : k === 'enrolled' ? dmy(value) : k === 'member' ? (value ? BOOK.member(value).svc : 'none') : k === 'civilian' || k === 'guardian' ? (value ? civilianName(civilianById(BOOK, value)) : 'none') : value || 'blank');
  const changes = Object.keys(FIELD_NAMES).filter((k) => (k === 'age' ? !sForm.born && String(s.age || ageOf(s)) !== String(next.age) : (s[k] || '') !== (next[k] || '')))
    .map((k) => `${FIELD_NAMES[k]}: ${show(k, k === 'age' ? ageOf(s) : s[k])} to ${show(k, next[k])}`);
  if (!changes.length) return fail('Nothing was changed.');
  Object.assign(s, next);
  s.history.unshift({ on: TODAY, by: ME.username, what: 'Details changed', reason: changes.join('; ') });
  changed('Changes saved and kept in the history.');
  return undefined;
}

// ---- a status, with its date and reason ------------------------------------------------------------------
function statusForm(s, error = '', v = { date: dmy(TODAY), reason: '' }) {
  const claim = claimOfStudent(BOOK, s.id);
  const left = claim && claim.status === 'approved' ? claimLeft(BOOK, claim) : 0n;
  const leaving = s.status !== 'inactive';
  openDialog({
    title: leaving ? 'Student Has Left' : 'Take the Student Back', size: 'md',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      <p class="text-sm">${esc(studentName(s))} is <b>${STUDENT_STATUS[s.status][0]}</b> and becomes <b>${leaving ? 'Inactive' : claim && claim.status === 'approved' && left > 0n ? 'On Claim' : 'Active'}</b>.</p>
      ${field(leaving ? 'Exit Date *' : 'Date Taken Back *', input('st-date', v.date, 'placeholder="dd/mm/yyyy" inputmode="numeric"'))}
      ${leaving ? field('Exit Reason *', optionsSelect('st-reason', EXIT_REASONS.map((x) => [x, x]), v.reason)) : field('Reason *', input('st-reason', v.reason))}
      ${leaving && left > 0n ? openRule('S4', `${naira(left)} is left on the claim. It stays on the student’s account until it is decided whether it is paid out or returned.`) : ''}
      <p class="text-xs text-muted-foreground">A student is put on claim only by an approved claim, never here.</p></form>`,
    foot: cancel() + b('Change Status', 'primary', `data-act="sch-status-save" data-id="${s.id}"`, 'check'),
  });
}

// ---- upload students, the old file's columns ------------------------------------------------------------
const STUDENT_COLUMNS = ['Reg_Number', 'Surname', 'FirstName', 'MiddleName', 'Sex', 'Age', 'ClassCategory', 'ParentalStatus', 'School', 'CommencementDate', 'Class', 'PhoneNumber', 'Email'];
const STUDENT_FILES = {
  good: ['new-students-january.xlsx', [['SWS-2001', 'Bello', 'Amaka', '', 'F', '7', '', 'Civilians', 'NNPS Onne', '11/01/2027', 'Primary 2', '', ''], ['SWS-2002', 'Coker', 'Femi', 'Ola', 'M', '12', 'Science', 'Ratings', 'NNSS Okura', '11/01/2027', 'JSS 2', '08000007801', ''], ['SWS-2003', 'Essien', 'Nneka', '', 'F', '9', '', 'Officers', 'NNPS Borikiri', '11/01/2027', 'Primary 4', '', '']]],
  bad: ['new-students-with-mistakes.xlsx', [['SWS-2004', 'Falana', 'Tayo', '', '', '8', '', 'Civilians', 'NNPS Onne', '11/01/2027', 'Primary 3', '', ''], ['SWS-1001', 'Anozie', 'Gift', '', 'F', '13', '', 'Ratings', 'NNSS Kuje', '11/01/2027', 'JSS 3', '', ''], ['SWS-2005', 'Dakuku', 'Sola', '', 'M', 'ten', '', 'Ratings', 'NNPS Onitsha', '11/01/2027', 'Primary 5', '', ''], ['SWS-2006', 'Oko', 'Bisi', '', 'F', '14', '', 'SEAMAN', 'NNSS Ojo', '31/02/2027', 'Primary 6', '', ''], ['SWS-2006', 'Oko', 'Bisi', '', 'F', '14', '', 'Ratings', 'NNSS Ojo', '11/01/2027', 'SS 1', '', '']]],
};
function readStudentFile(key) {
  const [name, raw] = STUDENT_FILES[key];
  const seen = new Set();
  const rows = raw.map((cells, i) => {
    const [reg, surname, first, other, sex, age, category, status, schoolName, date, cls, phone, email] = cells;
    const school = BOOK.school.schools.find((x) => x.name.toLowerCase() === schoolName.toLowerCase());
    const grade = school && classesFor(BOOK, school.type).find((c) => c.name === cls);
    const errors = [];
    if (!reg || !surname || !first) errors.push('Registration number, surname and first name are needed.');
    if (!['M', 'F'].includes(sex)) errors.push('Sex must be M or F.');
    if (!/^\d{1,2}$/.test(age)) errors.push('Age is not a number.');
    // one or many, in any case: the old file writes one (RATING), the payroll classes many
    const one = (x) => x.toUpperCase().replace(/S$/, '');
    const parentStatus = PARENT_STATUSES.find((x) => one(x) === one(status));
    if (!parentStatus) errors.push(`Parental status must be one of ${PARENT_STATUSES.join(', ')}.`);
    if (!school) errors.push(`No school is called ${schoolName}.`);
    else if (!grade) errors.push(`${cls} is not a class of a ${school.type.toLowerCase()} school.`);
    if (!dmyToIso(date)) errors.push('The date is not a date.');
    if (studentByReg(BOOK, reg)) errors.push('This registration number is already used.');
    if (seen.has(reg)) errors.push('The registration number is twice in the file.');
    seen.add(reg);
    return { line: i + 2, reg, surname, first, other, gender: sex === 'F' ? 'Female' : 'Male', age, category, status: parentStatus || status, school, schoolName, grade, cls, date: dmyToIso(date), phone, email, errors };
  });
  return { key, name, rows, bad: rows.filter((r) => r.errors.length) };
}
function studentUpload(result = null) {
  const body = !result
    ? `<p class="text-sm text-muted-foreground">One row for each student, in the columns of the old file: ${STUDENT_COLUMNS.join(', ')}.</p>${dropZone('Excel file, sheet Sheet1')}
      <div>${b('Download Sample', 'outline', 'data-act="download" data-what="the sample student file"', 'download')}</div>
      ${demoFiles('sch-students-file', [['good', STUDENT_FILES.good[0], '3 students'], ['bad', STUDENT_FILES.bad[0], '5 rows with mistakes']])}`
    : `<p class="text-sm"><b>${esc(result.name)}</b> · ${countOf(result.rows.length, 'row')}</p>
      ${result.bad.length ? warnLine(`${countOf(result.bad.length, 'row')} with mistakes. Nothing is saved: correct the file and choose it again.`, 'error') : warnLine('No mistakes. Every row will be saved, or none.', 'success')}
      ${lineTable({
        columns: [['Row', (r) => String(r.line)], ['Student', (r) => two(`${r.surname} ${r.first}`, r.reg)], ['School', (r) => two(r.schoolName, r.cls)], ['Parent Status', (r) => esc(r.status)], ['Result', (r) => (r.errors.length ? `<span class="text-error">${esc(r.errors.join(' '))}</span>` : pill('Ready', 'success')), 'break-words']],
        rows: result.rows, phone: (r) => ({ title: `Row ${r.line} · ${r.surname} ${r.first}`, subtitle: r.errors.length ? r.errors.join(' ') : 'Ready', amounts: [['School', esc(r.schoolName)]] }),
      })}
      ${result.bad.length ? '' : waitingLine('The file holds no parent or guardian: link each parent afterwards under To Link.')}`;
  openDialog({
    title: 'New Student Upload', size: result ? '2xl' : 'md', body: `<div class="space-y-4">${body}</div>`,
    foot: result ? b('Choose Another File', 'outline', 'data-act="sch-students-upload"', 'upload') + (result.bad.length ? '' : b(`Save ${countOf(result.rows.length, 'Student')}`, 'primary', `data-act="sch-students-load" data-file="${result.key}"`, 'check')) : cancel(),
  });
}

// ---- parents and guardians ------------------------------------------------------------------------------
const unlinked = () => BOOK.school.students.filter((s) => !s.member && !s.civilian && s.status !== 'inactive');
function parentRows() {
  const out = [];
  const members = [...new Set(BOOK.school.students.filter((s) => s.member).map((s) => s.member))].map((id) => BOOK.member(id));
  members.forEach((m) => out.push({ id: `m${m.id}`, name: memberFull(m), sub: `${m.svc} · ${rankName(m.rank)}`, address: m.address, phone: m.phone, email: m.email, work: 'Military', kids: childrenOfMember(BOOK, m.id) }));
  BOOK.school.guardians.forEach((g) => {
    const kids = BOOK.school.students.filter((s) => s.civilian === g.id);
    if (kids.length) out.push({ id: `c${g.id}`, name: civilianName(g), sub: g.relationship, address: g.address, phone: g.phone, email: g.email, work: 'Civilian', kids });
  });
  return out;
}
function guardianRows() {
  return BOOK.school.guardians.map((g) => ({ id: `c${g.id}`, name: civilianName(g), relationship: g.relationship, address: g.address, phone: g.phone, email: g.email, work: 'Civilian', kids: BOOK.school.students.filter((s) => s.guardian === g.id) })).filter((g) => g.kids.length || !BOOK.school.students.some((s) => s.civilian === Number(g.id.slice(1))));
}
const kidNames = (kids) => kids.map((k) => k.first).join(', ');
/** The Parent, Guardian and To Link tabs. */
function setupParents(tab) {
  if (tab === 'link') {
    const rows = rowsOr(unlinked()).filter((s) => matches('match', s.oldParent, studentName(s), s.reg)).map((s) => ({ id: String(s.id), s, found: s.oldParent ? parentProposals(BOOK, s.oldParent) : [] }));
    const best = (r) => (!r.s.oldParent ? '<span class="text-muted-foreground">No name held</span>' : !r.found.length ? '<span class="text-muted-foreground">No one by that name</span>' : two(r.found[0].kind === 'member' ? memberFull(r.found[0].m) : civilianName(r.found[0].g), `${r.found[0].score === 2 ? 'Surname and another name' : 'Surname only'}${r.found.length > 1 ? ` · ${r.found.length - 1} more` : ''}`));
    return `<div class="mb-4 space-y-2">${waitingLine('The old records hold a parent’s name only. A person chooses who it is; nothing is linked by itself.')}${openRule('S10', 'How parents and guardians are entered today is not known: the old menu link to the parent screen is broken.')}</div>`
      + toolbar('match', 'Search old name or student', rows.length, ['student', 'students'])
      + list('match', {
        rows, act: 'sch-match', emptyIcon: 'circle-check', emptyTitle: 'Every Parent Is Linked',
        columns: [['Parent Name', (r) => esc(r.s.oldParent || 'N/A')], ['Student', (r) => two(studentName(r.s), r.s.reg)], ['School', (r) => esc(school_(r.s.school).name)], ['Might Be', best], ['', () => `<span class="${btn.ghost}">${ic('users')}Choose</span>`, 'text-right']],
        card: (r) => ({ title: r.s.oldParent || 'No name held', subtitle: `${studentName(r.s)} · ${school_(r.s.school).name}`, aside: r.found.length ? pill(countOf(r.found.length, 'proposal'), 'info') : pill('No Match', 'neutral') }),
      });
  }
  const guardians = tab === 'guardian';
  const key = guardians ? 'guardians' : 'parents';
  const rows = rowsOr(guardians ? guardianRows() : parentRows()).filter((r) => matches(key, r.name, r.sub || r.relationship, r.phone, kidNames(r.kids))).sort((a, b2) => a.name.localeCompare(b2.name));
  // the name leads, as on the old list, so it takes the weight the second column usually has
  const old = [['Full Name', (r) => `<span class="font-medium text-foreground">${guardians ? esc(r.name) : two(r.name, r.sub)}</span>`], ['Address', (r) => `<span class="block max-w-[13rem] truncate font-normal">${esc(r.address || 'N/A')}</span>`], ['Phone Number', (r) => esc(r.phone || 'N/A')], ['Email', (r) => `<span class="block max-w-[13rem] truncate">${esc(r.email || 'N/A')}</span>`], ['Work Class', (r) => esc(r.work)]];
  return toolbar(key, 'Name', rows.length, guardians ? ['guardian', 'guardians'] : ['parent', 'parents'])
    + list(key, {
      rows, act: 'sch-parent-open', emptyIcon: 'users', emptyTitle: 'Nobody Found',
      columns: [...old, ...(guardians ? [['Relationship', (r) => esc(r.relationship)], ['Students', (r) => esc(kidNames(r.kids) || 'None')]] : [['Children', (r) => esc(kidNames(r.kids))]])],
      card: (r) => ({ title: r.name, subtitle: `${r.sub || r.relationship} · ${kidNames(r.kids) || 'no student'}`, aside: pill(r.work, r.work === 'Military' ? 'info' : 'neutral') }),
    });
}
function guardianForm(id = 0, error = '', typed = null) {
  const g = id ? civilianById(BOOK, id) : null;
  const v = typed || g || { surname: '', others: '', relationship: '', phone: '', email: '', address: '' };
  const kids = g ? BOOK.school.students.filter((s) => s.civilian === g.id || s.guardian === g.id) : [];
  openDialog({
    title: g ? civilianName(g) : state.ui.schStTab === 'parent' ? 'Add New Parent' : 'Add New Guardian', size: 'lg',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${field('Surname *', input('gd-surname', v.surname))}${field('Other Names *', input('gd-others', v.others))}${field('Address', input('gd-address', v.address), { optional: true })}${field('Phone Number *', input('gd-phone', v.phone, 'type="tel"'))}${field('Email', input('gd-email', v.email, 'type="email"'), { optional: true })}${field('Type of Account', input('gd-type', 'Civilian', 'disabled'), { hint: 'A military parent is picked from the member register.' })}${field('Relationship *', optionsSelect('gd-relationship', TABLES.relationship.rows.map((r) => [r[0], r[0]]), v.relationship))}</div>
      ${kids.length ? `<p class="text-sm text-muted-foreground">Students: ${kids.map((s) => studentLink(s)).join(', ')}</p>` : ''}</form>`,
    foot: cancel(g && !can('school.parents', 'edit') ? 'Close' : 'Cancel') + (g ? bIf('school.parents', 'edit', 'Save Changes', 'primary', `data-act="sch-guardian-save" data-id="${g.id}"`, 'check') : b('Save', 'primary', 'data-act="sch-guardian-save"', 'check')),
  });
}

// ---- linking an old parent name to a person ---------------------------------------------------------------
let linking = null;
function matchDialog(error = '', typed = {}) {
  const s = student_(linking.student);
  const found = s.oldParent ? parentProposals(BOOK, s.oldParent).slice(0, 6) : [];
  const choice = (value, title, sub, tag = '') => `<label class="flex cursor-pointer items-start gap-3 rounded-card border border-border p-3 hover:bg-subtle"><input type="radio" name="link" value="${value}" data-then="sch-match-pick" class="mt-1 accent-primary"${linking.pick === value ? ' checked' : ''} /><span class="min-w-0 flex-1"><b class="block text-sm font-semibold">${esc(title)}</b><span class="block text-xs text-muted-foreground">${esc(sub)}</span></span>${tag}</label>`;
  const chosen = linking.pick === 'search' && linking.member ? BOOK.member(linking.member) : null;
  openDialog({
    title: 'Who Is the Parent?', size: 'lg',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      ${facts([['Old Record Says', s.oldParent], ['Student', `${studentName(s)} · ${s.reg}`], ['School', `${school_(s.school).name} · ${gradeName(s.cls)}`]])}
      <fieldset class="space-y-2"><legend class="${LABEL}">Parent *</legend>
      ${found.map((x) => (x.kind === 'member' ? choice(`m:${x.id}`, memberFull(x.m), `Member · ${x.m.svc} · ${rankName(x.m.rank)}`, pill(x.score === 2 ? 'Surname and Name' : 'Surname Only', x.score === 2 ? 'success' : 'warning')) : choice(`c:${x.id}`, civilianName(x.g), `Civilian · ${x.g.relationship} · ${x.g.phone}`, pill(x.score === 2 ? 'Surname and Name' : 'Surname Only', x.score === 2 ? 'success' : 'warning')))).join('')}
      ${choice('search', 'Another member', 'Search the member register.')}
      ${choice('new', 'A civilian not in the list', 'Enter the parent here.')}</fieldset>
      ${linking.pick === 'search' ? field('Member *', searchSelect('link-member', 'member', chosen ? `m:${chosen.id}` : '', { then: 'sch-match-member' })) : ''}
      ${linking.pick === 'new' ? `<div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${field('Surname *', input('ln-surname', typed.surname ?? s.surname))}${field('Other Names *', input('ln-others', typed.others || ''))}${field('Relationship *', optionsSelect('ln-relationship', TABLES.relationship.rows.map((r) => [r[0], r[0]]), typed.relationship || ''))}${field('Phone *', input('ln-phone', typed.phone || '', 'type="tel"'))}</div>` : ''}
      </form>`,
    foot: cancel('Leave for Later') + b('Link Parent', 'primary', 'data-act="sch-match-save"', 'check'),
  });
}
function saveMatch() {
  const s = student_(linking.student);
  const old = s.oldParent;
  let who = '';
  if (linking.pick === 'new') {
    const [surname, others, relationship, phone] = ['ln-surname', 'ln-others', 'ln-relationship', 'ln-phone'].map(dlgValue);
    if (!surname || !others || !relationship || !phone) return matchDialog('Give the surname, other names, relationship and phone.', { surname, others, relationship, phone });
    BOOK.school.guardians.push({ id: BOOK.school.guardians.length + 1, surname, others, relationship, phone, email: '', address: '' });
    Object.assign(s, { civilian: BOOK.school.guardians.length, oldParent: '' });
    who = `${surname} ${others} (civilian)`;
  } else if (linking.pick.startsWith('c:')) {
    Object.assign(s, { civilian: Number(linking.pick.slice(2)), oldParent: '' });
    who = `${civilianName(civilianById(BOOK, s.civilian))} (civilian)`;
  } else {
    const id = linking.pick === 'search' ? linking.member : Number(linking.pick.slice(2) || 0);
    if (!id) return matchDialog('Choose who the parent is.');
    const m = BOOK.member(id);
    const listed = m.children.find((c) => c.name.split(' ')[0] === s.first);
    Object.assign(s, { member: id, oldParent: '', name: listed ? listed.name : `${s.first} ${s.surname}`, source: listed ? 'payroll' : 'entered' });
    who = `${m.svc} ${memberFull(m)}`;
  }
  s.history.unshift({ on: TODAY, by: ME.username, what: `Parent linked to ${who}`, reason: old ? `The old record said “${old}”` : 'No parent was held' });
  linking = null;
  changed('Parent linked.');
  return undefined;
}

Object.assign(PART_ACT, {
  'sch-student-open': (el) => { state.ui.schOneTab = 'details'; location.hash = `#school/students/${el.dataset.id}`; },
  'sch-student-new': (el) => { startStudentForm(null, el.dataset.member ? { member: Number(el.dataset.member), child: el.dataset.child ? Number(el.dataset.child) : '' } : {}); if (el.dataset.child) pickChild(Number(el.dataset.child)); studentForm(); },
  'sch-student-edit': (el) => { startStudentForm(student_(el.dataset.id)); studentForm(); },
  'sch-form-kind': (el) => { readStudentForm(); sForm.kind = el.dataset.to; sForm.child = ''; sForm.born = sForm.id ? student_(sForm.id).born : ''; studentForm(); },
  'sch-form-class': () => {
    readStudentForm();
    if (sForm.v.school && sForm.v.cls && school_(sForm.v.school).type !== classById(BOOK, sForm.v.cls).type) sForm.v.school = '';
    studentForm();
  },
  'sch-form-member': (el) => {
    readStudentForm();
    sForm.member = Number(el.value.slice(2));
    sForm.child = '';
    sForm.born = '';
    sForm.v.surname = BOOK.member(sForm.member).surname;
    studentForm();
  },
  'sch-form-child': (el) => { readStudentForm(); pickChild(el.value === 'new' ? 'new' : Number(el.value)); studentForm(); },
  'sch-form-civilian': (el) => { readStudentForm(); if (!sForm.v.guardian && el.value !== 'new') sForm.v.guardian = el.value; studentForm(); },
  'sch-form-guardian': () => { readStudentForm(); studentForm(); },
  'sch-form-save': () => { saveStudent(); },
  'sch-status': (el) => statusForm(student_(el.dataset.id)),
  'sch-status-save': (el) => {
    const s = student_(el.dataset.id);
    const date = dmyToIso(dlgValue('st-date'));
    const reason = dlgValue('st-reason');
    if (!date || date > TODAY || date < s.enrolled || !reason) { statusForm(s, 'Give a date, not before enrolment or after today, and a reason.', { date: dlgValue('st-date'), reason }); return; }
    const was = STUDENT_STATUS[s.status][0];
    const claim = claimOfStudent(BOOK, s.id);
    if (s.status === 'inactive') Object.assign(s, { status: claim && claim.status === 'approved' && claimLeft(BOOK, claim) > 0n ? 'onclaim' : 'active', exit: '', exitReason: '' });
    else Object.assign(s, { status: 'inactive', exit: date, exitReason: reason });
    s.history.unshift({ on: date, by: ME.username, what: `Status changed from ${was} to ${STUDENT_STATUS[s.status][0]}`, reason });
    changed('Status changed and kept in the history.');
  },
  'sch-students-upload': () => studentUpload(),
  'sch-students-file': (el) => studentUpload(readStudentFile(el.dataset.file)),
  'sch-students-load': (el) => {
    const result = readStudentFile(el.dataset.file);
    if (result.bad.length) return;
    result.rows.forEach((r) => BOOK.school.students.push({
      id: BOOK.school.students.length + 1, reg: r.reg, surname: r.surname, first: r.first, other: r.other, gender: r.gender, born: '', age: r.age, email: r.email, phone: r.phone, school: r.school.id, cls: r.grade.id, category: r.category, boarding: 'Day',
      status: 'active', enrolled: r.date, exit: '', exitReason: '', member: 0, civilian: 0, oldParent: '', oldStatus: r.status, source: 'entered', name: `${r.first} ${r.surname}`, guardian: 0, history: [{ on: TODAY, by: ME.username, what: 'Enrolled', reason: `From ${result.name}` }],
    }));
    changed(`${countOf(result.rows.length, 'student')} saved. Link their parents under To Link.`);
  },
  'sch-students-print': () => printIt('Student List', studentListData(BOOK, Number(state.ui.schStSchool || 0))),
  'sch-record-print': (el) => printIt('Student Financial Record', studentRecordData(BOOK, el.dataset.id)),
  'sch-parent-open': (el) => {
    const id = Number(el.dataset.id.slice(1));
    if (el.dataset.id[0] === 'm') { state.ui.memberTab = 'school'; location.hash = `#members/${id}`; } else guardianForm(id);
  },
  'sch-guardian-edit': () => guardianForm(),
  'sch-guardian-save': (el) => {
    const id = Number(el.dataset.id || 0);
    const [surname, others, relationship, phone, email, address] = ['gd-surname', 'gd-others', 'gd-relationship', 'gd-phone', 'gd-email', 'gd-address'].map(dlgValue);
    if (!surname || !others || !relationship || !phone) { guardianForm(id, 'Give the surname, other names, relationship and phone.', { surname, others, relationship, phone, email, address }); return; }
    if (id) Object.assign(civilianById(BOOK, id), { surname, others, relationship, phone, email, address });
    else BOOK.school.guardians.push({ id: BOOK.school.guardians.length + 1, surname, others, relationship, phone, email, address });
    changed(id ? 'Changes saved.' : `${surname} ${others} saved.`);
  },
  'sch-match': (el) => { linking = { student: Number(el.dataset.id), pick: '', member: 0 }; matchDialog(); },
  'sch-match-pick': (el) => { linking.pick = el.value; matchDialog(); },
  'sch-match-member': (el) => { linking.member = Number(el.value.slice(2)); matchDialog(); },
  'sch-match-save': () => { saveMatch(); },
});

// a child picked from payroll gives the name, gender and date of birth
function pickChild(value) {
  sForm.child = value;
  const c = typeof value === 'number' ? BOOK.member(sForm.member).children[value] : null;
  if (c) { Object.assign(sForm.v, { first: c.name.split(' ')[0], gender: c.gender, surname: BOOK.member(sForm.member).surname }); sForm.born = c.born; } else { Object.assign(sForm.v, { first: '', gender: '' }); sForm.born = ''; }
}
