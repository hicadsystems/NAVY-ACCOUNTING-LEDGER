/*
 * Claims: the types and their amounts by rank, a claim worked out step by step, the member's own loans deducted
 * one by one, a file of claims, approval, payment as a posting (one or a batch), reversal and the reports.
 */
const claimById = (id) => BOOK.claims.find((c) => c.id === Number(id));
const claimPill = (c) => pill(CLAIM_STATUS[c.status].label, CLAIM_STATUS[c.status].tone);
const aboutClaim = (c) => c.member === myMember();
const claimPay = (c) => BOOK.payments.filter((p) => p.kind === 'claim' && p.items.includes(c.id)).slice(-1)[0];
// a claim is paid on the figures that were approved: if a loan or a balance has moved since, it is worked again
function claimStale(c) {
  if (!['waiting', 'approved'].includes(c.status)) return false;
  const now = claimCalc(BOOK, c);
  const figures = (k) => JSON.stringify([k.deductions.map((d) => [d.loan.id, String(d.balance), String(d.used)]), (k.contributions || []).map((x) => String(x.amount))]);
  return figures(now) !== figures(c.calc);
}

// ---- the register ---------------------------------------------------------------------------------------
function viewClaims() {
  const type = state.ui.clType || '';
  const mine = rowsOr(BOOK.claims.filter((c) => !type || c.type === type));
  const groups = { open: ['waiting', 'approved', 'paying'], paid: ['paid'], closed: ['rejected', 'reversed'] };
  const tabs = [['open', 'Claim Approval'], ['paid', 'Paid'], ['closed', 'Rejected or Reversed'], ['all', 'All']].map(([k, t]) => [k, t, k === 'all' || k === 'paid' ? 0 : mine.filter((c) => groups[k].includes(c.status)).length]);
  const tab = tabNow('clTab', tabs);
  const rows = mine.filter((c) => (tab === 'all' || groups[tab].includes(c.status)))
    .map((c) => ({ id: String(c.id), c, m: BOOK.member(c.member) }))
    .filter((r) => matches('claims', r.c.no, r.m.svc, memberFull(r.m), r.c.batch))
    .sort((a, x) => x.c.date.localeCompare(a.c.date) || x.c.id - a.c.id);
  const actions = bIf('claims.register', 'add', 'Claim Application', 'primary', 'data-act="claim-new"', 'plus')
    + bIf('claims.register', 'add', 'Claim Application Upload', 'outline', 'data-act="claim-upload"', 'upload')
    + (mine.length ? b('Print List', 'blue', 'data-act="claim-list-print"', 'printer') : '');
  return pageHeader('Claim Application', 'Claims on the funds, from the working out to the payment', actions)
    + (mine.length ? tiles([
      tile('Waiting for Approval', String(mine.filter((c) => c.status === 'waiting').length), { icon: 'users', sub: 'Claims' }),
      tile('Approved, Not Paid', naira(sum(mine.filter((c) => ['approved', 'paying'].includes(c.status)), (c) => c.calc.due)), { icon: 'hand-coins', tone: 'blue', href: 'claims/payments' }),
      tile('Paid in 2026', naira(sum(mine.filter((c) => c.status === 'paid'), (c) => c.calc.due)), { icon: 'check', tone: 'primary' }),
    ], 'grid-cols-3') : '')
    + inTabs('clTab', tabs)
    + filterRow(picker('clType', [['', 'All Claim Types'], ...CLAIM_TYPES.map((t) => [t.code, t.name])], type, 'Claim Type'))
    + toolbar('claims', 'Search name or number', rows.length, ['claim', 'claims'])
    + list('claims', {
      rows, act: 'claim-open', emptyIcon: 'file-text', emptyTitle: 'No Claims', emptyText: 'Nothing with this status.',
      columns: [['Service Number', (r) => mono(r.m.svc)], ['Full Name', (r) => two(memberName(r.m), rankName(r.m.rank))], ['Claim Type', (r) => two(claimType(r.c.type).name, r.c.reason)], ['Claim (₦)', (r) => amount(r.c.calc.gross), NUM], ['Deduction (₦)', (r) => amount(r.c.calc.deducted) || '0.00', NUM], ['Amount Due (₦)', (r) => amount(r.c.calc.due) || '0.00', NUM], ['Date', (r) => dmy(r.c.date)], ['Status', (r) => claimPill(r.c)], ['Claim No', (r) => mono(r.c.no)]],
      card: (r) => ({ title: memberName(r.m), subtitle: `${claimType(r.c.type).name} · ${naira(r.c.calc.due)} · ${dmy(r.c.date)}`, aside: claimPill(r.c) }),
    });
}

