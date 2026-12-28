/*
 * Investments: the register of money-market deposits and shares, placing one, interest, maturity, rolling over
 * or taking back, and what is due soon. Each movement of money waits for a second person and then posts.
 */
const invById = (id) => BOOK.investments.find((i) => i.id === Number(id));
const companyName = (code) => (STOCKS.find((s) => s.code === code) || {}).name || code;
const invName = (i) => (i.kind === 'shares' ? companyName(i.company) : i.bank);
const EVENT_NAME = { interest: 'Interest Received', dividend: 'Dividend Received', withdraw: 'Taken Back', rollover: 'Rolled Over' };
const invPill = (i) => {
  if (i.status === 'waiting') return pill('Waiting for Approval', 'warning');
  if (i.status === 'withdrawn') return pill('Taken Back', 'neutral');
  if (i.status === 'rolled') return pill('Rolled Over', 'neutral');
  if (i.status === 'rejected') return pill('Rejected', 'error');
  if (i.kind === 'money' && daysTo(i.due) < 0) return pill('Past Due', 'error');
  if (i.kind === 'money' && daysTo(i.due) <= 30) return pill('Due Soon', 'warning');
  return pill(i.kind === 'shares' ? 'Held' : 'Running', 'success');
};
const dueText = (i) => (i.kind === 'shares' || !i.due ? '' : i.status !== 'running' ? dmy(i.due) : `${dmy(i.due)} (${daysTo(i.due) < 0 ? `${-daysTo(i.due)} days past` : `${daysTo(i.due)} days`})`);
const wrap = (text, w) => `<span class="block ${w} whitespace-normal">${esc(text)}</span>`;
const openEvent = (i) => BOOK.investEvents.find((e) => e.investment === i.id && e.status === 'waiting');
const investFunds = () => BOOK.funds.filter((f) => BOOK.investments.some((i) => i.fund === f.id));

// the From Date and To Date of the list and its printout; a box left empty does not limit
const investDates = () => ['ivFrom', 'ivTo'].map((k) => dmyToIso(state.ui[k] || '') || '');

