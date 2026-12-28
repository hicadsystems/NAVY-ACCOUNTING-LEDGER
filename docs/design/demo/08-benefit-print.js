/*
 * What the printouts of loans, claims, NAVIP, investments and the statements are given: [template, data].
 * Pure, like 07-print-data.js, and used by the screens and by printouts/make-samples.js alike.
 */
const counted = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;
const moneyCol = (label, key, w) => ({ label, key, kind: 'money', nowrap: true, w });
const nil = (v) => (v ? money.toDecimal(v) : '');
const signed = (role, name = '') => ({ role, name });

const loanFacts = (book, l) => {
  const m = book.member(l.member);
  return [fact('Name', memberFull(m)), fact('Service Number', m.svc), fact('Rank', rankName(m.rank)), fact('Loan Type', loanType(l.type).name), fact('Fund', book.fund(l.fund).name), fact('Batch', l.batch),
    fact('Amount Lent', dec(l.amount), { kind: 'money' }), fact('Rate', `${l.rate}%`), fact('Interest', dec(l.interest), { kind: 'money' }), fact('To Be Repaid', dec(l.total), { kind: 'money' }), fact('Months', String(l.months)), fact('Each Month', dec(l.monthly), { kind: 'money' }),
    fact('Entered On', l.applied, { kind: 'date' }), fact('Effective Date', l.effective, { kind: 'date' })];
};

function loanApplicationData(book, l) {
  return ['loan-application', {
    title: 'LOAN APPLICATION', ref: applicationNo(book, l), subtitle: `${book.fund(l.fund).name}  |  Printed ${printedOn}`,
    facts: loanFacts(book, l),
    table: {
      heading: 'Tests', columns: [{ label: 'Test', key: 'title', kind: 'name', w: '32%' }, { label: 'What Was Found', key: 'detail' }, { label: 'Result', key: 'result', w: '10%' }],
      rows: loanTests(book, l).map((t) => ({ title: t.title, detail: t.detail, result: t.ok === true ? 'Passes' : t.ok === 'note' ? 'Note' : 'Fails' })),
    },
    signatures: [signed('Applicant'), signed('Entered By', userName(l.enteredBy)), signed('Approved By', userName(l.approvedBy))],
  }];
}

function loanApprovalData(book, l) {
  const m = book.member(l.member);
  return ['loan-approval', {
    title: 'LOAN APPROVAL', ref: applicationNo(book, l), subtitle: `${book.fund(l.fund).name}  |  Printed ${printedOn}`,
    facts: [...loanFacts(book, l), fact('Approved On', l.approvedOn, { kind: 'date' }), fact('Paid Out', ['paid', 'repaid', 'reversed'].includes(l.status) ? l.paidOn : '', { kind: 'date' })],
    text: `${/^[AEIOU]/.test(loanType(l.type).name) ? 'An' : 'A'} ${loanType(l.type).name} of ${naira(l.amount)} to ${memberFull(m)}, ${m.svc}, is approved. ${naira(l.total)} is to be repaid in ${counted(l.months, 'month')} of ${naira(l.monthly)}, taken from pay from the month after the loan is paid.`,
    signatures: [signed('Entered By', userName(l.enteredBy)), signed('Approved By', userName(l.approvedBy)), signed('Received By')],
  }];
}

function scheduleData(book, l) {
  const rows = loanSchedule(l);
  return ['loan-schedule', {
    title: 'REPAYMENT SCHEDULE', ref: applicationNo(book, l), subtitle: `${book.fund(l.fund).name}  |  Printed ${printedOn}`,
    facts: loanFacts(book, l).slice(0, 12),
    table: {
      columns: [{ label: 'Month', key: 'month', w: '18%' }, moneyCol('Owed Before', 'opening'), moneyCol('Principal', 'principal'), moneyCol('Interest', 'interest'), moneyCol('Deducted', 'deduction'), moneyCol('Owed After', 'outstanding')],
      rows: rows.map((r) => ({ month: r.month ? period.label(r.month) : `Month ${r.n}`, opening: dec(r.opening), principal: dec(r.principal), interest: dec(r.interest), deduction: dec(r.deduction), outstanding: dec(r.outstanding) })),
      totals: { month: 'Total', principal: dec(sum(rows, (r) => r.principal)), interest: dec(sum(rows, (r) => r.interest)), deduction: dec(sum(rows, (r) => r.deduction)) },
    },
    note: l.total === l.monthly * BigInt(l.months) ? '' : `The total does not divide exactly by ${l.months}: ${naira(rows[rows.length - 1].outstanding)} is left after the last month, as in the old system. How it is collected waits for an answer.`,
  }];
}