// ---- the working, step by step --------------------------------------------------------------------------
function calcView(c) {
  const t = claimType(c.type);
  const k = c.calc;
  const steps = claimSteps(BOOK, c).map((s, i) => `<li class="rounded-card border border-border/70">
      <div class="flex items-center gap-2 border-b border-border px-3 py-2"><span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-brand/10 text-xs font-bold text-brand">${i + 1}</span><h3 class="min-w-0 flex-1 text-sm font-semibold">${esc(s.title)}</h3></div>
      <div class="px-3 py-1">${s.rows.map(([label, value, sub]) => `<div class="flex items-start gap-3 border-b border-border/60 py-2 text-sm last:border-0"><span class="min-w-0 flex-1">${esc(label)}${sub ? `<span class="block text-xs text-muted-foreground">${esc(sub)}</span>` : ''}</span><span class="whitespace-nowrap tabular-nums">${naira(value)}</span></div>`).join('') || '<p class="py-2 text-sm text-muted-foreground">Owes on no loan: nothing is taken off.</p>'}</div>
      <div class="flex justify-between gap-3 rounded-b-card bg-subtle/70 px-3 py-2 text-sm font-semibold"><span>${esc(s.label)}</span><span class="tabular-nums">${naira(s.total)}</span></div></li>`).join('');
  return `<ol class="space-y-3">${steps}</ol>
    <div class="mt-3 flex items-center justify-between gap-3 rounded-card bg-gradient-to-br from-brand-fill to-brand-deep px-4 py-3 text-on-fill"><span class="text-sm font-semibold">Amount Due</span><span class="text-2xl font-bold tabular-nums">${naira(k.due)}</span></div>
    <div class="mt-3 space-y-2">${t.basis === 'balance' ? openRule('C3', `The old discharge screen shows 10% on the contributions (${naira(k.tenPercent)}) and leaves it out of the total. It is left out here.`) : ''}
    ${t.bonus ? openRule('C2, C4', 'A NAVIP claim by rank adds 10% to the rank’s amount. The NAVIP schedule adds 12% to a different sum.') : ''}
    ${t.basis === 'rank' ? openRule('C13', 'The amount by rank is read from one table for each fund. In the old system that is the table its contribution screens call the monthly amounts.') : ''}
    ${t.basis === 'rank' && k.deductions.length ? openRule('C5', 'The old claim screen takes the whole interest again, plus the months not paid. The discharge screen takes the loan account’s balance.') : ''}</div>`;
}
function payeeView(c) {
  const p = claimPayees(BOOK, c);
  return `${p.list.length ? p.list.map((x) => `<div class="flex items-center gap-3 border-b border-border px-4 py-2.5 last:border-0"><span class="min-w-0 flex-1"><b class="block truncate text-sm font-semibold">${esc(x.name)}</b><span class="block truncate text-xs text-muted-foreground">${esc(x.relationship)}${x.share < 100 ? ` · ${x.share}%` : ''}${x.account ? ` · ${esc(x.bank)} ${esc(x.account)}` : ''}</span></span><span class="whitespace-nowrap text-sm font-medium tabular-nums">${naira(x.amount)}</span></div>`).join('') : empty('users', 'No Approved Beneficiaries', 'Enter them on the member’s Beneficiaries tab; a second person approves them.')}
    ${c.reason === 'Death of the member' && p.total !== 100 && p.list.length ? `<div class="px-4 py-2">${warnLine(`The approved shares add up to ${p.total}%. It cannot be paid until they cover the whole amount (M7).`)}</div>` : ''}`;
}
function viewClaim(id) {
  const c = claimById(id);
  if (!c) return pageHeader('Claim') + `<div class="${CARD}">${empty('file-text', 'No Such Claim')}</div>`;
  const m = BOOK.member(c.member);
  const t = claimType(c.type);
  const pay = claimPay(c);
  const tests = claimTests(BOOK, c);
  const stale = claimStale(c);
  const payees = claimPayees(BOOK, c);
  const unfit = c.calc.due <= 0n || (c.reason === 'Death of the member' && (payees.total !== 100 || !payees.list.length));
  const docs = BOOK.docs.filter((d) => d.module === 'claims' && pay && d.payment === pay.id);
  const notes = [
    c.status === 'rejected' ? warnLine(`Rejected: ${c.rejectReason}`, 'error') : '',
    stale ? warnLine('A loan or balance has changed since this was worked out. Work it out again before it goes further.') : '',
    c.status === 'waiting' ? decideNote('claims.register', c, aboutClaim(c)) : '',
    c.status === 'paying' && pay ? `<div class="rounded-card bg-warning-soft px-4 py-3 text-sm text-warning" role="note">A payment is waiting for approval: <button type="button" data-act="pay-open" data-id="${pay.id}" class="font-semibold underline underline-offset-2">${esc(pay.label)}</button>.</div>` : '',
  ].filter(Boolean).join('');
  let acts = b('Calculation', 'outline', `data-act="claim-print" data-id="${c.id}" data-what="calculation"`, 'printer') + b('Voucher', 'outline', `data-act="claim-print" data-id="${c.id}" data-what="voucher"`, 'printer');
  if (stale) acts += bIf('claims.register', 'add', 'Work It Out Again', 'primary', `data-act="claim-rework" data-id="${c.id}"`, 'refresh-cw');
  else if (c.status === 'waiting') acts += decide('claims.register', c, aboutClaim(c), `data-act="claim-approve" data-id="${c.id}" ${unfit ? 'disabled' : ''}`, `data-act="claim-reject" data-id="${c.id}"`, 'Claim Approval');
  else if (c.status === 'approved') acts += bIf('claims.payments', 'add', 'Claim Application Approval', 'primary', `data-act="claim-pay" data-id="${c.id}" ${unfit ? 'disabled' : ''}`, 'hand-coins');
  if (c.status === 'paid' && pay && !pay.reversal) acts += bIf('claims.payments', 'add', 'Claim Reversal', 'outline', `data-act="pay-reverse" data-id="${pay.id}"`, 'rotate-ccw');
  return backLink('claims', 'Claim Application')
    + pageHeader(`${t.name} · ${memberName(m)}`, `${m.svc} · ${rankName(m.rank)} · ${c.no}`, acts)
    + `<div class="mb-4 flex flex-wrap items-center gap-2">${claimPill(c)}${c.batch ? pill(`Batch ${c.batch}`, 'neutral') : ''}</div>`
    + (notes ? `<div class="mb-4 space-y-2">${notes}</div>` : '')
    + `<div class="grid grid-cols-5 items-start gap-4 phone:grid-cols-1">
      <div class="col-span-3 min-w-0 space-y-4 phone:col-span-1">${panel('How the Amount Is Worked Out', calcView(c))}
      ${docs.length ? panel('Postings', docs.map((d) => rowLink(rowText(`${d.no} · ${fundName(d.fund)}`, `${dmy(d.date)} · ${DOC_STATUS[d.status][0]}`, naira(sum(d.lines, (x) => x.dr))), { act: 'doc-open', id: d.id })).join(''), { pad: false })
    : c.status === 'rejected' || c.calc.due <= 0n ? '' : panel('What Paying It Posts', claimPostings(BOOK, c).map((p) => `<p class="mb-1 text-xs font-semibold text-muted-foreground">${esc(fundName(p.fund))}</p>${docLines(p.lines)}`).join('<div class="h-3"></div>'))}</div>
      <div class="col-span-2 min-w-0 space-y-4 phone:col-span-1">
        ${panel('The Claim', facts([['Service Number', m.svc], ['Full Name', { html: memberLink(m) }], ['Claim Type', t.name], ['Reason', c.reason], ['Date', dmy(c.date)], ['Remarks', c.remark], ['Entered By', signedAt(c.enteredBy, c.enteredOn)], ['Approved By', signedAt(c.approvedBy, c.approvedOn)], ['Paid On', dmy(c.paidOn)]]))}
        ${panel('Tests', testLines(tests))}
        ${panel('Paid To', payeeView(c), { pad: false })}
      </div></div>`;
}

