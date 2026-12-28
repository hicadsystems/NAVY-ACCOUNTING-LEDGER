/*
 * Loan types, their rate from a date, the limit of each rank; and the loan reports: receivables, the summary by
 * batch, loans behind, the position of each loan account, the register report and the batch list.
 */
const rateSets = (type) => BOOK.loanRates.filter((r) => r.type === type).sort((a, c) => c.from.localeCompare(a.from));
const ratePill = (r) => (r.status === 'waiting' ? pill('Waiting for Approval', 'warning') : r.status === 'rejected' ? pill('Rejected', 'error') : r === rateOn(BOOK, r.type, TODAY) ? pill('In Force', 'success') : r.from > TODAY ? pill('To Come', 'info') : pill('Past', 'neutral'));

function viewLoanTypes() {
  const types = rowsOr(LOAN_TYPES);
  const waitingRates = isEmpty() ? [] : BOOK.loanRates.filter((r) => r.status === 'waiting');
  const waitingLimits = isEmpty() ? [] : (BOOK.limitChanges || []).filter((r) => r.status === 'waiting');
  const tabs = [['types', 'Loan Type'], ['rates', 'Review Loan Type', waitingRates.length], ['limits', 'Loan Per Rank', waitingLimits.length]];
  const tab = tabNow('setupTab', tabs);
  const actions = tab === 'types' ? bIf('loans.types', 'add', 'Create Loan Type', 'primary', 'data-act="type-edit"', 'plus') + (types.length ? b('Print List', 'blue', 'data-act="types-print"', 'printer') : '')
    : tab === 'rates' ? bIf('loans.types', 'add', 'Review Loan Type', 'primary', 'data-act="rate-new"', 'plus')
      : bIf('loans.types', 'edit', 'Change Loan Per Rank', 'primary', 'data-act="limits-edit"', 'pencil') + b('Print', 'blue', 'data-act="limits-print"', 'printer');
  let body = '';
  if (tab === 'types') {
    body = list('loanTypes', {
      rows: types.map((t) => ({ id: t.code, t })), act: 'type-open', emptyIcon: 'hand-coins', emptyTitle: 'No Loan Types',
      // the old Loan Type List: Code, Description, Tenure, Fund Type, Interest, Loan, Income and Interest Accounts
      columns: [['Code', (r) => mono(r.t.code)], ['Description', (r) => esc(r.t.name)], ['Tenure (Months)', (r) => String(r.t.months), NUM], ['Fund Type', (r) => esc(fundName(r.t.fund))], ['Interest', (r) => (rateOn(BOOK, r.t.code, TODAY) ? rateText(rateOn(BOOK, r.t.code, TODAY).rate) : 'N/A'), NUM], ['Loan Account', (r) => mono(r.t.control)], ['Income Account', (r) => mono(r.t.income)], ['Interest Account', (r) => mono(BOOK.fund(r.t.fund).interest)], ['Status', (r) => statusPill(r.t.active)]],
      card: (r) => ({ title: r.t.name, subtitle: `${fundName(r.t.fund)} · ${r.t.months} months · ${rateOn(BOOK, r.t.code, TODAY) ? rateText(rateOn(BOOK, r.t.code, TODAY).rate) : 'no rate'}`, aside: statusPill(r.t.active) }),
    });
  } else if (tab === 'rates') {
    body = `${waitingRates.map((r) => `<div class="mb-4 space-y-2 rounded-card border border-warning/40 bg-warning-soft p-4"><p class="text-sm font-semibold text-warning">${esc(loanType(r.type).name)}: ${rateText(r.rate)} from ${dmy(r.from)} is waiting for approval</p><p class="text-sm text-warning">Entered by ${esc(userName(r.enteredBy))} on ${dmy(r.enteredOn)}.${ownEntry(r) ? ` ${OWN_TEXT}` : ''}</p><div class="flex flex-wrap justify-end gap-2">${decide('loans.types', r, false, `data-act="rate-approve" data-id="${r.id}"`, `data-act="rate-reject" data-id="${r.id}"`)}</div></div>`).join('')}
      <div class="grid grid-cols-3 items-start gap-4 phone:grid-cols-1">${types.map((t) => panel(t.name, rateSets(t.code).map((r) => `<div class="flex items-center gap-3 border-b border-border px-4 py-2.5 last:border-0"><span class="min-w-0 flex-1"><b class="block text-sm font-semibold">${rateText(r.rate)} from ${dmy(r.from)}</b><span class="block text-xs text-muted-foreground">Entered by ${esc(userName(r.enteredBy))}</span></span>${ratePill(r)}</div>`).join(''), { pad: false })).join('') || `<div class="${CARD}">${empty('sliders-horizontal', 'No Rates')}</div>`}</div>
      <div class="mt-4">${openRule('LN3', 'A loan takes the rate in force on its effective date. The old system also uses the loan type’s own rate (the schedule and the batch file) and, on the card, a rate picked by year.')}</div>`;
  } else {
    body = `${waitingLimits.map((c) => `<div class="mb-4 space-y-2 rounded-card border border-warning/40 bg-warning-soft p-4"><p class="text-sm font-semibold text-warning">New ${esc(loanType(c.type).name)} limits are waiting for approval</p><p class="text-sm text-warning">Entered by ${esc(userName(c.enteredBy))} on ${dmy(c.enteredOn)}.${ownEntry(c) ? ` ${OWN_TEXT}` : ''}</p><div class="flex flex-wrap justify-end gap-2">${decide('loans.types', c, false, `data-act="limits-approve" data-id="${c.id}"`, `data-act="limits-reject" data-id="${c.id}"`)}</div></div>`).join('')}
      ${panel('The Most Each Rank May Borrow', lineTable({
        columns: [['Rank', (r) => esc(r[0])], ...LOAN_TYPES.map((t) => [`${t.name} (₦)`, (r) => amount(limitFor(BOOK, t.code, r[1])) || '-', 'num'])],
        rows: isEmpty() ? [] : RANKS, none: 'No limits set.', phone: (r) => ({ title: r[0], amounts: LOAN_TYPES.map((t) => [t.name, amount(limitFor(BOOK, t.code, r[1])) || '-']) }),
      }))}
      <div class="mt-4">${openRule('LN13', 'The old limits are numbered by rank: OS to Admiral, then Contract and Retired. Midshipman is not among them, and what Contract and Retired cover is not known.')}</div>`;
  }
  return pageHeader('Loan Type', 'What may be borrowed, at what rate and how much by rank', actions) + inTabs('setupTab', tabs) + body;
}