function receivablesData(book, filter) {
  const rows = receivables(book, filter);
  return ['loan-receivables', {
    title: 'RECEIVABLE LIST', subtitle: `Printed ${printedOn}`, orientation: 'landscape',
    facts: [fact('Loan Type', filter.type ? loanType(filter.type).name : 'All'), fact('Batch', filter.batch || 'All'), fact('Shows', filter.outstanding ? 'Only Outstanding' : 'All loans')],
    table: {
      dense: true,
      columns: [{ label: 'S/No', kind: 'index', w: '3%' }, { label: 'Rank', key: 'rank', w: '4%' }, { label: 'Full Name', key: 'name', kind: 'name' }, { label: 'Service No', key: 'svc', kind: 'code', w: '8%' }, moneyCol('Principal', 'principal', '8%'), moneyCol('Interest', 'interest', '7%'), moneyCol('Total Loan Amount', 'total', '9%'), { label: 'Tenure', key: 'months', kind: 'num', w: '5%' }, moneyCol('Monthly Deduction', 'monthly', '8%'), { label: 'No of Month Paid', key: 'paid', kind: 'num', w: '5%' }, moneyCol('Total Loan Repayment', 'repaid', '9%'), { label: 'No of Month Outstanding', key: 'left', kind: 'num', w: '6%' }, moneyCol('Outstanding Repayment', 'balance', '9%')],
      rows: rows.map((r) => ({ svc: r.member.svc, name: memberName(r.member), rank: r.member.rank, principal: dec(r.principal), interest: dec(r.interest), total: dec(r.total), months: String(r.months), monthly: dec(r.monthly), paid: String(r.paid), repaid: dec(r.repaid), left: String(r.left), balance: dec(r.balance) })),
      totals: { name: 'Total', principal: dec(sum(rows, (r) => r.principal)), interest: dec(sum(rows, (r) => r.interest)), total: dec(sum(rows, (r) => r.total)), repaid: dec(sum(rows, (r) => r.repaid)), balance: dec(sum(rows, (r) => r.balance)) },
      empty: 'No loan fits.',
    },
  }];
}

function batchData(book, batch) {
  const rows = book.loans.filter((l) => l.batch === batch).map((l) => ({ l, m: book.member(l.member) })).sort((a, c) => RANKS.findIndex((r) => r[1] === c.m.rank) - RANKS.findIndex((r) => r[1] === a.m.rank));
  return ['loan-batch-list', {
    title: 'LOAN BATCH LIST', ref: batch, subtitle: `Printed ${printedOn}`,
    facts: [fact('Batch', batch), fact('Loans', String(rows.length))],
    table: {
      columns: [{ label: 'S/No', kind: 'index', w: '6%' }, { label: 'Rank', key: 'rank', w: '8%' }, { label: 'Service No', key: 'svc', kind: 'code', w: '14%' }, { label: 'Full Name', key: 'name', kind: 'name' }, moneyCol('Amount', 'amount', '18%'), { label: 'Status', key: 'status', w: '20%' }],
      rows: rows.map(({ l, m }) => ({ rank: m.rank, svc: m.svc, name: memberName(m), amount: dec(l.amount), status: LOAN_STATUS[l.status].label })),
      totals: { name: 'Total', amount: dec(sum(rows, (r) => r.l.amount)) },
    },
    signatures: [signed('Prepared By'), signed('Approved By')],
  }];
}

// a claim worked out, step by step: the screen and the paper read the same steps
function claimSteps(book, c) {
  const m = book.member(c.member);
  const t = claimType(c.type);
  const k = c.calc;
  const steps = [];
  const step = (title, rows, total, label = 'Total') => steps.push({ title, rows, total, label });
  if (t.basis === 'balance') {
    step('Contributions on the Member’s Accounts', k.contributions.map((x) => [x.name, x.amount, book.acctCode(x.acct)]), k.contributions.reduce((s, x) => s + x.amount, 0n));
  } else {
    step(`Amount for ${rankName(m.rank)}`, [[`${t.name}, amounts from ${k.set ? period.label(k.set.from) : 'N/A'}`, k.amount, '']], k.amount, 'Amount');
    if (t.bonus) step('Add 10%', [[`10% of ${naira(k.amount)}`, k.bonus, '']], k.amount + k.bonus, 'Claim');
  }
  // an uploaded claim is the file's amount: the difference from the amount worked out is shown
  if (k.fromFile !== undefined) step('Amount in the Uploaded File', [['Taken as the claim (C9)', k.fromFile, `Less loans, the claim due is ${naira(k.due)}.`]], k.fromFile, 'Claim');
  if (t.deducts) {
    step('Less the Member’s Own Loans', k.deductions.map((d) => [`${loanType(d.loan.type).name} · ${applicationNo(book, d.loan)}`, d.used, t.basis === 'balance' ? 'Balance on the loan account' : `Interest ${naira(d.loan.interest)} + ${d.loan.months - Number(d.monthsPaid)} of ${d.loan.months} months not paid. The ledger shows ${naira(d.balance)}.`]), k.deducted, 'Loans');
  }
  return steps;
}

