/*
 * NAVIP: each member's record with a date for every rank held, the amounts by rank and the month each took
 * effect, the schedule with its working shown, and the claim.
 */
const navipRec = (member) => BOOK.navip.find((r) => r.member === Number(member));
const navipBatches = () => [...new Set(BOOK.navip.map((r) => r.batch))].sort().reverse();
const NAVIP_STANDIN = 'How the old database works out a rank’s premium value is not in its code. The value shown is a stand-in: the months held times that rank’s monthly amount now.';

function viewNavip() {
  const batch = state.ui.nvBatch || '';
  const rows = rowsOr(BOOK.navip.filter((r) => !batch || r.batch === batch)).map((rec) => ({ id: String(rec.member), rec, m: BOOK.member(rec.member), s: navipSchedule(BOOK, rec) }))
    .filter((r) => matches('navip', r.m.svc, memberFull(r.m), r.rec.batch));
  const actions = bIf('navip.records', 'add', 'Create Navip Record', 'primary', 'data-act="nv-new"', 'plus') + b('Navip Report', 'blue', 'data-act="nv-go-schedule"', 'file-text');
  return pageHeader('Navip', 'The dates each member held each rank, and what the schedule comes to', actions)
    + filterRow(picker('nvBatch', [['', 'All Batches'], ...navipBatches().map((x) => [x, x])], batch, 'Batch'))
    + toolbar('navip', 'Search name or number', rows.length, ['record', 'records'])
    + list('navip', {
      rows, act: 'nv-open', emptyIcon: 'shield-user', emptyTitle: 'No Navip Records', emptyText: 'Enter the dates of a member’s ranks to start.',
      columns: [['Service Number', (r) => mono(r.m.svc)], ['Name', (r) => esc(memberName(r.m))], ['Employment Date', (r) => dmy(r.m.joined)], ['Current Rank', (r) => esc(rankName(r.m.rank))], ['Batch', (r) => mono(r.rec.batch)], ['Ranks', (r) => String(r.s.rows.length), NUM], ['Premiums (₦)', (r) => amount(r.s.total), NUM], ['12% (₦)', (r) => amount(r.s.added), NUM], ['Schedule (₦)', (r) => amount(r.s.grand), NUM]],
      card: (r) => ({ title: memberName(r.m), subtitle: `${r.m.svc} · ${r.rec.batch} · ${naira(r.s.grand)}` }),
    })
    + `<div class="mt-4">${openRule('C12', NAVIP_STANDIN)}</div>`;
}

