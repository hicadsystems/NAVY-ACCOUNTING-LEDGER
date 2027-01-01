/*
 * Opening balances: once per fund, from a file in the template's layout. The file is checked before anything is
 * loaded; a second person approves; it loads completely or not at all. Those worked out from payroll's history come from the
 * load of the old records and wait in the same way; the office adds its banks and the rest, and the fund's own balance follows.
 */
const OPENING_FROM_FILE = ['Get the Template', 'Upload and Check', 'Approval', 'Loaded'];
const OPENING_FROM_PAYROLL = ['Worked Out From Payroll', 'Add the Rest', 'Approval', 'Loaded'];
const openingSteps = (at, names = OPENING_FROM_FILE) => `<ol class="${CARD} mb-4 grid grid-cols-4 gap-2 p-3 phone:grid-cols-1" aria-label="Steps">${names.map((t, i) => `<li class="flex items-center gap-2 text-sm" ${i === at ? 'aria-current="step"' : ''}><span class="flex h-7 w-7 flex-none items-center justify-center rounded-full text-xs font-bold ${i < at ? 'bg-success text-on-fill' : i === at ? 'bg-brand text-brand-foreground' : 'bg-muted text-muted-foreground'}">${i < at ? ic('check', 'icon h-3.5 w-3.5') : i + 1}</span><span class="${i === at ? 'font-semibold' : 'text-muted-foreground'}">${t}</span></li>`).join('')}</ol>`;

// the made-up file for a fund with no balances yet: its bank, its trustee account and the loans out
function sampleOpening(f) {
  const loanLines = f.loan ? [[5, '320000.00'], [11, '275000.00'], [23, '180000.00'], [28, '96000.00']].map(([id, v]) => ({ acct: BOOK.memberAcct(f.loan, id), dr: K(v), cr: 0n, memo: '' })) : [];
  const lines = [{ acct: f.bank, dr: K('850000.00'), cr: 0n, memo: '' }, ...(f.trustee ? [{ acct: f.trustee, dr: K('150000.00'), cr: 0n, memo: '' }] : []), ...loanLines];
  lines.push({ acct: f.surplus, dr: 0n, cr: sum(lines, (l) => l.dr), memo: '' });
  return lines;
}

// what the load works out from payroll's history: what members paid in, what they owe, and the sum of the numbers nobody has
function workedOpening(f) {
  const of = (main, rows, side) => rows.map(([id, v]) => ({ acct: BOOK.memberAcct(main, id), dr: side === 'dr' ? K(v) : 0n, cr: side === 'cr' ? K(v) : 0n, memo: '', part: 'history' }));
  const lines = [...(f.contribution ? of(f.contribution, [[5, '148500.00'], [11, '96250.00'], [23, '61750.00'], [28, '43000.00']], 'cr') : []), ...(f.loan ? of(f.loan, [[5, '320000.00'], [11, '275000.00'], [23, '180000.00'], [28, '96000.00']], 'dr') : [])];
  return withOwn(f, lines);
}
// the fund's own balance is what makes the two sides equal
function withOwn(f, lines) {
  const rest = lines.filter((l) => l.part !== 'own');
  const gap = sum(rest, (l) => l.dr) - sum(rest, (l) => l.cr);
  return gap ? [...rest, { acct: f.surplus, dr: gap < 0n ? -gap : 0n, cr: gap > 0n ? gap : 0n, memo: '', part: 'own' }] : rest;
}
function openingMadeOf(lines) {
  const office = lines.filter((l) => l.part === 'office');
  const own = lines.find((l) => l.part === 'own');
  const members = (side) => lines.filter((l) => l.part === 'history' && l[side]);
  const of = (rows, side, one) => `${plural(rows.length, one)}, ${naira(sum(rows, (l) => l[side]))}`;
  const sides = [['dr', 'Debit'], ['cr', 'Credit']].map(([k, label]) => [office.filter((l) => l[k]), k, label]).filter(([rows]) => rows.length).map(([rows, k, label]) => `${of(rows, k, 'account')} ${label}`);
  return panel('What They Are Made Of', `<div class="grid grid-cols-2 gap-x-6 phone:grid-cols-1">${facts([['Contributions', of(members('cr'), 'cr', 'member')], ['Loans Owed', of(members('dr'), 'dr', 'member')], ['Numbers With No Member', naira(0n)]])}${facts([['Added by the Office', sides.join('; ') || 'Nothing yet: banks, investments and what else is owed'], ['Fund’s Own Balance', own ? `${naira(own.dr || own.cr)} ${own.dr ? 'Debit' : 'Credit'}` : naira(0n)], ['Total Each Side', naira(sum(lines, (l) => l.dr))]])}</div>`);
}

