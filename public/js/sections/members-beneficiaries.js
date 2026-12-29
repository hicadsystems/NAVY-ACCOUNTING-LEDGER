/*
 * The Beneficiaries tab of a member's record: who receives what is due to the member, the one thing about a member
 * that is entered here. A change is sent as the whole list and waits; the list in force stays until a second person
 * approves the new one, and is then kept among the earlier lists. Payroll's people stand beside it, to pick from.
 *
 *   drawBeneficiaries(box, member)      draws, and draws again after every change
 *
 * Nobody enters or approves their own. The server checks all of it again.
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { fromKobo, koboOf } from '../core/money.js';
import { getLookups, optionsWithHeld } from '../core/lookups.js';
import { fill, h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { confirmDialog } from '../ui/confirm.js';
import { openDialog } from '../ui/dialog.js';
import { clearFieldErrors, field, selectInput, setFieldErrors, textInput } from '../ui/field.js';
import { pager } from '../ui/pager.js';
import { toast } from '../ui/toast.js';
import { askReason, attempt, confirmAnd, lineTable, mono, note, signed } from './accounts-common.js';

const SCREEN = 'members.beneficiaries';
const WHOLE = 10000n; // 100.00
const totalOf = (rows) => rows.reduce((t, r) => t + (koboOf(r.share) || 0n), 0n);
const bankText = (r) => (r.accountNumber ? `${r.bank || ''} ${r.accountNumber}`.trim() : '');

/** `edit(i)` puts an Edit button on each row. */
function peopleTable(rows, total, edit = null) {
  const btn = (r) => button({ label: 'Edit', icon: 'pencil', variant: 'ghost', ariaLabel: `Edit ${r.name}`, onClick: () => edit(rows.indexOf(r)) });
  return lineTable({
    columns: [
      { label: 'Name', render: (r) => [h('span', { className: 'block font-medium', text: r.name }), h('span', { className: 'block text-xs text-muted-foreground', text: r.phone || 'No phone' })] },
      { label: 'Relationship', render: (r) => r.relationship }, { label: 'Bank Account', render: (r) => (bankText(r) ? mono(bankText(r)) : 'N/A') }, { label: 'Share %', num: true, render: (r) => r.share },
      ...(edit ? [{ label: '', render: btn, className: 'text-right' }] : []),
    ],
    rows, none: 'No beneficiary is recorded.', foot: rows.length ? ['Total', '', '', total, ...(edit ? [''] : [])] : null,
    phone: (r) => ({ title: r.name, subtitle: [r.relationship, r.phone || 'No phone', bankText(r)].filter(Boolean).join(' · '), amounts: [['Share %', r.share]], action: edit ? btn(r) : null }),
  });
}

