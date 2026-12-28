/*
 * The demo's made-up loans, claims, beneficiaries, NAVIP records and investments. Pure, like 00-data.js, which
 * calls the seed functions while it builds the books. The sums on them are in 06-benefit-sums.js.
 */

// ---- loan types: the old system's fields (code, description, fund, months, its accounts) ------------------
const LOAN_TYPES = [
  { code: 'WL', name: 'Welfare Loan', fund: 'WLF', months: 24, control: '1310', income: '4020-0001', active: true },
  { code: 'EL', name: 'Emergency Loan', fund: 'WLF', months: 12, control: '1310', income: '4020-0001', active: true },
  { code: 'CR', name: 'Car Refurbishing Loan', fund: 'CRF', months: 36, control: '1320', income: '4020-0001', active: true },
];

// one status for each stage of a loan's life; `old` is the number the old system used, where it has one
const LOAN_STATUS = {
  waiting: { label: 'Waiting for Approval', tone: 'warning', old: '1' },
  failed: { label: 'Did Not Pass a Test', tone: 'error', old: '2' },
  approved: { label: 'Approved, Not Paid', tone: 'info', old: '8' },
  paying: { label: 'Payment Waiting', tone: 'warning', old: '8' },
  paid: { label: 'Being Repaid', tone: 'success', old: '9' },
  repaid: { label: 'Repaid', tone: 'neutral', old: '' },
  rejected: { label: 'Rejected', tone: 'error', old: '' },
  reversed: { label: 'Payment Reversed', tone: 'neutral', old: '' },
};

const CLAIM_TYPES = [
  { code: 'NVP', name: 'NAVIP Claim', fund: 'NVP', basis: 'rank', bonus: '0.10', deducts: true, old: '10' },
  { code: 'DPF', name: 'Dependant Fund Claim', fund: 'DPF', basis: 'rank', bonus: '', deducts: false, old: '20' },
  { code: 'DIS', name: 'Discharge Claim', fund: '', basis: 'balance', bonus: '', deducts: true, old: '' },
];
const CLAIM_STATUS = {
  waiting: { label: 'Waiting for Approval', tone: 'warning' },
  approved: { label: 'Approved, Not Paid', tone: 'info' },
  paying: { label: 'Payment Waiting', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'error' },
  reversed: { label: 'Payment Reversed', tone: 'neutral' },
};
const CLAIM_REASONS = ['Leaving the service', 'Retirement', 'Death of the member', 'Death of a dependant'];

const rankAmounts = (list) => Object.fromEntries(RANKS.map((r, i) => [r[1], K(String(list[i]))]));

// ---- loan settings: rates from a date, and the most each rank may borrow ----------------------------------
function seedLoanSettings() {
  const rate = (id, type, from, value, status, enteredOn, approvedOn) => ({ id, type, from, rate: value, status, enteredBy: 'accountant', enteredOn, approvedBy: status === 'approved' ? 'approver' : '', approvedOn });
  const rates = [
    rate(1, 'WL', '2024-01-01', '0', 'approved', '2023-12-11', '2023-12-13'),
    rate(2, 'WL', '2026-11-01', '5', 'approved', '2026-10-21', '2026-10-23'),
    rate(3, 'EL', '2024-01-01', '0', 'approved', '2023-12-11', '2023-12-13'),
    rate(4, 'EL', '2026-10-01', '3', 'approved', '2026-09-22', '2026-09-24'),
    rate(5, 'CR', '2026-12-01', '4', 'approved', '2026-11-25', '2026-11-27'),
    rate(6, 'WL', '2027-02-01', '6', 'waiting', '2026-12-18', ''),
  ];
  // in the order of RANKS: OS, SM, AB, LS, PO, WO, MWO, NWO, MID, SLT, LT, LCDR, CDR, CAPT, CDRE, RADM, VADM, ADM
  const wl = [100000, 150000, 200000, 250000, 300000, 400000, 450000, 500000, 400000, 600000, 700000, 800000, 900000, 1000000, 1100000, 1200000, 1300000, 1500000];
  const cr = [0, 0, 0, 0, 500000, 800000, 900000, 1000000, 0, 1200000, 1400000, 1600000, 1800000, 2000000, 2200000, 2500000, 2700000, 3000000];
  const limits = [
    { type: 'WL', amounts: rankAmounts(wl) },
    { type: 'EL', amounts: rankAmounts(wl.map((a) => a / 2)) },
    { type: 'CR', amounts: rankAmounts(cr) },
  ];
  return { rates, limits };
}

/*
 * [member index, type, amount, status, effective date, rate, first repayment month, still owed at 30/06/2026]
 * The first eight are the welfare loans the books already carried.
 */
