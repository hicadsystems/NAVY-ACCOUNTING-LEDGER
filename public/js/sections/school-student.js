/*
 * One student (#school/students/<id>): the details, the parent or guardian, every charge with what was paid of it, the
 * claim with what was paid from it, and the history of every change.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatDisplayDate } from '../core/dates.js';
import { formatMoney } from '../core/money.js';
import { icon } from '../core/icons.js';
import { fill, h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { byline } from '../ui/byline.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { pill } from '../ui/pill.js';
import { openDialog } from '../ui/dialog.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { lineTable, note } from './accounts-common.js';
import { date, loadOptions, notGiven, read, readDate, select, send, statusPill, text } from './school-common.js';
import { face, memberLink } from './members-common.js';
import { claimTiles, paidTable } from './school-claims.js';
import { naira, some, tabAsked } from './school-money.js';
import { linkDialog } from './school-people.js';
import { studentForm } from './school-student-form.js';

const TABS = [['details', 'Details'], ['payments', 'Payments'], ['claim', 'Claim'], ['history', 'History']];
/** Each term charged to a student, on the student's page and in Students Fin Record. */
export const chargesTable = (m) => lineTable({
  columns: [{ label: 'Term', render: (c) => c.termLabel }, { label: 'School', className: 'break-words', render: (c) => c.school }, { label: 'Charged (₦)', num: true, render: (c) => naira(c.amount) }, { label: 'From Money Held (₦)', num: true, render: (c) => some(c.fromHeld) }, { label: 'Paid in All (₦)', num: true, render: (c) => some(c.paid) }, { label: 'Owed (₦)', num: true, render: (c) => some(c.owed) }, { label: 'Status', render: chargePill }],
  rows: m.charges, none: 'No term has been charged to this student.', foot: m.charges.length ? ['Total', '', naira(m.totals.charged), some(m.totals.fromHeld), naira(m.totals.paid), naira(m.totals.owed), ''] : null,
  phone: (c) => ({ title: c.termLabel, subtitle: h('span', { className: 'inline-flex flex-wrap items-center gap-2' }, [c.school, chargePill(c)]), amounts: [['Charged', naira(c.amount)], ['From Money Held', some(c.fromHeld)], ['Paid in All', some(c.paid)], ['Owed', some(c.owed)]] }),
});
/** Money held of a student, with what each paid of a later charge; in the same two places. */
export const heldTable = (m) => lineTable({
  columns: [{ label: 'From', render: source }, { label: 'Why', className: 'break-words', render: (k) => k.why }, { label: 'Paid', className: 'break-words', render: paidBy }, { label: 'Held (₦)', num: true, render: (k) => naira(k.amount) }, { label: 'Used (₦)', num: true, render: (k) => some(k.used) }, { label: 'Left (₦)', num: true, render: (k) => some(k.left) }],
  rows: m.held, none: 'No money is held for this student.', foot: m.held.length ? ['Total', '', '', naira(m.totals.held), some(m.totals.heldUsed), some(m.totals.heldLeft)] : null,
  phone: (k) => ({ title: source(k), subtitle: [h('span', { className: 'block', text: k.why }), ...k.uses.map(useLine)], amounts: [['Held', naira(k.amount)], ['Used', some(k.used)], ['Left', some(k.left)]] }),
});
const source = (k) => (k.uploadId ? h('span', {}, [can('school.payments') ? h('a', { href: `#school/payments/${k.uploadId}`, className: 'whitespace-nowrap font-mono text-xs font-medium text-secondary hover:underline', text: k.from }) : h('span', { className: 'whitespace-nowrap font-mono text-xs', text: k.from }), h('span', { className: 'block text-xs text-muted-foreground', text: k.termLabel })]) : k.from);
const useLine = (x) => h('span', { className: 'block', text: `${x.termLabel}: ${naira(x.amount)}` });
const paidBy = (k) => (k.uses.length ? h('span', {}, k.uses.map(useLine)) : 'Nothing yet');
const chargePill = (c) => pill(c.statusLabel, { paid: 'success', defaulter: 'error', due: 'warning' }[c.status] || 'neutral');