export async function drawBeneficiaries(box, m) {
  const url = `/api/members/${m.id}/beneficiaries`;
  const b = (await api.get(url)).data;
  const now = b.inForce;
  const next = b.waiting;
  const working = (next || now || { rows: [] }).rows; // what a change is made from
  const enters = can(SCREEN, 'add') && !b.aboutMe;
  const edits = can(SCREEN, 'edit') && !b.aboutMe;
  const again = () => drawBeneficiaries(box, m);
  const given = now ? totalOf(now.rows) : 0n;

  fill(box, [
    h('div', { className: 'mb-3 flex flex-wrap items-center gap-2' }, [
      h('p', { className: 'min-w-0 flex-1 text-sm text-muted-foreground phone:basis-full', text: 'Who receives what is due to the member. A change counts once a second person approves it. Shares that make less than 100% may be saved, but no claim is paid until they make 100%.' }),
      b.past ? button({ label: 'Earlier Lists', icon: 'history', onClick: earlier }) : null,
      enters ? button({ label: 'Add Beneficiary', icon: 'plus', variant: 'primary', onClick: () => form(null) }) : null,
    ]),
    b.aboutMe ? h('div', { className: 'mb-4' }, note('These are your own beneficiaries, so other people must enter and approve them.', 'person')) : null,
    next ? waitingCard() : null,
    h('div', { className: 'grid grid-cols-3 items-start gap-4 phone:grid-cols-1' }, [
      h('section', { className: 'col-span-2 min-w-0 space-y-3 phone:col-span-1', dataset: { inForce: '' } }, [
        h('h3', { className: 'text-sm font-semibold', text: 'In Force' }),
        now && now.rows.length && given < WHOLE ? note(`The shares add up to ${fromKobo(given)}%: ${fromKobo(WHOLE - given)}% is not given to anyone. No claim is paid until they make 100%.`) : null,
        peopleTable(now ? now.rows : [], now ? now.total : '0.00', edits && !next ? form : null),
        now ? h('p', { className: 'text-xs text-muted-foreground' }, ['Entered by ', signed(now.enteredBy, now.enteredAt), ', approved by ', signed(now.decidedBy, now.decidedAt)]) : null,
      ]),
      h('div', { className: 'min-w-0' }, [
        card({ title: 'From Payroll', padded: false, body: b.fromPayroll.length ? b.fromPayroll.map(payrollRow) : h('p', { className: 'px-4 py-3 text-sm text-muted-foreground', text: 'Payroll has nobody by name for this member.' }) }),
        h('p', { className: 'mt-2 text-xs text-muted-foreground', text: 'Read from payroll. Nothing here changes it.' }),
      ]),
    ]),
  ]);

  function payrollRow(p) {
    return h('div', { className: 'flex items-center gap-2 border-b border-border px-4 py-2 last:border-0' }, [
      h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block truncate text-sm font-semibold', text: p.name }), h('span', { className: 'block truncate text-xs text-muted-foreground', text: [p.from, p.relationship].filter(Boolean).join(' · ') })]),
      enters ? button({ label: 'Use', icon: 'plus', variant: 'ghost', ariaLabel: `Use ${p.name}`, onClick: () => form(null, p) }) : null,
    ]);
  }

  // ---- the change that waits ----

  function waitingCard() {
    const buttons = [];
    if (can(SCREEN, 'approve') && !b.aboutMe) {
      buttons.push(button({ label: 'Reject', icon: 'x', className: '!text-destructive', onClick: reject }));
      if (!next.own) buttons.push(button({ label: 'Approve', icon: 'shield-check', variant: 'primary', onClick: approve }));
    }
    const sent = { waiting: next.id, version: next.version };
    async function approve() {
      const ok = await confirmAnd({ reason: `Approve the beneficiaries of ${m.name}.`, confirmLabel: 'Approve', buttons, work: () => api.post(`${url}/approve`, sent) });
      if (ok) toast('Beneficiaries approved.');
      again();
    }
    async function reject() {
      if (await askReason({ title: 'Reject the Change', text: 'The list in force stays.', label: 'Reject', work: (reason) => api.post(`${url}/reject`, { ...sent, reason }) })) toast('Change rejected.', 'info');
      again();
    }
    return h('section', { className: 'mb-4 space-y-3 rounded-card border border-warning/40 bg-warning-soft p-3', dataset: { waiting: '' } }, [
      h('p', { className: 'text-sm font-semibold text-warning', text: 'A change is waiting for approval' }),
      h('p', { className: 'flex flex-wrap items-center gap-x-2 text-sm text-warning' }, ['Entered by ', signed(next.enteredBy, next.enteredAt), next.changedBy ? ['and changed by ', signed(next.changedBy)] : null, h('span', { text: 'The list in force stays until this one is approved.' })]),
      h('div', { className: 'rounded-card bg-card' }, peopleTable(next.rows, next.total, edits ? form : null)),
      next.own ? h('p', { className: 'text-right text-xs text-warning', text: 'You entered this change, so another person must approve it.' }) : null,
      buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2' }, buttons) : null,
    ]);
  }

  // ---- adding, changing, taking off ----

  /** Sends the whole list for approval; the server says which box of which row is wrong. */
  const send = (rows) => api.put(url, { rows, inForce: now ? now.id : null, waiting: next ? next.id : null, version: next ? next.version : null });

  async function form(i, picked = null) {
    let lookups;
    try { lookups = await getLookups(); } catch (err) { toast(err.message || 'Could not open the form.', 'error'); return; }
    const adding = i === null;
    const r = adding ? { share: '', ...(picked || {}) } : working[i];
    const free = WHOLE - totalOf(working) + (adding ? 0n : koboOf(r.share));
    const wide = 'col-span-2 phone:col-span-1';
    const people = b.fromPayroll.map((p, k) => ({ value: k, label: `${p.name} (${p.from})` }));
    const el = h('form', { className: 'grid grid-cols-2 gap-4 phone:grid-cols-1', novalidate: true, autocomplete: 'off' }, [
      adding && people.length ? field({ label: 'Pick From Payroll', optional: true, className: wide, control: selectInput({ name: 'person', options: people, value: picked ? b.fromPayroll.indexOf(picked) : '', placeholder: 'Type it in' }) }) : null,
      field({ label: 'Name *', className: wide, control: textInput({ name: 'name', value: r.name, maxlength: 150 }) }),
      field({ label: 'Relationship *', control: selectInput({ name: 'relationshipId', options: optionsWithHeld(lookups, 'relationships', r.relationshipId), value: r.relationshipId }), hint: picked && picked.relationship && !picked.relationshipId ? `Payroll says "${picked.relationship}".` : '' }),
      field({ label: 'Share % *', control: textInput({ name: 'share', value: r.share, inputmode: 'decimal', maxlength: 6 }), hint: `${fromKobo(free)}% is not given to anyone yet.` }),
      field({ label: 'Phone', optional: true, control: textInput({ name: 'phone', type: 'tel', value: r.phone, maxlength: 30 }) }),
      field({ label: 'Address', optional: true, control: textInput({ name: 'address', value: r.address, maxlength: 255 }) }),
      field({ label: 'Bank', optional: true, control: selectInput({ name: 'bankId', options: optionsWithHeld(lookups, 'banks', r.bankId), value: r.bankId }) }),
      field({ label: 'Account Number', optional: true, control: textInput({ name: 'accountNumber', value: r.accountNumber, inputmode: 'numeric', maxlength: 10 }) }),
    ]);
    const dlg = openDialog({ title: adding ? 'Add Beneficiary' : 'Edit Beneficiary', size: 'lg', body: el, initialFocus: '[name="name"]' });
    // another person of payroll's fills the form again
    el.addEventListener('change', (e) => {
      if (e.target.getAttribute('name') !== 'person') return;
      const p = b.fromPayroll[Number.parseInt(e.target.value, 10)];
      if (p === picked || (!p && !picked)) return;
      dlg.close();
      form(null, p || null);
    });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
    const off = adding ? null : button({ label: 'Remove', icon: 'trash-2', className: '!text-destructive desk:mr-auto', onClick: remove });
    dlg.setFooter([off, button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });

    async function submit() {
      clearFieldErrors(el);
      const row = Object.fromEntries(['name', 'relationshipId', 'share', 'phone', 'address', 'bankId', 'accountNumber'].map((k) => [k, el.querySelector(`[name="${k}"]`).value]));
      const at = adding ? working.length : i;
      const { error } = await attempt([go, off], () => send(adding ? [...working, row] : working.map((x, k) => (k === i ? row : x))));
      if (error) {
        const own = Object.entries(error.fields || {}).filter(([k]) => k.startsWith(`rows.${at}.`)).map(([k, v]) => [k.split('.')[2], v]);
        setFieldErrors(el, Object.fromEntries(error.fields && error.fields.total ? [['share', error.message], ...own] : own));
        if (error.code === 'STATUS_CHANGED') { dlg.close(); again(); }
        return;
      }
      dlg.close();
      toast('Sent for approval.');
      again();
    }
    async function remove() {
      if (!(await confirmDialog({ title: 'Remove Beneficiary', message: `Remove ${r.name}? The removal counts once a second person approves it.`, confirmLabel: 'Send for Approval', danger: true, icon: 'trash-2' }))) return;
      const { error } = await attempt([go, off], () => send(working.filter((_, k) => k !== i)));
      if (error) return;
      dlg.close();
      toast('Sent for approval.');
      again();
    }
  }

  // ---- the lists that were in force before, and the changes that were rejected ----

  function earlier() {
    const list = h('div', { className: 'space-y-4' });
    const pages = pager({ onPage: load });
    const dlg = openDialog({ title: `Earlier Lists, ${m.name}`, size: 'lg', body: h('div', {}, [list, h('div', { className: 'mt-3 rounded-card border border-border' }, pages)]) });
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() })]);
    load(1);
    async function load(page) {
      try {
        const { data, meta } = await api.get(`${url}/history?page=${page}`);
        pages.update(meta);
        pages.parentElement.classList.toggle('hidden', meta.totalPages < 2);
        list.replaceChildren(...data.map((s) => h('section', { className: 'space-y-2' }, [
          h('p', { className: 'flex flex-wrap items-center gap-x-2 text-sm' }, s.status === 'rejected'
            ? [h('b', { text: 'Rejected by' }), signed(s.decidedBy, s.decidedAt), h('span', { text: `: ${s.reason}` })]
            : [h('b', { text: 'In force from' }), signed(s.decidedBy, s.decidedAt), h('span', { text: 'until the next one was approved' })]),
          peopleTable(s.rows, s.total),
        ])));
      } catch (err) {
        list.replaceChildren(note(err.message || 'Could not load them.', 'error'));
      }
    }
  }
}
