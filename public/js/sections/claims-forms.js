/*
 * The forms of a claim: one claim, worked out on the server before it is sent, and a file of claims. Nothing here posts: each
 * claim waits for a second person, and is paid under Claim Application Approval.
 */
import { api, downloadFile } from '../core/api.js';
import { formatMoney } from '../core/money.js';
import { icon } from '../core/icons.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { clearFieldErrors, field, setFieldErrors } from '../ui/field.js';
import { pill } from '../ui/pill.js';
import { toast } from '../ui/toast.js';
import { amount, attempt, lineTable, note, plural } from './accounts-common.js';
import { date, pick, text, valuesOf } from './investments-common.js';
import { memberSelect } from './members-common.js';
import { BASE, DEATH, payeesView, testsView, two, workingView } from './claims-common.js';

/**
 * Claim Application. member { id, serviceNumber, name } starts it for one member.
 * onSaved({ id }) runs once it is sent for approval.
 */
export async function openClaimForm({ member = null, onSaved = () => {} } = {}) {
  let start;
  try { start = (await api.get(`${BASE}/start`)).data; } catch (err) { toast(err.message || 'Could not open the form.', 'error'); return; }
  if (!start.types.length) { toast('No claim type is approved and in use. Set one under Claim Type first.', 'error'); return; }
  let person = null; // the member as the form needs them: bank, dependants
  let result = null;
  const who = memberSelect({ name: 'memberId', label: 'Service Number', value: member, onPick: (m) => { stale(); meet(m); } });
  const typeOf = () => start.types.find((t) => String(t.id) === String((el.querySelector('[name="typeId"]') || {}).value)) || null;
  const reasonOf = () => (el.querySelector('[name="reason"]') || {}).value || '';

  const dependantBox = h('div', { className: 'hidden', dataset: { part: 'dependant' } });
  const payBox = h('div', { className: 'hidden space-y-2', dataset: { part: 'pay' } });
  const deathNote = h('div', { className: 'hidden' }, note('On the death of the member the claim is paid to the approved beneficiaries, by their shares.', 'info'));
  const told = h('div', { className: 'space-y-4 empty:hidden', 'aria-live': 'polite', dataset: { worked: '' } });
  const workButton = button({ label: 'Work It Out', icon: 'check', onClick: () => work() });
  const el = h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, [
    field({ label: 'Service Number *', control: who.el }),
    h('div', { className: 'grid grid-cols-3 gap-3 phone:grid-cols-1' }, [
      pick('typeId', 'Claim Type', start.types.map((t) => ({ value: String(t.id), label: t.name })), start.types.length === 1 ? String(start.types[0].id) : ''),
      pick('reason', 'Reason', start.reasons.map((r) => ({ value: r, label: r }))),
      date('date', 'Claim Date', start.today),
    ]),
    dependantBox, deathNote, payBox,
    text('remarks', 'Remarks', '', { optional: true, max: 255 }),
    h('div', {}, workButton),
    told,
  ]);
  const dlg = openDialog({ title: 'Claim Application', size: 'xl', body: el });
  const cancel = button({ label: 'Cancel', onClick: () => dlg.close() });
  const send = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', disabled: true, onClick: () => submit() });
  dlg.setFooter([cancel, send]);
  el.addEventListener('submit', (e) => { e.preventDefault(); work(); });
  el.addEventListener('input', () => stale());
  el.addEventListener('change', (e) => {
    const name = e.target.getAttribute && e.target.getAttribute('name');
    if (name === 'typeId' || name === 'reason') show();
    stale();
  });
  parts();
  if (member) meet(member);

  /** The member chosen: what they may be paid to, and their dependants. */
  async function meet(m) {
    if (!m) { person = null; parts(); return; }
    let got;
    try { got = (await api.get(`${BASE}/members/${m.id}`)).data; } catch (err) { toast(err.message || 'Could not read the member.', 'error'); return; }
    if (!who.value() || String(who.value().id) !== String(m.id)) return; // another was chosen meanwhile
    person = got;
    parts();
  }
  /** The dependant and where the money goes, filled from the member's record. */
  function parts() {
    const deps = person ? person.dependants : [];
    dependantBox.replaceChildren(deps.length
      ? pick('dependant', 'Dependant', deps.map((d) => ({ value: d.name, label: [d.name, d.relationship || d.kind].filter(Boolean).join(' · ') })), deps.length === 1 ? deps[0].name : '', { hint: 'One claim for each dependant.' })
      : text('dependant', 'Dependant', '', { max: 150, hint: person ? 'Payroll names no dependant of this member: write the name.' : 'Choose the member first.' }));
    const bank = person ? person.bankId : '';
    payBox.replaceChildren(...[h('div', { className: 'grid grid-cols-3 gap-3 phone:grid-cols-1' }, [
      text('beneficiary', 'Beneficiary', person ? person.name : '', { max: 150 }),
      pick('bankId', 'Bank', start.banks.map((b) => ({ value: String(b.id), label: b.name })), bank ? String(bank) : ''),
      text('accountNumber', 'Account Number', person && person.accountNumber ? person.accountNumber : '', { max: 10, inputmode: 'numeric', hint: '10 digits' }),
    ]), person && person.bank ? h('p', { className: 'text-xs text-muted-foreground', text: `Payroll pays ${person.name} into ${person.bank}${person.accountNumber ? `, ${person.accountNumber}` : ''}.` }) : null].filter(Boolean));
    show();
  }
  function show() {
    const t = typeOf();
    const death = reasonOf() === DEATH;
    dependantBox.classList.toggle('hidden', !t || t.calculation !== 'dependant');
    payBox.classList.toggle('hidden', death);
    deathNote.classList.toggle('hidden', !death);
  }
  function read() {
    const v = valuesOf(el, ['date']);
    const t = typeOf();
    const death = v.reason === DEATH;
    return {
      typeId: v.typeId, memberId: who.value() ? who.value().id : '', reason: v.reason, date: v.date, remarks: v.remarks,
      dependant: t && t.calculation === 'dependant' ? v.dependant : '', beneficiary: death ? '' : v.beneficiary, bankId: death ? '' : v.bankId, accountNumber: death ? '' : v.accountNumber,
    };
  }

  /** Something was changed since it was worked out: it is worked out again before it can be sent. */
  function stale() {
    if (!result) return;
    result = null;
    told.replaceChildren();
    send.disabled = true;
  }
  async function work() {
    clearFieldErrors(el);
    const { done, error } = await attempt(workButton, () => api.post(`${BASE}/work-out`, read()));
    if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
    result = done.data;
    const refused = result.tests.find((t) => ['figures', 'once'].includes(t.key) && !t.ok);
    const failed = result.tests.filter((t) => !t.ok);
    told.replaceChildren(...[
      h('h3', { className: 'text-sm font-semibold text-brand', text: 'How the Amount Is Worked Out' }), workingView(result),
      result.payees.length && !result.problem ? h('div', { className: 'space-y-2' }, [h('h3', { className: 'text-sm font-semibold text-brand', text: 'Paid To' }), h('div', { className: 'rounded-card border border-border/70' }, payeesView(result.payees, { death: reasonOf() === DEATH, shares: result.shares }))]) : null,
      h('h3', { className: 'text-sm font-semibold text-brand', text: 'Tests' }), testsView(result.tests),
      refused ? note(`It cannot be sent: ${refused.detail}`, 'error')
        : failed.length ? note('It can be sent, but it is not approved until what does not pass is put right.', 'warning')
          : note('It passes every test. Nothing is posted until it is approved and paid.', 'success'),
    ].filter(Boolean));
    send.disabled = !!refused;
    told.scrollIntoView({ block: 'nearest' });
  }
  async function submit() {
    if (!result) return;
    const { done, error } = await attempt(send, () => api.post(BASE, read()));
    if (error) { if (error.fields) setFieldErrors(el, error.fields); if (['CLAIM_EXISTS', 'NOT_WORKED_OUT'].includes(error.code)) stale(); return; }
    dlg.close();
    toast('Sent for approval. Nothing is posted until it is paid.');
    onSaved(done.data);
  }
}