const claimFacts = (book, c) => {
  const m = book.member(c.member);
  return [fact('Name', memberFull(m)), fact('Service Number', m.svc), fact('Rank', rankName(m.rank)), fact('Claim Type', claimType(c.type).name), fact('Reason', c.reason), fact('Date', c.date, { kind: 'date' }), fact('Status', CLAIM_STATUS[c.status].label), fact('Amount Due', dec(c.calc.due), { kind: 'money', nowrap: true })];
};

function claimVoucherData(book, c) {
  const p = claimPayees(book, c);
  return ['claim-voucher', {
    title: 'CLAIM VOUCHER', ref: c.no, subtitle: `${claimType(c.type).name}  |  Printed ${printedOn}`,
    facts: claimFacts(book, c),
    summary: [{ label: claimType(c.type).basis === 'balance' ? 'Contributed Amount' : 'Claim', value: money.format(c.calc.gross) }, { label: 'Outstanding Loan', value: money.format(c.calc.deducted) }, { label: 'Amount Due', value: money.format(c.calc.due) }],
    table: {
      heading: 'Paid To', empty: 'No approved beneficiary.',
      columns: [{ label: 'Beneficiary', key: 'name', kind: 'name' }, { label: 'Relationship', key: 'relationship', w: '16%' }, { label: 'Bank', key: 'bank', w: '9%' }, { label: 'Account No', key: 'account', kind: 'code', w: '17%' }, { label: 'Share', key: 'share', w: '8%' }, moneyCol('Amount', 'amount', '18%')],
      rows: p.list.map((x) => ({ name: x.name, relationship: x.relationship, bank: x.bank, account: x.account, share: `${x.share}%`, amount: dec(x.amount) })),
      totals: p.list.length ? { name: 'Total', amount: dec(sum(p.list, (x) => x.amount)) } : null,
    },
    signatures: [signed('Prepared By', userName(c.enteredBy)), signed('Approved By', userName(c.approvedBy)), signed('Received By')],
  }];
}

function claimCalcData(book, c) {
  const rows = claimSteps(book, c).flatMap((s, i) => [{ group: `${i + 1}. ${s.title}` }, ...s.rows.map(([item, value, detail]) => ({ item, detail, amount: dec(value) })), { item: s.label, detail: '', amount: dec(s.total) }]);
  return ['claim-calculation', {
    title: 'CLAIM CALCULATION', ref: c.no, subtitle: `${claimType(c.type).name}  |  Printed ${printedOn}`,
    facts: claimFacts(book, c),
    table: { columns: [{ label: 'Item', key: 'item', kind: 'name', w: '38%' }, { label: 'How', key: 'detail' }, moneyCol('Amount', 'amount', '18%')], rows, totals: { item: 'Amount Due', amount: dec(c.calc.due) } },
    note: 'The rules used here wait for the accountants’ confirmation.',
    signatures: [signed('Prepared By', userName(c.enteredBy)), signed('Checked By')],
  }];
}

function claimScheduleSheet(book, d) {
  return ['claim-schedule', {
    title: 'CLAIM PAYMENT SCHEDULE', subtitle: `${claimType(d.type).name}  |  Printed ${printedOn}`,
    facts: [fact('Claim Type', claimType(d.type).name), fact('From', d.from, { kind: 'date' }), fact('To', d.to, { kind: 'date' })],
    table: {
      columns: [{ label: 'S/No', kind: 'index', w: '4%' }, { label: 'Account Name', key: 'name', kind: 'name' }, { label: 'Designation', key: 'rank', w: '8%' }, { label: 'Bank', key: 'bank', w: '7%' }, { label: 'Account Number', key: 'account', kind: 'code', w: '12%' }, moneyCol('Amount', 'amount', '12%'), { label: 'Remark', key: 'remark', w: '18%' }, { label: 'Service No', key: 'svc', kind: 'code', w: '9%' }, { label: 'Status', key: 'status', w: '11%' }],
      rows: d.rows.map((r) => ({ name: r.payee.name, svc: r.member.svc, rank: r.member.rank, bank: r.payee.bank, account: r.payee.account, amount: dec(r.payee.amount), remark: r.claim.remark || '', status: CLAIM_STATUS[r.claim.status].label })),
      totals: { name: 'Total', amount: dec(sum(d.rows, (r) => r.payee.amount)) }, empty: 'No claim in these dates.',
    },
    signatures: [signed('Prepared By'), signed('Approved By')],
  }];
}