export async function mountStudent(outlet, { params, query = {} }) {
  const options = await loadOptions();
  let tab = tabAsked(TABS, null, query, 'details');
  let s;
  let money;
  await load();

  async function load() {
    const id = encodeURIComponent(params.id);
    [s, money] = (await Promise.all([api.get(`/api/school/students/${id}`), api.get(`/api/school/reports/students/${id}`)])).map((r) => r.data);
    const may = can('school.students', 'edit');
    const body = h('div', { dataset: { studentTab: '' } });
    const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: tab, onChange: (key) => { tab = key; show(); } });
    const show = () => body.replaceChildren({ history, payments, claim, details: () => details(may) }[tab]());
    fill(outlet, [
      h('a', { href: '#school/students', className: 'mb-2 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline phone:hidden' }, [icon('arrow-left'), 'Student Records']),
      h('div', { className: 'mb-4 flex flex-wrap items-center gap-4 phone:gap-3' }, [
        face(s.name, 'xl'),
        h('div', { className: 'min-w-0 flex-1' }, [h('h1', { className: 'break-words text-2xl font-semibold tracking-tight phone:text-xl', text: s.name }), h('p', { className: 'text-sm text-muted-foreground', text: `${s.regNumber} · ${s.class} · ${s.school}` }), h('div', { className: 'mt-1' }, statusPill(s))]),
        may ? h('div', { className: 'flex flex-wrap gap-2 phone:w-full' }, [
          s.status === 'left' ? null : button({ label: 'Edit', icon: 'pencil', variant: 'primary', onClick: async () => { if (await studentForm(options, { student: s })) load(); } }),
          button({ label: 'Change Status', icon: 'refresh-cw', onClick: changeStatus }),
        ]) : null,
      ]),
      tabs.el, body,
    ]);
    show();
  }

  function payments() {
    return h('div', { className: 'space-y-4' }, [
      card({ title: 'Termly Charges', padded: false, body: chargesTable(money) }),
      card({ title: 'Money Held', padded: false, body: h('div', {}, [h('p', { className: 'px-4 pt-3 text-sm text-muted-foreground', text: 'What came above or below a charge. It pays the student’s next charge, and what is above that charge stays held.' }), h('div', { className: 'pt-3' }, heldTable(money))]) }),
    ]);
  }

  function details(may) {
    const p = s.parent;
    const g = s.guardian;
    const link = async () => { if (await linkDialog(options, s)) load(); };
    return h('div', { className: 'space-y-4' }, [
      !p && s.status !== 'left' ? h('div', { className: 'flex flex-wrap items-center gap-3' }, [
        h('div', { className: 'min-w-0 flex-1' }, note(s.oldParentName ? `The old record holds the parent’s name only: ${s.oldParentName}.` : 'No parent is linked to this student.')),
        may ? button({ label: 'Link the Parent', icon: 'users', variant: 'primary', onClick: link }) : null,
      ]) : null,
      h('div', { className: 'grid grid-cols-2 items-start gap-4 phone:grid-cols-1' }, [
        card({ title: 'Student', body: facts([
          ['Registration Number', s.regNumber], ['Surname', s.surname], ['First Name', s.firstName], ['Middle Name', s.middleName], ['Parental Status', s.parentStatusLabel], ['Date of Birth', formatDisplayDate(s.birthDate) || (s.age === null ? notGiven(null) : '')], ['Age', String(notGiven(s.age))], ['Sex', s.genderLabel],
          ['Email', s.email], ['Phone Number', s.phone], ['Class', s.class], ['School', s.school], ['Class Category', s.classCategory], ['Day or Boarding', s.boardingLabel], ['Status', s.statusLabel], ['Enrolment Date', notGiven(formatDisplayDate(s.enrolledOn))],
          ...(s.status === 'left' ? [['Exit Date', formatDisplayDate(s.leftOn)], ['Exit Reason', s.leftReason]] : []),
        ]) }),
        h('div', { className: 'min-w-0 space-y-4' }, [
          card({ title: 'Parent', body: p ? h('div', { className: 'space-y-3' }, [
            facts(p.kind === 'member'
              ? [['Name', memberLink(p.id, p.name)], ['Is', 'A member'], ['Parent Status', s.parentStatusLabel], ['Service No', p.serviceNumber], ['Rank', p.rank], ['Phone', p.phone], ['Email', p.email]]
              : [['Name', p.name], ['Is', 'A civilian'], ['Relationship', p.relationship], ['Parent Status', s.parentStatusLabel], ['Phone', p.phone], ['Email', p.email], ['Address', p.address]]),
            p.kind === 'member' ? note('The parent’s details come from payroll and cannot be changed here.', 'quiet') : null,
          ]) : h('p', { className: 'text-sm text-muted-foreground', text: 'No parent is linked.' }) }),
          p ? null : card({ title: 'Guardian', body: g ? facts([['Name', g.name], ['Relationship', g.relationship], ['Phone', g.phone], ['Email', g.email], ['Address', g.address]]) : h('p', { className: 'text-sm text-muted-foreground', text: 'No guardian is recorded.' }) }),
        ]),
      ]),
    ]);
  }

  function claim() {
    const c = money.claim;
    const link = c ? h('a', { href: `#school/claims/${c.id}`, className: 'font-semibold underline underline-offset-2', text: c.number }) : null;
    if (!c) return card({ body: emptyState({ icon: 'graduation-cap', title: 'No Claim', text: 'A claim is entered under Student Claims, Initiate Claim.' }) });
    if (c.status !== 'granted') return note(['The claim ', can('school.claims') ? link : c.number, ` for ${formatMoney(c.amount)} waits for approval.`]);
    return h('div', { className: 'space-y-4' }, [
      s.status === 'left' ? note('The student has left. What is left of the claim stays until a person decides about it.', 'info') : null, s.status === 'active' && c.usedUp ? note('The claim is used up, so the student is Active and is charged from the next term that starts. A student has one claim, ever.', 'info') : null, claimTiles(c), paidTable(money.paid, c.paidOut), can('school.claims') ? h('p', { className: 'text-sm' }, ['Claim ', h('span', { className: 'text-secondary' }, link), ` was granted for ${c.basis.toLowerCase()}.`]) : null,
    ]);
  }

  function history() {
    return lineTable({
      columns: [{ label: 'Date', render: (e) => formatDisplayDate(e.on) }, { label: 'What', render: (e) => h('span', { className: 'whitespace-pre-line', text: e.what.split('; ').join('\n') }) }, { label: 'Reason', render: (e) => e.reason || 'N/A' }, { label: 'By', render: (e) => (e.by ? byline(e.by) : 'N/A') }],
      rows: s.history, phone: (e) => ({ title: e.what, subtitle: [formatDisplayDate(e.on), e.reason, e.by && e.by.name].filter(Boolean).join(' · ') }),
    });
  }

  function changeStatus() {
    const leaving = s.status !== 'left';
    const form = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      h('p', { className: 'text-sm' }, [`${s.name} is `, h('b', { text: s.statusLabel }), ' and becomes ', h('b', { text: leaving ? 'Inactive' : 'Active' }), '.']),
      date(leaving ? 'Exit Date *' : 'Date Taken Back *', 'on', options.today),
      leaving ? select('Exit Reason *', 'reason', options.exitReasons, '') : text('Reason *', 'reason', '', { maxlength: 255 }),
      h('p', { className: 'text-xs text-muted-foreground', text: 'A student is put on claim only by an approved claim, never here.' }),
    ]);
    const dlg = openDialog({ title: leaving ? 'Student Has Left' : 'Take the Student Back', body: form });
    const go = button({ label: 'Change Status', icon: 'check', variant: 'primary', onClick: run });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
    async function run() {
      const done = await send(form, go, () => api.post(`/api/school/students/${s.id}/status`, { version: s.version, to: leaving ? 'left' : 'back', on: readDate(form, 'on'), reason: read(form, 'reason') }));
      if (!done) return;
      dlg.close();
      toast('Status changed and kept in the history.');
      await load();
    }
  }
}

