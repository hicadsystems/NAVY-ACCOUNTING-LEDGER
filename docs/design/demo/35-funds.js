/*
 * Funds: each with its own books and open month, the accounts postings use, and the fund's interest rates.
 * The signed-in person works in one fund at a time, chosen at sign-in and changed from the top bar.
 */
const FUND_ACCOUNTS = [['contribution', 'Fund Account', 'main'], ['loan', 'Members’ Loan Account', 'main'], ['bank', 'Bank Account'], ['trustee', 'NHQ Trustee Account'], ['income', 'Income Account'], ['interest', 'Interest Account'], ['surplus', 'Surplus Account']];
const acctText = (code) => {
  if (!code) return '';
  const main = BOOK.mains.find((m) => m.code === code);
  return main ? `${code} ${main.name}` : `${code} ${BOOK.acctName(code)}`;
};

// the School's fund keeps no member accounts: its students have accounts of their own
const fundControl = (f) => (f.contribution ? `Contributions ${f.contribution}` : f.loan ? `Loans ${f.loan}` : 'None');
// the old form's accounts in its order (income, interest, fund, NHQ trustee), then what is new
const fundAccounts = () => ['income', 'interest', 'contribution', 'trustee', 'loan', 'bank', 'surplus'].map((k) => FUND_ACCOUNTS.find(([x]) => x === k));
const processingMonth = (f) => period.label(f.openPeriod).split(' ')[0];
function viewFunds() {
  const rows = rowsOr(BOOK.funds).filter((f) => matches('funds', f.id, f.name)).map((f) => ({ ...f, id: f.id }));
  return pageHeader('Fund Type', 'Each fund keeps its own books and open month', (isEmpty() ? '' : b('Print', 'blue', 'data-act="funds-print"', 'printer')) + bIf('accounts.funds', 'add', 'Create Fund Type', 'primary', 'data-act="fund-add"', 'plus'))
    + toolbar('funds', 'Search funds', rows.length, ['fund', 'funds'])
    + list('funds', {
      rows, act: 'fund-open', emptyIcon: 'database', emptyTitle: 'No Funds', emptyText: 'Add the first fund.',
      columns: [['Code', (f) => `<span class="font-mono text-xs">${f.id}</span>`], ['Description', (f) => `${esc(f.name)}${f.id === state.fund ? ` ${pill('In View', 'info')}` : ''}`], ['Start Date', (f) => dmy(f.started)], ['Processing Month', (f) => processingMonth(f)], ['Processing Year', (f) => f.openPeriod.slice(0, 4)], ['Member Accounts', (f) => fundControl(f)], ['Status', (f) => statusPill(f.active)]],
      card: (f) => ({ title: f.name, subtitle: `${f.id} · open month ${period.label(f.openPeriod)}`, aside: f.id === state.fund ? pill('In View', 'info') : statusPill(f.active) }),
    });
}