function typeDialog(t) {
  const used = BOOK.loans.some((l) => l.type === t.code);
  openDialog({
    title: t.name, size: 'md',
    body: facts([['Code', t.code], ['Description', t.name], ['Fund Type', fundName(t.fund)], ['Tenure (Months)', String(t.months)], ['Interest', rateOn(BOOK, t.code, TODAY) ? rateText(rateOn(BOOK, t.code, TODAY).rate) : ''], ['Income Account', `${t.income} · ${BOOK.acctName(t.income)}`], ['Interest Account', acctText(BOOK.fund(t.fund).interest)], ['Loan Account', `${t.control} · ${BOOK.mains.find((m) => m.code === t.control).name}`], ['NHQ Trustee Account', BOOK.acctName(BOOK.fund(t.fund).trustee)], ['Bank Account', BOOK.acctName(BOOK.fund(t.fund).bank)], ['In Use', used ? 'Yes' : 'No']]),
    foot: cancel('Close') + bIf('loans.types', 'edit', t.active ? 'Stop Using' : 'Use Again', 'outline', `data-act="type-toggle" data-id="${t.code}"`, t.active ? 'lock' : 'check') + bIf('loans.types', 'edit', 'Edit', 'primary', `data-act="type-edit" data-id="${t.code}"`, 'pencil'),
  });
}
function typeForm(code = '', error = '') {
  const t = code ? loanType(code) : null;
  openDialog({
    title: t ? `Edit ${t.name}` : 'Create Loan Type', size: 'md',
    body: `<form class="space-y-3" novalidate><div id="ty-error">${error ? warnLine(error, 'error') : ''}</div>
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">
        ${field('Code *', input('ty-code', t ? t.code : '', t ? 'disabled' : 'maxlength="6"'))}
        ${field('Description *', input('ty-name', t ? t.name : ''))}
        ${field('Fund Type *', optionsSelect('ty-fund', lendingFunds().map((f) => [f.id, f.name]), t ? t.fund : '', '-- Select --'))}
        ${field('Tenure (Months) *', input('ty-months', t ? String(t.months) : '', 'inputmode="numeric"'))}
      </div>
      <p class="text-xs text-muted-foreground">The income, interest, loan and NHQ trustee accounts are those of the fund type. A loan already entered keeps its own months and rate.</p></form>`,
    foot: cancel() + b('Save', 'primary', `data-act="type-save" data-id="${code}"`, 'check'),
  });
}
function rateForm(error = '', values = {}) {
  openDialog({
    title: 'Review Loan Type', size: 'sm',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      ${field('Loan Type *', optionsSelect('rt-type', LOAN_TYPES.map((t) => [t.code, t.name]), values.type || ''))}
      ${field('Interest (Per Cent) *', input('rt-rate', values.rate || '', 'inputmode="decimal"'), { hint: 'Once on the whole amount.' })}
      ${field('Review Date *', input('rt-from', values.from || '01/01/2027', 'placeholder="dd/mm/yyyy"'), { hint: 'The rate takes effect from this date.' })}
      <p class="text-xs text-muted-foreground">A second person approves it before it applies.</p></form>`,
    foot: cancel() + b('Send for Approval', 'primary', 'data-act="rate-save"', 'check'),
  });
}
function limitsForm(type = 'WL', error = '') {
  openDialog({
    title: 'Loan Per Rank', size: 'lg',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      ${field('Loan Type *', optionsSelect('lm-type', LOAN_TYPES.map((t) => [t.code, t.name]), type, null, 'data-then="limits-type"'), { cls: 'max-w-xs' })}
      <div class="grid grid-cols-3 gap-3 phone:grid-cols-2">${RANKS.map((r) => field(r[0], input(`lm-${r[1]}`, money.toDecimal(limitFor(BOOK, type, r[1])), 'inputmode="decimal"'))).join('')}</div></form>`,
    foot: cancel() + b('Send for Approval', 'primary', 'data-act="limits-save"', 'check'),
  });
}
const ranksTable = () => RANKS.map((r) => [r[0], ...LOAN_TYPES.map((t) => amount(limitFor(BOOK, t.code, r[1])) || '-')]);

