/*
 * Claim Type (#claims/types): what can be claimed, the calculation each uses and the fund it is paid from; what it pays from a month
 * on (a NAVIP type's addition, a Dependant Fund type's amount for one dependant by rank); and the two accounts each fund pays claims
 * with. Each new one, and each change, waits for a second person.
 *   ?tab=amounts|types|accounts     (optional)
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { monthLabel } from '../core/dates.js';
import { h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { openDialog } from '../ui/dialog.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { clearFieldErrors, field, setFieldErrors } from '../ui/field.js';
import { pageHeader } from '../ui/page-header.js';
import { pill } from '../ui/pill.js';
import { searchSelect } from '../ui/search-select.js';
import { inPageTabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { activePill, amount, askReason, attempt, confirmAnd, encode, lineTable, mono, note, ownNote, plural, signed } from './accounts-common.js';
import { pick, text, valuesOf } from './investments-common.js';
import { LINK, RED, TWO, keepAddress, printButton } from './loans-common.js';
import { BASE } from './claims-common.js';

const SCREEN = 'claims.types';
const URL_ = `${BASE}/types`;
const TABS = [['amounts', 'Amounts by Rank'], ['types', 'Claim Type'], ['accounts', 'Claim Accounts']];
const STANDING = { now: ['In Force', 'success'], 'to-come': ['To Come', 'info'], past: ['Past', 'neutral'], waiting: ['Waiting for Approval', 'warning'] };
/** A percentage as the server keeps it, '12.0000', as it is said: '12'. */
const pct = (v) => String(v ?? '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
const named = (a) => (a ? `${a.code} · ${a.name}` : '');
const code = (a) => (a ? h('span', { className: 'block' }, [mono(a.code), h('span', { className: 'block text-xs text-muted-foreground', text: a.name })]) : h('span', { className: 'text-error', text: 'Not chosen' }));
/** Periods as 'YYYYMM', n months after (or before) one. */
const after = (period, n) => { const m = Number.parseInt(period.slice(0, 4), 10) * 12 + Number.parseInt(period.slice(4), 10) - 1 + n; return `${Math.floor(m / 12)}${String((m % 12) + 1).padStart(2, '0')}`; };

export async function mountClaimTypes(outlet, { info, query = {}, intent = null }) {
  let d;
  let left = false;
  const wanted = (intent && intent.tab) || query.tab;
  let tab = TABS.some(([k]) => k === wanted) ? wanted : 'amounts';
  const header = h('div');
  const body = h('div', { dataset: { typesTab: '' } });
  const tabs = inPageTabs({ tabs: TABS.map(([key, label]) => ({ key, label })), active: tab, onChange: (key) => { tab = key; keepAddress(outlet, 'claims/types', { tab: tab === 'amounts' ? '' : tab }); draw(); } });
  outlet.replaceChildren(header, tabs.el, body);
  await load();
  return () => { left = true; };

  async function load() {
    const next = (await api.get(URL_)).data;
    if (left) return;
    d = next;
    draw();
  }

  function approved() { return d.types.filter((t) => t.status === 'approved'); }
  function priced() { return approved().filter((t) => t.active && t.calculation !== 'discharge'); }
  function inForce(t) { return d.sets.find((s) => s.typeId === t.id && s.standing === 'now') || null; }

  function draw() {
    const add = can(SCREEN, 'add');
    const print = (variant) => printButton('Print', 'Claim Type', () => `${URL_}/print`, 'NAVY-LEDGER_claim-type', variant);
    const actions = {
      amounts: [print(add ? 'outline' : 'blue'), add && priced().length ? button({ label: 'New Amounts', icon: 'plus', variant: 'primary', onClick: () => setForm() }) : null],
      types: [print(add ? 'outline' : 'blue'), add ? button({ label: 'New Claim Type', icon: 'plus', variant: 'primary', onClick: () => typeForm() }) : null],
      accounts: [print(add ? 'outline' : 'blue'), add ? button({ label: 'Choose Accounts', icon: 'plus', variant: 'primary', onClick: () => accountsForm() }) : null],
    }[tab].filter(Boolean);
    header.replaceChildren(pageHeader({ title: info.title, subtitle: 'What can be claimed, how much each rank is paid, and the accounts that pay it', actions }));
    tabs.setCount('amounts', d.sets.filter((s) => s.status === 'waiting').length);
    tabs.setCount('types', d.types.filter((t) => t.status === 'waiting').length + d.changes.length);
    tabs.setCount('accounts', d.accounts.filter((a) => a.status === 'waiting').length);
    body.replaceChildren(h('div', { className: 'space-y-4' }, { amounts, types, accounts }[tab]()));
  }

  // ---- what waits ----

  function waits({ kind, id, title, own, by, at, body: more, done }) {
    const buttons = can(SCREEN, 'approve') ? [own ? null : button({ label: 'Reject', icon: 'x', className: RED, onClick: reject }), button({ label: 'Approve', icon: 'shield-check', variant: 'primary', disabled: own, onClick: approve })].filter(Boolean) : [];
    return h('div', { dataset: { waits: kind } }, card({
      title: `Waiting for Approval: ${title}`,
      body: h('div', { className: 'space-y-4' }, [own ? ownNote('this') : can(SCREEN, 'approve') ? null : note('Waiting for someone who may approve.', 'quiet'), more, facts([['Entered By', signed(by, at)]]), buttons.length ? h('div', { className: 'flex flex-wrap justify-end gap-2 phone:[&>*]:flex-1' }, buttons) : null]),
    }));
    async function approve() {
      if (await confirmAnd({ reason: `Approve ${title}. It is in force from then on.`, confirmLabel: 'Approve', buttons, work: () => api.post(`${URL_}/${kind}/${id}/approve`) })) toast(done);
      await load();
    }
    async function reject() {
      if (await askReason({ title: 'Reject', text: 'What is in force stays as it is.', label: 'Reject', work: (reason) => api.post(`${URL_}/${kind}/${id}/reject`, { reason }) })) toast('Rejected.', 'info');
      await load();
    }
  }

  /** A form in a dialog, sent for approval. */
  function form({ title, el, size = 'lg', send }) {
    const dlg = openDialog({ title, size, body: el });
    const go = button({ label: 'Send for Approval', icon: 'check', variant: 'primary', onClick: submit });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
    el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    async function submit() {
      if (go.disabled) return;
      clearFieldErrors(el);
      const { error } = await attempt(go, send);
      if (error) { if (error.fields) setFieldErrors(el, error.fields); return; }
      dlg.close();
      toast('Sent for approval.');
      await load();
    }
    return dlg;
  }
  function formOf(children) { return h('form', { className: 'space-y-4', novalidate: true, autocomplete: 'off' }, children); }

  // ---- Amounts by Rank ----

  function amounts() {
    const navip = approved().filter((t) => t.calculation === 'navip');
    const dependant = approved().filter((t) => t.calculation === 'dependant');
    if (!navip.length && !dependant.length) return [h('div', { className: CARD }, emptyState({ icon: 'hand-coins', title: 'No Claim Type Is Paid by Rank', text: 'A NAVIP or a Dependant Fund claim type has figures from a month on. Create one under Claim Type first.' }))];
    const waiting = d.sets.filter((s) => s.status === 'waiting');
    const of = (t, r) => { const s = inForce(t); return s && s.amounts[r.id] ? amount(s.amounts[r.id]) : '-'; };
    return [
      ...waiting.map((s) => waits({
        kind: 'sets', id: s.id, own: s.own, by: s.enteredBy, at: s.enteredAt, title: `new ${s.type} figures from ${s.month}`, done: 'Figures approved.',
        body: s.calculation === 'navip' ? facts([['Addition', `${pct(s.addition)}% of the sum of the schedule`], ['Now', inForceText(s.typeId)]]) : setTable(s),
      })),
      ...navip.map((t) => card({
        title: `${t.name}: the Addition`, padded: false,
        body: setList(t, (s) => `${pct(s.addition)}% from ${s.month}`, 'No addition is approved yet, so a claim cannot be worked out.'),
      })),
      dependant.length ? card({
        title: 'Amounts in Force', body: h('div', { className: 'space-y-3' }, [
          h('p', { className: 'text-sm text-muted-foreground', text: `For one dependant, by the member’s rank, in ${d.month}.` }),
          lineTable({ columns: [{ label: 'Rank', render: (r) => r.name }, ...dependant.map((t) => ({ label: `${t.name} (₦)`, num: true, render: (r) => of(t, r) }))], rows: d.ranks, none: 'No ranks.', phone: (r) => ({ title: r.name, amounts: dependant.map((t) => [t.name, of(t, r)]) }) }),
        ]),
      }) : null,
      ...dependant.map((t) => card({ title: `${t.name}: Every Set`, padded: false, body: setList(t, (s) => `From ${s.month}, ${plural(Object.keys(s.amounts).length, 'rank')}`, 'No amounts are approved yet, so a claim cannot be worked out.') })),
      note('An approved set is never changed: new figures are a new set from a later month, and a claim takes the set in force in the month of its date.', 'quiet'),
    ].filter(Boolean);
  }
  function inForceText(typeId) { const t = d.types.find((x) => x.id === typeId); const s = t && inForce(t); return s ? `${pct(s.addition)}% from ${s.month}` : 'None in force'; }
  function setList(t, says, none) {
    const own = d.sets.filter((s) => s.typeId === t.id && s.status === 'approved');
    if (!own.length) return emptyState({ icon: 'hand-coins', title: 'None Yet', text: none });
    return h('div', {}, own.map((s) => h('div', { className: 'flex items-center gap-3 border-t border-border px-4 py-2.5 first:border-t-0', dataset: { set: s.standing } }, [
      h('span', { className: 'min-w-0 flex-1' }, [h('b', { className: 'block text-sm font-semibold', text: says(s) }), h('span', { className: 'block break-words text-xs text-muted-foreground', text: `Entered by ${s.enteredBy ? s.enteredBy.name : 'someone'}, approved by ${s.decidedBy ? s.decidedBy.name : 'someone'}` })]),
      t.calculation === 'dependant' ? button({ label: 'Open', icon: 'eye', variant: 'ghost', onClick: () => openDialog({ title: `${t.name} from ${s.month}`, size: 'lg', body: setTable(s) }) }) : null,
      pill(...STANDING[s.standing]),
    ])));
  }
  function setTable(s) {
    const t = d.types.find((x) => x.id === s.typeId);
    const was = t ? inForce(t) : null;
    const rows = d.ranks.filter((r) => s.amounts[r.id] || (was && was.amounts[r.id]));
    return lineTable({
      columns: [{ label: 'Rank', render: (r) => r.name }, ...(was && was.id !== s.id ? [{ label: 'Now (₦)', num: true, render: (r) => amount(was.amounts[r.id]) || '-' }] : []), { label: 'Amount (₦)', num: true, render: (r) => amount(s.amounts[r.id]) || '-' }],
      rows, none: 'No rank has an amount.', phone: (r) => ({ title: r.name, amounts: [...(was && was.id !== s.id ? [['Now', amount(was.amounts[r.id]) || '-']] : []), ['Amount', amount(s.amounts[r.id]) || '-']] }),
    });
  }
  function setForm() {
    const list = priced();
    const box = h('div');
    const months = Array.from({ length: 25 }, (_, n) => after(d.period, n - 12)).reverse();
    const el = formOf([
      h('div', { className: TWO }, [
        pick('typeId', 'Claim Type', list.map((t) => ({ value: String(t.id), label: t.name })), String(list[0].id), { always: true }),
        pick('from', 'Takes Effect From', months.map((p) => ({ value: p, label: monthLabel(p) })), d.period, { always: true, hint: `${d.month} is the open month.` }),
      ]),
      box,
    ]);
    let shown = String(list[0].id);
    const fill = () => {
      const t = list.find((x) => String(x.id) === shown);
      const now = inForce(t);
      box.replaceChildren(t.calculation === 'navip'
        ? h('div', { className: TWO }, [text('addition', 'Addition (Per Cent)', now ? now.addition : '', { max: 9, inputmode: 'decimal', hint: 'Added once to the sum of the NAVIP schedule.' })])
        : h('div', { className: 'space-y-3' }, [h('p', { className: 'text-sm text-muted-foreground', text: 'The amount for one dependant, by rank. Leave a rank empty when it is paid nothing.' }), h('div', { className: 'grid grid-cols-3 gap-3 phone:grid-cols-2' }, d.ranks.map((r) => text(`rank-${r.id}`, `${r.name} (₦)`, now && now.amounts[r.id] ? now.amounts[r.id] : '', { optional: true, max: 26, inputmode: 'decimal', placeholder: '0.00' })))]));
    };
    fill();
    el.addEventListener('change', (e) => { if (e.target.getAttribute && e.target.getAttribute('name') === 'typeId' && e.target.value && String(e.target.value) !== shown) { shown = String(e.target.value); fill(); } });
    form({
      title: 'New Claim Amounts', el, size: 'xl',
      send: () => {
        const v = valuesOf(el, []);
        const t = list.find((x) => String(x.id) === shown);
        return api.post(`${URL_}/sets`, t.calculation === 'navip' ? { typeId: shown, from: v.from, addition: v.addition } : { typeId: shown, from: v.from, amounts: Object.fromEntries(d.ranks.map((r) => [r.id, v[`rank-${r.id}`]])) });
      },
    });
  }

  // ---- Claim Type ----

  function types() {
    const list = approved();
    const waiting = d.types.filter((t) => t.status === 'waiting');
    const facts_ = (t) => facts([['Code', t.code], ['Name', t.name], ['Calculation', t.calculationLabel], ['Fund', t.fund || 'Every fund the member contributed to'], ['Old Code', t.oldCode], ['Loans Deducted', t.deducts ? 'The member’s own, one by one' : 'No']]);
    return [
      ...waiting.map((t) => waits({ kind: 'types', id: t.id, own: t.own, by: t.enteredBy, at: t.enteredAt, title: `new claim type ${t.code}, ${t.name}`, done: 'Claim type approved.', body: facts_(t) })),
      ...d.changes.map((c) => {
        const now = d.types.find((t) => t.id === c.typeId);
        const was = (label, a, b) => [label, now && String(a) !== String(b) ? `${b} (now ${a})` : b];
        return waits({ kind: 'changes', id: c.id, own: c.own, by: c.enteredBy, at: c.enteredAt, title: `change to ${now ? now.name : c.code}`, done: 'Claim type changed.', body: facts([['Code', c.code], was('Name', now && now.name, c.name), was('In Use', now && (now.active ? 'Yes' : 'No'), c.active ? 'Yes' : 'No')]) });
      }),
      list.length ? lineTable({
        columns: [
          { label: 'Code', render: (t) => mono(t.code) }, { label: 'Old Code', render: (t) => mono(t.oldCode || 'N/A') }, { label: 'Claim Type', render: (t) => h('button', { type: 'button', className: `${LINK} text-left`, text: t.name, onClick: () => open(t) }) },
          { label: 'Calculation', render: (t) => t.calculationLabel }, { label: 'Fund', render: (t) => t.fund || 'Every fund' }, { label: 'Loans Deducted', render: (t) => (t.deducts ? 'Yes' : 'No') }, { label: 'Claims', num: true, render: (t) => String(t.claims) }, { label: 'Status', render: (t) => activePill(t.active) },
        ],
        rows: list, phone: (t) => ({ title: t.name, subtitle: `${t.code} · ${t.calculationLabel} · ${t.fund || 'Every fund'}`, amounts: [['Claims', String(t.claims)], ['Loans Deducted', t.deducts ? 'Yes' : 'No']], action: button({ label: 'Open', icon: 'eye', variant: 'ghost', onClick: () => open(t) }) }),
      }) : waiting.length ? null : h('div', { className: CARD }, emptyState({ icon: 'file-text', title: 'No Claim Types', text: can(SCREEN, 'add') ? 'Create the first one. A second person approves it.' : 'None is approved yet.' })),
      note('A claim type names the calculation it uses: NAVIP, Dependant Fund or Discharge. Its code, calculation and fund stay once it is approved; its name and whether it is in use can change.', 'quiet'),
    ].filter(Boolean);
  }
  function open(t) {
    const waiting = d.changes.some((c) => c.typeId === t.id);
    const now = t.calculation === 'discharge' ? null : inForce(t);
    const dlg = openDialog({
      title: t.name, size: 'lg',
      body: h('div', { className: 'space-y-4' }, [
        waiting ? note('A change to it waits for approval.') : null,
        facts([['Code', t.code], ['Name', t.name], ['Old Code', t.oldCode], ['Calculation', t.calculationLabel], ['Fund', t.fund || 'Every fund the member contributed to'], ['Worked From', { navip: 'The NAVIP schedule of the ranks held, and the addition', dependant: 'The amount for one dependant of the rank', discharge: 'The member’s contribution balances' }[t.calculation]],
          ['Loans Deducted', t.deducts ? 'The member’s own, one by one' : 'No'], ...(t.calculation === 'navip' ? [['Addition in Force', now ? `${pct(now.addition)}% from ${now.month}` : 'None']] : t.calculation === 'dependant' ? [['Amounts in Force', now ? `From ${now.month}` : 'None']] : []),
          ['Claims', String(t.claims)], ['Status', activePill(t.active)], ['Approved By', signed(t.decidedBy, t.decidedAt)]]),
      ]),
    });
    const mayEdit = can(SCREEN, 'edit') && !waiting;
    dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() }), mayEdit ? button({ label: 'Change', icon: 'pencil', variant: 'primary', onClick: () => { dlg.close(); changeForm(t); } }) : null].filter(Boolean));
  }
  function typeForm() {
    const withMembers = d.funds.filter((f) => f.contributions);
    const el = formOf([
      h('div', { className: TWO }, [
        text('code', 'Code', '', { max: 10, hint: '2 to 10 capital letters and digits.' }), text('name', 'Name', '', { max: 100 }),
        pick('calculation', 'Calculation', d.calculations.map((c) => ({ value: c.key, label: c.label }))),
        pick('fundId', 'Fund', withMembers.map((f) => ({ value: String(f.id), label: f.name })), '', { optional: true, hint: 'The fund it is paid from. A Discharge takes every fund the member contributed to.' }),
        text('oldCode', 'Old Code', '', { optional: true, max: 10 }),
      ]),
      note('NAVIP and Dependant Fund are charged to the member’s own contributions in the fund until they are at nil, and what is paid above them to the fund’s Claims Paid to Members. A Discharge pays out every contribution balance, less the member’s own loans.', 'quiet'),
    ]);
    form({ title: 'New Claim Type', el, send: () => api.post(URL_, valuesOf(el, [])) });
  }
  function changeForm(t) {
    const el = formOf([h('div', { className: TWO }, [text('name', 'Name', t.name, { max: 100 }), pick('active', 'In Use', [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }], t.active ? 'yes' : 'no', { always: true })]), note('The code, the calculation and the fund stay as they are.', 'quiet')]);
    form({ title: `Change ${t.name}`, el, send: () => { const v = valuesOf(el, []); return api.put(`${URL_}/${t.id}`, { name: v.name, active: v.active === 'yes' }); } });
  }

  // ---- the accounts each fund pays claims with ----

  function accounts() {
    const waiting = d.accounts.filter((a) => a.status === 'waiting');
    const inForceOf = (fundId) => d.accounts.find((a) => a.fundId === fundId && a.status === 'approved') || null;
    const funds = d.funds.filter((f) => f.contributions || inForceOf(f.id));
    return [
      ...waiting.map((a) => {
        const was = inForceOf(a.fundId);
        return waits({
          kind: 'accounts', id: a.id, own: a.own, by: a.enteredBy, at: a.enteredAt, title: `the claim accounts of ${a.fund}`, done: 'Accounts approved. Claims of the fund are paid with them from now on.',
          body: facts([['Fund', a.fund], ['Bank Paid From', was && was.bank.id !== a.bank.id ? `${named(a.bank)} (now ${named(was.bank)})` : named(a.bank)], ['Claims Paid to Members', was && was.cost.id !== a.cost.id ? `${named(a.cost)} (now ${named(was.cost)})` : named(a.cost)]]),
        });
      }),
      lineTable({
        columns: [{ label: 'Fund', render: (f) => f.name }, { label: 'Bank Paid From', render: (f) => code(inForceOf(f.id) && inForceOf(f.id).bank) }, { label: 'Claims Paid to Members', render: (f) => code(inForceOf(f.id) && inForceOf(f.id).cost) },
          { label: 'Status', render: (f) => (inForceOf(f.id) ? pill('In Force', 'success') : pill('Not Chosen', 'error')) }],
        rows: funds, none: 'No fund keeps members’ contributions.',
        phone: (f) => ({ title: f.name, subtitle: inForceOf(f.id) ? 'In force' : 'Not chosen: nothing can be paid from it', amounts: [['Bank', named(inForceOf(f.id) && inForceOf(f.id).bank)], ['Claims Paid', named(inForceOf(f.id) && inForceOf(f.id).cost)]] }),
      }),
      note('A claim is paid from its fund’s bank. What a NAVIP or Dependant Fund claim pays above the member’s own contributions is charged to Claims Paid to Members, an expense. A fund with neither chosen pays no claim.', 'quiet'),
    ];
  }
  function accountsForm() {
    const choose = (name, label) => {
      const s = searchSelect({
        name, label, placeholder: 'Account number or name',
        search: async (q) => { const { data } = await api.get(`${URL_}/accounts/options?${encode({ q })}`); return { more: data.length >= 30, rows: data.map((a) => ({ id: a.id, title: `${a.code} · ${a.name}` })) }; },
      });
      return { s, el: field({ label: `${label} *`, control: s.el }) };
    };
    const bank = choose('bankAccountId', 'Bank Paid From');
    const cost = choose('costAccountId', 'Claims Paid to Members');
    const el = formOf([
      h('div', { className: TWO }, [pick('fundId', 'Fund', d.funds.map((f) => ({ value: String(f.id), label: f.name })), '', { hint: 'The fund these accounts pay claims of.' }), h('div'), bank.el, cost.el]),
      note('Claims Paid to Members is an expense: an account whose main account begins with 5. The accounts in force stay until these are approved.', 'quiet'),
    ]);
    form({ title: 'Claim Accounts', el, size: 'xl', send: () => api.post(`${URL_}/accounts`, { fundId: valuesOf(el, []).fundId, bankAccountId: bank.s.value() ? bank.s.value().id : '', costAccountId: cost.s.value() ? cost.s.value().id : '' }) });
  }
}