function viewNavipRecord(id) {
  const rec = navipRec(id);
  const m = BOOK.member(id);
  if (!rec || !m) return backLink('navip', 'Navip') + pageHeader(m ? `Navip · ${memberName(m)}` : 'Navip Record') + `<div class="${CARD}">${empty('shield-user', 'No Navip Record', 'This member has none yet.')}<div class="flex justify-center pb-8">${m ? bIf('navip.records', 'add', 'Enter the Dates', 'primary', `data-act="nv-edit" data-id="${m.id}"`, 'plus') : ''}</div></div>`;
  const s = navipSchedule(BOOK, rec);
  const byRank = claimCalc(BOOK, { type: 'NVP', member: m.id, date: TODAY });
  const claimed = BOOK.claims.find((c) => c.member === m.id && c.type === 'NVP' && !['rejected', 'reversed'].includes(c.status));
  const acts = bIf('navip.records', 'edit', 'Change Dates', 'outline', `data-act="nv-edit" data-id="${m.id}"`, 'pencil')
    + b('Print', 'blue', `data-act="nv-print-one" data-id="${m.id}"`, 'printer')
    + (claimed ? b('Open the Claim', 'primary', `data-act="claim-open" data-id="${claimed.id}"`, 'file-text') : bIf('claims.register', 'add', 'Make the Claim', 'primary', `data-act="nv-claim" data-id="${m.id}"`, 'plus'));
  return backLink('navip', 'Navip')
    + pageHeader(`Navip · ${memberName(m)}`, `${m.svc} · ${rankName(m.rank)} · batch ${rec.batch}`, acts)
    + `<div class="grid grid-cols-5 items-start gap-4 phone:grid-cols-1">
      <div class="col-span-3 min-w-0 space-y-4 phone:col-span-1">${panel('The Schedule and Its Working', `${lineTable({
        columns: [['Rank', (r) => `<span class="font-medium">${esc(rankName(r.rank))}</span>`], ['Held', (r) => `<span class="whitespace-nowrap">${dmy(r.from)} to ${dmy(r.to)}</span>`], ['Months', (r) => String(r.months), 'num'], ['Each Month (₦)', (r) => amount(r.amount), 'num'], ['Premium (₦)', (r) => amount(r.value) || '0.00', 'num']],
        rows: s.rows, foot: ['Total', '', String(s.rows.reduce((n, r) => n + r.months, 0)), '', amount(s.total)],
        phone: (r) => ({ title: rankName(r.rank), subtitle: `${dmy(r.from)} to ${dmy(r.to)}`, amounts: [['Months', String(r.months)], ['Each Month', amount(r.amount)], ['Premium', amount(r.value) || '0.00']] }),
      })}
        <dl class="mt-3 text-sm">${[['Premiums', s.total], ['12% added', s.added], ['Schedule amount', s.grand]].map(([k, v], i) => `<div class="flex justify-between gap-3 border-t border-border py-2 ${i === 2 ? 'font-bold' : ''}"><dt>${k}</dt><dd class="tabular-nums">${naira(v)}</dd></div>`).join('')}</dl>
        <div class="space-y-2">${openRule('C12', NAVIP_STANDIN)}${openRule('C4', 'The schedule adds 12% to the premiums; a NAVIP claim by rank adds 10% to the rank’s amount. Which is paid, or are both?')}</div>`)}</div>
      <div class="col-span-2 min-w-0 space-y-4 phone:col-span-1">
        ${panel('The Record', facts([['Service Number', m.svc], ['Name', { html: memberLink(m) }], ['Employment Date', dmy(m.joined)], ['Current Rank', rankName(m.rank)], ['Beneficiary', rec.beneficiary], ['Bank Name', rec.bank], ['Account Number', rec.account], ['Date Left', dmy(m.left)], ['Batch', rec.batch], ['Entered On', dmy(rec.on)]]))}
        ${panel('Claim by Rank', `${facts([['Amount for Rank', naira(byRank.amount)], ['10% Added', naira(byRank.bonus)], ['Less Own Loans', byRank.deducted ? naira(byRank.deducted) : ''], ['Amount Due', naira(byRank.due)]])}${claimed ? `<p class="mt-2 text-sm text-muted-foreground">Claim ${esc(claimed.no)}: ${esc(CLAIM_STATUS[claimed.status].label)}.</p>` : ''}`)}
      </div></div>`;
}

let navipEditing = null;
function navipForm(member, error = '') {
  const m = BOOK.member(member);
  const rec = navipRec(m.id);
  const to = NAVIP_ORDER.indexOf(m.rank);
  const first = to >= 8 ? 8 : 0;
  const ranks = NAVIP_ORDER.slice(first, to + 1);
  const v = navipEditing || { dates: rec ? Object.fromEntries(Object.entries(rec.dates).map(([r, d]) => [r, dmy(d)])) : {}, bank: rec ? rec.bank : m.bank, account: rec ? rec.account : m.account, beneficiary: rec ? rec.beneficiary : memberName(m) };
  openDialog({
    title: `Navip · ${memberName(m)}`, size: 'lg',
    body: `<form class="space-y-4" novalidate><div id="nv-error">${error ? warnLine(error, 'error') : ''}</div>
      <p class="text-sm text-muted-foreground">Rank/Rate/Title: the date of each rank held, as dd/mm/yyyy. A rank never held is left empty.</p>
      <div class="grid grid-cols-3 gap-3 phone:grid-cols-2">${ranks.map((r) => field(rankName(r), input(`nv-${r}`, v.dates[r] || '', 'placeholder="dd/mm/yyyy"'), { optional: r !== m.rank })).join('')}</div>
      <div class="grid grid-cols-3 gap-3 phone:grid-cols-1">
        ${field('Beneficiary', input('nv-ben', v.beneficiary))}
        ${field('Bank Name', optionsSelect('nv-bank', BANKS.map((x) => [x[0], x[0]]), v.bank))}
        ${field('Account Number', input('nv-account', v.account, 'inputmode="numeric" maxlength="10"'))}
      </div>
      ${openRule('C12', 'The old form has one box for each rank without saying what the date is: read here as the date the rank was given.')}</form>`,
    foot: cancel() + b('Save', 'primary', `data-act="nv-save" data-id="${m.id}"`, 'check'),
  });
}

