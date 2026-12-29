/*
 * What the Personnel, Contribution and Manage Users screens share about a member: the status pills, the line under a
 * name, when payroll was last read, what payroll does not send, and the box that finds a member.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { icon } from '../core/icons.js';
import { h } from '../ui/html.js';
import { avatar } from '../ui/avatar.js';
import { pill } from '../ui/pill.js';
import { searchSelect } from '../ui/search-select.js';
import { stamp } from './admin-common.js';
import { encode } from './accounts-common.js';

export const NOT_SENT = 'Not sent by payroll';
export const notSent = () => h('span', { className: 'text-muted-foreground', text: NOT_SENT });

export const statePill = (m) => (m.status === 'left' ? pill('Left', 'neutral') : pill('Active', 'success'));
export const settlePill = (short = false) => pill(short ? 'To Settle' : 'Number to Settle', 'warning');
export const memberLine = (m) => [m.serviceNumber, m.rank].filter(Boolean).join(' · ');
export const face = (name, size = 'xs') => avatar({ name, size, className: size === 'xs' ? 'flex-none shadow-none ring-0' : 'flex-none' });
/** A member's name with initials, a link to their record for those who may open it. */
export const memberLink = (id, name) => h('span', { className: 'inline-flex min-w-0 items-center gap-2' }, [
  face(name), can('members.register') ? h('a', { href: `#members/${id}`, className: 'min-w-0 font-medium text-secondary hover:underline', text: name }) : h('span', { className: 'min-w-0 font-medium', text: name }),
]);

/** "From payroll, refreshed 28/12/2026 06:00", with the way to what changed. */
export function refreshedLine(at) {
  return h('p', { className: 'flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground', dataset: { refreshed: '' } }, [
    icon('refresh-cw', 'icon h-3.5 w-3.5 flex-none'),
    h('span', { text: at ? `From payroll, refreshed ${stamp(at)}` : 'Not read from payroll yet' }),
    can('members.refresh') ? h('a', { href: '#members/refresh', className: 'font-medium text-secondary underline-offset-2 hover:underline', text: 'What Changed' }) : null,
  ]);
}

/** The member box: two letters of a name or a number, ten matches at a time. `value` is { id, serviceNumber, name }. */
export function memberSelect({ name = 'member', value = null, label = 'Member', onPick } = {}) {
  const titled = (m) => ({ ...m, title: `${m.serviceNumber} · ${m.name}` });
  return searchSelect({
    name, label, value: value ? titled(value) : null, placeholder: 'Service number or name', onPick,
    search: async (q) => {
      const { data, meta } = await api.get(`/api/members/options?${encode({ q })}`);
      return { more: meta.more, rows: data.map((m) => ({ ...titled(m), sub: [m.rank, m.status === 'left' && 'Left'].filter(Boolean).join(' · ') })) };
    },
  });
}
