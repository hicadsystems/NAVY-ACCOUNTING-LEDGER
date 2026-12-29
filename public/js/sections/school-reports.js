/*
 * School Reports (#school/reports): the Nominal Roll and the School Summary, on the screen, on paper and in Excel. The
 * figures of insurance and claims join them once there are terms and claims.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { card } from '../ui/card.js';
import { pageHeader } from '../ui/page-header.js';
import { inPageTabs } from '../ui/tabs.js';
import { toolbar } from '../ui/toolbar.js';
import { listView } from '../ui/list-view.js';
import { encode, lineTable, mono } from './accounts-common.js';
import { excelButton, loadOptions, orNone, printButton, statusPill } from './school-common.js';

const TABS = [['roll', 'Nominal Roll'], ['summary', 'School Summary Reports']];
const STATUSES = [{ value: 'active', label: 'Active' }, { value: 'left', label: 'Former' }, { value: 'all', label: 'All' }];
const SORTS = [{ value: 'reg', label: 'Registration Number' }, { value: 'school', label: 'School' }, { value: 'class', label: 'Class' }, { value: 'age', label: 'Age' }];

export async function mountSchoolReports(outlet, { info, intent = null }) {
  let tab = intent && TABS.some(([k]) => k === intent.tab) ? intent.tab : 'roll';
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: tab, onChange: (key) => { tab = key; show(); } });
  const actions = h('div', { className: 'flex flex-wrap gap-2' });
  const body = h('div', { dataset: { reportTab: '' } });
  outlet.replaceChildren(pageHeader({ title: info.title, subtitle: 'On the screen, on paper and in Excel', actions: [actions] }), tabs.el, body);
  await show();

  async function show() {
    const box = h('div');
    body.replaceChildren(box);
    actions.replaceChildren();
    await (tab === 'roll' ? roll(box) : summary(box));
  }

  async function roll(box) {
    const options = await loadOptions();
    const tb = toolbar({
      search: { placeholder: 'Search name, number or parent', name: 'q' }, noun: ['student', 'students'], onChange: () => lv.reload({ resetPage: true }),
      filters: [
        { name: 'schoolId', label: 'School', options: options.schools.map((s) => ({ value: s.id, label: s.name })), placeholder: 'All Schools', width: 'w-52' }, { name: 'classId', label: 'Class', options: options.classes.map((c) => ({ value: c.id, label: c.name })), placeholder: 'All Classes', width: 'w-40' },
        { name: 'status', label: 'Status', options: STATUSES, placeholder: 'Current', width: 'w-36' }, { name: 'parentStatus', label: 'Parental Status', options: options.parentStatuses, placeholder: 'All Parents', width: 'w-40' },
        { name: 'sort', label: 'Sort By', options: SORTS, placeholder: 'Sort by Name', width: 'w-48' },
      ],
    });
    const lv = listView({
      columns: [
        { key: 'regNumber', label: 'Registration Number', render: (s) => mono(s.regNumber) }, { key: 'name', label: 'Full Name' }, { key: 'parentName', label: 'Parent Name', render: (s) => orNone(s.parentName || s.oldParentName) }, { key: 'genderLabel', label: 'Gender' }, { key: 'age', label: 'Age' },
        { key: 'school', label: 'School Name' }, { key: 'levelLabel', label: 'School Type' }, { key: 'class', label: 'Class' }, { key: 'parentStatusLabel', label: 'Parent Status', render: (s) => orNone(s.parentStatusLabel) }, { key: 'status', label: 'Status', render: statusPill },
      ],
      load: ({ page }) => api.get(`/api/school/reports/roll?${encode({ ...tb.values(), page })}`), onPick: can('school.students') ? (s) => navigate(`school/students/${s.id}`) : null,
      card: { avatar: (s) => s.name, title: (s) => s.name, subtitle: (s) => `${s.regNumber} · ${s.class} · ${s.school}`, aside: statusPill },
      empty: { icon: 'graduation-cap', title: 'No Students', text: 'Change the search or the filters.' }, onLoaded: ({ meta }) => tb.setCount(meta.total),
    });
    if (!box.isConnected) return;
    box.replaceChildren(tb.el, lv.el);
    const asked = (what) => () => `/api/school/reports/roll/${what}?${encode(tb.values())}`;
    actions.replaceChildren(printButton('Print', 'Nominal Roll', asked('print'), 'nominal-roll'), excelButton(asked('export'), 'nominal-roll'));
  }

  async function summary(box) {
    const { groups } = (await api.get('/api/school/reports/summary')).data;
    const n = (v) => (v === null ? 'N/A' : v.toLocaleString('en-NG'));
    const numbers = [['strength', 'Strength'], ['students', 'Students in the Scheme'], ['day', 'Day'], ['boarding', 'Boarding']];
    box.replaceChildren(h('div', { className: 'space-y-4' }, groups.map((g) => card({
      title: g.heading,
      body: lineTable({
        columns: [{ label: 'School', render: (s) => h('span', { className: 'font-medium', text: s.school }) }, ...numbers.map(([k, label]) => ({ label, num: true, render: (s) => n(s[k]) }))],
        rows: g.rows, none: 'No school yet.', foot: ['Total', ...numbers.map(([k]) => n(g.totals[k]))], phone: (s) => ({ title: s.school, amounts: numbers.map(([k, label]) => [label, n(s[k])]) }),
      }),
    }))));
    if (!box.isConnected) return;
    actions.replaceChildren(printButton('Print', 'School Summary', () => '/api/school/reports/summary/print', 'school-summary'), excelButton(() => '/api/school/reports/summary/export', 'school-summary'));
  }
}