const openingTable = (lines, takes = false) => `${lineTable({
  columns: [['Code', (l) => `<span class="font-mono text-xs">${esc(BOOK.acctCode(l.acct))}</span>`], ['Description', (l) => `<span class="font-medium">${esc(BOOK.acctName(l.acct))}</span>`], ['Debit (₦)', (l) => amount(l.dr), 'num'], ['Credit (₦)', (l) => amount(l.cr), 'num'], ...(takes ? [['', takeOut]] : [])],
  rows: lines,
  foot: ['Total', '', amount(sum(lines, (l) => l.dr)), amount(sum(lines, (l) => l.cr)), ...(takes ? [''] : [])],
  phone: (l) => ({ title: BOOK.acctName(l.acct), subtitle: BOOK.acctCode(l.acct), amounts: [['Debit', amount(l.dr)], ['Credit', amount(l.cr)]], action: takes ? takeOut(l) : '' }),
})}`;
const takeOut = (l) => (l.part === 'office' ? `<button type="button" class="${btn.ghost} desk:-my-1.5" data-act="opening-take-out" data-id="${esc(l.acct)}" aria-label="Take Out ${esc(BOOK.acctCode(l.acct))}">${ic('x')}Take Out</button>` : '');

function viewOpening() {
  const f = fundNow();
  const o = isEmpty() ? null : BOOK.openings[f.id];
  const head = (actions = '') => pageHeader('Open Balance', `${f.name}: the balances the books start from, loaded once`, actions);
  if (o && o.status === 'loaded') {
    const d = docById(o.doc);
    return head(b('Print Voucher', 'blue', `data-act="doc-print" data-id="${d.id}"`, 'printer')) + openingSteps(4, o.worked ? OPENING_FROM_PAYROLL : OPENING_FROM_FILE)
      + `<div class="space-y-4">${warnLine(`Loaded. Opening balances load once; a mistake is put right with a journal.`, 'success')}
        ${panel('Loaded', `<div class="grid grid-cols-2 gap-x-6 phone:grid-cols-1">${facts([['File', o.file], ['Balances As At', dmy(period.previous(d.period) ? lastDay(period.previous(d.period)) : d.date)], ['Document', d.no]])}${facts([['Entered By', userName(o.enteredBy)], ['Approved By', userName(o.approvedBy)], ['Total Each Side', naira(docTotal(d))]])}</div><div class="mt-4">${b('Open the Document', 'outline', `data-act="doc-open" data-id="${d.id}"`, 'eye')}</div>`)}</div>`;
  }
  if (o && o.status === 'waiting') {
    const own = ownEntry(o);
    const hand = !own && !!o.hands && o.hands.includes(ME.username);
    const fills = o.worked && can('accounts.opening', 'add');
    const actions = (fills ? b('Add Account', 'outline', 'data-act="opening-add"', 'plus') : '') + (own || hand ? b('Approve and Load', 'primary', `disabled title="${OWN_TEXT}"`, 'shield-check')
      : can('accounts.opening', 'approve') ? `<button type="button" data-act="opening-reject" class="${btn.outline} text-destructive">${ic('x')}Reject</button>${b('Approve and Load', 'primary', 'data-act="opening-approve"', 'shield-check')}` : '');
    return head(actions) + (o.worked ? openingSteps(o.lines.some((l) => l.part === 'office') ? 2 : 1, OPENING_FROM_PAYROLL) : openingSteps(2)) + `<div class="space-y-4">${own ? ownNote('these balances') : warnLine(`${userName(o.enteredBy)} sent ${o.file} for approval. Nothing is in the books yet.`)}${hand ? warnLine('You added to these balances, so another person must approve them.') : ''}${o.worked ? openingMadeOf(o.lines) : ''}${openingTable(o.lines, fills && o.lines.some((l) => l.part === 'office'))}</div>`;
  }
  const may = can('accounts.opening', 'add');
  return head(may ? b('Download Template', 'outline', 'data-act="download" data-what="the template file"', 'download') + b('Open Balance Upload', 'primary', 'data-act="opening-upload"', 'upload') : '')
    + openingSteps(o ? 1 : 0)
    + `<div class="${CARD} overflow-hidden">${empty('upload', 'No Opening Balances Yet', `Fill the template with each account's balance in ${f.name}, debits and credits equal, and upload it. It is checked before anything is loaded.`)}</div>`;
}

