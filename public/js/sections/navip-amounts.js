/*
 * Navip Pay Per-Rank (#navip/amounts): the amounts by rank of the NAVIP fund, a month at a time: each approved set and the month it
 * takes effect, with what a month of it is. Read only here: the amounts are entered on Contributions, Pay Per-Rank, in that fund, and
 * approved there by a second person.
 *   ?from=<yyyymm>     (optional) the set shown
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { navigate } from '../core/router.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { changeFund, getFund, getFunds } from '../shell/fund.js';
import { filterRow, lineTable, mono, note } from './accounts-common.js';
import { LINK, keepAddress } from './loans-common.js';

const plain = (v) => (v ? formatMoney(v.amount, { symbol: false }) : '');
const each = (v) => (v ? formatMoney(v.each, { symbol: false }) : '');

export async function mountNavipAmounts(outlet, { info, query = {} }) {
  const r = (await api.get('/api/claims/navip/rates')).data;
  const sets = r.sets || [];
  const period = getFund() ? getFund().period : '';
  // the set in force in the open month of the fund in view, or the latest
  const inForce = [...sets].reverse().find((s) => !period || s.from <= period) || sets[sets.length - 1] || null;
  let shown = sets.find((s) => s.from === query.from) || inForce;
  const filters = h('div');
  const body = h('div', { dataset: { navipAmounts: '' } });
  const header = pageHeader({
    title: info.title, subtitle: r.fund ? `${r.fund}: the amounts by rank and the month each set takes effect` : 'The amounts by rank and the month each set takes effect',
    actions: r.fund && can('contributions.rates') ? [button({ label: 'Change in Pay Per-Rank', icon: 'pencil', onClick: toRates })] : [],
  });
  outlet.replaceChildren(header, filters, body);
  draw();

  function draw() {
    if (!r.fund) {
      filters.replaceChildren();
      body.replaceChildren(h('div', { className: CARD }, emptyState({ icon: 'shield-user', title: 'No NAVIP Fund Yet', text: `${r.problem || 'No NAVIP claim type is approved yet.'} Its fund is the one whose Pay Per-Rank is shown here.` })));
      return;
    }
    keepAddress(outlet, 'navip/amounts', { from: shown && shown !== inForce ? shown.from : '' });
    filters.replaceChildren(sets.length > 1 ? filterRow([{ name: 'from', label: 'Effective Month', className: 'w-72', options: sets.map((s) => ({ value: s.from, label: `From ${s.month}${s === inForce ? ' (in force)' : ''}` })).reverse(), value: shown.from }], (key, value) => {
      shown = sets.find((s) => s.from === value) || shown;
      draw();
    }) : '');
    const where = [
      `These are ${r.fund}’s amounts on Contributions, Pay Per-Rank: the old system keeps the NAVIP premiums in the same table. A new set is entered and approved there, in ${r.fund}; `,
      can('contributions.rates') ? h('a', { href: '#contributions/rates', className: LINK, text: 'Pay Per-Rank', onClick: (e) => { e.preventDefault(); toRates(); } }) : 'Pay Per-Rank',
      ' opens it.',
    ];
    if (!shown) {
      body.replaceChildren(h('div', { className: CARD }, emptyState({ icon: 'shield-user', title: 'No Amounts Are in Force', text: `${r.fund} has no approved set on Pay Per-Rank, so no NAVIP schedule is worked out.` })), h('div', { className: 'mt-4' }, note(where, 'quiet')));
      return;
    }
    const rows = r.ranks.map((k) => ({ ...k, v: shown.amounts[k.id] || shown.amounts[String(k.id)] || null }));
    body.replaceChildren(
      card({
        title: `From ${shown.month}`, actions: [pill(shown === inForce ? 'In Force' : shown.from > (inForce ? inForce.from : '') ? 'To Come' : 'Past', shown === inForce ? 'success' : 'neutral')],
        body: h('div', { className: 'space-y-3' }, [
          shown.yearly ? note(`From ${shown.month}, ${r.fund} is collected once a year: Pay Per-Rank holds the year’s amount, and a month of it is a twelfth, half a kobo upwards.`, 'info') : null,
          lineTable({
            columns: [
              { label: 'Rank', render: (x) => h('span', { className: 'font-medium', text: x.name }) }, { label: 'Code', render: (x) => mono(x.code || '') },
              { label: shown.yearly ? 'A Year (₦)' : 'A Month (₦)', num: true, render: (x) => plain(x.v) || '-' },
              ...(shown.yearly ? [{ label: 'A Month (₦)', num: true, render: (x) => each(x.v) || '-' }] : []),
            ],
            rows, none: 'No rank.',
            phone: (x) => ({ title: x.name, subtitle: x.code, amounts: shown.yearly ? [['A Year', plain(x.v) || '-'], ['A Month', each(x.v) || '-']] : [['A Month', plain(x.v) || '-']] }),
          }),
        ].filter(Boolean)),
      }),
      h('div', { className: 'mt-4' }, note(where, 'quiet')),
    );
  }

  /** Pay Per-Rank is of the fund in view: the NAVIP fund is put in view first. */
  async function toRates() {
    const f = (getFunds() || []).find((x) => x.name === r.fund);
    if (f && getFund() && f.id !== getFund().id && !(await changeFund(f.id, { stay: true }))) return;
    navigate('contributions/rates');
  }
}