// one record with its working, or the schedule of several
function navipData(book, d) {
  if (d.by === 'one') {
    const { rec, m, s } = d.rows[0];
    return ['navip-record', {
      title: 'NAVIP SCHEDULE', ref: m.svc, subtitle: `Batch ${rec.batch}  |  Printed ${printedOn}`,
      facts: [fact('Service Number', m.svc), fact('Name', memberFull(m)), fact('Rank', rankName(m.rank)), fact('Beneficiary', rec.beneficiary), fact('Bank Name', rec.bank), fact('Account Number', rec.account), fact('Batch', rec.batch)],
      table: {
        columns: [{ label: 'Rank', key: 'rank', kind: 'name' }, { label: 'From', key: 'from', kind: 'date', w: '13%' }, { label: 'To', key: 'to', kind: 'date', w: '13%' }, { label: 'Months', key: 'months', kind: 'num', w: '9%' }, moneyCol('Each Month', 'amount', '17%'), moneyCol('Premium', 'value', '19%')],
        rows: s.rows.map((r) => ({ rank: rankName(r.rank), from: r.from, to: r.to, months: String(r.months), amount: dec(r.amount), value: dec(r.value) })),
        totals: { rank: 'Premiums', months: String(s.rows.reduce((n, r) => n + r.months, 0)), value: dec(s.total) },
      },
      summary: [{ label: 'Premiums', value: money.format(s.total) }, { label: '12% Added', value: money.format(s.added) }, { label: 'Schedule Amount', value: money.format(s.grand) }],
      note: 'The premium of each rank is a stand-in (months held times the monthly amount now) until the rule is given.',
    }];
  }
  return ['navip-schedule', {
    title: 'NAVIP REPORT', subtitle: `${d.by === 'batch' ? `Batch ${d.batch}` : `Entered ${dmy(d.from)} to ${dmy(d.to)}`}  |  Printed ${printedOn}`,
    facts: [fact('Schedule', d.by === 'batch' ? `Batch ${d.batch}` : 'By date entered'), fact('Records', String(d.rows.length))],
    table: {
      columns: [{ label: 'S/No', kind: 'index', w: '4%' }, { label: 'Rank', key: 'rank', w: '5%' }, { label: 'Account Name', key: 'name', kind: 'name' }, { label: 'Service Number', key: 'svc', kind: 'code', w: '9%' }, { label: 'Bank', key: 'bank', w: '6%' }, { label: 'Account Number', key: 'account', kind: 'code', w: '10%' }, moneyCol('Amount', 'grand', '11%'), { label: 'Remark', key: 'remark', w: '18%' }, moneyCol('Premiums', 'total', '10%'), moneyCol('12%', 'added', '8%')],
      rows: d.rows.map(({ rec, m, s }) => ({ rank: m.rank, svc: m.svc, name: rec.beneficiary, bank: rec.bank, account: rec.account, total: dec(s.total), added: dec(s.added), grand: dec(s.grand), remark: `NAVIP Refund For ${m.rank} ${memberName(m)} ${m.svc}` })),
      totals: { name: 'Grand Total', total: dec(sum(d.rows, (r) => r.s.total)), added: dec(sum(d.rows, (r) => r.s.added)), grand: dec(sum(d.rows, (r) => r.s.grand)) },
      empty: 'No record to schedule.',
    },
    signatures: [signed('Prepared By'), signed('Checked By'), signed('Approved By')],
  }];
}

const investName = (i) => (i.kind === 'shares' ? (STOCKS.find((s) => s.code === i.company) || {}).name || i.company : i.bank);
const INVEST_STATUS = { running: 'Running', withdrawn: 'Taken Back', rolled: 'Rolled Over', waiting: 'Waiting', rejected: 'Rejected' };

