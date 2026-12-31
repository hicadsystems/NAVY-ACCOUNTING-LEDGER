/*
 * What each printout is given, built from the books: [template, data]. Pure, like 00-data.js: the demo's print
 * preview and the sample data beside the templates (printouts/make-samples.js) both come from here. In the app
 * the server builds the same data from the database.
 */
const KINDS = { receipt: 'Receipt', payment: 'Payment', journal: 'Journal', opening: 'Opening Balances', payroll: 'Payroll', closing: 'Year End' };
const DOC_STATUS = { draft: ['Draft', 'neutral'], waiting: ['Waiting for Approval', 'warning'], rejected: ['Rejected', 'error'], posted: ['Posted', 'success'], reversed: ['Reversed', 'info'] };
const dec = (v) => money.toDecimal(v);
const orBlank = (v) => (v ? money.toDecimal(v) : '');
const side = (v) => sided(v).replace('₦', '');
const printedOn = `${TODAY.slice(8)}/${TODAY.slice(5, 7)}/${TODAY.slice(0, 4)}`;
const fact = (label, value, extra = {}) => ({ label, value: value === undefined || value === null ? '' : value, ...extra });

const discNote = (r) => (r.twice ? `Collected in ${inWords(r.others.map((x) => period.label(x)))} too` : r.status === 'counted' ? 'Counts for the collection of the year' : r.status === 'alone' ? 'Not a collection of the class' : r.status === 'missing' ? 'Nothing came from payroll' : r.status === 'short' ? 'Less than the amount for the rank' : r.status === 'over' ? 'More than the amount for the rank' : `Changed from last month by ${r.change > 0n ? '+' : ''}${money.format(r.change, { symbol: false })}`);

const ledgerColumns = () => [{ label: 'Account Code', key: 'code', kind: 'code', w: '17%' }, { label: 'Account Name', key: 'name', kind: 'name' }, { label: 'Debit Amount', key: 'dr', kind: 'money', nowrap: true, w: '15%' }, { label: 'Credit Amount', key: 'cr', kind: 'money', nowrap: true, w: '15%' }, { label: 'Remarks', key: 'memo', w: '22%' }];
const ledgerRows = (book, lines) => lines.map((l) => ({ code: book.acctCode(l.acct), name: book.acctName(l.acct), memo: l.memo, dr: orBlank(l.dr), cr: orBlank(l.cr) }));
const ledgerTotals = (lines) => ({ name: 'Total', dr: dec(sum(lines, (l) => l.dr)), cr: dec(sum(lines, (l) => l.cr)) });

function voucherData(book, d) {
  const template = d.kind === 'receipt' ? 'receipt-voucher' : d.kind === 'payment' ? 'payment-voucher' : 'journal-voucher';
  const title = d.kind === 'receipt' ? 'RECEIPT VOUCHER' : d.kind === 'payment' ? 'PAYMENT VOUCHER' : d.kind === 'opening' ? 'OPENING BALANCES VOUCHER' : d.kind === 'payroll' ? 'PAYROLL JOURNAL VOUCHER' : 'JOURNAL VOUCHER';
  const signatures = [{ role: 'Prepared By', name: userName(d.enteredBy) }, { role: 'Approved By', name: userName(d.approvedBy) }];
  if (d.kind === 'payment') signatures.push({ role: 'Received By', name: '' });
  return [template, {
    title, ref: d.no, subtitle: `${book.fund(d.fund).name}  |  ${period.label(d.period)}`,
    facts: [fact('Document Date', d.date, { kind: 'date' }), fact('Reference No', d.ref), fact('Status', DOC_STATUS[d.status][0]), fact('Total', dec(sum(d.lines, (l) => l.dr)), { kind: 'money', nowrap: true }), fact('Narration', d.narration), ...(d.reason ? [fact('Reason', d.reason)] : [])],
    table: { columns: ledgerColumns(), rows: ledgerRows(book, d.lines), totals: ledgerTotals(d.lines) },
    signatures,
  }];
}