// ---- a new claim ----------------------------------------------------------------------------------------
let claiming = null;
function claimForm(error = '') {
  const a = claiming;
  const iso = dmyToIso(a.date);
  const ready = a.member && a.type && a.reason && iso;
  const draft = ready ? { id: 0, type: a.type, member: a.member, reason: a.reason, date: iso } : null;
  if (draft) draft.calc = claimCalc(BOOK, draft);
  const tests = draft ? claimTests(BOOK, draft) : [];
  const blocked = tests.some((t) => t.key === 'once' && !t.ok);
  openDialog({
    title: 'Claim Application', size: 'lg',
    body: `<form id="claim-form" class="space-y-4" novalidate>${error ? warnLine(error, 'error') : ''}
      ${field('Service Number *', searchSelect('cf-member', 'member', a.member ? `m:${a.member}` : '', { then: 'claim-check' }))}
      <div class="grid grid-cols-3 gap-3 phone:grid-cols-1">
        ${field('Claim Type *', optionsSelect('cf-type', CLAIM_TYPES.map((t) => [t.code, t.name]), a.type, '-- Select --', 'data-then="claim-check"'))}
        ${field('Reason *', optionsSelect('cf-reason', CLAIM_REASONS.map((r) => [r, r]), a.reason, '-- Select --', 'data-then="claim-check"'))}
        ${field('Claim Date *', input('cf-date', a.date, 'placeholder="dd/mm/yyyy"'))}
      </div>
      ${field('Remarks', input('cf-remark', a.remark), { optional: true })}
      <div>${b('Work It Out', 'outline', 'data-act="claim-check"', 'check')}</div>
      ${draft ? `${calcView(draft)}<div class="rounded-card border border-border/70">${payeeView(draft)}</div>${testLines(tests)}` : ''}</form>`,
    foot: cancel() + b('Send for Approval', 'primary', `data-act="claim-save" ${draft && !blocked && draft.calc.due > 0n ? '' : 'disabled'}`, 'check'),
  });
}
const readClaimForm = () => Object.assign(claiming, { member: Number(dlgValue('cf-member').slice(2)) || 0, type: dlgValue('cf-type'), reason: dlgValue('cf-reason'), date: dlgValue('cf-date'), remark: dlgValue('cf-remark') });
const claimNo = () => `CLM-${TODAY.slice(2, 4)}${TODAY.slice(5, 7)}-${String(BOOK.claims.length + 1).padStart(4, '0')}`;
function addClaim(more) {
  const c = { id: BOOK.claims.length + 1, no: claimNo(), batch: '', status: 'waiting', enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '', remark: '', date: TODAY, ...more };
  if (!c.calc) c.calc = claimCalc(BOOK, c);
  BOOK.claims.push(c);
  return c;
}

