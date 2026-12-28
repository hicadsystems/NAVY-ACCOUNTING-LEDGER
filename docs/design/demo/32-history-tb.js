/* One account's history, and the trial balance. Both are read from the posted documents of the fund in view. */
function defaultRange() {
  const from = state.ui.histFrom || FIRST_PERIOD;
  const to = state.ui.histTo || fundNow().openPeriod;
  return from <= to ? [from, to] : [to, to];
}

function viewHistory() {
  const f = fundNow();
  const acct = state.ui.histAcct && (!BOOK.isMemberAcct(state.ui.histAcct) || [f.contribution, f.loan].includes(BOOK.mainOf(state.ui.histAcct))) ? state.ui.histAcct : f.bank;
  const [from, to] = defaultRange();
  const h = history(BOOK, f.id, acct, from, to);
  const controls = `<div class="w-80 min-w-0 phone:w-full"><label class="${LABEL}">Account</label>${searchSelect('hist-acct', 'account', acct, { then: 'hist-account' })}</div>`
    + picker('histFrom', monthOptions(), from, 'From', 'w-52') + picker('histTo', monthOptions(), to, 'To', 'w-52');
  const rows = rowsOr(h.rows).map((r, i) => ({ ...r, id: `${r.doc.id}`, key: i }));
  const movement = rows.length ? tiles([
    tile('Brought Forward', sided(h.opening), { icon: 'arrow-left', tone: 'blue' }),
    tile('Debit', naira(h.debit), { icon: 'plus' }),
    tile('Credit', naira(h.credit), { icon: 'check' }),
    tile('Balance', sided(h.closing), { icon: 'database', tone: 'primary', sub: `At the end of ${period.label(to)}` }),
  ]) : '';
  return pageHeader('Account History', `${f.name}: every posting on one account`, can('accounts.history') ? b('Print', 'blue', `data-act="history-print" data-id="${esc(acct)}"`, 'printer') : '')
    + filterRow(controls) + movement
    + list('history', {
      rows,
      act: 'doc-open',
      emptyIcon: 'history', emptyTitle: 'No Postings', emptyText: `Nothing is posted to ${BOOK.acctCode(acct)} from ${period.label(from)} to ${period.label(to)}.`,
      columns: [['Date', (r) => dmy(r.doc.date)], ['Document No', (r) => `<span class="font-mono text-xs">${r.doc.no}</span>`], ['Remarks', (r) => `<span class="block max-w-[20rem] truncate">${esc(r.memo || r.doc.narration)}</span>`], ['Debit (₦)', (r) => amount(r.dr), NUM], ['Credit (₦)', (r) => amount(r.cr), NUM], ['Balance (₦)', (r) => sided(r.balance).replace('₦', ''), NUM]],
      card: (r) => ({ title: r.memo || r.doc.narration, subtitle: `${dmy(r.doc.date)} · ${r.doc.no} · balance ${sided(r.balance)}`, aside: `<span class="whitespace-nowrap text-sm font-semibold tabular-nums">${r.dr ? `${amount(r.dr)} Dr` : `${amount(r.cr)} Cr`}</span>` }),
    });
}

const TB_MODES = [['main', 'Main Ledger'], ['all', 'Subsidiary Ledger'], ['one', 'Specific Main Ledger']];
function trialChoice() {
  const f = fundNow();
  const upTo = state.ui.tbUpTo || f.openPeriod;
  const mode = state.ui.tbMode || 'main';
  const main = state.ui.tbMain || (f.contribution || f.loan || '1010');
  return { f, upTo, mode, main };
}
function viewTrial() {
  const { f, upTo, mode, main } = trialChoice();
  const t = trialBalance(BOOK, f.id, upTo, mode, main);
  const rows = rowsOr(t.rows).map((r) => ({ ...r, id: r.acct }));
  const controls = picker('tbMode', TB_MODES, mode, 'Indicator') + picker('tbUpTo', monthOptions(), upTo, 'At the End Of', 'w-48')
    + (mode === 'one' ? picker('tbMain', BOOK.mains.map((m) => [m.code, `${m.code} ${m.name}`]), main, 'Main Account', 'w-80') : '');
  const debit = sum(rows, (r) => r.debit);
  const credit = sum(rows, (r) => r.credit);
  const totals = rows.length ? `<div class="${CARD} mb-4 grid grid-cols-3 gap-4 p-4 phone:grid-cols-1 phone:gap-2">${[['Total Debit', naira(debit)], ['Total Credit', naira(credit)]].map(([k, v]) => `<div class="min-w-0"><div class="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">${k}</div><div class="break-words text-xl font-bold tabular-nums">${v}</div></div>`).join('')}
    <div class="flex items-center">${mode === 'one' ? pill('One main account only', 'neutral') : debit === credit ? pill('Debit and Credit Agree', 'success') : pill(`Differ by ${naira(debit - credit)}`, 'error')}</div></div>` : '';
  return pageHeader('Trial Balance', `${f.name} at the end of ${period.label(upTo)}`, rows.length ? b('Download Excel', 'outline', 'data-act="download" data-what="the trial balance as an Excel file"', 'download') + b('Print', 'blue', 'data-act="trial-print"', 'printer') : '')
    + filterRow(controls) + totals
    + list('trial', {
      rows,
      act: mode === 'main' ? 'trial-main' : 'trial-account',
      emptyIcon: 'sliders-horizontal', emptyTitle: 'Nothing to Show', emptyText: `No balances in ${f.name} at the end of ${period.label(upTo)}.`,
      columns: [['Code', (r) => `<span class="font-mono text-xs">${esc(r.code)}</span>`], ['Description', (r) => `<span class="block max-w-[28rem] truncate">${esc(r.name)}</span>`], ['Debit Balance (₦)', (r) => amount(r.debit), NUM], ['Credit Balance (₦)', (r) => amount(r.credit), NUM]],
      card: (r) => ({ title: r.name, subtitle: r.code, aside: `<span class="whitespace-nowrap text-sm font-semibold tabular-nums">${r.debit ? `${amount(r.debit)} Dr` : ''}${r.debit && r.credit ? '<br>' : ''}${r.credit ? `${amount(r.credit)} Cr` : ''}</span>` }),
    });
}

Object.assign(PART_ACT, {
  'hist-account': (hidden) => { state.ui.histAcct = hidden.value; state.page.history = 1; render(); },
  'history-print': (el) => { const [from, to] = defaultRange(); showPdf('Account History', ...historyData(BOOK, fundNow().id, el.dataset.id, from, to)); },
  'tb-go': (el) => { state.ui.tbMode = el.dataset.tab; state.page.trial = 1; if (location.hash === '#accounts/trial-balance') render(); },
  'trial-main': (el) => { state.ui.tbMode = 'one'; state.ui.tbMain = el.dataset.id; state.page.trial = 1; render(); },
  'trial-account': (el) => { state.ui.histAcct = el.dataset.id; state.ui.histTo = trialChoice().upTo; location.hash = '#accounts/history'; },
  'trial-print': () => { const c = trialChoice(); showPdf('Trial Balance', ...trialData(BOOK, c.f.id, c.upTo, c.mode, c.main)); },
});
