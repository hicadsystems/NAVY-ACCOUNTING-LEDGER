/*
 * Parents and guardians: the form of a civilian, and "Who Is the Parent?", where a person links a student whose old record
 * holds a parent's name only. A member is never entered here: a military parent is chosen from the register.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { facts } from '../ui/facts.js';
import { openDialog } from '../ui/dialog.js';
import { field } from '../ui/field.js';
import { pill } from '../ui/pill.js';
import { toast } from '../ui/toast.js';
import { note } from './accounts-common.js';
import { grid, parentSelect, personFields, personSelect, readPerson, send, text } from './school-common.js';

/** A new civilian parent or guardian, or one that is open. Resolves true when something was saved. */
export async function personForm(options, role, id = null) {
  const p = id ? (await api.get(`/api/school/people/${id}`)).data : null;
  const may = can('school.parents', p ? 'edit' : 'add');
  const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
    personFields(options, p || {}),
    grid(text('Type of Account', 'type', 'Civilian', { disabled: true, hint: 'A military parent is chosen from the member register, on the student’s form.' })),
    p ? h('p', { className: 'text-sm text-muted-foreground' }, ['Students: ', ...(p.students.length ? p.students.flatMap((s, i) => [i ? ', ' : '', h('a', { href: `#school/students/${s.id}`, className: 'font-medium text-secondary hover:underline', text: s.name })]) : ['None'])]) : null,
  ]);
  if (!may) form.querySelectorAll('input, select').forEach((c) => { c.disabled = true; });
  const dlg = openDialog({ title: p ? p.name : role === 'parent' ? 'Add New Parent' : 'Add New Guardian', size: 'lg', body: form, initialFocus: may ? '[name="surname"]' : undefined });
  const save = button({ label: p ? 'Save Changes' : 'Save', icon: 'check', variant: 'primary', onClick: run });
  dlg.setFooter([button({ label: may ? 'Cancel' : 'Close', onClick: () => dlg.close() }), may ? save : null].filter(Boolean));
  form.addEventListener('submit', (e) => { e.preventDefault(); if (may) run(); });
  async function run() {
    const body = readPerson(form);
    const done = await send(form, save, () => (p ? api.put(`/api/school/people/${p.id}`, { ...body, version: p.version }) : api.post('/api/school/people', { ...body, role })));
    if (!done) return;
    toast(`${done.name} saved.`);
    dlg.close(true);
  }
  return dlg.closed;
}

/** To Link: the likely ones proposed, another member, or a civilian. Resolves true when the parent was linked. */
export async function linkDialog(options, student) {
  const { rows, total } = (await api.get(`/api/school/students/${student.id}/proposals`)).data;
  const mayAdd = can('school.parents', 'add');
  let member = null;
  let person = null;
  const memberBox = parentSelect({ onPick: (m) => { member = m; } });
  const personBox = personSelect({ name: 'parentId', label: 'Civilian parent', onPick: (x) => { person = x; } });
  const more = {
    member: h('div', { className: 'hidden pl-7' }, field({ label: 'Member *', control: memberBox.el })),
    person: h('div', { className: 'hidden pl-7' }, field({ label: 'Civilian Parent *', control: personBox.el })),
    new: h('div', { className: 'hidden pl-7' }, personFields(options, {}, 'parent.')),
  };
  const choice = (value, title, sub, tag = null) => h('label', { className: 'flex cursor-pointer items-start gap-3 rounded-card border border-border p-3 hover:bg-subtle' }, [
    h('input', { type: 'radio', name: 'link', value, className: 'mt-1 accent-primary' }), h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block break-words text-sm font-semibold', text: title }), h('span', { className: 'block text-xs text-muted-foreground', text: sub })]), tag,
  ]);
  const form = h('form', { className: 'space-y-3', novalidate: true, autocomplete: 'off' }, [
    facts([['Old Record Says', student.oldParentName || 'No name held'], ['Student', `${student.name}, ${student.regNumber}`], ['School', student.school]]),
    ...rows.map((p) => choice(`${p.kind}-${p.id}`, p.name, `${p.kind === 'member' ? 'Member' : 'Civilian'} · ${p.detail}`, pill(p.both ? 'Surname and Another Name' : 'Surname Only', p.both ? 'success' : 'neutral'))),
    total > rows.length ? h('p', { className: 'text-xs text-muted-foreground', text: `${total - rows.length} more have the surname only. Find them under Another Member.` }) : null,
    !rows.length ? note(student.oldParentName ? 'No member and no civilian parent has that name.' : 'The old record holds no name.', 'quiet') : null,
    choice('member', 'Another Member', 'Find the parent in the member register'), more.member,
    choice('person', 'A Civilian in the List', 'A parent or guardian entered already'), more.person,
    mayAdd ? choice('new', 'A Civilian Not in the List', 'Enter the parent now') : null, mayAdd ? more.new : null,
    student.guardian ? note(`${student.guardian.name} is recorded as the guardian. Once a parent is linked no guardian is kept on the student; the history shows who it was.`, 'info') : null,
  ]);
  form.addEventListener('change', (e) => { if (e.target.name === 'link') Object.entries(more).forEach(([k, box]) => box.classList.toggle('hidden', k !== e.target.value)); });
  const dlg = openDialog({ title: 'Who Is the Parent?', size: 'lg', body: form });
  const go = button({ label: 'Link Parent', icon: 'check', variant: 'primary', onClick: run });
  dlg.setFooter([button({ label: 'Leave for Later', onClick: () => dlg.close() }), go]);
  form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
  async function run() {
    const picked = form.querySelector('[name="link"]:checked');
    if (!picked) { toast('Choose who the parent is.', 'info'); return; }
    const [kind, id] = picked.value.split('-');
    const parent = id ? (kind === 'member' ? { kind, memberId: id } : { kind, id })
      : kind === 'member' ? { kind, memberId: member && member.id } : kind === 'person' ? { kind: 'civilian', id: person && person.id } : { kind: 'civilian', ...readPerson(form, 'parent.') };
    if (kind === 'person' && !parent.id) { toast('Choose the person from the list.', 'info'); return; }
    if (await send(form, go, () => api.post(`/api/school/students/${student.id}/parent`, { version: student.version, parent }))) { toast('Parent linked.'); dlg.close(true); }
  }
  return dlg.closed;
}