// ---- a file of claims: the old layout -------------------------------------------------------------------
const CLAIM_FILES = {
  good: ['claims-december.xlsx', [['SM', 'NN/9045', 'Obi Chidi', 'DMB', '1000347233', '60000', 'Year end', 'CB-2612', 'Dependant Fund Claim'], ['AB', 'NN/9040', 'Uche Emeka', 'HTB', '1000308838', '75000', 'Year end', 'CB-2612', 'Dependant Fund Claim']]],
  bad: ['claims-with-mistakes.xlsx', [['SM', 'NN/9045', 'Obi Chidi', 'DMB', '1000347233', '60000', '', 'CB-2612', 'Dependant Fund Claim'], ['LS', 'NN/9999', 'Unknown Person', 'DMB', '1000000000', '90000', '', 'CB-2612', 'NAVIP Claim'], ['SM', 'NN/9045', 'Obi Chidi', 'DMB', '1000347233', '60000', '', 'CB-2612', 'Dependant Fund Claim'], ['WO', 'NN/9014', 'Nnadi Ola', 'XYZ', '1000102947', '-5', '', 'CB-2612', 'Retirement Claim']]],
};
function readClaimFile(key) {
  const [name, rows] = CLAIM_FILES[key];
  const seen = new Set();
  const out = rows.map(([rank, svc, account, bank, number, amountText, remark, batch, typeName], i) => {
    const errors = [];
    const m = BOOK.memberBySvc(svc);
    const t = CLAIM_TYPES.find((x) => x.name === typeName);
    const value = safeKobo(amountText);
    if (!m) errors.push('No member has this service number. No member is added from a file.');
    if (!t) errors.push(`"${typeName}" is not a claim type.`);
    if (!BANKS.some((x) => x[1] === bank)) errors.push(`"${bank}" is not a bank code.`);
    if (!(value > 0n)) errors.push('The amount is not above zero.');
    if (m && t && seen.has(`${m.id}/${t.code}`)) errors.push('The same member and claim type is twice in the file.');
    if (m && t && BOOK.claims.some((c) => c.member === m.id && c.type === t.code && !['rejected', 'reversed'].includes(c.status))) errors.push('This member already has a claim of this type.');
    if (m && t) seen.add(`${m.id}/${t.code}`);
    const row = { line: i + 2, svc, rank, name: m ? memberName(m) : account, bank, number, value, remark, batch, typeName, errors, type: t && t.code, member: m && m.id };
    row.calc = !errors.length ? claimCalc(BOOK, { type: t.code, member: m.id, date: TODAY }) : null;
    return row;
  });
  return { key, name, rows: out, bad: out.filter((r) => r.errors.length) };
}
function claimUploadDialog(result = null) {
  const body = !result
    ? `<p class="text-sm text-muted-foreground">The columns of the old file, by position: rank, service number, account name, bank code, account number, amount, remark, batch number, claim type.</p>
      ${dropZone('Excel file, sheet Sheet1')}<div>${b('Download the Empty File', 'outline', 'data-act="download" data-what="the empty claim file"', 'download')}</div>
      ${demoFiles('claim-file', [['good', CLAIM_FILES.good[0], '2 claims'], ['bad', CLAIM_FILES.bad[0], '4 rows with mistakes']])}`
    : `<p class="text-sm"><b>${esc(result.name)}</b> · ${plural(result.rows.length, 'row')}</p>
      ${result.bad.length ? warnLine(`${plural(result.bad.length, 'row')} with mistakes. Nothing is saved: correct the file and choose it again.`, 'error') : warnLine('No mistakes. Each claim waits for approval.', 'success')}
      ${lineTable({
        columns: [['Row', (r) => String(r.line)], ['Full Name', (r) => two(r.name, r.svc)], ['Claim', (r) => two(r.typeName, `Batch ${r.batch}`)], ['In the File (₦)', (r) => (r.value > 0n ? amount(r.value) : ''), 'num'], ['By Rank (₦)', (r) => (r.calc ? amount(r.calc.due) || '0.00' : ''), 'num'], ['Result', (r) => (r.errors.length ? `<span class="text-error">${esc(r.errors.join(' '))}</span>` : r.calc.due !== r.value ? pill('Differs', 'warning') : pill('Ready', 'success'))]],
        rows: result.rows, phone: (r) => ({ title: `Row ${r.line} · ${r.name}`, subtitle: r.errors.length ? r.errors.join(' ') : r.calc.due !== r.value ? 'Differs from the amount by rank' : 'Ready', amounts: [['In the File', r.value > 0n ? amount(r.value) : ''], ['By Rank', r.calc ? amount(r.calc.due) : '']] }),
      })}
      ${result.bad.length ? openRule('C11', 'The old upload adds a member it cannot find, and saves the same file twice if it is sent twice. Here both are listed as mistakes.') : openRule('C9, C10', 'The old upload takes the amount in the file as it is, with no status. Here the file’s amount is the claim and a difference from the amount by rank is shown to the approver.')}`;
  openDialog({
    title: 'Claim Application Upload', size: result ? '2xl' : 'md',
    body: `<div class="space-y-4">${body}</div>`,
    foot: result ? b('Choose Another File', 'outline', 'data-act="claim-upload"', 'upload') + (result.bad.length ? '' : b(`Save ${plural(result.rows.length, 'Claim')}`, 'primary', `data-act="claim-load" data-file="${result.key}"`, 'check')) : cancel(),
  });
}