// ---- reports --------------------------------------------------------------------------------------------
const LOAN_REPORTS = [['receivables', 'Receivable List'], ['summary', 'Loan Summary'], ['behind', 'Behind'], ['position', 'Loan Position'], ['register', 'Loan Register'], ['batch', 'Batch List']];
const batchesOf = (type) => [...new Set(BOOK.loans.filter((l) => l.batch && (!type || l.type === type)).map((l) => l.batch))].sort();
function loanReportData() {
  const tab = tabNow('lrTab', LOAN_REPORTS);
  const type = state.ui.lrType || '';
  const batch = state.ui.lrBatch || '';
  const rows = [];
  if (tab === 'receivables') {
    const list_ = rowsOr(receivables(BOOK, { type, batch, outstanding: state.ui.lrOnly === 'yes' }));
    const columns = [['Full Name', (r) => two(memberName(r.member), `${r.member.svc} · ${r.member.rank}`)], ['Principal (₦)', (r) => amount(r.principal), NUM], ['Interest (₦)', (r) => amount(r.interest) || '0.00', NUM], ['Total Loan Amount (₦)', (r) => amount(r.total), NUM], ['Tenure', (r) => String(r.months), NUM], ['Monthly Deduction (₦)', (r) => amount(r.monthly), NUM], ['No of Months Paid', (r) => String(r.paid), NUM], ['Total Loan Repayment (₦)', (r) => amount(r.repaid) || '0.00', NUM], ['No of Months Outstanding', (r) => String(r.left), NUM], ['Outstanding Repayment (₦)', (r) => amount(r.balance) || '0.00', NUM]];
    return { tab, type, batch, columns, rows: list_.map((r) => ({ ...r, id: String(r.loan.id) })), foot: ['Total', amount(sum(list_, (r) => r.principal)), amount(sum(list_, (r) => r.interest)) || '0.00', amount(sum(list_, (r) => r.total)), '', '', '', amount(sum(list_, (r) => r.repaid)) || '0.00', '', amount(sum(list_, (r) => r.balance)) || '0.00'], act: 'loan-open' };
  }
  if (tab === 'summary') {
    const year = state.ui.lrYear || '2026';
    const list_ = rowsOr(loanSummary(BOOK, year, type));
    const columns = [['Batch No', (r) => mono(r.batch)], ['Effective Date', (r) => dmy(r.effective)], ['Tenure', (r) => String(r.months), NUM], ['Current Count', (r) => String(r.elapsed), NUM], ['No of People', (r) => String(r.people), NUM], ['Total Loan (₦)', (r) => amount(r.total), NUM], ['Expected Payment to Date (₦)', (r) => amount(r.expected), NUM], ['Current Year Payment (₦)', (r) => amount(r.year) || '0.00', NUM], ['Cumulative Payment to Date (₦)', (r) => amount(r.paid) || '0.00', NUM], ['Discrepancy (₦)', (r) => amount(r.difference) || '0.00', NUM]];
    return { tab, type, year, columns, rows: list_.map((r) => ({ ...r, id: r.batch })), foot: ['Total', '', '', '', String(list_.reduce((n, r) => n + r.people, 0)), amount(sum(list_, (r) => r.total)), amount(sum(list_, (r) => r.expected)), amount(sum(list_, (r) => r.year)) || '0.00', amount(sum(list_, (r) => r.paid)) || '0.00', amount(sum(list_, (r) => r.difference)) || '0.00'], act: 'lr-batch' };
  }
  if (tab === 'behind') {
    BOOK.loans.filter((l) => l.status === 'paid' && (!type || l.type === type)).forEach((l) => {
      const s = loanState(BOOK, l);
      const elapsed = Math.max(0, Math.min(l.months, monthsBetween(l.from, BOOK.fund(l.fund).openPeriod)));
      if (BigInt(s.monthsPaid) < BigInt(elapsed)) rows.push({ id: String(l.id), loan: l, member: BOOK.member(l.member), paid: s.monthsPaid, elapsed, behind: s.balance });
    });
    const columns = [['Service Number', (r) => mono(r.member.svc)], ['Full Name', (r) => esc(memberName(r.member))], ['Loan Type', (r) => two(loanType(r.loan.type).name, r.loan.batch ? `Batch ${r.loan.batch}` : '')], ['Tenure (Months)', (r) => String(r.loan.months), NUM], ['Amount (₦)', (r) => amount(r.loan.amount), NUM], ['Count', (r) => String(r.paid), NUM], ['Effective Date', (r) => dmy(r.loan.effective)], ['Months Due', (r) => String(r.elapsed), NUM], ['Owed (₦)', (r) => amount(r.behind), NUM]];
    return { tab, type, columns, rows: rowsOr(rows), act: 'loan-repayments' };
  }
  if (tab === 'position') {
    const control = state.ui.lrControl || '1310';
    const list_ = rowsOr(loanPosition(BOOK, control));
    const columns = [['Code', (r) => mono(r.code)], ['Description', (r) => esc(r.name)], ['Balance (₦)', (r) => sided(r.balance), NUM]];
    return { tab, control, columns, rows: list_.map((r) => ({ ...r, id: r.acct })), foot: ['Total', '', sided(sum(list_, (r) => r.balance))], act: 'lr-account' };
  }
  if (tab === 'register') {
    const status = state.ui.lrStatus || '';
    const from = dmyToIso(state.ui.lrFrom || '01/01/2025');
    const to = dmyToIso(state.ui.lrTo || dmy(TODAY));
    const list_ = rowsOr(BOOK.loans.filter((l) => (!status || l.status === status) && (!type || l.type === type) && l.applied >= from && l.applied <= to));
    const columns = [['Service Number', (r) => mono(BOOK.member(r.member).svc)], ['Full Name', (r) => esc(memberName(BOOK.member(r.member)))], ['Loan Type', (r) => esc(loanType(r.type).name)], ['Tenure (Months)', (r) => String(r.months), NUM], ['Amount (₦)', (r) => amount(r.amount), NUM], ['Remarks', (r) => `<span class="block max-w-[12rem] truncate">${esc(r.remarks || 'N/A')}</span>`], ['Status', (r) => loanPill(r)], ['Entered', (r) => dmy(r.applied)]];
    return { tab, type, status, columns, rows: list_.map((r) => ({ ...r, id: String(r.id) })), foot: ['Total', '', '', '', amount(sum(list_, (r) => r.amount)), '', '', ''], act: 'loan-open' };
  }
  const chosen = batch || batchesOf(type)[batchesOf(type).length - 1] || '';
  const list_ = rowsOr(BOOK.loans.filter((l) => l.batch === chosen)).map((l) => ({ id: String(l.id), loan: l, member: BOOK.member(l.member) })).sort((a, c) => RANKS.findIndex((r) => r[1] === c.member.rank) - RANKS.findIndex((r) => r[1] === a.member.rank));
  const columns = [['Rank', (r) => esc(r.member.rank)], ['Service Number', (r) => mono(r.member.svc)], ['Full Name', (r) => esc(memberName(r.member))], ['Amount (₦)', (r) => amount(r.loan.amount), NUM], ['Status', (r) => loanPill(r.loan)], ['Loan Type', (r) => esc(loanType(r.loan.type).name)]];
  return { tab, type, batch: chosen, columns, rows: list_, foot: ['Total', '', '', amount(sum(list_, (r) => r.loan.amount)), '', ''], act: 'loan-open' };
}
const LOAN_REPORT_NOTE = {
  receivables: ['LN9', 'Months paid and the amount repaid are what the money received covers. The old list multiplied the months paid on the record, not the receipts.'],
  summary: ['LN3', 'Expected to date is the monthly figure times the months since the batch’s effective date. The old summary counted a loan twice when its type had two rates.'],
  position: ['A7', 'Balances as the ledger has them, with their side. The old printout left out the opening balance and the sign.'],
};
function viewLoanReports() {
  const d = loanReportData();
  // the old filters first, in the old order: Batch then Loan Type; Year then Loan Type
  const filters = [
    d.tab === 'receivables' ? picker('lrBatch', [['', 'All Batches'], ...batchesOf(d.type).map((x) => [x, x])], d.batch, 'Batch') : '',
    d.tab === 'batch' ? picker('lrBatch', batchesOf(d.type).map((x) => [x, x]), d.batch, 'Batch') : '',
    d.tab === 'summary' ? picker('lrYear', [['2026', '2026'], ['2025', '2025']], d.year, 'Year', 'w-32') : '',
    d.tab === 'position' ? picker('lrControl', [['1310', 'Welfare Loans'], ['1320', 'Car Refurbishing Loans']], d.control, 'Loan Account') : picker('lrType', [['', 'All Types'], ...LOAN_TYPES.map((t) => [t.code, t.name])], d.type, 'Loan Type'),
    d.tab === 'receivables' ? picker('lrOnly', [['', 'No'], ['yes', 'Yes']], state.ui.lrOnly || '', 'Only Outstanding') : '',
    d.tab === 'register' ? picker('lrStatus', [['', 'All Statuses'], ...Object.entries(LOAN_STATUS).map(([k, v]) => [k, v.label])], d.status, 'Status')
      + `<div class="w-36 min-w-0 phone:w-full"><label class="${LABEL}">From</label><input data-ui="lrFrom" name="ui-lrFrom" value="${esc(state.ui.lrFrom || '01/01/2025')}" class="${INPUT}" placeholder="dd/mm/yyyy" /></div><div class="w-36 min-w-0 phone:w-full"><label class="${LABEL}">To</label><input data-ui="lrTo" name="ui-lrTo" value="${esc(state.ui.lrTo || dmy(TODAY))}" class="${INPUT}" placeholder="dd/mm/yyyy" /></div>` : '',
  ].join('');
  const nt = LOAN_REPORT_NOTE[d.tab];
  return pageHeader('Loan Reports', 'Receivable list, loan summary and position, batch list and register', d.rows.length ? b('Print', 'blue', 'data-act="lr-print"', 'printer') + b('Excel', 'outline', 'data-act="download" data-what="the report as a spreadsheet"', 'download') : '')
    + inTabs('lrTab', LOAN_REPORTS)
    + filterRow(filters)
    + list('loanReport', {
      rows: d.rows, act: d.act, emptyIcon: 'chart-column', emptyTitle: 'Nothing to Show', emptyText: d.tab === 'behind' ? 'No loan is behind.' : 'No loan fits what is chosen.',
      columns: d.columns,
      card: (r) => {
        const cells = d.columns.map((c) => [c[0], c[1](r)]);
        const m = r.member || (r.id && r.member !== undefined ? BOOK.member(r.member) : null);
        const title = d.tab === 'summary' ? r.batch : d.tab === 'position' ? r.name : d.tab === 'register' ? memberName(BOOK.member(r.member)) : memberName(m);
        const figure = d.tab === 'receivables' ? `owes ${amount(r.balance) || '0.00'} of ${amount(r.total)}` : d.tab === 'summary' ? `${r.people} people · paid ${amount(r.paid) || '0.00'} of ${amount(r.total)}` : d.tab === 'position' ? sided(r.balance) : d.tab === 'behind' ? `${r.paid} of ${r.elapsed} months paid` : d.tab === 'register' ? naira(r.amount) : naira(r.loan.amount);
        return { title, subtitle: `${d.tab === 'position' ? r.code : d.tab === 'summary' ? dmy(r.effective) : cells[0][0] === 'Rank' ? r.member.svc : ''}${d.tab === 'position' || d.tab === 'summary' || cells[0][0] === 'Rank' ? ' · ' : ''}${figure}`, aside: '' };
      },
    })
    + (d.foot && d.rows.length ? `<div class="mt-3 flex flex-wrap gap-x-6 gap-y-1 rounded-card bg-subtle/70 px-4 py-3 text-sm font-semibold">${d.columns.map((c, i) => (d.foot[i] && d.foot[i] !== 'Total' ? `<span><span class="font-normal text-muted-foreground">${esc(c[0])}</span> <span class="tabular-nums">${d.foot[i]}</span></span>` : '')).join('')}</div>` : '')
    + (nt ? `<div class="mt-4">${openRule(nt[0], nt[1])}</div>` : '');
}

