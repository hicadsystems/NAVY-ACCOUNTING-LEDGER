/*
 * Student Records (#school/students): the students in the scheme, those who have left, those on claim, their parents and guardians, and the
 * students whose parent nobody has linked yet. 25 a page. A row opens the student (school-student.js).
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatDisplayDate } from '../core/dates.js';
import { formatMoney } from '../core/money.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { pageHeader } from '../ui/page-header.js';
import { inPageTabs } from '../ui/tabs.js';
import { pill } from '../ui/pill.js';
import { toolbar } from '../ui/toolbar.js';
import { listView } from '../ui/list-view.js';
import { NUM, encode, mono, note, plural } from './accounts-common.js';
import { clipped, loadOptions, muted, notGiven, orNone, printButton, statusPill, two } from './school-common.js';
import { some, tabAsked } from './school-money.js';
import { linkDialog, personForm } from './school-people.js';
import { studentForm } from './school-student-form.js';
import { uploadStudents } from './school-upload.js';

const TABS = [['current', 'Existing Students', 'school.students'], ['former', 'Former Students', 'school.students'], ['claim', 'Student on Claim', 'school.students'], ['parents', 'Parent', 'school.parents'], ['guardians', 'Guardian', 'school.parents'], ['link', 'To Link', 'school.students']];

/** What the old books left blank, for a school to fill in. */
const LACKS = [['any', 'Something Not Given'], ['gender', 'Sex Not Given'], ['age', 'Age Not Given'], ['enrolledOn', 'Enrolment Date Not Given'], ['parentStatus', 'Parental Status Not Given']].map(([value, label]) => ({ value, label }));

/** The parent of a student in a list: linked, an old name only, or nobody. */
const parentCell = (s) => (s.parentName ? s.parentName : h('span', { className: 'inline-flex flex-wrap items-center gap-1.5' }, [s.oldParentName || null, pill(s.oldParentName ? 'Name Only' : 'No Parent Linked', 'warning')]));