// ---- payments -------------------------------------------------------------------------------------------
function viewClaimPayments() {
  const approved = rowsOr(BOOK.claims.filter((c) => c.status === 'approved'));
  const head = pageHeader('Claim Application Approval', 'Cheques and batches paying approved claims: approving one posts it at once', approved.length ? bIf('claims.payments', 'add', 'Claim Application Approval', 'primary', 'data-act="claim-pay"', 'hand-coins') : '');
  const toPay = approved.length ? panel('Approved and Not Yet Paid', approved.map((c) => { const m = BOOK.member(c.member); return rowLink(rowText(`${memberName(m)} · ${claimType(c.type).name}`, `${c.no} · approved ${dmy(c.approvedOn)}`, naira(c.calc.due)), { act: 'claim-open', id: c.id }); }).join(''), { pad: false, cls: 'mb-4' }) : '';
  return head + toPay + paymentsList('claim', 'clPays', 'claims.payments');
}
function claimPayForm(ids = [], error = '') {
  const approved = BOOK.claims.filter((c) => c.status === 'approved' && !claimStale(c));
  if (!approved.length) { toast('No approved claim is ready to be paid.', 'info'); return; }
  const chosen = ids.length ? ids : approved.map((c) => c.id);
  openDialog({
    title: 'Claim Application Approval', size: 'lg',
    body: `<form class="space-y-4" novalidate><div id="cp-error">${error ? warnLine(error, 'error') : ''}</div>
      <p class="text-sm">One cheque or bank schedule pays the claims ticked, each from its own fund. A second person approves it, and it is posted then.</p>
      <ul class="divide-y divide-border rounded-card border border-border/70">${approved.map((c) => { const m = BOOK.member(c.member); return `<li><label class="flex items-center gap-3 px-3 py-2.5 phone:min-h-12"><input type="checkbox" data-pay-item value="${c.id}" ${chosen.includes(c.id) ? 'checked' : ''} class="h-4 w-4" /><span class="min-w-0 flex-1"><b class="block truncate text-sm font-semibold">${esc(memberName(m))} · ${esc(claimType(c.type).name)}</b><span class="block text-xs text-muted-foreground">${esc(c.no)}</span></span><span class="text-sm font-medium tabular-nums">${naira(c.calc.due)}</span></label></li>`; }).join('')}</ul>
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">
        ${field('Batch No', input('cp-batch', 'CB-2612A'), { hint: 'Used when more than one claim is ticked.' })}
        ${field('Cheque No *', input('cp-cheque', '', 'inputmode="numeric"'))}
        ${field('Cheque Date *', input('cp-date', dmy(TODAY), 'placeholder="dd/mm/yyyy"'))}
      </div></form>`,
    foot: cancel() + b('Send for Approval', 'primary', 'data-act="claim-pay-save"', 'check'),
  });
}

// ---- types and amounts by rank ---------------------------------------------------------------------------
const amountSets = (type) => BOOK.claimAmounts.filter((s) => s.type === type).sort((a, c) => c.from.localeCompare(a.from));
function viewClaimTypes() {
  const waiting = isEmpty() ? [] : BOOK.claimAmounts.filter((s) => s.status === 'waiting');
  const tabs = [['amounts', 'Amounts by Rank', waiting.length], ['types', 'Claim Type']];
  const tab = tabNow('ctTab', tabs);
  let body = '';
  if (tab === 'types') {
    const rows = rowsOr(CLAIM_TYPES).map((t) => ({ id: t.code, t }));
    body = list('claimTypes', {
      rows, act: 'ct-open', emptyIcon: 'file-text', emptyTitle: 'No Claim Types',
      columns: [['Old Code', (r) => mono(r.t.old || 'N/A')], ['Claim Type', (r) => esc(r.t.name)], ['Fund', (r) => esc(r.t.fund ? fundName(r.t.fund) : 'NAVIP and Dependant Fund')], ['Worked From', (r) => (r.t.basis === 'rank' ? 'Rank' : 'Account balances')], ['10% Added', (r) => (r.t.bonus ? 'Yes' : 'No')], ['Loans Deducted', (r) => (r.t.deducts ? 'Yes' : 'No')]],
      card: (r) => ({ title: r.t.name, subtitle: `${r.t.basis === 'rank' ? 'By rank' : 'From balances'}${r.t.bonus ? ' · plus 10%' : ''}${r.t.deducts ? ' · less loans' : ''}` }),
    }) + `<div class="mt-4">${openRule('C1', 'The old system has no table of claim types: it tells them apart by the fund’s name or by the codes 10 and 20, read here as NAVIP and the dependant fund.')}</div>`;
  } else {
    const current = (type) => amountSets(type).find((s) => s.status === 'approved' && s.from <= BOOK.fund(type).openPeriod);
    body = `${waiting.map((s) => `<div class="mb-4 space-y-2 rounded-card border border-warning/40 bg-warning-soft p-4"><p class="text-sm font-semibold text-warning">New ${esc(claimType(s.type).name)} amounts from ${esc(period.label(s.from))} are waiting for approval</p><p class="text-sm text-warning">Entered by ${esc(userName(s.enteredBy))} on ${dmy(s.enteredOn)}.${ownEntry(s) ? ` ${OWN_TEXT}` : ''}</p><div class="flex flex-wrap justify-end gap-2">${decide('claims.types', s, false, `data-act="ca-approve" data-id="${s.id}"`, `data-act="ca-reject" data-id="${s.id}"`)}</div></div>`).join('')}
      ${panel('Amounts in Force', lineTable({
        columns: [['Rank', (r) => esc(r[0])], ...['NVP', 'DPF'].map((t) => [`${claimType(t).name} (₦)`, (r) => (current(t) ? amount(current(t).amounts[r[1]]) || '-' : '-'), 'num'])],
        rows: isEmpty() ? [] : RANKS, none: 'No amounts are in force.', phone: (r) => ({ title: r[0], amounts: ['NVP', 'DPF'].map((t) => [claimType(t).name, current(t) ? amount(current(t).amounts[r[1]]) || '-' : '-']) }),
      }))}
      <div class="mt-4">${openRule('C13', 'The old system keeps one row of amounts for each fund, with no date; an edit overwrites it. Its contribution screens call the same row the monthly amounts. Here claim amounts are a table of their own with the month they take effect.')}</div>`;
  }
  const actions = tab === 'amounts' ? bIf('claims.types', 'add', 'New Amounts', 'primary', 'data-act="ca-new"', 'plus') + b('Print', 'blue', 'data-act="ca-print"', 'printer') : '';
  return pageHeader('Claim Type', 'What can be claimed and how much each rank is paid', actions) + inTabs('ctTab', tabs) + body;
}
function amountsForm(type = 'NVP', from = '202701', error = '') {
  const now = amountSets(type).find((s) => s.status === 'approved');
  openDialog({
    title: 'New Claim Amounts', size: 'lg',
    body: `<form class="space-y-3" novalidate>${error ? warnLine(error, 'error') : ''}
      <div class="grid grid-cols-2 gap-3 phone:grid-cols-1">${field('Claim Type *', optionsSelect('ca-type', ['NVP', 'DPF'].map((t) => [t, claimType(t).name]), type, null, 'data-then="ca-type"'))}${field('Takes Effect From *', optionsSelect('ca-from', monthOptions(['202701', '202702', '202703', '202704']), from, null))}</div>
      <div class="grid grid-cols-3 gap-3 phone:grid-cols-2">${RANKS.map((r) => field(r[0], input(`ca-${r[1]}`, money.toDecimal(now ? now.amounts[r[1]] || 0n : 0n), 'inputmode="decimal"'))).join('')}</div></form>`,
    foot: cancel() + b('Send for Approval', 'primary', 'data-act="ca-save"', 'check'),
  });
}

