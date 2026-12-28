/*
 * Opening balances: once per fund, from a file in the template's layout. The file is checked before anything is
 * loaded; a second person approves; it loads completely or not at all.
 */
const openingSteps = (at) => `<ol class="${CARD} mb-4 grid grid-cols-4 gap-2 p-3 phone:grid-cols-1" aria-label="Steps">${['Get the Template', 'Upload and Check', 'Approval', 'Loaded'].map((t, i) => `<li class="flex items-center gap-2 text-sm" ${i === at ? 'aria-current="step"' : ''}><span class="flex h-7 w-7 flex-none items-center justify-center rounded-full text-xs font-bold ${i < at ? 'bg-success text-on-fill' : i === at ? 'bg-brand text-brand-foreground' : 'bg-muted text-muted-foreground'}">${i < at ? ic('check', 'icon h-3.5 w-3.5') : i + 1}</span><span class="${i === at ? 'font-semibold' : 'text-muted-foreground'}">${t}</span></li>`).join('')}</ol>`;

// the made-up file for a fund with no balances yet: its bank, its trustee account and the loans out
function sampleOpening(f) {
  const loanLines = f.loan ? [[5, '320000.00'], [11, '275000.00'], [23, '180000.00'], [28, '96000.00']].map(([id, v]) => ({ acct: BOOK.memberAcct(f.loan, id), dr: K(v), cr: 0n, memo: '' })) : [];
  const lines = [{ acct: f.bank, dr: K('850000.00'), cr: 0n, memo: '' }, ...(f.trustee ? [{ acct: f.trustee, dr: K('150000.00'), cr: 0n, memo: '' }] : []), ...loanLines];
  lines.push({ acct: f.surplus, dr: 0n, cr: sum(lines, (l) => l.dr), memo: '' });
  return lines;
}

const openingTable = (lines) => `${lineTable({
  columns: [['Code', (l) => `<span class="font-mono text-xs">${esc(BOOK.acctCode(l.acct))}</span>`], ['Description', (l) => `<span class="font-medium">${esc(BOOK.acctName(l.acct))}</span>`], ['Debit (₦)', (l) => amount(l.dr), 'num'], ['Credit (₦)', (l) => amount(l.cr), 'num']],
  rows: lines,
  foot: ['Total', '', amount(sum(lines, (l) => l.dr)), amount(sum(lines, (l) => l.cr))],
  phone: (l) => ({ title: BOOK.acctName(l.acct), subtitle: BOOK.acctCode(l.acct), amounts: [['Debit', amount(l.dr)], ['Credit', amount(l.cr)]] }),
})}`;

function viewOpening() {
  const f = fundNow();
  const o = isEmpty() ? null : BOOK.openings[f.id];
  const head = (actions = '') => pageHeader('Open Balance', `${f.name}: the balances the books start from, loaded once`, actions);
  if (o && o.status === 'loaded') {
    const d = docById(o.doc);
    return head(b('Print Voucher', 'blue', `data-act="doc-print" data-id="${d.id}"`, 'printer')) + openingSteps(4)
      + `<div class="space-y-4">${warnLine(`Loaded. Opening balances load once; a mistake is put right with a journal.`, 'success')}
        ${panel('Loaded', `<div class="grid grid-cols-2 gap-x-6 phone:grid-cols-1">${facts([['File', o.file], ['Balances As At', dmy(period.previous(d.period) ? lastDay(period.previous(d.period)) : d.date)], ['Document', d.no]])}${facts([['Entered By', userName(o.enteredBy)], ['Approved By', userName(o.approvedBy)], ['Total Each Side', naira(docTotal(d))]])}</div><div class="mt-4">${b('Open the Document', 'outline', `data-act="doc-open" data-id="${d.id}"`, 'eye')}</div>`)}</div>`;
  }
  if (o && o.status === 'waiting') {
    const own = ownEntry(o);
    const actions = own ? b('Approve and Load', 'primary', `disabled title="${OWN_TEXT}"`, 'shield-check')
      : can('accounts.opening', 'approve') ? `<button type="button" data-act="opening-reject" class="${btn.outline} text-destructive">${ic('x')}Reject</button>${b('Approve and Load', 'primary', 'data-act="opening-approve"', 'shield-check')}` : '';
    return head(actions) + openingSteps(2) + `<div class="space-y-4">${own ? ownNote('these balances') : warnLine(`${userName(o.enteredBy)} sent ${o.file} for approval. Nothing is in the books yet.`)}${openingTable(o.lines)}</div>`;
  }
  const may = can('accounts.opening', 'add');
  return head(may ? b('Download Template', 'outline', 'data-act="download" data-what="the template file"', 'download') + b('Open Balance Upload', 'primary', 'data-act="opening-upload"', 'upload') : '')
    + openingSteps(o ? 1 : 0)
    + `<div class="${CARD} overflow-hidden">${empty('upload', 'No Opening Balances Yet', `Fill the template with each account's balance in ${f.name}, debits and credits equal, and upload it. It is checked before anything is loaded.`)}</div>`;
}

function openingUpload() {
  openDialog({
    title: 'Open Balance Application Upload', size: 'lg',
    body: `<div class="space-y-4">${dropZone('Excel file in the template’s layout: code, description, debit, credit')}${demoFiles('opening-file', [['good', 'opening-balances-2026.xlsx', 'A file that passes every check'], ['bad', 'opening-balances-draft.xlsx', 'A file with mistakes']])}</div>`,
    foot: cancel(),
  });
}
function openingResult(kind) {
  const f = fundNow();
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
  'opening-reject': () => { const f = fundNow(); askReason('Reject Opening Balances', 'Nothing is loaded. The person can upload a corrected file.', 'Reject', () => { delete BOOK.openings[f.id]; changed('Opening balances rejected.', 'info'); }); },
});