function fundDialog(f) {
  const rates = BOOK.fundRates.filter((r) => r.fund === f.id).sort((a, b2) => b2.period.localeCompare(a.period));
  const rateTable = rates.length ? lineTable({ columns: [['From', (r) => period.label(r.period)], ['Interest', (r) => esc(r.interest)], ['Rate % a Year', (r) => r.rate, 'num']], rows: rates, phone: (r) => ({ title: r.interest, subtitle: `From ${period.label(r.period)}`, amounts: [['Rate % a Year', r.rate]] }) }) : `<p class="text-sm text-muted-foreground">No rate is recorded for this fund.</p>`;
  openDialog({
    title: f.name, size: 'lg',
    body: `<div class="space-y-4">${facts([['Code', f.id], ['Description', f.name], ['Start Date', dmy(f.started)], ['Processing Month', processingMonth(f)], ['Processing Year', f.openPeriod.slice(0, 4)], ...fundAccounts().map(([k, label]) => [label, acctText(f[k])]), ...(f.contribution ? [['Contributions Are Collected', f.how === 'year' ? `Once a year, usually from ${monthWord(f.usual)}` : 'Every month']] : [])])}
      <div class="flex flex-wrap items-center gap-2"><h3 class="flex-1 text-sm font-semibold text-brand">Interest Rates</h3>${bIf('accounts.funds', 'edit', 'Add Rate', 'ghost', `data-act="rate-add" data-id="${f.id}"`, 'plus')}</div>${rateTable}
      ${waitingLine('Waiting for an answer: what these rates are used for. They are kept here as the old system keeps them.')}</div>`,
    foot: (f.id === state.fund ? '' : b('Work in This Fund', 'outline', `data-act="fund-set" data-id="${f.id}"`)) + bIf('accounts.funds', 'edit', 'Edit', 'primary', `data-act="fund-edit" data-id="${f.id}"`, 'pencil') || cancel('Close'),
  });
}
function fundForm(f, error = '') {
  const accounts = BOOK.accounts.map((a) => [a.code, `${a.code} ${a.name}`]);
  const mains = BOOK.mains.filter((m) => m.code[0] === '1' || m.code[0] === '2').map((m) => [m.code, `${m.code} ${m.name}`]);
  openDialog({
    title: f ? 'Edit Fund Type' : 'Create Fund Type', size: 'lg',
    body: `<form class="grid grid-cols-2 gap-4 phone:grid-cols-1" novalidate>${error ? `<div class="col-span-2 phone:col-span-1">${warnLine(error, 'error')}</div>` : ''}
      ${f ? facts([['Code', f.id]]) : field('Code *', input('code', '', 'maxlength="3"'), { hint: 'Three letters.' })}
      ${field('Description *', input('name', f ? f.name : ''))}
      ${f ? '' : field('Processing Month and Year *', optionsSelect('start', monthOptions(['202612', '202701']), '202612', null))}
      ${fundAccounts().map(([k, label, kind]) => field(`${label}${k === 'contribution' || k === 'loan' ? '' : ' *'}`, optionsSelect(k, kind === 'main' ? mains : accounts, f ? f[k] : ''), { hint: k === 'contribution' ? 'The members’ contribution account: give this one, or the loan account.' : '' })).join('')}
      ${field('Contributions Are Collected', optionsSelect('how', [['month', 'Every Month'], ['year', 'Once a Year']], f && f.how === 'year' ? 'year' : 'month', null), { hint: 'Once a year: in whichever month the money comes, and nobody is missing before it does.' })}
      ${field('Usually Expected From', optionsSelect('usual', Array.from({ length: 12 }, (_, i) => [String(i + 1), monthWord(i + 1)]), String((f && f.usual) || 6), null), { hint: 'For once a year. From this month on, a year with no collection yet says so.' })}</form>`,
    foot: cancel() + b('Save', 'primary', `data-act="fund-save" data-id="${f ? f.id : ''}"`, 'check'),
  });
}

Object.assign(PART_ACT, {
  'fund-open': (el) => fundDialog(BOOK.fund(el.dataset.id)),
  'fund-add': () => fundForm(null),
  'fund-edit': (el) => fundForm(BOOK.fund(el.dataset.id)),
  'fund-save': (el) => {
    const f = BOOK.fund(el.dataset.id);
    const head = { name: dlgValue('name'), ...Object.fromEntries(FUND_ACCOUNTS.map(([k]) => [k, dlgValue(k)])), how: dlgValue('how'), usual: Number(dlgValue('usual')) };
    const code = f ? f.id : dlgValue('code').toUpperCase();
    if (!code || !head.name || (!head.contribution && !head.loan && code !== SCHOOL_FUND) || FUND_ACCOUNTS.slice(2).some(([k]) => !head[k] && !(k === 'trustee' && code === SCHOOL_FUND))) { fundForm(f, 'Fill in every field marked *, and a contribution or loan account.'); return; }
    if (!f && BOOK.fund(code)) { fundForm(null, `${code} is already a fund.`); return; }
    if (f) Object.assign(f, head);
    else {
      BOOK.funds.push({ id: code, started: TODAY, openPeriod: dlgValue('start'), active: true, ...head });
      BOOK.periods[code] = [];
    }
    changed(`${head.name} saved.`);
  },
  'rate-add': (el) => {
    const f = BOOK.fund(el.dataset.id);
    openDialog({
      title: `Add Rate, ${f.name}`, size: 'sm',
      body: `<form class="grid gap-4" novalidate><p id="rate-error" class="hidden text-xs font-medium text-error" role="alert">Fill in every field; the rate is a number.</p>${field('From *', optionsSelect('from', monthOptions(['202612', '202701']), '202701', null))}${field('Interest *', input('interest', ''))}${field('Rate % a Year *', input('rate', '', 'inputmode="decimal"'))}</form>`,
      foot: cancel() + b('Save', 'primary', `data-act="rate-save" data-id="${f.id}"`, 'check'),
    });
  },
  'rate-save': (el) => {
    const row = { fund: el.dataset.id, period: dlgValue('from'), interest: dlgValue('interest'), rate: dlgValue('rate') };
    if (!row.interest || !/^\d{1,3}(\.\d{1,4})?$/.test(row.rate)) { document.getElementById('rate-error').classList.remove('hidden'); return; }
    BOOK.fundRates.push(row);
    fundDialog(BOOK.fund(row.fund));
    toast('Rate added.');
  },
});

PART_ACT['funds-print'] = () => printList('Fund Type', [['Code', 'code'], ['Description'], ['Start Date'], ['Processing Month'], ['Processing Year'], ['Member Accounts']], BOOK.funds.map((f) => [f.id, f.name, dmy(f.started), processingMonth(f), f.openPeriod.slice(0, 4), fundControl(f)]));