// ---- reports: one member's claims, and the schedule by date ---------------------------------------------
function viewClaimReports() {
  const tabs = [['schedule', 'Claim Report By Date'], ['member', 'Claim Report By Personnel']];
  const tab = tabNow('crTab', tabs);
  let body = '';
  let print = '';
  if (tab === 'member') {
    const m = state.ui.crMember ? BOOK.member(state.ui.crMember) : null;
    const rows = m ? rowsOr(BOOK.claims.filter((c) => c.member === m.id)) : [];
    body = `<div class="${CARD} mb-4 p-3"><div class="max-w-md">${field('Service Number', searchSelect('cr-member', 'member', m ? `m:${m.id}` : '', { then: 'cr-member' }))}</div></div>`
      + (m ? list('claimMember', {
        rows: rows.map((c) => ({ id: String(c.id), c })), act: 'claim-open', emptyIcon: 'file-text', emptyTitle: 'No Claim', emptyText: `${memberName(m)} has made no claim.`,
        columns: [['Service Number', () => mono(m.svc)], ['Beneficiary', (r) => esc(paidTo(r.c, 'name'))], ['Bank', (r) => esc(paidTo(r.c, 'bank'))], ['Account Number', (r) => mono(paidTo(r.c, 'account'))], ['Amount Due (₦)', (r) => amount(r.c.calc.due) || '0.00', NUM], ['Date', (r) => dmy(r.c.date)], ['Remarks', (r) => `<span class="block max-w-[10rem] truncate">${esc(r.c.remark || 'N/A')}</span>`], ['Claim Type', (r) => two(claimType(r.c.type).name, r.c.no)], ['Status', (r) => claimPill(r.c)]],
        card: (r) => ({ title: claimType(r.c.type).name, subtitle: `${r.c.no} · due ${naira(r.c.calc.due)}`, aside: claimPill(r.c) }),
      }) : `<div class="${CARD}">${empty('users', 'Choose Personnel', 'Type two characters of the name or service number.')}</div>`);
    if (rows.length) print = b('Print', 'blue', 'data-act="cr-print"', 'printer');
  } else {
    const d = claimScheduleData();
    // Status, Start Date and End Date as the old page had them; the claim type is new
    body = filterRow(picker('crStatus', [['', 'All Statuses'], ['waiting', 'Waiting for Approval'], ['approved', 'Approved, Not Paid'], ['paid', 'Paid']], state.ui.crStatus || '', 'Status')
      + ['From', 'To'].map((k) => `<div class="w-36 min-w-0 phone:w-full"><label class="${LABEL}">${k === 'From' ? 'Start Date' : 'End Date'}</label><input data-ui="cr${k}" name="ui-cr${k}" value="${esc(state.ui[`cr${k}`] || (k === 'From' ? '01/10/2026' : dmy(TODAY)))}" class="${INPUT}" placeholder="dd/mm/yyyy" /></div>`).join('')
      + picker('crType', CLAIM_TYPES.map((t) => [t.code, t.name]), d.type, 'Claim Type'))
      + list('claimSchedule', {
        rows: d.rows, act: 'claim-open', emptyIcon: 'file-text', emptyTitle: 'No Claim in These Dates',
        columns: [['Account Name', (r) => esc(r.payee.name)], ['Designation', (r) => esc(r.member.rank)], ['Bank', (r) => esc(r.payee.bank || 'N/A')], ['Account Number', (r) => mono(r.payee.account || 'N/A')], ['Amount (₦)', (r) => amount(r.payee.amount), NUM], ['Remarks', (r) => `<span class="block max-w-[14rem] truncate">${esc(r.claim.remark || 'N/A')}</span>`], ['Status', (r) => claimPill(r.claim)]],
        card: (r) => ({ title: r.payee.name, subtitle: `${r.member.svc} · ${naira(r.payee.amount)}`, aside: claimPill(r.claim) }),
      })
      + (d.rows.length ? `<div class="mt-3 flex justify-between gap-3 rounded-card bg-subtle/70 px-4 py-3 text-sm font-semibold"><span>Total</span><span class="tabular-nums">${naira(sum(d.rows, (r) => r.payee.amount))}</span></div>` : '')
      + `<div class="mt-4">${openRule('C2', 'The old NAVIP schedule by date adds the claim’s “interest” figure to the amount due again, and is headed as the dependant fund’s. Here the amount is what is due.')}</div>`;
    if (d.rows.length) print = b('Print', 'blue', 'data-act="cr-print"', 'printer') + b('Excel', 'outline', 'data-act="download" data-what="the schedule as a spreadsheet"', 'download');
  }
  return pageHeader('Claim Report', 'A member’s claims, and the payment schedule of a period', print) + inTabs('crTab', tabs) + body;
}
// whom a claim pays, in one cell
const paidTo = (c, key) => { const list_ = claimPayees(BOOK, c).list; return (key === 'name' ? list_.map((x) => x.name).join(', ') : list_.length === 1 ? list_[0][key] : list_.length ? 'Several' : '') || 'N/A'; };
function claimScheduleData() {
  const type = state.ui.crType || 'DPF';
  const from = dmyToIso(state.ui.crFrom || '01/10/2026') || '2026-10-01';
  const to = dmyToIso(state.ui.crTo || dmy(TODAY)) || TODAY;
  const rows = rowsOr(BOOK.claims.filter((c) => c.type === type && c.date >= from && c.date <= to && !['rejected', 'reversed'].includes(c.status) && (!state.ui.crStatus || c.status === state.ui.crStatus)))
    .flatMap((c) => claimPayees(BOOK, c).list.map((p, i) => ({ id: String(c.id), key: `${c.id}-${i}`, claim: c, member: BOOK.member(c.member), payee: p })));
  return { type, from, to, rows };
}

