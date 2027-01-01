/*
 * School Overview (#school): how many students there are and in which schools, what the present term charged and what came
 * in, who owes, what is left of the claims, everything of the school that waits for a second person, and whether the school's
 * records agree with the ledger.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { icon } from '../core/icons.js';
import { formatMoney } from '../core/money.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { facts } from '../ui/facts.js';
import { pageHeader } from '../ui/page-header.js';
import { statTile } from '../ui/stat-tile.js';
import { lineTable, note, plural, signed, tileRow } from './accounts-common.js';
import { SCHEME } from './school-common.js';
import { naira } from './school-money.js';

const count = (n) => n.toLocaleString('en-NG');

export async function mountSchool(outlet) {
  const [o, books] = (await Promise.all([api.get('/api/school/overview'), api.get('/api/school/check')])).map((r) => r.data);
  const m = o.money;
  const seesStudents = can('school.students');
  const go = (screen, href) => (can(screen) ? `#${href}` : undefined);
  const open = (s) => (seesStudents
    ? h('button', { type: 'button', className: 'min-w-0 text-left font-medium text-secondary hover:underline', text: s.school, onClick: () => navigate('school/students', { schoolId: s.id }) })
    : h('span', { className: 'font-medium', text: s.school }));
  const total = (key) => count(o.schools.reduce((n, s) => n + s[key], 0));
  const term = m.term ? m.term.label : 'No term yet';
  outlet.replaceChildren(...[
    pageHeader({ title: 'School Overview', subtitle: `${SCHEME} · ${term}`, actions: can('school.reports') ? [button({ label: 'School Summary Reports', icon: 'chart-column', href: '#school/reports', onClick: (e) => { e.preventDefault(); navigate('school/reports', { tab: 'summary' }); } })] : null }),
    o.accountsSet ? null : h('div', { className: 'mb-4' }, note(['The fund and the accounts of the school are not set yet, so nothing that posts can be approved. ', can('school.setup') ? h('a', { href: '#school/admin?tab=accounts', className: 'font-semibold underline underline-offset-2', text: 'Open Accounts' }) : null])),
    books.agrees ? null : h('div', { className: 'mb-4' }, note([h('b', { text: 'The school does not agree with the ledger. ' }), ...books.differences.slice(0, 5).map((d) => h('span', { className: 'block break-words', text: d.says })), books.differences.length > 5 ? h('span', { className: 'block', text: `And ${plural(books.differences.length - 5, 'more difference')}.` }) : null].filter(Boolean), 'error')),
    tileRow([
      statTile({ label: 'Students', value: count(o.counts.current), icon: 'graduation-cap', tone: 'brand', sub: `In ${plural(o.schools.filter((s) => s.students).length, 'school')}`, href: seesStudents ? '#school/students' : undefined }),
      statTile({ label: 'On Claim', value: count(o.counts.onClaim), icon: 'file-text', tone: 'primary', sub: `${formatMoney(m.leftOfClaims)} left on claims`, href: go('school.claims', 'school/claims') }),
      statTile({ label: 'Defaulters', value: count(m.defaulters.students), icon: 'triangle-alert', tone: m.defaulters.students ? 'warning' : 'success', sub: `${formatMoney(m.defaulters.owed)} owed`, href: go('school.payments', 'school/payments?tab=defaulters') }),
    ]),
    tileRow([
      statTile({ label: 'Charge Due', value: formatMoney(m.due), icon: 'list', tone: 'secondary', sub: term, href: go('school.payments', 'school/payments?tab=schedule') }),
      statTile({ label: 'Received', value: formatMoney(m.received), icon: 'circle-check', tone: 'success', sub: `${m.fromHeld === '0.00' ? '' : `${formatMoney(m.fromHeld)} from money held. `}${formatMoney(m.owed)} still owed`, href: go('school.payments', 'school/payments?tab=uploads') }),
      statTile({ label: 'Waiting for Approval', value: count(o.waiting.length), icon: 'shield-check', tone: o.waiting.length ? 'warning' : 'success', sub: o.waiting.length ? 'Needs a second person' : 'Nothing waits' }),
    ]),
    h('div', { className: 'grid grid-cols-3 items-start gap-4 phone:grid-cols-1' }, [
      h('div', { className: 'col-span-2 min-w-0 phone:col-span-1' }, card({
        title: 'Schools',
        body: lineTable({
          columns: [{ label: 'School', render: open }, { label: 'Level', render: (s) => s.levelLabel }, { label: 'Students', num: true, render: (s) => count(s.students) }, { label: 'On Claim', num: true, render: (s) => count(s.onClaim) }, { label: 'Charge Due (₦)', num: true, render: (s) => naira(s.due) }, { label: 'Received (₦)', num: true, render: (s) => naira(s.received) }, { label: 'Owed (₦)', num: true, render: (s) => naira(s.owed) }],
          rows: o.schools, none: 'No school yet.', foot: ['Total', '', total('students'), total('onClaim'), naira(m.due), naira(m.received), naira(m.owed)],
          phone: (s) => ({ title: open(s), subtitle: `${s.levelLabel} · ${count(s.onClaim)} on claim`, amounts: [['Students', count(s.students)], ['Charge Due', naira(s.due)], ['Received', naira(s.received)], ['Owed', naira(s.owed)]] }),
        }),
      })),
      h('div', { className: 'min-w-0 space-y-4' }, [
        card({
          title: 'Waiting for Approval',
          body: o.waiting.length
            ? o.waiting.map((w) => h('div', { className: 'border-b border-border py-2 text-sm last:border-b-0' }, [
              h('a', { href: `#${w.href}`, className: 'font-medium text-secondary hover:underline', text: w.title }), h('div', { className: 'break-words', text: [w.text, w.amount ? formatMoney(w.amount) : ''].filter(Boolean).join(' · ') }),
              h('div', { className: 'mt-1 text-xs text-muted-foreground' }, signed(w.by, w.at)),
            ]))
            : h('p', { className: 'text-sm text-muted-foreground', text: 'Nothing waits.' }),
        }),
        books.set && books.agrees ? h('p', { className: 'flex items-center gap-1.5 text-xs text-muted-foreground', dataset: { agrees: '' } }, [icon('circle-check', 'icon flex-none text-success'), `The school agrees with the ledger: ${plural(books.compared.schools, 'school')} and ${plural(books.compared.students, 'claim')} compared.`]) : null,
        card({ title: 'By Parental Status', body: facts([...o.parents.map((p) => [p.label, count(p.students)]), ['Parents to Link', count(o.counts.link)]]) }),
      ].filter(Boolean)),
    ]),
  ].filter(Boolean));
}