function registerData(book, fund, from = '', to = '') {
  const rows = book.investments.filter((i) => (!fund || i.fund === fund) && i.status !== 'rejected' && (!from || i.date >= from) && (!to || i.date <= to)).slice().sort((a, c) => a.date.localeCompare(c.date) || a.id - c.id);
  const open = rows.filter((i) => i.status === 'running');
  return ['investment-register', {
    title: 'INVESTMENT REGISTER', subtitle: `${fund ? book.fund(fund).name : 'All Funds'}  |  Printed ${printedOn}`,
    facts: [fact('Fund', fund ? book.fund(fund).name : 'All'), fact('Running', counted(open.length, 'investment')), fact('Running Total', dec(sum(open, (i) => i.amount)), { kind: 'money' })],
    table: {
      // the old report's eight columns first, then what is new
      columns: [{ label: 'S/N', kind: 'index', w: '3%' }, { label: 'Investment Type', key: 'type', w: '8%' }, { label: 'Mature Date', key: 'due', kind: 'date', w: '8%' }, { label: 'Issuance Bank', key: 'name', kind: 'name' }, { label: 'Receiving Bank', key: 'receiving', w: '8%' }, moneyCol('Amount', 'amount', '11%'), moneyCol('Interest', 'interest', '9%'), { label: 'Tenure', key: 'days', kind: 'num', w: '5%' }, { label: 'Voucher', key: 'voucher', kind: 'code', w: '8%' }, { label: 'Fund', key: 'fund', w: '8%' }, { label: 'Date', key: 'date', kind: 'date', w: '8%' }, { label: 'Rate', key: 'rate', w: '5%', nowrap: true }, { label: 'Status', key: 'status', w: '7%' }],
      rows: rows.map((i) => ({ receiving: i.receiving || '', voucher: i.voucher, type: i.kind === 'money' ? 'Money Market' : 'Capital Market', name: investName(i), fund: book.fund(i.fund).name, date: i.date, due: i.due, days: i.days ? String(i.days) : '', rate: i.rate ? `${i.rate}%` : '', amount: dec(i.amount), interest: i.interest === null ? '' : dec(i.interest), status: INVEST_STATUS[i.status] })),
      totals: { name: 'Total Running', amount: dec(sum(open, (i) => i.amount)) }, empty: 'No investment.',
    },
  }];
}

// the two columns of a statement, this month or year and the one before
const compareCols = (periods, label) => [{ label: 'Line', key: 'name', kind: 'name' }, moneyCol(label(periods[0]), 'now', '22%'), moneyCol(label(periods[1]), 'before', '22%')];
const compareRow = (name, a) => ({ name, now: nil(a[0]), before: nil(a[1]) });

function balanceSheetData(book, fund, p) {
  const s = balanceSheet(book, fund, p);
  const name = fund === 'ALL' ? 'All Funds' : book.fund(fund).name;
  const columns = compareCols(s.periods, period.label);
  return ['balance-sheet', {
    title: 'BALANCE SHEET', subtitle: `${name}  |  Printed ${printedOn}`,
    facts: [fact('Fund', name), fact('As at the End of', period.label(p)), fact('Against', period.label(yearBefore(p)))],
    groups: s.groups.map((g) => ({ heading: g.title, columns, rows: g.lines.map((l) => compareRow(l.name, l.amounts)), totals: compareRow(`Total ${g.title}`, g.amounts), empty: 'Nothing.' })),
    summary: s.periods.map((at, i) => ({ label: `Liabilities, Fund and Surplus, ${period.label(at)}`, value: money.format(s.funded[i]) })),
    signatures: [signed('Prepared By'), signed('Checked By'), signed('Approved By')],
  }];
}

function surplusPrintData(book, fund, p, mode) {
  const s = surplusStatement(book, fund, p, mode);
  const name = fund === 'ALL' ? 'All Funds' : book.fund(fund).name;
  const label = (at) => (mode === 'month' ? period.label(at) : `To ${period.label(at)}`);
  const columns = compareCols(s.periods, label);
  const part = (heading, lines, total) => ({ heading, columns, rows: lines.map((l) => compareRow(l.name, l.amounts)), totals: compareRow(`Total ${heading}`, total), empty: 'Nothing.' });
  return ['surplus-deficit', {
    title: 'SURPLUS AND DEFICIT', subtitle: `${name}  |  Printed ${printedOn}`,
    facts: [fact('Fund', name), fact('Shows', mode === 'month' ? 'One month' : 'Year to date'), fact('Month', period.label(p))],
    groups: [part('Income', s.income, s.incomeTotal), part('Expenses', s.expenses, s.expenseTotal)],
    summary: s.periods.map((at, i) => ({ label: `Surplus or Deficit, ${label(at)}`, value: money.format(s.surplus[i]) })),
    signatures: [signed('Prepared By'), signed('Checked By'), signed('Approved By')],
  }];
}