// ---- amounts by rank, and the month each set took effect -------------------------------------------------
function viewNavipAmounts() {
  const sets = rowsOr(BOOK.rates.filter((r) => r.fund === 'NVP' && r.status === 'approved').sort((a, c) => a.from.localeCompare(c.from)));
  return pageHeader('Navip Pay Per-Rank', 'The amounts by rank and the month each set takes effect', `<a href="#contributions/rates" data-act="nv-rates" class="${btn.outline}">${ic('pencil')}Change in Pay Per-Rank</a>`)
    + panel('By Rank and Effective Month', lineTable({
      columns: [['Rank', (r) => esc(r[0])], ...sets.map((s) => [`From ${period.label(s.from)} (₦)`, (r) => amount(s.amounts[r[1]]) || '-', 'num'])],
      rows: sets.length ? RANKS : [], none: 'No amounts are in force.', phone: (r) => ({ title: r[0], amounts: sets.map((s) => [`From ${period.label(s.from)}`, amount(s.amounts[r[1]]) || '-']) }),
    }))
    + `<div class="mt-4">${waitingLine('These are the NAVIP fund’s Pay Per-Rank amounts: the old system keeps the NAVIP premiums in the same table. A new set is entered and approved there.')}</div>`;
}

// ---- the schedule, by batch or by date -------------------------------------------------------------------
function navipScheduleData() {
  const by = state.ui.nvBy || 'batch';
  const batch = state.ui.nvSchedBatch || navipBatches()[0];
  const from = dmyToIso(state.ui.nvFrom || '01/07/2026') || '2026-07-01';
  const to = dmyToIso(state.ui.nvTo || dmy(TODAY)) || TODAY;
  const rows = rowsOr(BOOK.navip.filter((r) => (by === 'batch' ? r.batch === batch : r.on >= from && r.on <= to)))
    .map((rec) => ({ id: String(rec.member), rec, m: BOOK.member(rec.member), s: navipSchedule(BOOK, rec) }));
  return { by, batch, from, to, rows };
}
function viewNavipSchedule() {
  const d = navipScheduleData();
  const acts = d.rows.length ? b('Print', 'blue', 'data-act="nv-print"', 'printer') + b('Excel', 'outline', 'data-act="download" data-what="the NAVIP schedule as a spreadsheet"', 'download') : '';
  return pageHeader('Navip Report', 'The payment schedule of a batch, or of the records entered between two dates', acts)
    + filterRow(picker('nvBy', [['batch', 'By Batch'], ['date', 'Claim Report By Date']], d.by, 'Navip Report') + (d.by === 'batch' ? picker('nvSchedBatch', navipBatches().map((x) => [x, x]), d.batch, 'Batch')
      : ['From', 'To'].map((k) => `<div class="w-36 min-w-0 phone:w-full"><label class="${LABEL}">${k === 'From' ? 'Start Date' : 'End Date'}</label><input data-ui="nv${k}" name="ui-nv${k}" value="${esc(state.ui[`nv${k}`] || (k === 'From' ? '01/07/2026' : dmy(TODAY)))}" class="${INPUT}" placeholder="dd/mm/yyyy" /></div>`).join('')))
    + list('navipSched', {
      rows: d.rows, act: 'nv-open', emptyIcon: 'file-text', emptyTitle: 'Nothing to Schedule',
      columns: [['Rank', (r) => esc(r.m.rank)], ['Account Name', (r) => esc(r.rec.beneficiary)], ['Service Number', (r) => mono(r.m.svc)], ['Bank', (r) => esc(r.rec.bank)], ['Account Number', (r) => mono(r.rec.account)], ['Amount (₦)', (r) => amount(r.s.grand), NUM], ['Remarks', (r) => `<span class="block w-48 whitespace-normal text-xs">NAVIP Refund For ${esc(r.m.rank)} ${esc(memberName(r.m))} ${esc(r.m.svc)}</span>`], ['Premiums (₦)', (r) => amount(r.s.total), NUM], ['12% (₦)', (r) => amount(r.s.added), NUM]],
      card: (r) => ({ title: r.rec.beneficiary, subtitle: `${r.m.svc} · ${r.rec.bank} · ${naira(r.s.grand)}` }),
    })
    + (d.rows.length ? `<div class="mt-3 flex flex-wrap justify-between gap-3 rounded-card bg-subtle/70 px-4 py-3 text-sm font-semibold"><span>Total of ${plural(d.rows.length, 'record')}</span><span class="tabular-nums">${naira(sum(d.rows, (r) => r.s.grand))}</span></div>` : '')
    + `<div class="mt-4">${openRule('C4, C12', 'The old schedule adds up a member’s premiums in every batch, so a member in two batches is counted twice. Here each record is counted once.')}</div>`;
}