export async function mountStudents(outlet, { info, intent = null, query = {} }) {
  const options = await loadOptions();
  const seen = TABS.filter(([, , screen]) => can(screen));
  let tab = tabAsked(seen, intent, query, seen[0][0]);
  let schoolId = (intent && intent.schoolId) || '';
  let lacks = '';
  let status = '';
  let list = null;
  let bar = null;
  const leftOf = h('p', { className: 'mb-3 text-sm font-semibold tabular-nums', role: 'status' });

  const tabs = inPageTabs({ tabs: seen.map(([key, label]) => ({ key, label })), active: tab, onChange: (key) => { tab = key; draw(); } });
  const actions = h('div', { className: 'flex flex-wrap gap-2' });
  const body = h('div', { dataset: { studentsTab: '' } });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: 'Every child in the school scheme, those who have left, and their parents and guardians', actions: [actions] }), tabs.el, body);
  draw();
  if (can('school.students', 'add') && intent && intent.open === 'new') create();
  if (can('school.students', 'add') && intent && intent.open === 'upload') upload();
  if (can('school.parents', 'add') && intent && intent.open === 'person') person(tab === 'guardians' ? 'guardian' : 'parent');

  async function create() { const made = await studentForm(options); if (made) navigate(`school/students/${made.id}`); }
  async function upload() { if (await uploadStudents()) { tabs.setActive('link'); tab = 'link'; draw(); } }
  async function person(role, id = null) { if (await personForm(options, role, id)) list.reload(); }

  function drawActions() {
    const students = tab !== 'parents' && tab !== 'guardians';
    const role = tab === 'guardians' ? 'guardian' : 'parent';
    actions.replaceChildren(...[
      students && can('school.students', 'add') ? button({ label: 'New Student', icon: 'plus', variant: 'primary', onClick: create }) : null,
      students && can('school.students', 'add') ? button({ label: 'New Student Upload', icon: 'upload', onClick: upload }) : null,
      ['current', 'former', 'claim'].includes(tab) ? printButton('Print List', 'Students', () => `/api/school/students/print?${encode({ tab, q: bar.values().q, schoolId: bar.values().schoolId, lacks: bar.values().lacks, status: bar.values().status })}`, 'students') : null,
      !students && can('school.parents', 'add') ? button({ label: role === 'parent' ? 'Add New Parent' : 'Add New Guardian', icon: 'plus', variant: 'primary', onClick: () => person(role) }) : null,
    ].filter(Boolean));
  }

  function draw() {
    const students = ['current', 'former', 'claim', 'link'].includes(tab);
    bar = toolbar({
      search: { placeholder: students ? 'Student Number / Name' : 'Name', name: 'q' }, noun: { parents: ['parent', 'parents'], guardians: ['guardian', 'guardians'] }[tab] || ['student', 'students'],
      filters: students ? [{ name: 'schoolId', label: 'School', options: options.schools.map((s) => ({ value: s.id, label: s.name })), value: String(schoolId), placeholder: 'All Schools', width: 'w-60' },
        ...(tab === 'current' ? [{ name: 'status', label: 'Status', options: [{ value: 'active', label: 'Active' }, { value: 'on_claim', label: 'On Claim' }], value: status, placeholder: 'Active and On Claim', width: 'w-52' }] : []),
        { name: 'lacks', label: 'Not Given', options: LACKS, value: lacks, placeholder: 'All Details', width: 'w-60' }] : [],
      onChange: (v) => { if (students) ({ schoolId, lacks, status = '' } = v); list.reload({ resetPage: true }); },
    });
    list = { current: studentList, former: studentList, claim: claimList, link: linkList, parents: peopleList, guardians: peopleList }[tab]();
    leftOf.textContent = '';
    body.replaceChildren(...[tab === 'link' ? h('div', { className: 'mb-4' }, note('The old records hold a parent’s name only. A person chooses who it is; nothing is linked by itself.', 'info')) : null, bar.el, tab === 'claim' ? leftOf : null, list.el].filter(Boolean));
    drawActions();
  }
  /** Each list tells its own toolbar, so one left while it still loads tells nobody else. */
  function loaded(toolbarOf) {
    return ({ meta, error }) => {
      toolbarOf.setCount(meta.total);
      if (!error && meta.counts) ['current', 'former', 'claim', 'link'].forEach((k) => tabs.setCount(k, meta.counts[k]));
    };
  }
  function load(toolbarOf, url, more = {}) { return ({ page }) => api.get(`${url}?${encode({ ...more, ...toolbarOf.values(), page })}`); }

  function studentList() {
    const former = tab === 'former';
    return listView({
      columns: [
        { key: 'regNumber', label: 'Registration Number', render: (s) => mono(s.regNumber) }, { key: 'name', label: 'Full Name' }, { key: 'parent', label: 'Parent Name', render: parentCell }, { key: 'genderLabel', label: 'Gender' }, { key: 'age', label: 'Age', render: (s) => notGiven(s.age) },
        { key: 'class', label: 'Class' }, { key: 'school', label: 'School' },
        former ? { key: 'left', label: 'Left', render: (s) => two(s.leftReason, formatDisplayDate(s.leftOn)) } : { key: 'status', label: 'Status', render: statusPill },
      ],
      load: load(bar, '/api/school/students', { tab }), onPick: (s) => navigate(`school/students/${s.id}`),
      card: { avatar: (s) => s.name, title: (s) => s.name, subtitle: (s) => `${s.regNumber} · ${s.class} · ${s.school}`, aside: (s) => (former ? pill(s.leftReason, 'neutral') : s.parentName ? statusPill(s) : pill('Link Parent', 'warning')) },
      empty: { icon: 'graduation-cap', title: 'No Students', text: former ? 'Nobody has left yet.' : 'Change the search or the school, or add a student.' }, onLoaded: loaded(bar),
    });
  }

  /** Those on claim, with the claim and what is left of it. */
  function claimList() {
    const mine = bar;
    const told = loaded(mine);
    return listView({
      columns: [
        { key: 'regNumber', label: 'Registration Number', render: (s) => mono(s.regNumber) }, { key: 'name', label: 'Full Name' }, { key: 'parent', label: 'Parent Name', render: parentCell }, { key: 'class', label: 'Class' }, { key: 'school', label: 'School' },
        { key: 'claim', label: 'Claim (₦)', render: (s) => some(s.claim), ...NUM }, { key: 'claimLeft', label: 'Left (₦)', render: (s) => some(s.claimLeft), ...NUM },
      ],
      load: load(mine, '/api/school/students', { tab }), onPick: (s) => navigate(`school/students/${s.id}`),
      card: { avatar: (s) => s.name, title: (s) => s.name, subtitle: (s) => `${s.regNumber} · ${s.class} · ${s.school}`, aside: (s) => h('span', { className: 'text-sm font-medium tabular-nums', text: some(s.claimLeft) }) },
      empty: { icon: 'graduation-cap', title: 'No Student on Claim', text: 'A student is put on claim by an approved claim, under Student Claims.' },
      onLoaded: (r) => { told(r); if (mine === bar) leftOf.textContent = r.meta.claimLeft ? `Left of claims ${formatMoney(r.meta.claimLeft)}` : ''; },
    });
  }

  function linkList() {
    const mine = bar;
    const might = (s) => {
      const { first, count } = s.might;
      if (!first) return muted(s.oldParentName ? 'No one by that name' : 'No name held');
      return two(first.name, `${first.both ? 'Surname and another name' : 'Surname only'}${count > 1 ? ` · ${count - 1} more` : ''}`);
    };
    const may = can('school.students', 'edit');
    return listView({
      columns: [
        { key: 'oldParentName', label: 'Parent Name', render: (s) => orNone(s.oldParentName) }, { key: 'name', label: 'Student', render: (s) => two(s.name, s.regNumber) }, { key: 'school', label: 'School' }, { key: 'parentStatusLabel', label: 'Parent Status' }, { key: 'might', label: 'Might Be', render: might },
      ],
      load: load(mine, '/api/school/students', { tab: 'link' }),
      onPick: async (s) => { if (!may) navigate(`school/students/${s.id}`); else if (await linkDialog(options, s)) list.reload(); },
      card: { title: (s) => s.oldParentName || 'No name held', subtitle: (s) => `${s.name} · ${s.school}`, aside: (s) => (s.might.count ? pill(plural(s.might.count, 'proposal'), 'info') : pill('No Match', 'neutral')) },
      empty: { icon: 'circle-check', title: 'Every Parent Is Linked', text: 'A student with no parent linked is listed here.' }, onLoaded: loaded(mine),
    });
  }

  function peopleList() {
    const guardians = tab === 'guardians';
    const work = (p) => (p.kind === 'member' ? 'Military' : 'Civilian');
    return listView({
      columns: [
        { key: 'name', label: 'Full Name', render: (p) => h('span', { className: 'font-medium text-foreground' }, two(p.name, p.kind === 'member' ? [p.serviceNumber, p.rank].filter(Boolean).join(' · ') : guardians ? '' : p.relationship)) },
        { key: 'address', label: 'Address', render: (p) => clipped(p.address) }, { key: 'phone', label: 'Phone Number', render: (p) => orNone(p.phone) }, { key: 'email', label: 'Email', render: (p) => clipped(p.email) }, { key: 'kind', label: 'Work Class', render: work },
        ...(guardians ? [{ key: 'relationship', label: 'Relationship' }] : []), { key: 'children', label: guardians ? 'Students' : 'Children', render: (p) => p.children || 'None' },
      ],
      load: load(bar, `/api/school/${tab}`), rowKey: (p) => p.key,
      onPick: (p) => { if (p.kind === 'civilian') person(guardians ? 'guardian' : 'parent', p.id); else if (can('members.register')) navigate(`members/${p.id}`, { tab: 'school' }); },
      card: { title: (p) => p.name, subtitle: (p) => `${p.kind === 'member' ? p.serviceNumber : p.relationship} · ${p.children || 'no student'}`, aside: (p) => pill(work(p), p.kind === 'member' ? 'info' : 'neutral') },
      empty: { icon: 'users', title: 'Nobody Found', text: guardians ? 'A guardian is recorded while a student has no parent.' : 'Parents come from the students they are linked to.' }, onLoaded: loaded(bar),
    });
  }
}