function seedLoans() {
  const rows = [
    [1, 'WL', '600000', 'paid', '2025-08-08', '0', '202509', '350000'],
    [5, 'WL', '480000', 'paid', '2025-12-10', '0', '202601', '360000'],
    [13, 'WL', '360000', 'paid', '2026-01-09', '0', '202602', '285000'],
    [19, 'WL', '240000', 'paid', '2025-10-10', '0', '202511', '160000'],
    [22, 'WL', '240000', 'paid', '2026-02-13', '0', '202603', '200000'],
    [26, 'WL', '180000', 'paid', '2025-11-07', '0', '202512', '127500'],
    [31, 'WL', '120000', 'paid', '2026-10-05', '0', '202611', ''],
    [35, 'WL', '96000', 'paid', '2026-10-05', '0', '202611', ''],
    [28, 'EL', '100000', 'paid', '2026-10-02', '3', '202611', ''],
    [27, 'WL', '200000', 'waiting', '2026-12-21', '5', '', '', { on: '2026-12-21' }],
    [37, 'WL', '250000', 'failed', '2026-12-22', '5', '', '', { on: '2026-12-22' }],
    [9, 'EL', '150000', 'approved', '2026-12-15', '3', '', '', { on: '2026-12-15', approvedOn: '2026-12-18' }],
    [6, 'WL', '500000', 'paying', '2026-12-10', '5', '', '', { on: '2026-12-10', approvedOn: '2026-12-16', batch: 'WL-2612' }],
    [33, 'WL', '150000', 'paying', '2026-12-10', '5', '', '', { on: '2026-12-10', approvedOn: '2026-12-16', batch: 'WL-2612' }],
    [7, 'CR', '1500000', 'waiting', '2026-12-18', '4', '', '', { on: '2026-12-18' }],
    [5, 'WL', '400000', 'waiting', '2026-12-23', '5', '', '', { on: '2026-12-23' }],
    [30, 'WL', '240000', 'rejected', '2026-11-30', '5', '', '', { on: '2026-11-30', rejectedOn: '2026-12-02', reason: 'The member asked to withdraw the application.' }],
    [12, 'EL', '60000', 'repaid', '2024-11-08', '0', '202412', '', { on: '2024-11-04', approvedOn: '2024-11-06' }],
  ];
  return rows.map(([i, type, amount, status, effective, rate, from, opening, more = {}], n) => {
    const t = LOAN_TYPES.find((x) => x.code === type);
    const principal = K(amount);
    const interest = money.multiply(principal, percentAsFactor(rate), 'half-even');
    const total = money.add(principal, interest);
    const applied = more.on || effective;
    const decided = !['waiting', 'failed', 'rejected'].includes(status);
    return {
      id: n + 1, type, fund: t.fund, member: i + 1, months: t.months, amount: principal, rate, interest, total,
      monthly: divideEven(total, t.months), effective, applied, from: from || '', opening: opening ? K(opening) : null,
      status, batch: more.batch || '', enteredBy: 'loans', enteredOn: applied,
      approvedBy: decided ? 'approver' : '', approvedOn: decided ? more.approvedOn || effective : '',
      rejectedBy: status === 'rejected' ? 'approver' : '', rejectedOn: more.rejectedOn || '', reason: more.reason || '',
      paidOn: from && !opening ? effective : opening ? effective : '', lastDue: status === 'repaid' ? '202511' : '',
    };
  });
}

// ---- beneficiaries: the approved ones are on the member; a change waits for a second person ----------------
function seedBeneficiaryChanges(members) {
  const m = members[4];
  return [{
    id: 1, member: m.id, status: 'waiting', enteredBy: 'accountant', enteredOn: '2026-12-23', approvedBy: '', approvedOn: '', reason: '',
    list: [
      { name: `Hadiza ${m.surname}`, relationship: 'Mother', share: 40, phone: m.beneficiaries[0].phone, address: m.beneficiaries[0].address },
      { name: `Blessing ${m.surname}`, relationship: 'Sister', share: 30, phone: m.beneficiaries[1].phone, address: m.beneficiaries[1].address },
      { name: `Tobenna ${m.surname}`, relationship: 'Son', share: 30, phone: '', address: m.address },
    ],
  }];
}

// ---- claim amounts by rank (in the old system one table for each fund) ------------------------------------
function seedClaimAmounts() {
  const nvp = [100000, 120000, 150000, 180000, 220000, 300000, 350000, 400000, 250000, 400000, 500000, 600000, 700000, 800000, 900000, 1000000, 1100000, 1200000];
  const set = (id, type, from, list, status, enteredOn, approvedOn) => ({ id, type, from, amounts: rankAmounts(list), status, enteredBy: 'accountant', enteredOn, approvedBy: status === 'approved' ? 'approver' : '', approvedOn });
  return [
    set(1, 'NVP', '202601', nvp, 'approved', '2025-12-08', '2025-12-10'),
    set(2, 'DPF', '202601', nvp.map((a) => a / 2), 'approved', '2025-12-08', '2025-12-10'),
  ];
}