Object.assign(PART_ACT, {
  'nv-open': (el) => { location.hash = `#navip/${el.dataset.id}`; },
  'nv-rates': () => { state.fund = 'NVP'; },
  'nv-go-schedule': () => { location.hash = '#navip/schedule'; },
  'nv-new': () => {
    navipEditing = null;
    openDialog({ title: 'Create Navip Record', size: 'md', body: `<div class="space-y-3">${field('Service Number *', searchSelect('nv-member', 'member', '', { then: 'nv-member' }))}<p class="text-xs text-muted-foreground">The dates come next. A member has one record.</p></div>`, foot: cancel() });
  },
  'nv-member': (el) => { if (!el.value) return; navipEditing = null; const id = Number(el.value.slice(2)); if (navipRec(id)) { closeDialog(); location.hash = `#navip/${id}`; toast('This member already has a record.', 'info'); } else navipForm(id); },
  'nv-edit': (el) => { navipEditing = null; navipForm(Number(el.dataset.id)); },
  'nv-save': (el) => {
    const m = BOOK.member(el.dataset.id);
    const to = NAVIP_ORDER.indexOf(m.rank);
    const ranks = NAVIP_ORDER.slice(to >= 8 ? 8 : 0, to + 1);
    navipEditing = { dates: Object.fromEntries(ranks.map((r) => [r, dlgValue(`nv-${r}`)])), bank: dlgValue('nv-bank'), account: dlgValue('nv-account'), beneficiary: dlgValue('nv-ben') };
    const given = ranks.filter((r) => navipEditing.dates[r]);
    const iso = given.map((r) => dmyToIso(navipEditing.dates[r]));
    const error = !given.includes(m.rank) ? `Give the date of the present rank, ${rankName(m.rank)}.` : iso.some((x) => !x || x > TODAY) ? 'Give each date as dd/mm/yyyy, not after today.' : iso.some((x, i) => i && x < iso[i - 1]) ? 'A higher rank cannot be dated before a lower one.' : navipEditing.account && !/^\d{10}$/.test(navipEditing.account) ? 'An account number has 10 digits.' : '';
    if (error) { navipForm(m.id, error); return; }
    const dates = Object.fromEntries(given.map((r, i) => [r, iso[i]]));
    const rec = navipRec(m.id);
    if (rec) Object.assign(rec, { dates, bank: navipEditing.bank, account: navipEditing.account, beneficiary: navipEditing.beneficiary });
    else BOOK.navip.push({ member: m.id, batch: `NAV-${TODAY.slice(0, 4)}-03`, on: TODAY, dates, bank: navipEditing.bank, account: navipEditing.account, beneficiary: navipEditing.beneficiary });
    navipEditing = null;
    closeDialog();
    if (location.hash === `#navip/${m.id}`) render(); else location.hash = `#navip/${m.id}`;
    toast('Navip record saved.');
  },
  'nv-claim': (el) => { claiming = { member: Number(el.dataset.id), type: 'NVP', reason: '', date: dmy(TODAY), remark: '' }; claimForm(); },
  'nv-print-one': (el) => showPdf('Navip Report', ...navipData(BOOK, { by: 'one', rows: [{ rec: navipRec(el.dataset.id), m: BOOK.member(el.dataset.id), s: navipSchedule(BOOK, navipRec(el.dataset.id)) }] })),
  'nv-print': () => showPdf('Navip Report', ...navipData(BOOK, navipScheduleData())),
});