/**
 * Claim Application Upload: a file chosen, every row checked and each mistake named with its row, then saved whole or not at all.
 * onSaved() runs once it is saved.
 */
export function uploadClaims(onSaved = () => {}) {
  const url = `${BASE}/upload`;
  const formOf = (file) => { const f = new FormData(); f.append('file', file); return f; };
  choose();

  function choose() {
    const input = h('input', { type: 'file', accept: '.xlsx', className: 'sr-only', id: 'claims-file', onChange: () => { if (input.files[0]) check(input.files[0]); } });
    const state = h('span', { className: 'text-sm text-muted-foreground', role: 'status', text: 'Excel file in the template’s layout, one claim a row' });
    const zone = h('label', { for: 'claims-file', className: 'flex cursor-pointer flex-col items-center gap-2 rounded-card border-2 border-dashed border-border bg-subtle/60 px-4 py-10 text-center hover:border-brand focus-within:ring-4 focus-within:ring-ring/15' }, [icon('upload', 'icon h-6 w-6 text-brand'), h('b', { className: 'text-sm font-semibold', text: 'Choose a File, or Drop It Here' }), state, input]);
    zone.addEventListener('dragover', (e) => e.preventDefault());
    zone.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) check(e.dataTransfer.files[0]); });
    const template = button({ label: 'Download Template', icon: 'download', onClick: () => attempt(template, () => downloadFile(`${url}/template`, 'NAVY-LEDGER_claim-application-upload_template.xlsx')) });
    const dlg = openDialog({
      title: 'Claim Application Upload', size: 'lg',
      body: h('div', { className: 'space-y-4' }, [
        h('p', { className: 'text-sm text-muted-foreground', text: 'The columns of the old file, by name: rank, service number, account name, bank code, account number, amount, remark, batch number and claim type. One file is one batch.' }),
        zone,
      ]),
    });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), template]);

    async function check(file) {
      state.textContent = `Checking ${file.name}`;
      const { done, error } = await attempt([], () => api.upload(`${url}/check`, formOf(file)));
      input.value = '';
      if (error) { state.textContent = error.message; return; }
      dlg.close();
      show(file, done.data);
    }
  }

  function show(file, r) {
    const ok = !r.bad && !r.refused;
    const result = (x) => (x.wrong.length ? h('span', { className: 'text-error', text: x.wrong.join(' ') }) : x.differs ? pill('Differs', 'warning') : pill('Ready', 'success'));
    const dlg = openDialog({
      title: 'Claim Application Upload', size: '2xl',
      body: h('div', { className: 'space-y-4', dataset: { upload: ok ? 'ok' : 'bad' } }, [
        h('p', { className: 'text-sm' }, [h('b', { text: file.name }), ` · ${plural(r.rows, 'row')}${r.batch ? ` · Batch ${r.batch}` : ''}`]),
        r.refused ? note(r.refused, 'error') : null,
        r.bad ? note(`${plural(r.bad, 'row')} with mistakes. Nothing is saved: correct the file and choose it again.`, 'error') : r.refused ? null : note('No mistakes. Each claim waits for approval.', 'success'),
        ok && r.differs ? note(`In ${plural(r.differs, 'row')} the amount in the file differs from the amount worked out. The claim is for the amount worked out, and the file’s amount is kept beside it for the approver to see.`) : null,
        lineTableOf(r.shown, result),
        r.rows > r.shown.length ? h('p', { className: 'text-sm text-muted-foreground', text: `The first ${r.shown.length} are shown${r.bad ? ', the rows with mistakes first' : ''}.` }) : null,
      ]),
    });
    const save = button({
      label: `Save ${plural(r.rows, 'Claim')}`, icon: 'check', variant: 'primary',
      onClick: async () => {
        const { done, error } = await attempt(save, () => api.upload(url, formOf(file)));
        if (error) return;
        dlg.close();
        toast(`${plural(done.data.claims, 'claim')} saved, waiting for approval.`);
        onSaved(done.data);
      },
    });
    dlg.setFooter([button({ label: 'Choose Another File', icon: 'upload', onClick: () => { dlg.close(); choose(); } }), ok ? save : null].filter(Boolean));
  }
}

function lineTableOf(rows, result) {
  return lineTable({
    columns: [
      { label: 'Row', render: (x) => String(x.line) }, { label: 'Full Name', render: (x) => two(x.name || x.accountName || 'N/A', [x.serviceNumber, x.accountName !== x.name ? `paid to ${x.accountName}` : ''].filter(Boolean).join(' · ')) },
      { label: 'Claim', render: (x) => two(x.type || 'N/A', x.batch ? `Batch ${x.batch}` : '') }, { label: 'In the File (₦)', num: true, render: (x) => amount(x.fileAmount) },
      { label: 'Worked Out (₦)', num: true, render: (x) => (x.amount === null ? '' : amount(x.amount) || '0.00') }, { label: 'Result', className: 'break-words', render: result },
    ],
    rows, none: 'No rows.',
    phone: (x) => ({ title: `Row ${x.line} · ${x.name || x.accountName || 'N/A'}`, subtitle: x.wrong.length ? x.wrong.join(' ') : x.differs ? 'Differs from the amount worked out' : 'Ready', amounts: [['In the File', x.fileAmount ? formatMoney(x.fileAmount) : ''], ['Worked Out', x.amount === null ? '' : formatMoney(x.amount)]] }),
  });
}
