/*
 * The form of a student, new or open: who the child is, who the parent is, and where the child learns. A member's child is
 * chosen from those payroll has, or entered when payroll does not have the child; what payroll says is not typed here. A
 * guardian is asked for only when no parent is recorded.
 *
 *   studentForm(options, { student, memberId })   resolves the student saved, or undefined
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatDisplayDate, parseDisplayDate, yearsBetween } from '../core/dates.js';
import { cx, h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { clearFieldErrors, field } from '../ui/field.js';
import { toast } from '../ui/toast.js';
import { note } from './accounts-common.js';
import { date, grid, parentSelect, personFields, personSelect, read, readDate, readPerson, select, send, text, usable } from './school-common.js';

const KINDS = [['member', 'A Member'], ['civilian', 'A Civilian'], ['none', 'Not Known']];
const section = (title, ...body) => h('fieldset', { className: 'space-y-3 rounded-card border border-border/70 p-4' }, [h('legend', { className: 'px-1 text-sm font-semibold', text: title }), ...body]);

export async function studentForm(options, { student = null, memberId = null } = {}) {
  const s = student || { parentStatus: '', boarding: 'day', enrolledOn: options.today };
  // what the old books left blank may stay so while another thing is changed; once it is given it is asked for like the rest
  const may = (label, blank) => (student && blank ? label : `${label} *`);
  const blankHint = (blank, hint = '') => (student && blank ? { hint: [hint, 'The old record does not say.'].filter(Boolean).join(' ') } : { hint });
  const mayAdd = can('school.parents', 'add');
  let kind = s.parent ? s.parent.kind : student ? 'none' : 'member';
  let member = s.parent && s.parent.kind === 'member' ? s.parent : null;
  let civilian = s.parent && s.parent.kind === 'civilian' ? s.parent : null;
  let { guardian = null } = s;
  let children = [];
  let childKey = s.childKey || '';

  // ---- the parent ----

  const status = h('span', { className: 'text-sm text-muted-foreground', role: 'status' });
  const kids = h('div', { className: 'space-y-2', dataset: { children: '' } });
  const memberBox = parentSelect({ value: member, onPick: (m) => pickMember(m) });
  const personBox = personSelect({ name: 'parentId', label: 'Civilian parent', value: civilian, onPick: (p) => { civilian = p; draw(); } });
  const guardianBox = personSelect({ name: 'guardianId', label: 'Guardian', value: guardian, onPick: (p) => { guardian = p; draw(); } });
  const newParent = h('div', {}, personFields(options, {}, 'parent.'));
  const newGuardian = h('div', {}, personFields(options, {}, 'guardian.'));
  const wantNew = (what, name) => h('label', { className: cx('flex items-center gap-2 text-sm', !mayAdd && 'hidden') }, [h('input', { type: 'checkbox', name, className: 'accent-primary', onChange: () => draw() }), what]);
  const parts = {
    member: h('div', { className: 'space-y-3' }, [field({ label: 'Parent Name *', control: memberBox.el, hint: 'The parent’s details come from payroll and cannot be changed here.' }), kids]),
    civilian: h('div', { className: 'space-y-3' }, [field({ label: 'Parent Name *', control: personBox.el }), wantNew('A new parent, not in the list', 'newParent'), newParent]),
    none: h('div', { className: 'space-y-3' }, [
      select(may('Parental Status', !s.parent && !s.parentStatus), 'givenStatus', options.parentStatuses, s.parent ? '' : s.parentStatus, blankHint(!s.parent && !s.parentStatus, 'It decides the school fee until the parent is linked.')),
      field({ label: 'Guardian Name', optional: true, hint: 'A guardian is recorded only while no parent is.', control: guardianBox.el }), wantNew('A new guardian, not in the list', 'newGuardian'), newGuardian,
    ]),
  };
  const segments = h('div', { className: 'flex flex-wrap gap-x-5 gap-y-2', role: 'radiogroup', 'aria-label': 'The parent is' }, KINDS.map(([value, label]) => h('label', { className: 'inline-flex items-center gap-2 text-sm font-medium phone:min-h-tap' }, [
    h('input', { type: 'radio', name: 'parentKind', value, checked: value === kind, className: 'accent-primary', onChange: () => { kind = value; draw(); } }), label,
  ])));

  // ---- the child and the school ----

  const born = date(`Date of Birth${student && !s.birthDate ? '' : ' *'}`, 'birthDate', s.birthDate, student && !s.birthDate ? { hint: s.age === null ? 'The old record does not say, and has no age.' : 'The old record holds an age only.' } : {});
  const age = h('p', { className: 'mt-1 text-xs text-muted-foreground', role: 'status' });
  born.appendChild(age);
  const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
    section('Parent', segments, parts.member, parts.civilian, parts.none, status),
    section('Student', grid(
      text('Registration Number *', 'regNumber', s.regNumber, { maxlength: 30, disabled: !!student, hint: student ? 'A registration number is never changed.' : '' }), text('Surname *', 'surname', s.surname, { maxlength: 100 }),
      text('First Name *', 'firstName', s.firstName, { maxlength: 100 }), text('Middle Name', 'middleName', s.middleName, { maxlength: 100, optional: true }),
      select(may('Sex', !s.gender), 'gender', options.genders, s.gender, blankHint(!s.gender)), born,
      text('Phone Number', 'phone', s.phone, { type: 'tel', maxlength: 30, optional: true }), text('Email', 'email', s.email, { type: 'email', maxlength: 150, optional: true }),
    )),
    section('School', grid(
      select('School *', 'schoolId', usable(options.schools, s.schoolId), s.schoolId), h('div', { dataset: { classes: '' } }),
      text('Class Category', 'classCategory', s.classCategory, { maxlength: 50, optional: true, hint: 'For example Science or Arts' }), select('Day or Boarding *', 'boarding', options.boarding, s.boarding),
      date(may('Enrolment Date', !s.enrolledOn), 'enrolledOn', s.enrolledOn, blankHint(!s.enrolledOn)),
    )),
  ]);
  const input = (name) => form.querySelector(`[name="${name}"]`);

  /** The classes of the school's level. */
  function drawClasses() {
    const school = options.schools.find((x) => String(x.id) === read(form, 'schoolId'));
    const now = read(form, 'classId') || String(s.classId || '');
    const rows = school ? usable(options.classes.filter((c) => c.level === school.level), s.classId) : [];
    form.querySelector('[data-classes]').replaceChildren(select('Class *', 'classId', rows, rows.some((r) => String(r.value) === now) ? now : '', { placeholder: school ? '-- Select --' : 'Choose the school first' }));
  }
  function drawAge() {
    const iso = parseDisplayDate(input('birthDate').value);
    age.textContent = iso ? `${yearsBetween(iso)} years old` : student && !s.birthDate && s.age !== null ? `${s.age} years old, from the old record` : '';
  }
  const chosenChild = () => (kind === 'member' ? children.find((c) => c.key === childKey) : null);
  function draw() {
    Object.entries(parts).forEach(([k, box]) => box.classList.toggle('hidden', k !== kind));
    const on = (name) => { const c = input(name); return !!(c && c.checked); };
    newParent.classList.toggle('hidden', !on('newParent'));
    personBox.input.disabled = on('newParent');
    newGuardian.classList.toggle('hidden', !on('newGuardian'));
    guardianBox.input.disabled = on('newGuardian');
    status.textContent = kind === 'member' && member && member.parentStatusLabel ? `Parental status: ${member.parentStatusLabel}, from the member’s class.` : kind === 'civilian' ? 'Parental status: Civilians.' : '';
    // payroll's date of birth is payroll's
    const child = chosenChild();
    const fixed = !!(child && child.birthDate);
    if (fixed) input('birthDate').value = formatDisplayDate(child.birthDate);
    input('birthDate').disabled = fixed;
    drawAge();
  }
  function drawChildren() {
    if (!member) { kids.replaceChildren(); return; }
    const other = (c) => c.studentId && !(student && c.studentId === student.id);
    const row = (value, title, sub, disabled = false) => h('label', { className: cx('flex items-start gap-3 rounded-card border border-border p-3', disabled ? 'opacity-60' : 'cursor-pointer hover:bg-subtle') }, [
      h('input', { type: 'radio', name: 'child', value, disabled, checked: value === childKey, className: 'mt-1 accent-primary', onChange: () => { childKey = value; fillNames(); draw(); } }),
      h('span', { className: 'min-w-0' }, [h('b', { className: 'block text-sm font-semibold', text: title }), h('span', { className: 'block text-xs text-muted-foreground', text: sub })]),
    ]);
    kids.replaceChildren(
      h('p', { className: 'text-sm font-medium', text: 'Which child?' }),
      ...children.map((c) => row(c.key, [c.lastName, c.firstName].filter(Boolean).join(' ') || `Child born ${formatDisplayDate(c.birthDate) || 'on a day payroll does not say'}`,
        other(c) ? `Already ${c.student}, ${c.regNumber}` : c.firstName ? `From payroll · born ${formatDisplayDate(c.birthDate) || 'N/A'}` : 'From payroll, which does not send the name: enter it below', other(c))),
      row('', 'A child payroll does not have', 'Enter the names and the date of birth below.')
    );
  }
  function fillNames() {
    const child = chosenChild();
    const set = (name, value) => { if (value && !input(name).value) input(name).value = value; };
    set('surname', (child && child.lastName) || (member && member.surname));
    if (child) set('firstName', child.firstName);
  }
  async function pickMember(m, first = false) {
    member = m;
    children = [];
    if (!first) childKey = '';
    drawChildren();
    draw();
    if (!m) return;
    const found = (await api.get(`/api/school/members/${m.id}/children`)).data;
    if (!member || member.id !== m.id) return;
    member = { ...found.member };
    children = found.children;
    drawChildren();
    if (!student) fillNames();
    if (!first) clearFieldErrors(form); // the boxes are filled now
    draw();
  }

  form.addEventListener('change', (e) => { if (e.target.getAttribute && e.target.getAttribute('name') === 'schoolId') drawClasses(); });
  input('birthDate').addEventListener('input', drawAge);
  input('birthDate').addEventListener('blur', drawAge);
  if (student && s.oldParentName && !s.parent) parts.none.prepend(note(`The old record holds the parent’s name only: ${s.oldParentName}.`));
  drawClasses();
  draw();

  const dlg = openDialog({ title: student ? `Edit ${s.name}` : 'New Student', size: '2xl', body: form, initialFocus: student ? undefined : memberId ? '[name="regNumber"]' : '[name="memberId"]' });
  if (memberId) { const found = (await api.get(`/api/school/members/${memberId}/children`)).data; memberBox.set({ id: found.member.id, title: `${found.member.serviceNumber} · ${found.member.name}` }); await pickMember(found.member); }
  else if (member) await pickMember(member, true);
  const save = button({ label: student ? 'Save Changes' : 'Save Student', icon: 'check', variant: 'primary', onClick: run });
  dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), save]);
  form.addEventListener('submit', (e) => { e.preventDefault(); run(); });

  function parentSent() {
    if (kind === 'member') return { kind, memberId: member && member.id, childKey: childKey || undefined };
    if (kind === 'civilian') return input('newParent').checked ? { kind, ...readPerson(form, 'parent.') } : { kind, id: (civilian && civilian.id) || -1 };
    return { kind: 'none', givenStatus: read(form, 'givenStatus'), guardian: input('newGuardian').checked ? readPerson(form, 'guardian.') : guardian ? { id: guardian.id } : null };
  }
  async function run() {
    const body = { version: s.version, parent: parentSent(), birthDate: readDate(form, 'birthDate'), enrolledOn: readDate(form, 'enrolledOn') };
    for (const k of ['regNumber', 'surname', 'firstName', 'middleName', 'gender', 'phone', 'email', 'schoolId', 'classId', 'classCategory', 'boarding']) body[k] = read(form, k);
    const done = await send(form, save, () => (student ? api.put(`/api/school/students/${student.id}`, body) : api.post('/api/school/students', body)));
    if (!done) return;
    toast(student ? 'Changes saved and kept in the history.' : `${done.name} saved.`);
    dlg.close(done);
  }
  return dlg.closed;
}