Object.assign(PART_ACT, {
  'claim-open': (el) => { closeDialog(); location.hash = `#claims/${el.dataset.id}`; },
  'claim-new': (el) => { claiming = { member: Number(el.dataset.member) || 0, type: '', reason: '', date: dmy(TODAY), remark: '' }; claimForm(); },
  'claim-check': () => {
    if (!claiming || !document.getElementById('claim-form')) return;
    readClaimForm();
    const top = document.getElementById('dialog-body').scrollTop;
    claimForm(!dmyToIso(claiming.date) ? 'Give the date as dd/mm/yyyy.' : '');
    document.getElementById('dialog-body').scrollTop = top;
  },
  'claim-save': () => {
    const before = JSON.stringify(claiming);
    readClaimForm();
    const a = claiming;
    if (!a.member || !a.type || !a.reason || !dmyToIso(a.date)) { claimForm('Give the service number, claim type, reason and date.'); return; }
    if (JSON.stringify(a) !== before) { claimForm(); return; }
    const c = addClaim({ type: a.type, member: a.member, reason: a.reason, date: dmyToIso(a.date), remark: a.remark });
    claiming = null;
    changed(`${c.no} sent for approval.`);
  },
  'claim-upload': () => claimUploadDialog(),
  'claim-file': (el) => claimUploadDialog(readClaimFile(el.dataset.file)),
  'claim-load': (el) => {
    const result = readClaimFile(el.dataset.file);
    if (result.bad.length) return;
    result.rows.forEach((r) => addClaim({ type: r.type, member: r.member, reason: 'Leaving the service', batch: r.batch, remark: r.remark || `From ${result.name}`, calc: { ...r.calc, due: r.value, gross: r.value + r.calc.deducted, fromFile: r.value } }));
    changed(`${plural(result.rows.length, 'claim')} saved, waiting for approval.`);
  },
  'claim-rework': (el) => {
    const c = claimById(el.dataset.id);
    Object.assign(c, { calc: claimCalc(BOOK, c), status: 'waiting', approvedBy: '', approvedOn: '', enteredBy: ME.username, enteredOn: TODAY });
    changed('Worked out again. It waits for approval.');
  },
  'claim-approve': (el) => {
    const c = claimById(el.dataset.id);
    confirmIdentity(`Approve ${c.no}: ${naira(c.calc.due)} to ${memberFull(BOOK.member(c.member))}${c.reason === 'Death of the member' ? '’s beneficiaries' : ''}. Nothing is posted until it is paid.`, 'Approve', () => {
      Object.assign(c, { status: 'approved', approvedBy: ME.username, approvedOn: TODAY });
      changed('Claim approved. It can now be paid.');
    });
  },
  'claim-reject': (el) => { const c = claimById(el.dataset.id); askReason('Reject Claim', 'The claim stays on record with your reason.', 'Reject', (reason) => { Object.assign(c, { status: 'rejected', rejectReason: reason, approvedBy: ME.username, approvedOn: TODAY }); changed('Claim rejected.', 'info'); }); },
  'claim-pay': (el) => claimPayForm(el.dataset.id ? [Number(el.dataset.id)] : []),
  'claim-pay-save': () => {
    const items = [...document.querySelectorAll('[data-pay-item]')].filter((x) => x.checked).map((x) => Number(x.value));
    const cheque = dlgValue('cp-cheque');
    const date = dmyToIso(dlgValue('cp-date'));
    const batch = dlgValue('cp-batch');
    const error = !items.length ? 'Tick at least one claim.' : !/^\d{6}$/.test(cheque) ? 'Give the 6 digits of the cheque number.' : BOOK.payments.some((p) => p.cheque === cheque && p.status !== 'rejected') ? 'That cheque number is already on another payment.' : !date ? 'Give the cheque date as dd/mm/yyyy.' : items.length > 1 && !batch ? 'Give the batch a name.' : '';
    if (error) { dialogError('cp-error', error); return; }
    const claims = items.map(claimById);
    const single = claims.length === 1;
    claims.forEach((c) => { c.status = 'paying'; if (!single) c.batch = batch; });
    BOOK.payments.push({ id: BOOK.payments.length + 1, kind: 'claim', items, label: single ? claims[0].no : `batch ${batch}`, bank: claimType(claims[0].type).fund ? BOOK.fund(claimType(claims[0].type).fund).bank : '', cheque, chequeDate: date, date: TODAY, docs: [], status: 'waiting', enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '' });
    changed('Payment sent for approval.');
  },
  'claim-list-print': () => printList('Claim Application', [['Service No', 'code'], ['Name'], ['Claim Type'], ['Amount Due', 'num'], ['Claim No', 'code'], ['Status']], BOOK.claims.map((c) => [BOOK.member(c.member).svc, memberName(BOOK.member(c.member)), claimType(c.type).name, amount(c.calc.due) || '0.00', c.no, CLAIM_STATUS[c.status].label])),
  'claim-print': (el) => { const c = claimById(el.dataset.id); showPdf(el.dataset.what === 'voucher' ? 'Claim Voucher' : 'Claim Calculation', ...(el.dataset.what === 'voucher' ? claimVoucherData(BOOK, c) : claimCalcData(BOOK, c))); },
  'ct-open': (el) => {
    const t = claimType(el.dataset.id);
    openDialog({ title: t.name, size: 'sm', body: facts([['Old Code', t.old], ['Fund', t.fund ? fundName(t.fund) : 'NAVIP and Dependant Fund'], ['Worked From', t.basis === 'rank' ? 'The amount for the rank' : 'The contribution balances'], ['10% Added', t.bonus ? 'Yes' : 'No'], ['Loans Deducted', t.deducts ? 'The member’s own, one by one' : 'No'], ['Charged To', t.basis === 'rank' ? '5030-0001 · Claims Paid to Members' : 'The member’s contribution accounts']]), foot: cancel('Close') });
  },
  'ca-new': () => amountsForm(),
  'ca-type': (el) => amountsForm(el.value, dlgValue('ca-from')),
  'ca-save': () => {
    const type = dlgValue('ca-type');
    const from = dlgValue('ca-from');
    const values = RANKS.map((r) => [r[1], safeKobo(dlgValue(`ca-${r[1]}`))]);
    if (values.some(([, v]) => v === null)) { amountsForm(type, from, 'An amount is not a number.'); return; }
    BOOK.claimAmounts.push({ id: BOOK.claimAmounts.length + 1, type, from, amounts: Object.fromEntries(values), status: 'waiting', enteredBy: ME.username, enteredOn: TODAY, approvedBy: '', approvedOn: '' });
    changed('New claim amounts sent for approval.');
  },
  'ca-approve': (el) => { const s = BOOK.claimAmounts.find((x) => x.id === Number(el.dataset.id)); confirmIdentity(`Approve the new ${claimType(s.type).name} amounts from ${period.label(s.from)}.`, 'Approve', () => { Object.assign(s, { status: 'approved', approvedBy: ME.username, approvedOn: TODAY }); changed('Amounts approved.'); }); },
  'ca-reject': (el) => { const s = BOOK.claimAmounts.find((x) => x.id === Number(el.dataset.id)); askReason('Reject Amounts', 'The amounts in force stay.', 'Reject', (reason) => { Object.assign(s, { status: 'rejected', reason }); changed('Amounts rejected.', 'info'); }); },
  'ca-print': () => printList('Claim Amounts by Rank', [['Rank'], ['NAVIP Claim', 'num'], ['Dependant Fund Claim', 'num']], RANKS.map((r) => [r[0], ...['NVP', 'DPF'].map((t) => { const s = amountSets(t).find((x) => x.status === 'approved'); return s ? amount(s.amounts[r[1]]) || '-' : '-'; })])),
  'cr-member': (el) => { state.ui.crMember = Number(el.value.slice(2)); render(); },
  'cr-print': () => {
    if (tabNow('crTab', [['schedule'], ['member']]) === 'member') {
      const m = BOOK.member(state.ui.crMember);
      printList(`Claim Report By Personnel: ${memberName(m)}`, [['Claim No', 'code'], ['Claim Type'], ['Contributed Amount', 'num'], ['Outstanding Loan', 'num'], ['Amount Due', 'num'], ['Beneficiary'], ['Status']], BOOK.claims.filter((c) => c.member === m.id).map((c) => [c.no, claimType(c.type).name, amount(c.calc.gross), amount(c.calc.deducted) || '0.00', amount(c.calc.due), paidTo(c, 'name'), CLAIM_STATUS[c.status].label]), [{ label: 'Service No', value: m.svc }, { label: 'Rank', value: rankName(m.rank) }]);
    } else showPdf('Claim Schedule', ...claimScheduleSheet(BOOK, claimScheduleData()));
  },
});