// ---- NAVIP: one record for each member, a date for each rank held -----------------------------------------
function seedNavip(members) {
  const rec = (i, batch, on, dates) => ({ member: i + 1, batch, on, dates, bank: members[i].bank, account: members[i].account, beneficiary: `${members[i].surname} ${members[i].first}` });
  return [
    rec(13, 'NAV-2026-01', '2026-09-14', { OS: '2007-06-01', SM: '2008-03-01', AB: '2010-03-01', LS: '2013-04-01', PO: '2016-04-01', WO: '2020-07-01' }),
    rec(17, 'NAV-2026-01', '2026-09-14', { OS: '2001-05-01', SM: '2003-05-01', AB: '2006-01-01', LS: '2009-01-01', PO: '2013-06-01', WO: '2019-01-01' }),
    rec(18, 'NAV-2026-01', '2026-09-14', { OS: '2009-08-01', SM: '2011-08-01', AB: '2013-09-01', LS: '2017-01-01', PO: '2022-02-01' }),
    rec(22, 'NAV-2026-02', '2026-11-20', { OS: '2012-03-01', SM: '2014-03-01', AB: '2017-05-01', LS: '2021-05-01' }),
    rec(28, 'NAV-2026-02', '2026-11-20', { OS: '2013-01-01', SM: '2015-01-01', AB: '2018-02-01', LS: '2022-02-01' }),
  ];
}

// ---- shares that can be bought -------------------------------------------------------------------------------
const STOCKS = [['DEMCEM', 'Demo Cement Plc'], ['HARBHD', 'Harbour Trust Holdings Plc'], ['MARFOOD', 'Marine Foods Demo Plc']].map(([code, name]) => ({ code, name, active: true }));

/*
 * The deposits and shares held. The money-market deposits of 30/06/2026 add up to what was brought in for each
 * fund (`opened`, kobo by fund), so the register and the ledger agree.
 */
function seedInvestments(opened) {
  const million = 100000000n;
  const part = (fund, n, of) => { const whole = opened[fund] / million; const each = whole / BigInt(of); return (n < of - 1 ? each : whole - each * BigInt(of - 1)) * million; };
  const list = [];
  const deposit = (fund, amount, date, days, rate, bank, voucher, more = {}) => list.push({
    id: list.length + 1, kind: 'money', fund, date, days, rate, bank, receiving: '', voucher, remark: `${days}-day deposit`, cheque: '', amount,
    due: addDays(date, days), interest: null, matured: null, units: null, company: '', status: 'running', closedOn: '', enteredBy: 'accountant', enteredOn: date, approvedBy: 'approver', approvedOn: date, opening: true, ...more,
  });
  deposit('NVP', part('NVP', 0, 3), '2025-12-30', 365, '11.50', 'Demo Marine Bank', 'MM-2512');
  deposit('NVP', part('NVP', 1, 3), '2026-04-01', 364, '12.00', 'Harbour Trust Bank', 'MM-2604');
  deposit('NVP', part('NVP', 2, 3), '2026-06-15', 180, '10.75', 'Anchor Savings Bank', 'MM-2606');
  deposit('DPF', part('DPF', 0, 3), '2026-04-02', 180, '10.00', 'Harbour Trust Bank', 'MM-2604D', { status: 'withdrawn', closedOn: '2026-10-01', receiving: 'Harbour Trust Bank' });
  deposit('DPF', part('DPF', 1, 3), '2026-01-12', 365, '11.00', 'Lagoon Commercial Bank', 'MM-2601D');
  deposit('DPF', part('DPF', 2, 3), '2026-05-04', 364, '11.25', 'Anchor Savings Bank', 'MM-2605D');
  // the one that matured in October was taken back with its interest, as typed from the bank's advice
  list[3].interest = simpleInterest(list[3].amount, list[3].rate, list[3].days);
  list[3].matured = money.add(list[3].amount, list[3].interest);
  deposit('NVP', K('1000000.00'), '2026-11-05', 90, '12.25', 'Demo Marine Bank', 'MM-1105', { remark: 'Money market placement, 90 days', opening: false });
  list.push({
    id: list.length + 1, kind: 'shares', fund: 'NVP', date: '2026-12-03', days: null, rate: '', bank: '', company: 'DEMCEM', registrar: 'Demo Marine Bank', voucher: 'SH-1203', remark: 'Ordinary shares', cheque: '000451',
    amount: K('500000.00'), units: 5000, due: '', interest: null, matured: null, receiving: '', status: 'running', closedOn: '', enteredBy: 'accountant', enteredOn: '2026-12-03', approvedBy: 'approver', approvedOn: '2026-12-04', opening: false,
  });
  list.push({
    id: list.length + 1, kind: 'money', fund: 'NVP', date: '2026-12-23', days: 180, rate: '12.50', bank: 'Harbour Trust Bank', receiving: '', voucher: 'MM-1223', remark: '180-day deposit', cheque: '000466', amount: K('750000.00'),
    due: addDays('2026-12-23', 180), interest: null, matured: null, units: null, company: '', status: 'waiting', closedOn: '', enteredBy: 'accountant', enteredOn: '2026-12-23', approvedBy: '', approvedOn: '', opening: false,
  });
  return list;
}

function addDays(date, days) {
  const [y, m, d] = date.split('-').map((x) => Number.parseInt(x, 10));
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