function viewInvestments() {
  const funds = investFunds();
  const fund = fundChoice('ivFund', funds);
  const mine = rowsOr(BOOK.investments.filter((i) => !fund || i.fund === fund));
  const groups = { running: (i) => i.status === 'running', soon: (i) => dueSoon(BOOK, fund).includes(i), waiting: (i) => i.status === 'waiting' || !!openEvent(i), closed: (i) => ['withdrawn', 'rolled', 'rejected'].includes(i.status) };
  const tabs = [['running', 'Outstanding Investment'], ['soon', 'Due Soon'], ['waiting', 'Waiting for Approval'], ['closed', 'Closed'], ['all', 'All']].map(([k, t]) => [k, t, k === 'soon' || k === 'waiting' ? mine.filter(groups[k]).length : 0]);
  const tab = tabNow('ivTab', tabs);
  const [from, to] = investDates();
  const rows = mine.filter((i) => tab === 'all' || groups[tab](i)).filter((i) => (!from || i.date >= from) && (!to || i.date <= to)).filter((i) => matches('invest', i.voucher, invName(i), i.remark))
    .sort((a, c) => (a.due || '9999').localeCompare(c.due || '9999') || a.id - c.id).map((i) => ({ id: String(i.id), i }));
  const open = mine.filter((i) => i.status === 'running');
  const soon = isEmpty() ? [] : dueSoon(BOOK, fund);
  const interest = sum(BOOK.docs.filter((d) => d.status === 'posted' && (!fund || d.fund === fund)).flatMap((d) => d.lines).filter((l) => l.acct.startsWith('4010')), (l) => l.cr - l.dr);
  const actions = bIf('investments.register', 'add', 'Money Market', 'primary', 'data-act="iv-new" data-kind="money"', 'plus') + bIf('investments.register', 'add', 'Capital Market', 'blue', 'data-act="iv-new" data-kind="shares"', 'plus')
    + (mine.length ? b('Register', 'outline', 'data-act="iv-print"', 'printer') : '');
  const waiting = isEmpty() ? [] : BOOK.investEvents.filter((e) => e.status === 'waiting' && (!fund || invById(e.investment).fund === fund));
  return pageHeader('Investment Register', 'Money Market deposits and Capital Market shares, and what they bring in', actions)
    // From Date and To Date as the old pages had them; the fund is new
    + filterRow(['From', 'To'].map((k) => `<div class="w-36 min-w-0 phone:w-full"><label class="${LABEL}">${k} Date</label><input data-ui="iv${k}" name="ui-iv${k}" value="${esc(state.ui[`iv${k}`] || '')}" class="${INPUT}" placeholder="dd/mm/yyyy" /></div>`).join('') + fundPicker('ivFund', funds, fund))
    + (mine.length ? tiles([
      tile('On Deposit', naira(sum(open.filter((i) => i.kind === 'money'), (i) => i.amount)), { icon: 'database', sub: plural(open.filter((i) => i.kind === 'money').length, 'deposit') }),
      tile('In Shares', naira(sum(open.filter((i) => i.kind === 'shares'), (i) => i.amount)), { icon: 'trending-up', tone: 'blue', sub: 'At cost' }),
      tile('Due Within 30 Days', String(soon.length), { icon: 'triangle-alert', tone: 'red', sub: naira(sum(soon, (i) => i.amount)) }),
      tile('Income in 2026', naira(interest), { icon: 'download', tone: 'primary', sub: 'Interest and dividends' }),
    ]) : '')
    + (waiting.length ? `<div class="mb-4">${panel('Waiting for Approval', waiting.map(eventRow).join(''), { pad: false })}</div>` : '')
    + inTabs('ivTab', tabs)
    + toolbar('invest', 'Search voucher, bank or company', rows.length, ['investment', 'investments'])
    + list('invest', {
      rows, act: 'iv-open', emptyIcon: 'trending-up', emptyTitle: 'No Investments', emptyText: tab === 'soon' ? 'Nothing falls due in the next 30 days.' : 'Nothing with this status.',
      // the old list: Issuance Bank, Voucher, Description, Amount, Date, Due Date, Investment Type, Matured Amount and Date, Interest, Tenure
      columns: [['Issuance Bank', (r) => wrap(invName(r.i), 'w-24')], ['Voucher', (r) => mono(r.i.voucher)], ['Description', (r) => wrap(r.i.kind === 'shares' ? `${r.i.remark}, ${r.i.units} units` : r.i.remark, 'w-24')], ['Amount (₦)', (r) => amount(r.i.amount), NUM], ['Date / Due Date', (r) => two(dmy(r.i.date), r.i.due ? dmy(r.i.due) : 'N/A')], ['Investment Type', (r) => wrap(r.i.kind === 'money' ? 'Money Market' : 'Capital Market', 'w-20')], ['Matured Amount / Date', (r) => two(r.i.matured !== null ? amount(r.i.matured) : 'N/A', r.i.matured !== null ? dmy(r.i.closedOn) : ''), NUM], ['Interest (₦)', (r) => (r.i.interest !== null ? amount(r.i.interest) : 'N/A'), NUM], ['Tenure (Days)', (r) => (r.i.days ? String(r.i.days) : 'N/A'), NUM], ['Status', (r) => `<span class="block w-20 [&>span]:whitespace-normal">${invPill(r.i)}</span>`]],
      card: (r) => ({ title: invName(r.i), subtitle: `${naira(r.i.amount)}${r.i.due ? ` · due ${dmy(r.i.due)}` : ''}`, aside: invPill(r.i) }),
    });
}
function eventRow(e) {
  const i = invById(e.investment);
  return `<div class="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 last:border-0"><span class="min-w-0 flex-1 basis-48"><b class="block text-sm font-semibold">${esc(EVENT_NAME[e.kind])} · ${esc(invName(i))}</b><span class="block text-xs text-muted-foreground">${esc(i.voucher)} · ${naira(i.amount)}${e.interest ? ` · interest ${naira(e.interest)}` : ''} · entered by ${esc(userName(e.enteredBy))} on ${dmy(e.enteredOn)}</span></span>
    <span class="flex flex-wrap gap-2">${b('See', 'outline', `data-act="iv-open" data-id="${i.id}"`, 'eye')}${ownEntry(e) ? '<span class="self-center text-xs text-warning">Another person must approve it.</span>' : ''}${decide('investments.register', e, false, `data-act="ive-approve" data-id="${e.id}"`, `data-act="ive-reject" data-id="${e.id}"`)}</span></div>`;
}