function trialData(book, fund, upTo, mode, main) {
  const t = trialBalance(book, fund, upTo, mode, main);
  const what = mode === 'main' ? 'Main Ledger' : mode === 'all' ? 'Subsidiary Ledger' : `Specific Main Ledger ${main}`;
  return ['trial-balance', {
    title: mode === 'main' ? 'MAIN TRIAL BALANCE' : 'TRIAL BALANCE', subtitle: `${book.fund(fund).name}  |  Printed ${printedOn}`,
    facts: [fact('Fund', book.fund(fund).name), fact('At the End Of', period.label(upTo)), fact('Indicator', what)],
    table: {
      columns: [{ label: 'Code', key: 'code', kind: 'code', w: '18%' }, { label: 'Description', key: 'name', kind: 'name' }, { label: 'Debit Balance', key: 'debit', kind: 'money', nowrap: true, w: '18%' }, { label: 'Credit Balance', key: 'credit', kind: 'money', nowrap: true, w: '18%' }],
      rows: t.rows.map((r) => ({ code: r.code, name: r.name, debit: orBlank(r.debit), credit: orBlank(r.credit) })),
      totals: { name: 'Total', debit: dec(t.debit), credit: dec(t.credit) },
    },
    note: mode === 'one' ? 'One main account only: the debit and credit totals need not agree.' : '',
  }];
}

// the balance is text with its side (Dr or Cr), set out as a figure
const historyColumns = () => [{ label: 'Date', key: 'date', kind: 'date', w: '11%' }, { label: 'Document No', key: 'no', kind: 'code', w: '12%' }, { label: 'Remark', key: 'details' }, { label: 'Debit', key: 'dr', kind: 'money', nowrap: true, w: '16%' }, { label: 'Credit', key: 'cr', kind: 'money', nowrap: true, w: '16%' }, { label: 'Balance', key: 'balance', kind: 'num', w: '18%', nowrap: true }];
const historyTable = (h) => ({ columns: historyColumns(), rows: h.rows.map((r) => ({ date: r.doc.date, no: r.doc.no, details: r.memo || r.doc.narration, dr: orBlank(r.dr), cr: orBlank(r.cr), balance: side(r.balance) })), totals: { details: 'Total', dr: dec(h.debit), cr: dec(h.credit), balance: side(h.closing) }, empty: 'Nothing was posted in these months.' });
const rangeText = (from, to) => (from === to ? period.label(from) : `${period.label(from)} to ${period.label(to)}`);

function historyData(book, fund, acct, from, to) {
  const h = history(book, fund, acct, from, to);
  return ['account-history', {
    title: 'AUDIT TRAIL: ACCOUNT HISTORY', ref: book.acctCode(acct), subtitle: `${book.fund(fund).name}  |  Printed ${printedOn}`,
    facts: [fact('Account', book.acctName(acct)), fact('Period', rangeText(from, to)), fact('Fund', book.fund(fund).name), fact('Brought Forward', side(h.opening)), fact('Balance', side(h.closing))],
    table: historyTable(h),
  }];
}

function statementData(book, m, fund, from, to) {
  const s = statement(book, fund, m, from, to);
  return ['member-statement', {
    title: s.type === 'loan' ? 'STATEMENT OF LOAN ACCOUNT' : 'STATEMENT OF CONTRIBUTIONS', ref: m.svc, subtitle: `${book.fund(fund).name}  |  ${rangeText(from, to)}`,
    facts: [fact('Name', `${m.surname} ${m.first}${m.other ? ` ${m.other}` : ''}`), fact('Service Number', m.svc), fact('Rank', rankName(m.rank)), fact('Class', className(m.cls)), fact('Account', book.acctCode(s.acct))],
    summary: [{ label: 'Brought Forward', value: side(s.opening) }, { label: 'Debit', value: money.format(s.debit) }, { label: 'Credit', value: money.format(s.credit) }, { label: s.type === 'loan' ? 'Balance Owed' : 'Balance Held', value: side(s.closing) }],
    table: historyTable(s),
    note: 'Cr is money held for the member; Dr is money the member owes.',
  }];
}