function openingUpload() {
  openDialog({
    title: 'Open Balance Application Upload', size: 'lg',
    body: `<div class="space-y-4">${dropZone('Excel file in the template’s layout: code, description, debit, credit')}${demoFiles('opening-file', [['good', 'opening-balances-2026.xlsx', 'A file that passes every check'], ['bad', 'opening-balances-draft.xlsx', 'A file with mistakes'], ['payroll', 'The load of the old records', 'Balances worked out from payroll’s history, waiting']])}</div>`,
    foot: cancel(),
  });
}
function openingAdd() {
  const f = fundNow();
  const taken = new Set(BOOK.openings[f.id].lines.map((l) => l.acct));
  const accounts = BOOK.accounts.filter((a) => a.active && a.code !== f.surplus && !taken.has(a.code));
  openDialog({
    title: 'Add Account', size: 'md',
    body: `<form class="space-y-4" novalidate><p class="text-sm leading-relaxed text-muted-foreground">A bank, an investment or something else owed, as it stood the day before the books begin. The fund’s own balance follows.</p>
      ${field('Account', optionsSelect('account', accounts.map((a) => [a.code, `${a.code} · ${a.name}`]), f.bank && !taken.has(f.bank) ? f.bank : ''))}
      ${field('Debit or Credit', optionsSelect('side', [['dr', 'Debit: the fund has it or is owed it'], ['cr', 'Credit: the fund owes it']]))}
      ${field('Amount (₦)', input('amount', '', 'inputmode="decimal" placeholder="0.00"'))}</form>`,
    foot: cancel() + b('Add Account', 'primary', 'data-act="opening-add-save"', 'check'),
  });
}
function openingResult(kind) {
  const f = fundNow();
  if (kind === 'payroll') {
    closeDialog();
    BOOK.openings[f.id] = { status: 'waiting', worked: true, file: 'payroll-history.xlsx', lines: workedOpening(f), enteredBy: 'admin', hands: [], on: TODAY };
    changed('Opening balances worked out from payroll’s history are waiting.');
    return;
  }
  if (kind === 'bad') {
    const errors = [['4', '1999-0001', 'This account is not in the chart.'], ['6', '1320-NN/9999', 'No member has this service number.'], ['7', f.bank, '"85O,000" is not an amount.'], ['9', f.trustee, 'This account is also on row 3.'], ['Total', '', 'Debits and credits differ by ₦5,000.00.']];
    openDialog({
      title: 'Check Result', size: 'lg',
      body: `<div class="space-y-4">${warnLine('The file has mistakes, so nothing was loaded. Correct it and upload it again.', 'error')}${lineTable({ columns: [['Row', (r) => r[0]], ['Code', (r) => `<span class="font-mono text-xs">${esc(r[1])}</span>`], ['What Is Wrong', (r) => esc(r[2])]], rows: errors, phone: (r) => ({ title: r[2], subtitle: `Row ${r[0]}${r[1] ? ` · ${r[1]}` : ''}`, amounts: [] }) })}</div>`,
      foot: cancel('Close') + b('Upload Again', 'primary', 'data-act="opening-upload"', 'upload'),
    });
    return;
  }
  const lines = sampleOpening(f);
  openDialog({
    title: 'Check Result', size: '2xl',
    body: `<div class="space-y-4">${warnLine(`${plural(lines.length, 'row')} read, no mistakes. Debits equal credits. Nothing is loaded until it is approved.`, 'success')}${openingTable(lines)}</div>`,
    foot: cancel() + b('Send for Approval', 'primary', 'data-act="opening-send"', 'check'),
  });
}

Object.assign(PART_ACT, {
  'opening-upload': openingUpload,
  'opening-file': (el) => openingResult(el.dataset.file),
  'opening-add': openingAdd,
  'opening-add-save': () => {
    const f = fundNow();
    const o = BOOK.openings[f.id];
    const acct = dlgValue('account');
    const side = dlgValue('side');
    const typed = dlgValue('amount').replace(/,/g, '');
    if (!acct || !side || !/^\d+(\.\d{1,2})?$/.test(typed) || !K(typed)) { toast('Choose the account and its side, and give the amount.', 'error'); return; }
    o.lines = withOwn(f, [...o.lines.filter((l) => l.part !== 'own'), { acct, dr: side === 'dr' ? K(typed) : 0n, cr: side === 'cr' ? K(typed) : 0n, memo: '', part: 'office' }]);
    o.hands.push(ME.username);
    closeDialog();
    changed('Account added.');
  },
  'opening-take-out': (el) => {
    const f = fundNow();
    const o = BOOK.openings[f.id];
    o.lines = withOwn(f, o.lines.filter((l) => l.acct !== el.dataset.id));
    o.hands.push(ME.username);
    changed(`${BOOK.acctCode(el.dataset.id)} taken out.`, 'info');
  },
  'opening-send': () => {
    const f = fundNow();
    BOOK.openings[f.id] = { status: 'waiting', file: 'opening-balances-2026.xlsx', lines: sampleOpening(f), enteredBy: ME.username, on: TODAY };
    changed('Opening balances sent for approval.');
  },
  'opening-approve': () => {
    const f = fundNow();
    const o = BOOK.openings[f.id];
    confirmIdentity(`Load the opening balances of ${f.name}, ${naira(sum(o.lines, (l) => l.dr))} each side. This is done once.`, 'Approve and Load', () => {
      const d = BOOK.addDoc(f.id, 'opening', `${f.openPeriod.slice(0, 4)}-${f.openPeriod.slice(4)}-01`, 'Opening balances', 'Balances brought in', o.lines, { enteredBy: o.enteredBy, enteredOn: o.on, sentOn: o.on, approvedBy: ME.username, approvedOn: TODAY });
      BOOK.openings[f.id] = { ...o, status: 'loaded', doc: d.id, approvedBy: ME.username };
      changed('Opening balances loaded.');
    });
  },
  'opening-reject': () => { const f = fundNow(); askReason('Reject Opening Balances', BOOK.openings[f.id].worked ? 'Nothing is loaded, and what the office added goes too. The old records can be loaded again.' : 'Nothing is loaded. The person can upload a corrected file.', 'Reject', () => { delete BOOK.openings[f.id]; changed('Opening balances rejected.', 'info'); }); },
});