Object.assign(PART_ACT, {
  'type-open': (el) => typeDialog(loanType(el.dataset.id)),
  'type-edit': (el) => typeForm(el.dataset.id || ''),
  'type-save': (el) => {
    const code = el.dataset.id || dlgValue('ty-code').toUpperCase();
    const name = dlgValue('ty-name');
    const fund = dlgValue('ty-fund');
    const months = dlgValue('ty-months');
    const error = !code ? 'Give the code.' : !el.dataset.id && loanType(code) ? 'That code is already used.' : !name ? 'Give the description.' : !fund ? 'Choose the fund type.' : !/^[1-9]\d{0,2}$/.test(months) ? 'Give the tenure as a whole number of months.' : '';
    if (error) { dialogError('ty-error', error); return; }
    const more = { code, name, fund, months: Number.parseInt(months, 10), control: BOOK.fund(fund).loan, income: '4020-0001' };
    if (el.dataset.id) Object.assign(loanType(code), more);
    else { LOAN_TYPES.push({ ...more, active: true }); BOOK.loanLimits.push({ type: code, amounts: {} }); }
    changed('Loan type saved.');
  },
  'type-toggle': (el) => { const t = loanType(el.dataset.id); t.active = !t.active; changed(t.active ? `${t.name} can be applied for again.` : `${t.name} takes no new applications.`); },
  'types-print': () => printList('Loan Type', [['Code', 'code'], ['Name'], ['Loan Account', 'code'], ['Tenure', 'num']], LOAN_TYPES.map((t) => [t.code, t.name, t.control, String(t.months)])),
  'rate-new': () => rateForm(),
  'rate-save': () => {
    const values = { type: dlgValue('rt-type'), rate: dlgValue('rt-rate'), from: dlgValue('rt-from') };
    const from = dmyToIso(values.from);
    const error = !values.type ? 'Choose the loan type.' : !/^\d{1,2}(\.\d{1,2})?$/.test(values.rate) ? 'Give the rate as a number, up to two decimals.' : !from ? 'Give the date as dd/mm/yyyy.' : BOOK.loanRates.some((r) => r.type === values.type && r.from === from && r.status !== 'rejected') ? 'This type already has a rate from that date.' : '';
    if (error) { rateForm(error, values); return; }
    BOOK.loanRates.push({ id: BOOK.loanRates.length + 1, type: values.type, from, rate: values.rate, status: 'waiting', enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '' });
    changed('New rate sent for approval.');
  },
  'rate-approve': (el) => { const r = BOOK.loanRates.find((x) => x.id === Number(el.dataset.id)); confirmIdentity(`Approve ${rateText(r.rate)} on ${loanType(r.type).name} from ${dmy(r.from)}.`, 'Approve', () => { Object.assign(r, { status: 'approved', approvedBy: ME.username, approvedOn: TODAY }); changed('Rate approved.'); }); },
  'rate-reject': (el) => { const r = BOOK.loanRates.find((x) => x.id === Number(el.dataset.id)); askReason('Reject Rate', 'The rate in force stays.', 'Reject', (reason) => { Object.assign(r, { status: 'rejected', reason }); changed('Rate rejected.', 'info'); }); },
  'limits-edit': () => limitsForm(),
  'limits-type': (el) => limitsForm(el.value),
  'limits-save': () => {
    const type = dlgValue('lm-type');
    const values = RANKS.map((r) => [r[1], safeKobo(dlgValue(`lm-${r[1]}`))]);
    if (values.some(([, v]) => v === null)) { limitsForm(type, 'A limit is not an amount. Use 0 for a rank that may not borrow.'); return; }
    BOOK.limitChanges = BOOK.limitChanges || [];
    BOOK.limitChanges.push({ id: BOOK.limitChanges.length + 1, type, amounts: Object.fromEntries(values), status: 'waiting', enteredBy: ME.username, enteredOn: TODAY });
    state.ui.setupTab = 'limits';
    changed('New limits sent for approval.');
  },
  'limits-approve': (el) => { const c = BOOK.limitChanges.find((x) => x.id === Number(el.dataset.id)); confirmIdentity(`Approve the new ${loanType(c.type).name} limits.`, 'Approve', () => { BOOK.loanLimits.find((x) => x.type === c.type).amounts = c.amounts; Object.assign(c, { status: 'approved', approvedBy: ME.username, approvedOn: TODAY }); changed('Limits approved.'); }); },
  'limits-reject': (el) => { const c = BOOK.limitChanges.find((x) => x.id === Number(el.dataset.id)); askReason('Reject Limits', 'The limits in force stay.', 'Reject', (reason) => { Object.assign(c, { status: 'rejected', reason }); changed('Limits rejected.', 'info'); }); },
  'limits-print': () => printList('Loan Per Rank', [['Rank'], ...LOAN_TYPES.map((t) => [t.name, 'num'])], ranksTable()),
  'lr-batch': (el) => { state.ui.lrBatch = el.dataset.id; state.ui.lrTab = 'batch'; render(); },
  'lr-account': (el) => { state.ui.histAcct = el.dataset.id; state.fund = LOAN_TYPES.find((t) => el.dataset.id.startsWith(t.control)).fund; location.hash = '#accounts/history'; },
  'lr-print': () => {
    const d = loanReportData();
    const facts_ = [{ label: 'Report', value: LOAN_REPORTS.find(([k]) => k === d.tab)[1] }, { label: 'Loan Type', value: d.type ? loanType(d.type).name : d.tab === 'position' ? (d.control === '1310' ? 'Welfare Loans' : 'Car Refurbishing Loans') : 'All' }];
    if (d.tab === 'receivables') showPdf('Receivables', ...receivablesData(BOOK, { type: d.type, batch: d.batch, outstanding: state.ui.lrOnly === 'yes' }));
    else if (d.tab === 'batch') showPdf('Batch List', ...batchData(BOOK, d.batch));
    else {
      const text = (html) => { const e = document.createElement('div'); e.innerHTML = html; return [...e.querySelectorAll('span')].length ? [...e.querySelectorAll(':scope > span')].map((x) => x.textContent).join(' · ') : e.textContent; };
      // paper keeps the old headings, which wrote Service No
      printList(LOAN_REPORTS.find(([k]) => k === d.tab)[1], d.columns.map((c) => [c[0].replace(' (₦)', '').replace('Service Number', 'Service No'), c[2] === NUM ? 'num' : 'text']), d.rows.map((r) => d.columns.map((c) => text(c[1](r)))), facts_);
    }
  },
});
