/*
 * admin-settings (admin.settings): the Settings page. The values the business may change without a
 * code change, one card per module (the groups of src/modules/settings/settings.groups.js): a plain
 * label, the value with its unit and what it does under it. Edit opens a dialog (a bottom sheet on a
 * phone) with the group's numbers; the server checks them, a confirmation states what changes, a toast
 * follows. A change takes effect at once and is kept in the Audit Trail. With no groups yet the page
 * says so.
 *
 *   mountAdminSettings(outlet, { info })      (the page's `view` in core/nav.js)
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { h } from '../ui/html.js';
import { pageHeader } from '../ui/page-header.js';
import { card } from '../ui/card.js';
import { button } from '../ui/button.js';
import { facts } from '../ui/facts.js';
import { emptyState } from '../ui/empty-state.js';
import { field, textInput, setFieldErrors, clearFieldErrors } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { confirmDialog } from '../ui/confirm.js';
import { toast } from '../ui/toast.js';

// "1 month", "3 months": a unit is given in the plural
const withUnit = (value, unit = '') => `${value} ${String(value) === '1' ? unit.replace(/s$/, '') : unit}`.trim();

export async function mountAdminSettings(outlet, { info } = {}) {
  let groups = (await api.get('/api/settings')).data;
  const canEdit = can('admin.settings', 'edit');

  const list = h('div', { className: 'grid grid-cols-1 gap-4 desk:grid-cols-2' });
  const none = card({ padded: false, body: emptyState({ icon: 'sliders-horizontal', title: 'No Settings Yet', text: 'A module with a value you may change lists it here.' }) });
  outlet.replaceChildren(pageHeader({ title: info ? info.title : 'Settings', subtitle: info ? info.subtitle : '' }), groups.length ? list : none);
  draw();

  function draw() {
    list.replaceChildren(...groups.map((g) => card({
      title: g.label,
      actions: canEdit ? [button({ label: 'Edit', icon: 'pencil', variant: 'ghost', ariaLabel: `Edit ${g.label} settings`, onClick: () => openEdit(g) })] : null,
      className: 'min-w-0',
      body: body(g),
    })));
  }

  // label and value rows (facts); what the number does sits under each value
  function body(g) {
    return h('div', { dataset: { group: g.key } }, facts(g.items.map((i) => [i.label, h('div', { dataset: { setting: i.key } }, [
      h('div', { className: 'font-medium', dataset: { value: '' }, text: i.value === null ? 'N/A' : withUnit(i.value, i.unit) }),
      i.help ? h('p', { className: 'mt-0.5 text-xs text-muted-foreground', text: i.help }) : null,
    ])])));
  }

  function openEdit(g) {
    const fields = g.items.map((i) => field({
      label: i.label,
      hint: `${i.min} to ${i.max}${i.unit ? ` ${i.unit}` : ''}. ${i.help || ''}`.trim(),
      control: textInput({ name: i.key, value: i.value === null ? '' : String(i.value), inputmode: 'numeric', autocomplete: 'off' }),
    }));
    const form = h('form', { id: 'settings-form', className: 'space-y-3', novalidate: true, autocomplete: 'off' }, fields);
    const dlg = openDialog({ title: `Edit ${g.label} Settings`, size: 'md', body: form });
    const save = button({ label: 'Save', icon: 'check', variant: 'primary', type: 'submit', attrs: { form: 'settings-form' } });
    dlg.setFooter([button({ label: 'Cancel', variant: 'outline', onClick: () => dlg.close() }), save]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFieldErrors(form);
      const values = {};
      const changes = [];
      for (const i of g.items) {
        const v = (form.querySelector(`[name="${CSS.escape(i.key)}"]`).value || '').trim();
        if (v === String(i.value)) continue;
        values[i.key] = v;
        changes.push(`${i.label}: ${withUnit(i.value, i.unit)} to ${withUnit(v, i.unit)}`);
      }
      if (!changes.length) { toast('Nothing has changed.', 'info'); dlg.close(); return; }
      const ok = await confirmDialog({
        title: `Change ${g.label} Settings?`,
        confirmLabel: 'Change',
        message: h('div', { className: 'space-y-2 text-sm' }, [
          h('p', { text: 'These change at once, everywhere they are used:' }),
          h('ul', { className: 'list-disc space-y-1 pl-5' }, changes.map((c) => h('li', { text: c }))),
        ]),
      });
      if (!ok) return;
      save.disabled = true;
      try {
        const res = (await api.put(`/api/settings/${g.key}`, { values })).data;
        groups = groups.map((x) => (x.key === g.key ? res.group : x));
        draw();
        dlg.close();
        toast(`${g.label} settings saved.`, 'success');
      } catch (err) {
        save.disabled = false;
        if (err.fields) setFieldErrors(form, err.fields);
        else toast(err.message || 'Could not save the settings.', 'error');
      }
    });
    setTimeout(() => { const first = form.querySelector('input'); if (first) first.focus(); }, 0);
  }
}
