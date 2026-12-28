/*
 * The member's side of the School: who a student's parent is. A parent is a member, or a parent or guardian
 * record for a civilian. A member's child is picked from payroll's children, or entered when payroll does not
 * have them. Schools, fees and claims come with the School module.
 */
let picking = null; // { kind: 'member' | 'civilian', member: id, child: index | 'new' | '' }

const notInSchool = (m) => m.children.map((c, i) => ({ c, i })).filter(({ c }) => !BOOK.students.some((x) => x.member === m.id && x.name === c.name));
const childFields = () => `<div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${field('Child’s Name *', input('child-name', ''), { cls: 'col-span-2 phone:col-span-1' })}${field('Gender *', optionsSelect('child-gender', [['Female', 'Female'], ['Male', 'Male']], ''))}${field('Date of Birth *', input('child-born', '', 'placeholder="dd/mm/yyyy" inputmode="numeric"'))}</div>`;

function parentPicker(error = '') {
  const { kind } = picking;
  const m = picking.member ? BOOK.member(picking.member) : null;
  const seg = (k, t) => `<button type="button" data-act="parent-kind" data-to="${k}" aria-pressed="${kind === k}" class="flex-1 rounded-md px-3 py-1.5 text-sm font-medium phone:h-tap ${kind === k ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}">${t}</button>`;
  const choice = (value, title, sub) => `<label class="flex cursor-pointer items-start gap-3 rounded-card border border-border p-3 hover:bg-subtle"><input type="radio" name="child" value="${value}" data-then="parent-child" class="mt-1 accent-primary"${String(picking.child) === String(value) ? ' checked' : ''} /><span class="min-w-0"><b class="block text-sm font-semibold">${esc(title)}</b><span class="block text-xs text-muted-foreground">${esc(sub)}</span></span></label>`;
  const childChoice = !m ? '' : `<fieldset class="space-y-2"><legend class="${LABEL}">Child *</legend>
      ${notInSchool(m).map(({ c, i }) => choice(i, c.name, `From payroll · born ${dmy(c.born) || 'N/A'}`)).join('') || '<p class="text-xs text-muted-foreground">Payroll has no other child of this member.</p>'}
      ${choice('new', 'A child payroll does not have', 'Enter the child here.')}</fieldset>${picking.child === 'new' ? childFields() : ''}`;
  const body = kind === 'member'
    ? `${field('Member *', searchSelect('parent-member', 'member', m ? `m:${m.id}` : '', { then: 'parent-member' }))}${childChoice}`
    : `<div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${field('Surname *', input('surname', ''))}${field('Other Names *', input('others', ''))}${field('Relationship to the Child *', optionsSelect('relationship', TABLES.relationship.rows.map((r) => [r[0], r[0]]), ''))}${field('Phone *', input('phone', '', 'type="tel"'))}${field('Address', input('address', ''), { optional: true, cls: 'col-span-2 phone:col-span-1' })}</div>${childFields()}`;
  openDialog({
    title: 'Student’s Parent', size: 'lg',
    body: `<form class="space-y-4" novalidate>${error ? warnLine(error, 'error') : ''}<div class="flex gap-1 rounded-ctl bg-muted p-1">${seg('member', 'A Member')}${seg('civilian', 'Parent or Guardian (Civilian)')}</div>${body}</form>`,
    foot: cancel() + b(kind === 'member' ? 'Add Child to School' : 'Continue', 'primary', 'data-act="parent-save"', 'check'),
  });
}

Object.assign(PART_ACT, {
  'parent-picker': (el) => { picking = { kind: 'member', member: el.dataset.id ? Number(el.dataset.id) : 0, child: '' }; parentPicker(); },
  'parent-kind': (el) => { picking.kind = el.dataset.to; picking.child = ''; parentPicker(); },
  'parent-member': (el) => { picking.member = Number(el.value.slice(2)); picking.child = ''; parentPicker(); },
  'parent-child': (el) => { picking.child = el.value === 'new' ? 'new' : Number(el.value); parentPicker(); },
  'parent-save': () => {
    const child = { name: dlgValue('child-name'), gender: dlgValue('child-gender'), born: dmyToIso(dlgValue('child-born')) };
    const full = child.name && child.gender && child.born;
    if (picking.kind === 'civilian') {
      if (!dlgValue('surname') || !dlgValue('others') || !dlgValue('relationship') || !dlgValue('phone') || !full) { parentPicker('Fill in every field marked *, with the date as dd/mm/yyyy.'); return; }
      closeDialog();
      toast('Demo only: the rest of the student’s record comes with the School module.', 'info');
      return;
    }
    const m = picking.member ? BOOK.member(picking.member) : null;
    if (!m || picking.child === '') { parentPicker('Choose the member and the child.'); return; }
    if (picking.child === 'new' && !full) { parentPicker('Give the child’s name, gender and date of birth as dd/mm/yyyy.'); return; }
    const from = picking.child === 'new' ? { ...child, source: 'entered' } : { ...m.children[picking.child], source: 'payroll' };
    BOOK.students.push({ id: BOOK.students.length + 1, member: m.id, name: from.name, gender: from.gender, born: from.born, source: from.source });
    changed(`${from.name} added to the school scheme.`);
  },
});