function investDialog(i) {
  const events = BOOK.investEvents.filter((e) => e.investment === i.id);
  const e = openEvent(i);
  const docs = [i.doc, ...events.map((x) => x.doc)].filter(Boolean).map((id) => docById(id));
  const check = i.kind === 'money' ? simpleInterest(i.amount, i.rate, i.days) : null;
  let acts = '';
  if (i.status === 'waiting') acts = decide('investments.register', i, false, `data-act="iv-approve" data-id="${i.id}"`, `data-act="iv-reject" data-id="${i.id}"`, 'Approve and Post');
  else if (i.status === 'running' && !e && can('investments.register', 'add')) {
    acts = i.kind === 'shares' ? b('Dividend Received', 'primary', `data-act="ive-new" data-kind="dividend" data-id="${i.id}"`, 'download')
      : b('Interest Received', 'outline', `data-act="ive-new" data-kind="interest" data-id="${i.id}"`, 'download') + b('Take Back', 'outline', `data-act="ive-new" data-kind="withdraw" data-id="${i.id}"`, 'log-out') + b('Roll Over', 'primary', `data-act="ive-new" data-kind="rollover" data-id="${i.id}"`, 'refresh-cw');
  }
  openDialog({
    title: `${i.voucher} · ${invName(i)}`, size: 'lg',
    body: `<div class="space-y-4"><div class="flex flex-wrap items-center gap-2">${invPill(i)}<span class="text-sm text-muted-foreground">${i.kind === 'money' ? 'Money Market' : 'Capital Market'} · ${esc(fundName(i.fund))}</span></div>
      ${i.status === 'waiting' ? decideNote('investments.register', i, false) : ''}
      ${e ? `<div class="rounded-card border border-warning/40 bg-warning-soft">${eventRow(e)}</div>` : ''}
      ${facts(i.kind === 'money' ? [['Date', dmy(i.date)], ['Deposit Bank', i.bank], ['Voucher', i.voucher], ['Remarks', i.remark], ['Amount', naira(i.amount)], ['Due Date', dmy(i.due)], ['Tenure', `${i.days} days`], ['Interest Rate', `${i.rate}% a year`], ['Cheque No', i.cheque], ['Matured Amount', i.matured !== null ? naira(i.matured) : ''], ['Receiving Bank', i.receiving], ['Interest Received', i.interest !== null ? naira(i.interest) : ''], ['Entered By', signedAt(i.enteredBy, i.enteredOn)], ['Approved By', signedAt(i.approvedBy, i.approvedOn)]]
        : [['Date', dmy(i.date)], ['Company', companyName(i.company)], ['Registrar', i.registrar], ['Voucher', i.voucher], ['Remarks', i.remark], ['Amount', naira(i.amount)], ['Unit', String(i.units)], ['Cheque No', i.cheque], ['Entered By', signedAt(i.enteredBy, i.enteredOn)], ['Approved By', signedAt(i.approvedBy, i.approvedOn)]])}
      ${check !== null ? openRule('C15', `The old system types the interest, the due date and the matured amount; it works none of them out. For comparison only: ${i.rate}% simple interest for ${i.days} days of a 365-day year is ${naira(check)}.`) : openRule('C17', 'The old register keeps the company, registrar, amount and units. Price, market value and dividends per unit are not kept.')}
      ${docs.length ? `<div>${docs.map((d) => rowLink(rowText(`${d.no} · ${d.narration}`, `${dmy(d.date)} · ${DOC_STATUS[d.status][0]}`, naira(sum(d.lines, (x) => x.dr))), { act: 'doc-open', id: d.id })).join('')}</div>` : ''}
      ${i.opening ? waitingLine('Brought in with the opening balances at 30/06/2026: the placement itself is in the old books.') : ''}</div>`,
    foot: acts || cancel('Close'),
  });
}

