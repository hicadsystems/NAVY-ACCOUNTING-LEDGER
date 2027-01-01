/*
 * Open Balance (#accounts/opening): the balances a fund's books start from, loaded once from an Excel file in the
 * template's layout. The file is checked and every mistake listed before anything is saved; a second person approves.
 * Those worked out from payroll's history come from the load of the old records and wait here in the same way; while they wait the office
 * adds its banks and the rest, and the fund's own balance follows.
 */
import { api, downloadFile } from '../core/api.js';
import { can } from '../core/access.js';
import { formatMoney } from '../core/money.js';
import { formatDisplayDate } from '../core/dates.js';
import { icon } from '../core/icons.js';
import { cx, h } from '../ui/html.js';
import { CARD } from '../ui/classes.js';
import { button } from '../ui/button.js';
import { card } from '../ui/card.js';
import { emptyState } from '../ui/empty-state.js';
import { facts } from '../ui/facts.js';
import { clearFieldErrors, field, selectInput, setFieldErrors, textInput } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { openPdfPreview } from '../ui/pdf-preview.js';
import { pageHeader } from '../ui/page-header.js';
import { pager } from '../ui/pager.js';
import { toast } from '../ui/toast.js';
import { getFund } from '../shell/fund.js';
import { accountSelect, askReason, attempt, confirmAnd, documentLines, lineTable, mono, note, ownNote, plural, signed } from './accounts-common.js';
import { openDocument } from './accounts-document.js';

const SCREEN = 'accounts.opening';
const OWN = 'You entered these balances, so another person must approve them.';
const HAND = 'You added to these balances, so another person must approve them.';
const ABOUT = 'Your own member account is among these balances, so another person must approve them.';

const FROM_FILE = ['Get the Template', 'Upload and Check', 'Approval', 'Loaded'];
const FROM_PAYROLL = ['Worked Out From Payroll', 'Add the Rest', 'Approval', 'Loaded'];
const steps = (at, names = FROM_FILE) => h('ol', { className: cx(CARD, 'mb-4 grid grid-cols-4 gap-2 p-3 phone:grid-cols-1'), 'aria-label': 'Steps' }, names.map((t, i) => h('li', { className: 'flex items-center gap-2 text-sm', 'aria-current': i === at ? 'step' : undefined }, [
  h('span', { className: cx('flex h-7 w-7 flex-none items-center justify-center rounded-full text-xs font-bold', i < at ? 'bg-success text-on-fill' : i === at ? 'bg-brand text-brand-foreground' : 'bg-muted text-muted-foreground') }, i < at ? icon('check', 'icon h-3.5 w-3.5') : String(i + 1)),
  h('span', { className: i === at ? 'font-semibold' : 'text-muted-foreground', text: t }),
])));

