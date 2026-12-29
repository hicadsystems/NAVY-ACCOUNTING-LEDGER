/*
 * School Overview (#school): how many students there are, in which schools, at which level and with which parents, what
 * waits for a second person, and the parents still to link. What is charged, paid and claimed is not here yet.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { facts } from '../ui/facts.js';
import { pageHeader } from '../ui/page-header.js';
import { statTile } from '../ui/stat-tile.js';
import { lineTable, plural, signed, tileRow } from './accounts-common.js';
import { SCHEME } from './school-common.js';

const count = (n) => n.toLocaleString('en-NG');

export async function mountSchool(outlet) {
  const o = (await api.get('/api/school/overview')).data;
  const seesStudents = can('school.students');
  const open = (s) => (seesStudents
    ? h('button', { type: 'button', className: 'min-w-0 text-left font-medium text-secondary hover:underline', text: s.school, onClick: () => navigate('school/students', { schoolId: s.id }) })
    : h('span', { className: 'font-medium', text: s.school }));
  const total = (key) => count(o.schools.reduce((n, s) => n + s[key], 0));
  const level = (key) => o.levels.find((l) => l.level === key);
  outlet.replaceChildren(
    pageHeader({ title: 'School Overview', subtitle: SCHEME, actions: can('school.reports') ? [button({ label: 'School Summary Reports', icon: 'chart-column', href: '#school/reports', onClick: (e) => { e.preventDefault(); navigate('school/reports', { tab: 'summary' }); } })] : null }),
    tileRow([
      statTile({ label: 'Students', value: count(o.counts.current), icon: 'graduation-cap', tone: 'brand', sub: `${plural(o.counts.former, 'former student')}`, href: seesStudents ? '#school/students' : undefined }),
      ...['secondary', 'primary'].map((k) => statTile({ label: `${level(k).label} Schools`, value: count(level(k).students), icon: 'users', tone: k === 'primary' ? 'secondary' : 'primary', sub: `students in ${plural(level(k).schools, 'school')}` })),
      statTile({ label: 'Parents to Link', value: count(o.counts.link), icon: 'user-plus', tone: o.counts.link ? 'warning' : 'success', sub: o.counts.link ? 'Students with no parent linked' : 'Every parent is linked' }),
    ]),
    h('div', { className: 'grid grid-cols-3 items-start gap-4 phone:grid-cols-1' }, [
      h('div', { className: 'col-span-2 min-w-0 phone:col-span-1' }, card({
        title: 'Schools',
        body: lineTable({
          columns: [{ label: 'School', render: open }, { label: 'Level', render: (s) => s.levelLabel }, { label: 'Students', num: true, render: (s) => count(s.students) }, { label: 'Day', num: true, render: (s) => count(s.day) }, { label: 'Boarding', num: true, render: (s) => count(s.boarding) }],
          rows: o.schools, none: 'No school yet.', foot: ['Total', '', total('students'), total('day'), total('boarding')],
          phone: (s) => ({ title: open(s), subtitle: s.levelLabel, amounts: [['Students', count(s.students)], ['Day', count(s.day)], ['Boarding', count(s.boarding)]] }),
        }),
      })),
      h('div', { className: 'min-w-0 space-y-4' }, [
        card({
          title: 'Waiting for Approval',
          body: o.waiting.length
            ? o.waiting.map((w) => h('div', { className: 'border-b border-border py-2 text-sm last:border-b-0' }, [
              can('school.setup') ? h('button', { type: 'button', className: 'font-medium text-secondary hover:underline', text: `${w.kindLabel} from ${w.fromLabel}`, onClick: () => navigate('school/admin', { tab: 'amounts' }) }) : h('b', { className: 'font-medium', text: `${w.kindLabel} from ${w.fromLabel}` }),
              h('div', { className: 'mt-1 text-xs text-muted-foreground' }, signed(w.enteredBy, w.enteredAt)),
            ]))
            : h('p', { className: 'text-sm text-muted-foreground', text: 'Nothing waits.' }),
        }),
        card({ title: 'By Parental Status', body: facts(o.parents.map((p) => [p.label, count(p.students)])) }),
      ]),
    ])
  );
}