function payrollData(book, x) {
  const c = classifyBatch(book, x);
  const posted = x.status === 'posted';
  const docs = posted ? x.docs.map((id) => book.docs.find((d) => d.id === id)) : postingFor(book, x);
  const why = { member: 'No member has this number', code: 'Pay code not matched', ignored: 'Not for the ledger' };
  const whyOf = (l) => (l.state === 'both' ? `This code comes from ${l.says ? 'IPPIS' : 'the Navy'}, and this person has it there` : l.state === 'elsewhere' ? `This code comes from ${l.says ? 'IPPIS, and IPPIS' : 'the Navy, and the Navy'} has no line for this person` : why[l.state]);
  const out = c.lines.filter((l) => l.state !== 'matched');
  const total = sum(c.lines, (l) => l.amount);
  const matched = sum(c.lines.filter((l) => l.state === 'matched'), (l) => l.amount);
  const facts = [fact('Class', className(x.cls)), fact('Month', period.label(x.period)), fact('Published', x.published, { kind: 'date' }), fact('Package', x.package), fact('Status', posted ? 'Posted' : x.status === 'waiting' ? 'Waiting for Approval' : 'Being Checked')];
  const ippis = c.lines.filter((l) => l.from === 'ippis');
  if (ippis.length) facts.push(fact('IPPIS Total', x.ippisTotal === null ? '' : dec(x.ippisTotal), { kind: 'money', nowrap: true }), fact('Gap', x.ippisTotal === null ? '' : dec(x.ippisTotal - sum(ippis, (l) => l.amount)), { kind: 'money', nowrap: true }));
  // each pay code, what came from the Navy first, with the two sums
  const codesFrom = (from) => {
    const mine = c.lines.filter((l) => l.from === from);
    const rows = [...new Set(mine.map((l) => l.code))].sort().map((code) => {
      const own = mine.filter((l) => l.code === code);
      const pc = book.payCodes.find((k) => k.code === code) || {};
      return { code, description: pc.desc || 'N/A', from: FROM[from], to: !pc.map ? 'Not matched' : pc.map === 'ignore' ? 'Not for the ledger' : own.every((l) => l.state === 'both' || l.state === 'elsewhere') ? 'Held out' : book.fund(pc.map.fund).name, lines: String(own.length), amount: dec(sum(own, (l) => l.amount)) };
    });
    return rows.length ? [...rows, { description: `Total from ${from === 'navy' ? 'the Navy' : 'IPPIS'}`, lines: String(mine.length), amount: dec(sum(mine, (l) => l.amount)), sum: true }] : [];
  };
  const partsText = (p) => (p.navy && p.ippis ? `, Navy ${naira(p.navy)} and IPPIS ${naira(p.ippis)}` : '');
  return ['payroll-posting-summary', {
    title: 'PAYROLL POSTING SUMMARY', subtitle: `${className(x.cls)}  |  ${period.label(x.period)}`,
    facts,
    notes: book.funds.map((f) => [f, c.twice.filter((d) => d.fund === f.id)]).filter(([, rows]) => rows.length).map(([f, rows]) => `${f.name}: ${twiceText(rows, x.period)}`),
    summary: [{ label: 'Lines', value: String(c.lines.length) }, { label: 'Total in Payroll', value: money.format(total) }, { label: posted ? 'Posted' : 'To Be Posted', value: money.format(matched) }, { label: 'Not Posted', value: money.format(total - matched) }],
    codes: {
      heading: 'By Pay Code', empty: 'No lines.', rows: [...codesFrom('navy'), ...codesFrom('ippis')], totals: { description: 'Total', lines: String(c.lines.length), amount: dec(total) },
      columns: [{ label: 'Pay Code', key: 'code', kind: 'code', w: '14%' }, { label: 'Description in Payroll', key: 'description' }, { label: 'From', key: 'from', w: '9%' }, { label: 'Goes To', key: 'to', w: '24%' }, { label: 'Lines', key: 'lines', kind: 'num', w: '10%' }, { label: 'Amount', key: 'amount', kind: 'money', nowrap: true, w: '18%' }],
    },
    funds: docs.map((d) => ({ heading: `${book.fund(d.fund).name}${d.no ? `, ${d.no}` : ''}${partsText(partsOf(c.lines.filter((l) => l.state === 'matched' && l.map.fund === d.fund)))}`, columns: ledgerColumns().filter((k) => k.key !== 'memo'), rows: ledgerRows(book, d.lines), totals: ledgerTotals(d.lines) })),
    left: {
      heading: 'Lines Not Posted', empty: 'Every line is posted.',
      columns: [{ label: 'Service Number', key: 'svc', kind: 'code', w: '14%' }, { label: 'Name in Payroll', key: 'name' }, { label: 'Pay Code', key: 'code', kind: 'code', w: '10%' }, { label: 'From', key: 'from', w: '9%' }, { label: 'Why', key: 'why', w: '26%' }, { label: 'Amount', key: 'amount', kind: 'money', nowrap: true, w: '15%' }],
      rows: out.map((l) => ({ svc: l.svc, name: l.name, code: l.code, from: FROM[l.from], why: whyOf(l), amount: dec(l.amount) })),
      totals: out.length ? { why: 'Total', amount: dec(total - matched) } : null,
    },
    signatures: [{ role: 'Taken In By', name: userName(x.takenBy) }, { role: 'Approved By', name: userName(x.approvedBy) }],
  }];
}

