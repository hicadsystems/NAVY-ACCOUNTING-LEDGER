/*
 * The Stock List (#investments/shares): the companies whose shares are bought, and what is held of each at cost. There is no
 * price and no market value: the Navy keeps none.
 */
import { api, downloadFile } from '../core/api.js';
import { navigate } from '../core/router.js';
import { can } from '../core/access.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { facts } from '../ui/facts.js';
import { clearFieldErrors, field, selectInput, setFieldErrors, textInput } from '../ui/field.js';
import { listView } from '../ui/list-view.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pageHeader } from '../ui/page-header.js';
import { toast } from '../ui/toast.js';
import { changeFund, getFund } from '../shell/fund.js';
import { formatMoney } from '../core/money.js';
import { NO_CLEAR, activePill, attempt, encode, filterRow, mono, num } from './accounts-common.js';
import { BASE, SCREEN, units } from './investments-common.js';
import { fundChoice } from './investments.js';

const URL_ = `${BASE}/stocks`;
const plain = (v) => formatMoney(v, { symbol: false });

export async function mountStocks(outlet, { info, query = {}, intent = null }) {
  const may = (action) => can(SCREEN, action);
  let funds = query.funds === 'all' ? 'all' : '';
  let mayAll = false;
  try { ({ mayAll } = (await api.get(`${BASE}/overview`)).data); } catch (_) { mayAll = false; }
  if (!mayAll) funds = '';
  const name = 'NAVY-LEDGER_stock-list';
  const at = (path) => `${URL_}${path}?${encode({ funds })}`;
  const excel = button({ label: 'Download Excel', icon: 'download', onClick: () => attempt(excel, () => downloadFile(at('/excel'), `${name}.xlsx`)) });
  const lv = listView({
    columns: [{ key: 'code', label: 'Code', render: (s) => mono(s.code) }, { key: 'name', label: 'Description' }, num('units', 'Units Held', (s) => units(s.units)), num('cost', 'Cost (₦)', (s) => plain(s.cost)), { key: 'active', label: 'Status', render: (s) => activePill(s.active) }],
    load: () => api.get(at('')),
    onPick: (s) => (may('edit') ? form(s) : show(s)),
    card: { title: (s) => s.name, subtitle: (s) => `${s.code} · ${units(s.units)} units · ${formatMoney(s.cost)}`, aside: (s) => activePill(s.active) },
    empty: { icon: 'trending-up', title: 'No Companies', text: 'Create a stock before its shares are bought.' },
  });
  outlet.replaceChildren(
    pageHeader({ title: info.title, subtitle: 'The companies whose shares are bought, and what is held of each', actions: [excel, button({ label: 'Print List', icon: 'printer', variant: 'blue', onClick: () => openPdfPreview({ url: at('/print'), title: 'Stock List', filename: `${name}.pdf` }) }), ...(may('add') ? [button({ label: 'Create Stock', icon: 'plus', variant: 'primary', onClick: () => form() })] : [])] }),
    filterRow([fundChoice(mayAll, funds === 'all')], async (_, value) => {
      funds = value === 'all' ? 'all' : '';
      window.history.replaceState(window.history.state, '', `#investments/shares${funds ? '?funds=all' : ''}`);
      if (value !== 'all' && value !== String(getFund().id)) {
        if (!(await changeFund(Number.parseInt(value, 10), { stay: true }))) navigate(window.location.hash); // the box goes back to the fund in view
        return;
      }
      lv.reload();
    }),
    lv.el
  );
  if (intent && intent.open && may('add')) form();

  function show(s) {
    const dlg = openDialog({ title: s.name, size: 'sm', body: facts([['Code', s.code], ['Description', s.name], ['Units Held', units(s.units)], ['Cost', formatMoney(s.cost)], ['Status', activePill(s.active)]]) });
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() })]);
  }

  function form(s = null) {
    const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
      field({ label: 'Code *', hint: s ? 'The code stays as it is.' : 'At most 10 letters and digits.', control: textInput({ name: 'code', value: s ? s.code : '', maxlength: 10, disabled: !!s, autocomplete: 'off' }) }),
      field({ label: 'Description *', control: textInput({ name: 'name', value: s ? s.name : '', maxlength: 150, autocomplete: 'off' }) }),
      ...(s ? [field({ label: 'Status', className: NO_CLEAR, hint: 'An inactive company cannot be bought. What is held of it stays.', control: selectInput({ name: 'active', options: [{ value: 'yes', label: 'Active' }, { value: 'no', label: 'Inactive' }], value: s.active ? 'yes' : 'no', placeholder: null }) })] : []),
    ]);
    const dlg = openDialog({ title: s ? 'Edit Stock' : 'Create Stock', size: 'sm', body: el });
    const go = button({ label: 'Save', icon: 'check', variant: 'primary', onClick: submit });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    const value = (key) => el.querySelector(`[name="${key}"]`).value;
    async function submit() {
      clearFieldErrors(el);
      const { error } = await attempt(go, () => (s ? api.put(`${URL_}/${s.id}`, { name: value('name'), active: value('active') === 'yes' }) : api.post(URL_, { code: value('code'), name: value('name') })));
      if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
      dlg.close();
      toast('Stock saved.');
      lv.reload();
    }
  }
}