function placeForm(kind, error = '', v = {}) {
  const fund = v.fund || (investFunds().some((f) => f.id === state.fund) ? state.fund : 'NVP');
  openDialog({
    title: `Investment Register: ${kind === 'money' ? 'Money Market' : 'Capital Market'}`, size: 'lg',
    body: `<form class="space-y-4" novalidate>${error ? warnLine(error, 'error') : ''}
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">
        ${field('Date', `<input class="${INPUT}" value="${dmy(TODAY)}" disabled />`)}
        ${kind === 'money' ? field('Deposit Bank *', optionsSelect('iv-bank', BANKS.map((x) => [x[0], x[0]]), v.bank || '')) : field('Company *', optionsSelect('iv-company', STOCKS.filter((s) => s.active).map((s) => [s.code, s.name]), v.company || ''))}
        ${kind === 'shares' ? field('Registrar', optionsSelect('iv-registrar', BANKS.map((x) => [x[0], x[0]]), v.registrar || '')) : ''}
        ${field('Voucher *', input('iv-voucher', v.voucher || ''))}
        ${field('Remarks', input('iv-remark', v.remark || ''), { optional: true })}
        ${field('Amount (₦) *', input('iv-amount', v.amount || '', 'inputmode="decimal"'))}
        ${kind === 'money' ? field('Tenure in Days *', input('iv-days', v.days || '90', 'inputmode="numeric"'), { hint: 'The due date follows from it.' }) : field('Unit *', input('iv-units', v.units || '', 'inputmode="numeric"'))}
        ${kind === 'money' ? field('Interest Rate, Per Cent a Year *', input('iv-rate', v.rate || '', 'inputmode="decimal"')) : ''}
        ${field('Cheque No', input('iv-cheque', v.cheque || '', 'inputmode="numeric"'), { optional: true })}
        ${field('Fund *', optionsSelect('iv-fund', BOOK.funds.map((f) => [f.id, f.name]), fund, null))}
      </div>
      <p class="text-xs text-muted-foreground">The money leaves the fund’s bank account when a second person approves it.</p></form>`,
    foot: cancel() + b('Send for Approval', 'primary', `data-act="iv-save" data-kind="${kind}"`, 'check'),
  });
}
function eventForm(kind, i, error = '', v = {}) {
  const guess = i.kind === 'money' ? money.toDecimal(simpleInterest(i.amount, i.rate, i.days)) : '';
  openDialog({
    title: `${EVENT_NAME[kind]} · ${i.voucher}`, size: 'md',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      <p class="text-sm">${esc(invName(i))} · ${naira(i.amount)}${i.due ? ` · due ${dmy(i.due)}` : ''}</p>
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">
        ${field(kind === 'dividend' ? 'Dividend (₦) *' : 'Interest (₦) *', input('ev-interest', v.interest !== undefined ? v.interest : '', 'inputmode="decimal"'), { hint: kind !== 'dividend' && guess ? `As the bank’s advice says. For comparison: ${naira(money.parse(guess))}.` : 'As the bank’s advice says.' })}
        ${field('Advice or Reference *', input('ev-ref', v.ref || ''))}
        ${kind === 'rollover' ? field('New Tenure in Days *', input('ev-days', v.days || String(i.days), 'inputmode="numeric"')) + field('New Rate, Per Cent a Year *', input('ev-rate', v.rate || i.rate, 'inputmode="decimal"')) + field('Interest *', optionsSelect('ev-add', [['add', 'Add It to the New Deposit'], ['bank', 'Pay It into the Bank']], v.add || 'add', null)) : ''}
      </div>
      ${kind === 'withdraw' ? `<p class="text-sm text-muted-foreground">The deposit and its interest come into ${esc(fundName(i.fund))}’s bank account.</p>` : ''}
      ${openRule('C14, C16', 'The old system records nothing at maturity and posts nothing to the ledger. Here the money is posted when a second person approves.')}</form>`,
    foot: cancel() + b('Send for Approval', 'primary', `data-act="ive-save" data-kind="${kind}" data-id="${i.id}"`, 'check'),
  });
}

// ---- the list of shares (the old "stock" list) -------------------------------------------------------------
function viewStocks() {
  const rows = rowsOr(STOCKS).map((s) => {
    const held = BOOK.investments.filter((i) => i.company === s.code && i.status === 'running');
    return { id: s.code, s, units: held.reduce((n, i) => n + i.units, 0), cost: sum(held, (i) => i.amount) };
  });
  return pageHeader('Stock List', 'The companies whose shares are bought, and what is held of each', bIf('investments.register', 'add', 'Create Stock', 'primary', 'data-act="stock-edit"', 'plus') + (rows.length ? b('Print List', 'blue', 'data-act="stock-print"', 'printer') : ''))
    + list('stocks', {
      rows, act: 'stock-edit', emptyIcon: 'trending-up', emptyTitle: 'No Companies',
      columns: [['Code', (r) => mono(r.s.code)], ['Description', (r) => esc(r.s.name)], ['Units Held', (r) => String(r.units), NUM], ['Cost (₦)', (r) => amount(r.cost) || '0.00', NUM], ['Status', (r) => statusPill(r.s.active)]],
      card: (r) => ({ title: r.s.name, subtitle: `${r.s.code} · ${r.units} units · ${naira(r.cost)}`, aside: statusPill(r.s.active) }),
    })
    + `<div class="mt-4">${waitingLine('The old system also keeps an interest rate and period for each fund. It is shown under Document Processing, Fund Type; nothing uses it (C18).')}</div>`;
}

Object.assign(PART_ACT, {
  'iv-open': (el) => investDialog(invById(el.dataset.id)),
  'iv-new': (el) => placeForm(el.dataset.kind),
  'iv-save': (el) => {
    const kind = el.dataset.kind;
    const v = Object.fromEntries(['fund', 'bank', 'company', 'registrar', 'amount', 'days', 'units', 'rate', 'voucher', 'cheque', 'remark'].map((k) => [k, dlgValue(`iv-${k}`)]));
    const value = safeKobo(v.amount);
    const fund = BOOK.fund(v.fund);
    const have = balances(BOOK, v.fund)[fund.bank] || 0n;
    const error = kind === 'money' && !v.bank ? 'Choose the deposit bank.' : kind === 'shares' && !v.company ? 'Choose the company.' : !(value > 0n) ? 'Give an amount above zero.' : value > have ? `${fund.name}’s bank account holds ${naira(have)}.` : kind === 'money' && !/^[1-9]\d{0,3}$/.test(v.days) ? 'Give the tenure in days.' : kind === 'money' && !/^\d{1,2}(\.\d{1,2})?$/.test(v.rate) ? 'Give the rate as a number.' : kind === 'shares' && !/^[1-9]\d{0,8}$/.test(v.units) ? 'Give the units.' : !v.voucher ? 'Give the voucher number.' : BOOK.investments.some((i) => i.voucher === v.voucher && i.status !== 'rejected') ? 'That voucher number is already used.' : '';
    if (error) { placeForm(kind, error, v); return; }
    const days = kind === 'money' ? Number.parseInt(v.days, 10) : null;
    BOOK.investments.push({ id: BOOK.investments.length + 1, kind, fund: v.fund, date: TODAY, days, rate: kind === 'money' ? v.rate : '', bank: kind === 'money' ? v.bank : '', company: v.company || '', registrar: v.registrar || '', voucher: v.voucher, remark: v.remark || (kind === 'money' ? `${days}-day deposit` : 'Shares'), cheque: v.cheque, amount: value, units: kind === 'shares' ? Number.parseInt(v.units, 10) : null, due: kind === 'money' ? addDays(TODAY, days) : '', interest: null, matured: null, receiving: '', status: 'waiting', closedOn: '', enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '', opening: false });
    changed('Sent for approval.');
  },
  'iv-approve': (el) => { const i = invById(el.dataset.id); confirmIdentity(`Approve and post ${naira(i.amount)} to ${invName(i)}.`, 'Approve and Post', () => { placeInvestment(BOOK, i, ME.username, TODAY); changed('Approved and posted.'); }); },
  'iv-reject': (el) => { const i = invById(el.dataset.id); askReason('Reject', 'Nothing is posted.', 'Reject', (reason) => { Object.assign(i, { status: 'rejected', reason }); changed('Rejected.', 'info'); }); },
  'ive-new': (el) => eventForm(el.dataset.kind, invById(el.dataset.id)),
  'ive-save': (el) => {
    const { kind } = el.dataset;
    const i = invById(el.dataset.id);
    const v = { interest: dlgValue('ev-interest'), ref: dlgValue('ev-ref'), days: dlgValue('ev-days'), rate: dlgValue('ev-rate'), add: dlgValue('ev-add') };
    const value = safeKobo(v.interest);
    const needed = kind === 'interest' || kind === 'dividend';
    const error = value === null || (needed && !(value > 0n)) || v.interest === '' ? 'Give the amount.' : !v.ref ? 'Give the reference.' : kind === 'rollover' && !/^[1-9]\d{0,3}$/.test(v.days) ? 'Give the tenure in days.' : kind === 'rollover' && !/^\d{1,2}(\.\d{1,2})?$/.test(v.rate) ? 'Give the rate as a number.' : openEvent(i) ? 'Something on this deposit is already waiting.' : '';
    if (error) { eventForm(kind, i, error, v); return; }
    BOOK.investEvents.push({ id: BOOK.investEvents.length + 1, investment: i.id, kind, interest: value, ref: v.ref, date: TODAY, addInterest: v.add === 'add', days: kind === 'rollover' ? Number.parseInt(v.days, 10) : null, rate: v.rate, status: 'waiting', enteredBy: ME.username, enteredOn: TODAY });
    changed('Sent for approval.');
  },
  'ive-approve': (el) => {
    const e = BOOK.investEvents.find((x) => x.id === Number(el.dataset.id));
    const i = invById(e.investment);
    confirmIdentity(`Approve and post: ${EVENT_NAME[e.kind].toLowerCase()}, ${i.voucher}.`, 'Approve and Post', () => { postInvestEvent(BOOK, e, ME.username, TODAY); changed('Approved and posted.'); });
  },
  'ive-reject': (el) => { const e = BOOK.investEvents.find((x) => x.id === Number(el.dataset.id)); askReason('Reject', 'Nothing is posted.', 'Reject', (reason) => { Object.assign(e, { status: 'rejected', reason }); changed('Rejected.', 'info'); }); },
  'iv-print': () => showPdf('Investment Register', ...registerData(BOOK, fundChoice('ivFund', investFunds()), ...investDates())),
  'stock-edit': (el) => {
    const s = STOCKS.find((x) => x.code === el.dataset.id);
    if (!can('investments.register', s ? 'edit' : 'add')) { openDialog({ title: s.name, size: 'sm', body: facts([['Code', s.code], ['Description', s.name], ['In Use', s.active ? 'Yes' : 'No']]), foot: cancel('Close') }); return; }
    openDialog({ title: s ? 'Edit Stock' : 'Create Stock', size: 'sm', body: `<form class="space-y-3" novalidate><div id="st-error"></div>${field('Code *', input('st-code', s ? s.code : '', s ? 'disabled' : 'maxlength="10"'))}${field('Description *', input('st-name', s ? s.name : ''))}</form>`, foot: cancel() + b('Save', 'primary', `data-act="stock-save" data-id="${s ? s.code : ''}"`, 'check') });
  },
  'stock-save': (el) => {
    const code = el.dataset.id || dlgValue('st-code').toUpperCase();
    const name = dlgValue('st-name');
    const error = !code ? 'Give the code.' : !el.dataset.id && STOCKS.some((s) => s.code === code) ? 'That code is already used.' : !name ? 'Give the description.' : '';
    if (error) { dialogError('st-error', error); return; }
    if (el.dataset.id) STOCKS.find((s) => s.code === code).name = name; else STOCKS.push({ code, name, active: true });
    changed('Stock saved.');
  },
  'stock-print': () => printList('Stock List', [['Code', 'code'], ['Description'], ['Units Held', 'num'], ['Cost', 'num']], STOCKS.map((s) => { const held = BOOK.investments.filter((i) => i.company === s.code && i.status === 'running'); return [s.code, s.name, String(held.reduce((n, i) => n + i.units, 0)), amount(sum(held, (i) => i.amount)) || '0.00']; })),
});