/** The member's own page, Children in School: the students who are the member's children, and payroll's who are not here. */
export async function drawMemberSchool(box, m) {
  const f = (await api.get(`/api/school/members/${m.id}/children`)).data;
  const mayAdd = can('school.students', 'add');
  const add = async () => { if (await studentForm(await loadOptions(), { memberId: m.id })) await drawMemberSchool(box, m); };
  const open = (s) => h('a', { href: `#school/students/${s.id}`, className: 'font-medium text-secondary hover:underline', text: s.name });
  const left = f.children.filter((c) => !c.studentId);
  box.replaceChildren(h('div', { className: 'space-y-4' }, [
    mayAdd ? h('div', { className: 'flex justify-end' }, button({ label: 'New Student', icon: 'plus', variant: 'primary', onClick: add })) : null,
    card({ title: 'Children in the School', body: lineTable({
      columns: [{ label: 'Child', render: open }, { label: 'Registration Number', render: (s) => s.regNumber }, { label: 'Class', render: (s) => s.class }, { label: 'School', render: (s) => s.school }, { label: 'Status', render: statusPill }],
      rows: f.students, none: 'No child of this member is in the school.', phone: (s) => ({ title: open(s), subtitle: `${s.regNumber} · ${s.class} · ${s.school}`, action: statusPill(s) }),
    }) }),
    card({ title: 'Payroll’s Children Not in School', body: lineTable({
      columns: [{ label: 'Child', render: (c) => [c.lastName, c.firstName].filter(Boolean).join(' ') || 'Name not sent by payroll' }, { label: 'Date of Birth', render: (c) => formatDisplayDate(c.birthDate) || 'N/A' }],
      rows: left, none: 'Payroll has no other child of this member.', phone: (c) => ({ title: [c.lastName, c.firstName].filter(Boolean).join(' ') || 'Name not sent by payroll', subtitle: `Born ${formatDisplayDate(c.birthDate) || 'N/A'}` }),
    }) }),
  ]));
}