function discrepancyData(book, fund, p) {
  const rows = discrepancies(book, fund, p);
  const year = book.fund(fund).how === 'year';
  return ['discrepancy-list', {
    title: 'CONTRIBUTION DISCREPANCY REPORT', subtitle: `${book.fund(fund).name}  |  ${period.label(p)}`, orientation: 'landscape',
    facts: [fact('Fund', book.fund(fund).name), fact('Month', period.label(p)), fact('Members Listed', String(rows.length))],
    notes: year ? [twiceText(rows.filter((r) => r.twice), p), yearNotes(book, fund, p)[0]].filter(Boolean) : [],
    table: {
      // the old printouts' columns first: Account, Name, Amount, then the outside amount and the difference
      columns: [{ label: 'No', kind: 'index', w: '4%' }, { label: 'Account', key: 'account', kind: 'code', w: '13%' }, { label: 'Name', key: 'name', kind: 'name' }, { label: 'Amount', key: 'expected', kind: 'money', nowrap: true, w: '10%' }, { label: year ? `Received in ${p.slice(0, 4)}` : 'Amount Received', key: 'received', kind: 'money', nowrap: true, w: '10%' }, { label: 'Difference', key: 'difference', kind: 'money', nowrap: true, w: '10%' }, { label: 'Rank', key: 'rank', w: '5%' }, year ? { label: 'Came in the Month', key: 'came', kind: 'money', nowrap: true, w: '10%' } : { label: 'Last Month', key: 'previous', kind: 'money', nowrap: true, w: '10%' }, { label: 'What Is Different', key: 'what', w: '18%' }],
      rows: rows.map((r) => ({ account: book.acctCode(book.memberAcct(book.fund(fund).contribution, r.member.id)), name: `${r.member.surname} ${r.member.first}`, expected: dec(r.expected), received: dec(r.received), difference: orBlank(r.difference), rank: r.member.rank, previous: year ? '' : dec(r.previous), came: year ? dec(r.came) : '', what: discNote(r) })),
      empty: 'Nothing is different this month.',
    },
  }];
}