export async function mountOpening(outlet, { info, intent = null }) {
  const fund = getFund();
  let page = 1;
  // Search Screens: Open Balance Upload opens its dialog, while there is still something to upload
  let toUpload = !!(intent && intent.open);
  await load();

  async function load() {
    const o = (await api.get(`/api/opening?page=${page}`)).data;
    const head = (actions) => pageHeader({ title: info.title, subtitle: `${fund.name}: the balances the books start from, loaded once`, actions });
    if (o.status === 'loaded') drawLoaded(o, head);
    else if (o.status === 'waiting') drawWaiting(o, head);
    else drawNone(o, head);
    if (toUpload && o.status !== 'loaded' && o.status !== 'waiting' && can(SCREEN, 'add')) openUpload();
    toUpload = false;
  }

  function drawLoaded(o, head) {
    const sees = can('accounts.documents');
    outlet.replaceChildren(
      head(sees ? [button({ label: 'Print Voucher', icon: 'printer', variant: 'blue', onClick: () => openPdfPreview({ url: `/api/documents/${o.documentId}/print`, title: `Open Balance ${o.number}`, filename: `NAVY-LEDGER_${fund.code}_${o.number}.pdf` }) })] : null),
      steps(4, o.worked ? FROM_PAYROLL : FROM_FILE),
      h('div', { className: 'space-y-4' }, [
        note('Loaded. Opening balances load once; a mistake is put right with a journal.', 'success'),
        card({
          title: 'Loaded',
          body: [
            h('div', { className: 'grid grid-cols-2 gap-x-6 phone:grid-cols-1' }, [
              facts([['File', o.file], ['Balances As At', o.asAt], ['Document', o.number]]),
              facts([['Entered By', signed(o.enteredBy, o.enteredAt)], ['Approved By', signed(o.approvedBy, o.approvedAt)], ['Total Each Side', formatMoney(o.total)]]),
            ]),
            sees ? h('div', { className: 'mt-4' }, button({ label: 'Open the Document', icon: 'eye', onClick: () => openDocument(o.documentId) })) : null,
          ],
        }),
      ])
    );
  }

  function drawWaiting(o, head) {
    const buttons = [];
    const stopped = o.own ? OWN : o.hand ? HAND : o.aboutMe ? ABOUT : '';
    const fills = o.worked && can(SCREEN, 'add');
    if (fills) buttons.push(button({ label: 'Add Account', icon: 'plus', onClick: addAccount }));
    if (can(SCREEN, 'approve') && !stopped) buttons.push(button({ label: 'Reject', icon: 'x', className: '!text-destructive', onClick: reject }));
    if (can(SCREEN, 'approve') || stopped) buttons.push(button({ label: 'Approve and Load', icon: 'shield-check', variant: 'primary', disabled: !!stopped, attrs: { title: stopped || undefined }, onClick: approve }));
    const pages = pager({ onPage: (n) => { page = n; load(); } });
    pages.update({ page: o.page, pageSize: o.pageSize, total: o.count, totalPages: o.totalPages });
    outlet.replaceChildren(head(buttons), o.worked ? steps(o.worked.office.debit.count + o.worked.office.credit.count ? 2 : 1, FROM_PAYROLL) : steps(2), h('div', { className: 'space-y-4' }, [
      o.own ? ownNote('these balances') : note(`${o.enteredBy ? o.enteredBy.name : 'Someone'} sent ${o.file} for approval on ${formatDisplayDate(o.enteredAt)}. Nothing is in the books yet.`),
      !o.own && stopped ? note(stopped, 'person') : null,
      o.worked ? madeOf(o) : null,
      documentLines(o.lines, { debit: o.total, credit: o.total }, { opening: true, action: fills && o.lines.some((l) => l.officeId) ? takeOut : null }),
      o.totalPages > 1 ? h('div', { className: CARD }, pages) : null,
    ]));

    function takeOut(line) {
      if (!line.officeId) return null;
      const go = button({
        label: 'Take Out', icon: 'x', variant: 'ghost', className: 'desk:-my-1.5', attrs: { 'aria-label': `Take Out ${line.code}` },
        onClick: async () => {
          const { error } = await attempt(go, () => api.del(`/api/opening/lines/${line.officeId}`, { body: { version: o.version } }));
          if (!error) toast(`${line.code} taken out.`, 'info');
          await load();
        },
      });
      return go;
    }
    function addAccount() {
      const account = accountSelect({ url: '/api/opening/accounts' });
      const side = selectInput({ name: 'side', options: [{ value: 'debit', label: 'Debit: the fund has it or is owed it' }, { value: 'credit', label: 'Credit: the fund owes it' }] });
      const amount = textInput({ name: 'amount', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00', className: 'text-right tabular-nums' });
      const form = h('form', { className: 'space-y-4', novalidate: true }, [
        h('p', { className: 'text-sm leading-relaxed text-muted-foreground', text: 'A bank, an investment or something else owed, as it stood the day before the books begin. The fund’s own balance follows.' }),
        field({ label: 'Account', control: account.el }), field({ label: 'Debit or Credit', control: side }), field({ label: 'Amount (₦)', control: amount }),
      ]);
      const dlg = openDialog({ title: 'Add Account', size: 'md', body: form });
      const go = button({ label: 'Add Account', icon: 'check', variant: 'primary', onClick: () => send() });
      dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
      form.addEventListener('submit', (e) => { e.preventDefault(); send(); });
      async function send() {
        clearFieldErrors(form);
        const { error } = await attempt(go, () => api.post('/api/opening/lines', { accountId: account.value() ? account.value().id : null, side: form.querySelector('[name="side"]').value, amount: amount.value, version: o.version }));
        if (error) { if (error.fields) setFieldErrors(form, error.fields); return; }
        dlg.close();
        toast('Account added.');
        await load();
      }
    }
    async function approve() {
      const ok = await confirmAnd({
        reason: `Load the opening balances of ${fund.name}, ${formatMoney(o.total)} each side. This is done once.`, confirmLabel: 'Approve and Load', buttons,
        work: () => api.post('/api/opening/approve', o.worked ? { version: o.version } : undefined),
      });
      if (ok) toast('Opening balances loaded.');
      await load();
    }
    async function reject() {
      if (await askReason({ title: 'Reject Opening Balances', text: o.worked ? 'Nothing is loaded, and what the office added goes too. The old records can be loaded again.' : 'Nothing is loaded. The person can upload a corrected file.', label: 'Reject', work: (reason) => api.post('/api/opening/reject', { reason }) })) {
        toast('Opening balances rejected.', 'info');
        await load();
      }
    }
  }

  /** What a person has to look at before some forty thousand lines are approved. */
  function madeOf(o) {
    const w = o.worked;
    const of = (n, one, amount, many) => `${plural(n, one, many)}, ${formatMoney(amount)}`;
    const office = [['debit', 'Debit'], ['credit', 'Credit']].filter(([side]) => w.office[side].count).map(([side, label]) => `${of(w.office[side].count, 'account', w.office[side].amount)} ${label}`);
    return card({
      title: 'What They Are Made Of',
      body: h('div', { className: 'grid grid-cols-2 gap-x-6 phone:grid-cols-1' }, [
        facts([['Contributions', of(w.contributions.count, 'member', w.contributions.amount)], ['Loans Owed', w.loans.loans === w.loans.count ? of(w.loans.count, 'member', w.loans.amount) : `${of(w.loans.count, 'member', w.loans.amount)}, ${plural(w.loans.loans, 'loan')}`], ['Numbers With No Member', formatMoney(w.unnamed)]]),
        facts([['Added by the Office', office.length ? office.join('; ') : 'Nothing yet: banks, investments and what else is owed'], ['Fund’s Own Balance', `${formatMoney(w.own.amount)}${w.own.amount === '0.00' ? '' : w.own.side === 'debit' ? ' Debit' : ' Credit'}`], ['Total Each Side', formatMoney(o.total)]]),
      ]),
    });
  }

  function drawNone(o, head) {
    const template = button({ label: 'Download Template', icon: 'download', onClick: () => attempt(template, () => downloadFile('/api/opening/template', `NAVY-LEDGER_${fund.code}_open-balance_template.xlsx`)) });
    const upload = button({ label: 'Open Balance Upload', icon: 'upload', variant: 'primary', onClick: openUpload });
    outlet.replaceChildren(
      head(can(SCREEN, 'add') ? [template, upload] : null), steps(0),
      h('div', { className: 'space-y-4' }, [
        o.rejected ? note(`${o.rejected.file} was rejected${o.rejected.by ? ` by ${o.rejected.by.name}` : ''}: ${o.rejected.reason}`, 'error') : null,
        card({ padded: false, body: emptyState({ icon: 'upload', title: 'No Opening Balances Yet', text: `Fill the template with each account's balance in ${fund.name}, debits and credits equal, and upload it. It is checked before anything is loaded.` }) }),
      ])
    );
  }

  function openUpload() {
    const input = h('input', { type: 'file', accept: '.xlsx', className: 'sr-only', id: 'opening-file', onChange: () => { if (input.files[0]) check(input.files[0]); } });
    const state = h('span', { className: 'text-sm text-muted-foreground', text: 'Excel file in the template’s layout: account number, debit, credit' });
    const zone = h('label', { for: 'opening-file', className: 'flex cursor-pointer flex-col items-center gap-2 rounded-card border-2 border-dashed border-border bg-subtle/60 px-4 py-10 text-center hover:border-brand focus-within:ring-4 focus-within:ring-ring/15' }, [icon('upload', 'icon h-6 w-6 text-brand'), h('b', { className: 'text-sm font-semibold', text: 'Choose a File, or Drop It Here' }), state, input]);
    zone.addEventListener('dragover', (e) => e.preventDefault());
    zone.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) check(e.dataTransfer.files[0]); });
    const dlg = openDialog({ title: 'Open Balance Application Upload', size: 'lg', body: zone });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() })]);

    async function check(file) {
      state.textContent = `Checking ${file.name}`;
      const { done, error } = await attempt([], () => api.upload('/api/opening/check', formOf(file)));
      input.value = '';
      if (error) { state.textContent = error.message; return; }
      dlg.close();
      showResult(file, done.data);
    }
  }
  const formOf = (file) => { const f = new FormData(); f.append('file', file); return f; };

  function showResult(file, r) {
    if (!r.ok) {
      const dlg = openDialog({
        title: 'Check Result', size: 'lg',
        body: h('div', { className: 'space-y-4' }, [
          note(`The file has ${plural(r.errorCount, 'mistake')}, so nothing was saved. Correct it and upload it again.`, 'error'),
          lineTable({
            columns: [{ label: 'Row', render: (e) => e.row }, { label: 'Code', render: (e) => mono(e.account) }, { label: 'What Is Wrong', render: (e) => e.wrong }],
            rows: r.errors, phone: (e) => ({ title: e.wrong, subtitle: [e.row === 'Total' ? 'Total' : e.row && `Row ${e.row}`, e.account].filter(Boolean).join(' · ') }),
          }),
          r.errorCount > r.errors.length ? h('p', { className: 'text-sm text-muted-foreground', text: `The first ${r.errors.length} are shown.` }) : null,
        ]),
      });
      dlg.setFooter([button({ label: 'Close', onClick: () => dlg.close() }), button({ label: 'Upload Again', icon: 'upload', variant: 'primary', onClick: () => { dlg.close(); openUpload(); } })]);
      return;
    }
    const dlg = openDialog({
      title: 'Check Result', size: '2xl',
      body: h('div', { className: 'space-y-4' }, [
        note(`${plural(r.count, 'row')} read, no mistakes. Debits equal credits. Nothing is loaded until it is approved.`, 'success'),
        documentLines(r.rows, { debit: r.total, credit: r.total }, { opening: true }),
        r.count > r.rows.length ? h('p', { className: 'text-sm text-muted-foreground', text: `The first ${r.rows.length} are shown; the totals are of the whole file.` }) : null,
      ]),
    });
    const go = button({
      label: 'Send for Approval', icon: 'check', variant: 'primary',
      onClick: async () => {
        const { error } = await attempt(go, () => api.upload('/api/opening', formOf(file)));
        if (error) return;
        dlg.close();
        toast('Opening balances sent for approval.');
        await load();
      },
    });
    dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), go]);
  }
}
