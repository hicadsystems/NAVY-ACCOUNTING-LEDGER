/*
 * The demo's made-up data: people, funds, chart of accounts, documents and payroll months.
 *
 * Pure script: no screen, no DOM. The demo runs it in the browser and check-data.js runs it in Node, so what the
 * check proves is what the screens show. Every person, service number, bank, account number and amount is made up.
 *
 * Amounts are BigInt kobo, read with the app's own money helper (src/shared/money.js); periods are 'YYYYMM' text
 * (src/shared/period.js). Both are given to this script as `money` and `period`.
 */
const TODAY = '2026-12-28';
const NOW_TEXT = '28/12/2026 10:30';
const YEAR = '2026';
const FIRST_PERIOD = '202607'; // the demo's books begin here: balances brought in at 30/06/2026
const K = (text) => money.parse(text);
const sum = (list, of = (x) => x) => list.reduce((t, x) => t + of(x), 0n);
const lastDay = (p) => `${p.slice(0, 4)}-${p.slice(4)}-${String(new Date(Date.UTC(+p.slice(0, 4), +p.slice(4), 0)).getUTCDate()).padStart(2, '0')}`;
const dayOf = (p, d) => `${p.slice(0, 4)}-${p.slice(4)}-${String(d).padStart(2, '0')}`;

const USERS = [
  ['admin', 'Adaeze Nwankwo', 'Administrator', 'admin@example.test', '08000000001'],
  ['accountant', 'Ibrahim Danjuma', 'Accountant', 'accountant@example.test', '08000000002'],
  ['approver', 'Funmilayo Adebayo', 'Approving Officer', 'approver@example.test', '08000000003'],
  ['loans', 'Chinedu Okeke', 'Loans Officer', 'loans@example.test', '08000000004'],
  ['school', 'Hadiza Bello', 'School Officer', 'school@example.test', '08000000005'],
  ['auditor', 'Tamuno Briggs', 'Auditor', 'auditor@example.test', '08000000006'],
].map(([username, fullName, role, email, phone]) => ({ username, fullName, role, email, phone, active: true, member: null }));
// who is also a member (index in the register): the account then takes its name and photo from the member.
// The Administrator, the School's user and the Auditor are civilians.
const USER_MEMBERS = { accountant: 16, approver: 5, loans: 24 };
const userName = (u) => (USERS.find((x) => x.username === u) || {}).fullName || u || '';
const dmy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const naira = (v) => money.format(v);
const memberName = (m) => `${m.surname} ${m.first}`;
const memberFull = (m) => `${m.surname} ${m.first}${m.other ? ` ${m.other}` : ''}`;

// ---- reference lists (Static Tables) ----------------------------------------------------------------
// [name, short code, order]. The ratings' ranks are added to the list: contributions are fixed by rank.
const RANKS = [['Ordinary Seaman', 'OS', '1'], ['Seaman', 'SM', '2'], ['Able Seaman', 'AB', '3'], ['Leading Seaman', 'LS', '4'], ['Petty Officer', 'PO', '5'], ['Warrant Officer', 'WO', '6'], ['Master Warrant Officer', 'MWO', '7'], ['Navy Warrant Officer', 'NWO', '8'], ['Midshipman', 'MID', '9'], ['Sub-Lieutenant', 'SLT', '10'], ['Lieutenant', 'LT', '11'], ['Lieutenant Commander', 'LCDR', '12'], ['Commander', 'CDR', '13'], ['Captain', 'CAPT', '14'], ['Commodore', 'CDRE', '15'], ['Rear Admiral', 'RADM', '16'], ['Vice Admiral', 'VADM', '17'], ['Admiral', 'ADM', '18']];
const rankName = (code) => (RANKS.find((r) => r[1] === code) || [code])[0];
// [bank, bank code, branch]: made-up banks
const BANKS = [['Demo Marine Bank', 'DMB', 'Apapa'], ['Harbour Trust Bank', 'HTB', 'Marina'], ['Anchor Savings Bank', 'ASB', 'Wuse'], ['Lagoon Commercial Bank', 'LCB', 'Victoria Island']];
// the payroll classes (their names come from payroll itself in the app)
const CLASSES = [[1, 'Officers'], [2, 'Warrant Officers'], [3, 'Rate A'], [4, 'Rate B'], [5, 'Rate C'], [6, 'Trainees']].map(([id, name]) => ({ id, name }));
const className = (id) => (CLASSES.find((c) => c.id === id) || {}).name || '';
// where an amount of payroll comes from: IPPIS when payroll says Yes for the pay code, class by class (payCodes[].ippis and .ippisIn), and the Navy in every other case
const FROM = { navy: 'Navy', ippis: 'IPPIS' };
const throughIppis = (code, cls) => { return !!(code.ippisIn && cls in code.ippisIn ? code.ippisIn[cls] : code.ippis); };

/* A drawn head and shoulders for the member photos payroll holds: an illustration, never a real face. */
function portrait(n, female) {
  const skin = ['#8d5524', '#6b3f1f', '#a86b3c', '#5a3418', '#97602f'][n % 5];
  const back = ['#c9d8ef', '#dde3ec', '#bfd6e8', '#e6dfd3'][n % 4];
  const coat = ['#1b2f52', '#243b66', '#14233f'][n % 3];
  const hair = female
    ? `<path d="M26 52c-4-24 8-36 22-36s26 12 22 36l-7 2c2-14-3-24-15-24s-17 10-15 24z" fill="#1d1512"/><circle cx="48" cy="17" r="${7 + (n % 3)}" fill="#1d1512"/>`
    : `<path d="M31 37c0-13 7-19 17-19s17 6 17 19c-4-6-9-9-17-9s-13 3-17 9z" fill="#1d1512"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" fill="${back}"/><path d="M14 96c2-22 16-30 34-30s32 8 34 30z" fill="${coat}"/><path d="M40 68l8 10 8-10z" fill="#eef1f6"/><rect x="42" y="56" width="12" height="14" rx="5" fill="${skin}"/><ellipse cx="48" cy="42" rx="17" ry="20" fill="${skin}"/>${hair}<circle cx="41" cy="43" r="1.8" fill="#14100e"/><circle cx="55" cy="43" r="1.8" fill="#14100e"/><path d="M42 53q6 4 12 0" stroke="#14100e" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildBook() {
  // ---- funds ------------------------------------------------------------------------------------------
  const funds = [
    { id: 'NVP', name: 'NAVIP', started: '2026-07-01', openPeriod: '202612', contribution: '2110', loan: '', trustee: '1020-0001', bank: '1010-0001', income: '4010-0001', interest: '4020-0001', surplus: '3010-0001', active: true, how: 'year', usual: 6 },
    { id: 'DPF', name: 'Dependant Fund', started: '2026-07-01', openPeriod: '202612', contribution: '2120', loan: '', trustee: '1020-0002', bank: '1010-0002', income: '4010-0001', interest: '4020-0001', surplus: '3010-0001', active: true, how: 'year', usual: 6 },
    { id: 'WLF', name: 'Welfare Loan Fund', started: '2026-07-01', openPeriod: '202612', contribution: '', loan: '1310', trustee: '1020-0003', bank: '1010-0003', income: '4020-0001', interest: '4020-0001', surplus: '3010-0001', active: true },
    { id: 'CRF', name: 'Car Refurbishing Loan Fund', started: '2026-12-01', openPeriod: '202612', contribution: '', loan: '1320', trustee: '1020-0004', bank: '1010-0004', income: '4020-0001', interest: '4020-0001', surplus: '3010-0001', active: true },
    // no old code names the School's fund or accounts: these are made up until Q12 is answered
    { id: 'SCH', name: 'School Scheme Fund', started: '2026-07-01', openPeriod: '202612', contribution: '', loan: '', trustee: '', bank: '1010-0005', income: '4030-0001', interest: '4030-0001', surplus: '3010-0001', active: true },
  ];
  const fundRates = [
    { fund: 'NVP', period: '202601', interest: 'Interest on deposits', rate: '6.50' },
    { fund: 'NVP', period: '202501', interest: 'Interest on deposits', rate: '6.00' },
  ];

  // ---- chart of accounts --------------------------------------------------------------------------------
  const bsLines = [['B10', 'Cash and Bank Balances'], ['B20', 'Investments'], ['B30', 'Loans to Members'], ['B40', 'Debtors'], ['L10', "Members' Contributions"], ['L20', 'Creditors'], ['C10', 'Accumulated Fund'], ['I10', 'Income'], ['E10', 'Expenses']].map(([code, name]) => ({ code, name }));
  const mains = [
    ['1010', 'Cash at Bank', 'B10', 'Bank', 'BANK'], ['1020', 'NHQ Trustee Accounts', 'B10', 'Bank', 'TRUSTEE'], ['1210', 'Investments', 'B20', 'Assets', 'INV'],
    ['1310', 'Welfare Loans to Members', 'B30', 'GL Account', 'WELOAN'], ['1320', 'Car Refurbishing Loans to Members', 'B30', 'GL Account', 'CARLOAN'], ['1410', 'Sundry Debtors', 'B40', 'Customers', 'DEBTORS'], ['1420', 'School Premiums Due', 'B40', 'Customers', 'SCHDUE'],
    ['2110', "NAVIP Members' Contributions", 'L10', 'GL Account', 'NVPCONT'], ['2120', "Dependant Fund Members' Contributions", 'L10', 'GL Account', 'DPFCONT'], ['2210', 'Sundry Creditors', 'L20', 'GL Account', 'CREDITORS'], ['2310', "Students' Claim Balances", 'L20', 'GL Account', 'SCHCLAIM'],
    ['3010', 'Accumulated Fund', 'C10', 'GL Account', 'ACCUM'], ['4010', 'Investment Income', 'I10', 'Income', 'INVINC'], ['4020', 'Loan Interest', 'I10', 'Income', 'LOANINT'], ['4090', 'Other Income', 'I10', 'Income', 'OTHINC'], ['4030', 'School Premiums', 'I10', 'Income', 'SCHPREM'],
    ['5010', 'Bank Charges', 'E10', 'Mgt Expenses', 'BANKCHG'], ['5020', 'Administrative Expenses', 'E10', 'Mgt Expenses', 'ADMIN'], ['5030', 'Claims Paid', 'E10', 'Tech Expenses', 'CLAIMS'], ['5040', 'School Claims Granted', 'E10', 'Tech Expenses', 'SCHCOST'],
  ].map(([code, name, line, kind, short]) => ({ code, name, line, kind, short, active: true }));
  const accounts = [
    ['1010-0001', 'NAVIP Current Account, Demo Marine Bank'], ['1010-0002', 'Dependant Fund Current Account, Harbour Trust Bank'], ['1010-0003', 'Welfare Loan Current Account, Demo Marine Bank'], ['1010-0004', 'Car Refurbishing Account, Anchor Savings Bank'],
    ['1020-0001', 'NHQ Trustee: NAVIP'], ['1020-0002', 'NHQ Trustee: Dependant Fund'], ['1020-0003', 'NHQ Trustee: Welfare Loan'], ['1020-0004', 'NHQ Trustee: Car Refurbishing'],
    ['1210-0001', 'Money Market Deposits'], ['1210-0002', 'Shares'], ['1410-0001', 'Sundry Debtors'], ['2210-0001', 'Sundry Creditors'], ['3010-0001', 'Accumulated Fund'],
    ['4010-0001', 'Interest on Deposits'], ['4010-0002', 'Dividends'], ['4020-0001', 'Interest on Member Loans'], ['4090-0001', 'Sundry Income'],
    ['5010-0001', 'Bank Charges'], ['5020-0001', 'Stationery and Printing'], ['5020-0002', 'Office Supplies'], ['5030-0001', 'Claims Paid to Members'],
    ['1010-0005', 'School Scheme Current Account, Demo Marine Bank'], ['2210-0002', 'School Payments Held'], ['4030-0001', 'School Premiums'], ['5040-0001', 'School Claims Granted'],
  ].map(([code, name]) => ({ code, name, active: true }));

  // ---- members ------------------------------------------------------------------------------------------
  const SURNAMES = 'Abubakar Adewale Afolabi Agbaje Aliyu Amadi Anyanwu Ayodele Balogun Bassey Danladi Dike Ekanem Eze Fashola Garba Ibe Idowu Igwe Ikpe Jimoh Kalu Lawal Madu Musa Nnadi Nwosu Obi Odili Ogbu Ojo Okafor Okon Olatunji Onyema Oshodi Otu Sadiq Salami Sani Tanko Uche Udoh Umar Usman Yakubu Yusuf Zubair'.split(' ');
  const FIRSTS = 'Amara Bola Chidi Dayo Emeka Fatima Gbenga Halima Ifeoma Jide Kemi Lanre Maryam Ngozi Obinna Patience Ruth Segun Tunde Uchenna Victoria Wale Yemi Zainab Aisha Bitrus Chika David Efe Femi Grace Hauwa Ikenna Joy Kola Ladi Mohammed Nkem Ola Peter Rahila Sade Tola Umaru Vera Wuraola Yakub Zara'.split(' ');
  const RANK_BY_CLASS = [
    ['SLT', 'SLT', 'LT', 'LT', 'LT', 'LCDR', 'LCDR', 'CDR', 'CDR', 'CAPT', 'CDRE', 'RADM'],
    ['WO', 'WO', 'MWO', 'MWO', 'NWO', 'WO'],
    ['PO', 'PO', 'PO', 'LS', 'LS', 'LS', 'PO', 'LS', 'PO', 'LS', 'LS', 'PO'],
    ['LS', 'AB', 'AB', 'LS', 'AB', 'AB', 'LS', 'AB'],
    ['SM', 'AB', 'SM', 'SM', 'AB', 'SM'],
    ['OS', 'OS', 'OS', 'OS'],
  ];
  const members = [];
  RANK_BY_CLASS.forEach((ranks, c) => ranks.forEach((rank) => {
    const i = members.length;
    const surname = SURNAMES[i];
    const first = FIRSTS[(i * 7) % FIRSTS.length];
    members.push({
      id: i + 1,
      svc: `NN/${9001 + i}`,
      former: [],
      surname, first, other: i % 3 === 0 ? FIRSTS[(i * 11 + 5) % FIRSTS.length] : '',
      rank, cls: c + 1,
      gender: /^(Amara|Fatima|Halima|Ifeoma|Kemi|Maryam|Ngozi|Patience|Ruth|Victoria|Zainab|Aisha|Chika|Grace|Hauwa|Joy|Ladi|Rahila|Sade|Tola|Vera|Wuraola|Zara)$/.test(first) ? 'Female' : 'Male',
      born: `${1968 + (i * 5) % 30}-${String(1 + (i * 7) % 12).padStart(2, '0')}-${String(1 + (i * 11) % 28).padStart(2, '0')}`,
      joined: `${1995 + (i * 3) % 27}-${String(1 + (i * 5) % 12).padStart(2, '0')}-01`,
      left: '',
      phone: `0800000${String(1000 + i)}`,
      email: i % 4 === 3 ? '' : `${first.toLowerCase()}.${surname.toLowerCase()}@example.test`,
      address: i % 6 === 5 ? '' : `${1 + (i % 40)} Demo Close, ${['Apapa, Lagos', 'Ojo, Lagos', 'Calabar', 'Port Harcourt', 'Abuja'][i % 5]}`,
      bank: BANKS[i % 4][0],
      account: String(1000000000 + i * 7919),
      dpf: i % 5 !== 4,
      beneficiaries: [],
    });
  }));
  const at = (i) => members[i];
  // the members who also sign in
  Object.entries(USER_MEMBERS).forEach(([username, i]) => {
    const u = USERS.find((x) => x.username === username);
    const [first, surname] = u.fullName.split(' ');
    Object.assign(at(i), { surname, first, other: '', gender: username === 'approver' ? 'Female' : 'Male', email: u.email, phone: u.phone });
    u.member = at(i).id;
  });
  // what payroll may not give shows "N/A"; some have no photo
  members.forEach((m, i) => {
    const linked = Object.values(USER_MEMBERS).includes(i);
    m.photo = i % 5 === 2 ? '' : portrait(i, m.gender === 'Female');
    if (linked) return;
    if (i % 11 === 6) m.born = '';
    if (i % 13 === 8) m.gender = '';
    if (i % 9 === 4) m.phone = '';
    if (i % 10 === 7 && i !== 47) m.joined = '';
  });
  at(2).former = [{ svc: 'NN/8450', until: '2026-08-31' }];
  at(17).left = '2026-09-30';
  at(40).left = '2026-10-31';
  at(47).joined = '2026-10-01';
  [[40, 'Spouse', 'Ngozi', 60], [40, 'Daughter', 'Ifeoma', 40], [0, 'Spouse', 'Chiamaka', 60], [0, 'Son', 'Tobi', 40], [1, 'Spouse', 'Yusuf', 100], [4, 'Mother', 'Hadiza', 50], [4, 'Sister', 'Blessing', 30], [6, 'Spouse', 'Ebere', 100], [13, 'Daughter', 'Adanna', 50], [13, 'Son', 'Chuka', 50], [20, 'Father', 'Bitrus', 100]].forEach(([i, relationship, first, share]) => {
    at(i).beneficiaries.push({ name: `${first} ${at(i).surname}`, relationship, share, phone: `0800000${String(5000 + i * 10 + at(i).beneficiaries.length)}`, address: at(i).address || 'Apapa, Lagos' });
  });

  // ---- family, from payroll: spouse, children and next of kin ----------------------------------------------
  const isFemale = (first) => /^(Amara|Fatima|Halima|Ifeoma|Kemi|Maryam|Ngozi|Patience|Ruth|Victoria|Zainab|Aisha|Chika|Grace|Hauwa|Joy|Ladi|Rahila|Sade|Tola|Vera|Wuraola|Zara|Chiamaka|Hadiza|Blessing|Ebere|Adanna)$/.test(first);
  members.forEach((m, i) => {
    const named = m.beneficiaries;
    const first = (b) => b.name.split(' ')[0];
    const spouse = named.find((b) => b.relationship === 'Spouse');
    const parents = named.filter((b) => ['Mother', 'Father', 'Sister'].includes(b.relationship));
    const married = !!spouse || (!parents.length && i % 3 !== 2 && m.cls !== 6);
    const spouseName = spouse ? spouse.name : married ? `${FIRSTS[(i * 5 + 3) % FIRSTS.length]} ${m.surname}` : '';
    m.spouse = married ? { name: spouseName, phone: spouse ? spouse.phone : i % 4 === 1 ? '' : `0800000${String(3000 + i)}` } : null;
    const own = named.filter((b) => ['Son', 'Daughter'].includes(b.relationship)).map((b) => first(b));
    const more = married ? Array.from({ length: i % 4 }, (_, j) => FIRSTS[(i * 13 + j * 7 + 9) % FIRSTS.length]) : [];
    m.children = [...new Set([...own, ...(own.length ? [] : more)])].map((name, j) => ({ name: `${name} ${m.surname}`, gender: isFemale(name) ? 'Female' : 'Male', born: (i + j) % 7 === 5 ? '' : `${2009 + ((i * 2 + j * 3) % 13)}-${String(1 + ((i + j * 5) % 12)).padStart(2, '0')}-${String(1 + ((i * 3 + j) % 28)).padStart(2, '0')}` }));
    const kin = married
      ? [{ name: spouseName, relationship: 'Spouse', phone: m.spouse.phone, address: m.address }]
      : parents.length ? parents.map((b) => ({ name: b.name, relationship: b.relationship, phone: b.phone, address: b.address }))
        : i % 6 === 5 ? [] : [{ name: `${FIRSTS[(i * 9 + 4) % FIRSTS.length]} ${m.surname}`, relationship: i % 2 ? 'Mother' : 'Father', phone: `0800000${String(3500 + i)}`, address: m.address }];
    m.kin = kin;
  });

  // ---- contribution amounts by rank, each set taking effect from a month --------------------------------
  const NVP26 = { OS: '1000', SM: '1250', AB: '1500', LS: '1750', PO: '2000', WO: '2500', MWO: '3000', NWO: '3500', SLT: '4000', LT: '5000', LCDR: '6000', CDR: '7500', CAPT: '8500', CDRE: '9500', RADM: '11000', VADM: '12000', ADM: '13000' };
  const half = (set) => Object.fromEntries(Object.entries(set).map(([r, a]) => [r, money.toDecimal(money.multiply(K(a), '0.5', 'half-up'))]));
  const less = (set, by) => Object.fromEntries(Object.entries(set).map(([r, a]) => [r, money.toDecimal(money.subtract(K(a), K(by)))]));
  const rateSet = (id, fund, from, amounts, status, enteredBy, enteredOn, approvedBy, approvedOn) => ({ id, fund, from, amounts: Object.fromEntries(Object.entries(amounts).map(([r, a]) => [r, K(a)])), status, enteredBy, enteredOn, approvedBy, approvedOn });
  const rates = [
    rateSet(1, 'NVP', '202501', less(NVP26, '250'), 'approved', 'accountant', '2024-12-09', 'approver', '2024-12-11'),
    rateSet(2, 'NVP', '202601', NVP26, 'approved', 'accountant', '2025-12-08', 'approver', '2025-12-10'),
    rateSet(3, 'NVP', '202701', Object.fromEntries(Object.entries(NVP26).map(([r, a]) => [r, money.toDecimal(money.add(K(a), K('500')))])), 'waiting', 'accountant', '2026-12-18', '', ''),
    rateSet(4, 'DPF', '202601', half(NVP26), 'approved', 'accountant', '2025-12-08', 'approver', '2025-12-10'),
  ];
  const rateFor = (fund, rank, p) => {
    const set = rates.filter((r) => r.fund === fund && r.status === 'approved' && r.from <= p).sort((a, b) => b.from.localeCompare(a.from))[0];
    return set && set.amounts[rank] !== undefined ? set.amounts[rank] : null;
  };

  // ---- loans (01-benefits.js) ---------------------------------------------------------------------------
  const loans = seedLoans();
  const loanSettings = seedLoanSettings();
  // the batch each loan already paid out belongs to
  loans.forEach((l) => { if (!l.batch && l.from) l.batch = l.opening !== null ? 'WL-2025' : l.type === 'EL' ? (l.status === 'repaid' ? 'EL-2024' : 'EL-2610') : 'WL-BATCH-10'; });
  loans.filter((l) => l.batch === 'WL-BATCH-10').forEach((l) => { l.paidOn = '2026-10-12'; });
  loans.filter((l) => l.type === 'EL' && l.from === '202611').forEach((l) => { l.paidOn = '2026-10-06'; });

  // ---- documents: every movement of money is one balanced document ---------------------------------------
  const docs = [];
  const counters = {};
  const nextNo = (fund, prefix) => { const k = `${fund}-${prefix}`; counters[k] = (counters[k] || 0) + 1; return `${prefix}${YEAR}${String(counters[k]).padStart(4, '0')}`; };
  const PREFIX = { receipt: 'R', payment: 'P', journal: 'J', opening: 'J', payroll: 'PY', closing: 'J' };
  const memberAcct = (control, m) => `${control}~${m}`; // an account that hangs on the member, whatever their number
  const dr = (acct, amount, memo = '') => ({ acct, dr: amount, cr: 0n, memo });
  const cr = (acct, amount, memo = '') => ({ acct, dr: 0n, cr: amount, memo });
  function addDoc(fund, kind, date, ref, narration, lines, extra = {}) {
    const d = {
      id: docs.length + 1, fund, kind, no: nextNo(fund, PREFIX[kind]), ref, date, period: date.slice(0, 4) + date.slice(5, 7), narration, lines,
      status: 'posted', enteredBy: 'accountant', enteredOn: date, sentOn: date, approvedBy: 'approver', approvedOn: date, rejectedBy: '', rejectedOn: '', reason: '', reversalOf: null, reversedBy: null, batch: null, sourceKey: '', ...extra,
    };
    if (d.status === 'draft') { d.sentOn = ''; }
    if (d.status === 'draft' || d.status === 'waiting') { d.approvedBy = ''; d.approvedOn = ''; }
    docs.push(d);
    return d;
  }

  // balances brought in at 30/06/2026 (the opening balances document of each fund that had money)
  const openingLines = (fund) => {
    const f = funds.find((x) => x.id === fund);
    const lines = [];
    if (f.contribution) {
      members.forEach((m, i) => {
        if (fund === 'DPF' && !m.dpf) return;
        if (m.joined > '2026-06-30') return;
        const rate = rates.find((r) => r.fund === fund && r.from === '202601').amounts[m.rank];
        lines.push(cr(memberAcct(f.contribution, m.id), rate * BigInt(12 + ((i * 7) % 48)), 'Balance brought in'));
      });
    }
    if (f.loan) loans.filter((l) => l.opening !== null && l.fund === fund).forEach((l) => lines.push(dr(memberAcct(f.loan, l.member), l.opening, 'Balance brought in')));
    const owed = sum(lines, (l) => l.cr);
    const lent = sum(lines, (l) => l.dr);
    const assets = { NVP: ['4250000.00', '1800000.00'], DPF: ['1650000.00', '600000.00'], WLF: ['2400000.00', '750000.00'] }[fund];
    lines.push(dr(f.bank, K(assets[0]), 'Balance brought in'), dr(f.trustee, K(assets[1]), 'Balance brought in'));
    if (f.contribution) lines.push(dr('1210-0001', (owed / 100000000n + 2n) * 100000000n, 'Balance brought in'));
    const balancing = sum(lines, (l) => l.dr) - sum(lines, (l) => l.cr);
    lines.push(cr('3010-0001', balancing, 'Balance brought in'));
    return { lines, lent };
  };
  ['NVP', 'DPF', 'WLF'].forEach((fund) => addDoc(fund, 'opening', '2026-07-01', 'Opening balances', 'Balances brought in at 30/06/2026', openingLines(fund).lines, { enteredBy: 'accountant', enteredOn: '2026-07-01' }));

  // the month-by-month documents of the closed months
  ['202607', '202608', '202609', '202610', '202611'].forEach((p, n) => {
    const interest = ['98450.75', '101200.00', '99875.50', '104310.25', '102640.00'][n];
    addDoc('NVP', 'receipt', dayOf(p, 6), `BA-NVP-${p.slice(4)}`, 'Interest on money market deposit', [dr('1010-0001', K(interest)), cr('4010-0001', K(interest))]);
    addDoc('NVP', 'payment', dayOf(p, 8), `DMB-CHG-${p.slice(4)}`, 'Bank charges for the month', [dr('5010-0001', K('2625.50')), cr('1010-0001', K('2625.50'))]);
    const dpfInt = ['21480.00', '21912.40', '21630.15', '22015.00', '21877.90'][n];
    addDoc('DPF', 'receipt', dayOf(p, 7), `BA-DPF-${p.slice(4)}`, 'Interest on deposit', [dr('1010-0002', K(dpfInt)), cr('4010-0001', K(dpfInt))]);
    addDoc('WLF', 'payment', dayOf(p, 8), `DMB-CHG-${p.slice(4)}`, 'Bank charges for the month', [dr('5010-0001', K('1312.75')), cr('1010-0003', K('1312.75'))]);
  });
  addDoc('NVP', 'journal', '2026-08-14', 'TR-0814', 'Transfer from the NHQ trustee account', [dr('1010-0001', K('500000.00')), cr('1020-0001', K('500000.00'))]);
  const wrong = addDoc('NVP', 'payment', '2026-10-15', 'VCH-1015', 'Stationery, charged to the wrong expense', [dr('5020-0002', K('48500.00')), cr('1010-0001', K('48500.00'))]);
  const right = addDoc('NVP', 'journal', '2026-10-19', 'Reversal of VCH-1015', 'Reversal of a payment charged to the wrong account', [cr('5020-0002', K('48500.00')), dr('1010-0001', K('48500.00'))], { reversalOf: wrong.id, reason: 'Charged to Office Supplies; it was stationery.' });
  wrong.status = 'reversed'; wrong.reversedBy = right.id;
  addDoc('NVP', 'payment', '2026-10-20', 'VCH-1020', 'Stationery and printing', [dr('5020-0001', K('48500.00'), 'Ledger paper and toner'), cr('1010-0001', K('48500.00'))]);
  addDoc('NVP', 'journal', '2026-11-05', 'MM-1105', 'Money market placement, 90 days', [dr('1210-0001', K('1000000.00')), cr('1010-0001', K('1000000.00'))]);
  const claim = addDoc('DPF', 'payment', '2026-10-22', 'CLM-0007', 'Dependant Fund claim paid', [dr('5030-0001', K('150000.00'), 'NN/9014'), cr('1010-0002', K('150000.00'))]);
  const batch10 = loans.filter((l) => l.batch === 'WL-BATCH-10');
  const loanBatch = addDoc('WLF', 'payment', '2026-10-12', 'WL-BATCH-10', 'Welfare loans paid out', [
    ...batch10.map((l) => dr(memberAcct('1310', l.member), l.total, 'Loan paid out')),
    cr('1010-0003', sum(batch10, (l) => l.amount)),
  ], { module: 'loans', payingOut: true, payment: 1 });

  // the open month, December 2026
  addDoc('NVP', 'receipt', '2026-12-07', 'BA-NVP-12', 'Interest on money market deposit', [dr('1010-0001', K('106225.75')), cr('4010-0001', K('106225.75'))]);
  addDoc('NVP', 'payment', '2026-12-09', 'DMB-CHG-12', 'Bank charges for the month', [dr('5010-0001', K('2625.50')), cr('1010-0001', K('2625.50'))]);
  const supplies = addDoc('NVP', 'payment', '2026-12-11', 'VCH-1211', 'Office supplies', [dr('5020-0002', K('36750.00')), cr('1010-0001', K('36750.00'))]);
  addDoc('NVP', 'receipt', '2026-12-14', 'DIV-1214', 'Dividend received', [dr('1010-0001', K('84000.00')), cr('4010-0002', K('84000.00'))], { status: 'rejected', approvedBy: '', approvedOn: '', rejectedBy: 'approver', rejectedOn: '2026-12-15', reason: 'The amount does not agree with the bank advice. Please check and send it again.' });
  addDoc('NVP', 'payment', '2026-12-17', 'VCH-1217', 'Printing of members\' statements', [dr('5020-0001', K('62400.00'), 'Printing'), dr('5020-0002', K('7850.50'), 'Envelopes'), cr('1010-0001', K('70250.50'))], { status: 'waiting' });
  addDoc('NVP', 'journal', '2026-12-18', 'JV-ADJ-12', 'Move a sundry receipt to other income', [dr('2210-0001', K('15000.00')), cr('4090-0001', K('15000.00'))], { status: 'waiting', enteredBy: 'admin' });
  addDoc('NVP', 'journal', '2026-12-21', 'TR-1221', 'Transfer from the NHQ trustee account', [dr('1010-0001', K('250000.00')), cr('1020-0001', K('200000.00'))], { status: 'draft' });
  addDoc('NVP', 'journal', '2026-12-22', 'Reversal of VCH-1211', 'Reversal of office supplies paid twice', [cr('5020-0002', K('36750.00')), dr('1010-0001', K('36750.00'))], { status: 'waiting', reversalOf: supplies.id, reason: 'The same invoice was already paid from the cash float.' });
  // about the approver's own member account: the approver may not approve it
  addDoc('NVP', 'journal', '2026-12-23', 'JV-MEM-12', 'Move a contribution credited to the wrong member', [dr(memberAcct('2110', 6), K('6000.00')), cr(memberAcct('2110', 7), K('6000.00'))], { status: 'waiting' });
  addDoc('DPF', 'receipt', '2026-12-07', 'BA-DPF-12', 'Interest on deposit', [dr('1010-0002', K('22140.00')), cr('4010-0001', K('22140.00'))]);
  addDoc('WLF', 'payment', '2026-12-09', 'DMB-CHG-12', 'Bank charges for the month', [dr('5010-0001', K('1312.75')), cr('1010-0003', K('1312.75'))]);

  // ---- pay codes, matched on a screen. `inactive`: not in use in payroll now, which says nothing of money that was collected -------------------------------------------------------------------
  const payCodes = [
    { code: 'PR401', desc: 'NAVIP CONTRIBUTION', map: { fund: 'NVP', type: 'contribution' }, ippis: false, ippisIn: { 5: true } },
    { code: 'PR402', desc: 'DEPENDANT FUND CONTR', map: { fund: 'DPF', type: 'contribution' }, ippis: true },
    { code: 'PL501', desc: 'WELFARE LOAN', map: { fund: 'WLF', type: 'loan' }, ippis: false },
    { code: 'PL502', desc: 'CAR REFURBISHING LOAN', map: { fund: 'CRF', type: 'loan' }, ippis: false },
    { code: 'PR409', desc: 'NAVIP ARREARS', map: null, ippis: false },
    { code: 'PL510', desc: 'SPECIAL LOAN 2026', map: null, ippis: false },
    { code: 'PR301', desc: 'PENSION', map: 'ignore', ippis: true },
    { code: 'PL601', desc: 'HOUSING FUND LOAN', map: 'ignore', ippis: true, inactive: true },
    { code: 'PR405', desc: 'DEPENDANT FUND, JUNE', map: null, ippis: false, inactive: true },
  ];

  // ---- what each payroll month carries --------------------------------------------------------------------
  const active = (m, p) => m.joined <= lastDay(p) && (!m.left || m.left >= dayOf(p, 1));
  // what a member gives a contribution fund, by the rank, in a month they are active in: each month, or once in the year
  const dueOf = (fund, m, p) => (active(m, p) && (fund !== 'DPF' || m.dpf) ? rateFor(fund, m.rank, p) || 0n : 0n);
  // what a member should have deducted in every month: { code: kobo }. A fund collected once a year is worked out for the year (05-books.js)
  function expectedFor(m, p) {
    const out = {};
    if (!active(m, p)) return out;
    payCodes.filter((c) => c.map && c.map.type === 'contribution' && !c.map.arrears && funds.find((f) => f.id === c.map.fund).how !== 'year').forEach((c) => { const due = dueOf(c.map.fund, m, p); if (due) out[c.code] = due; });
    loans.filter((l) => l.member === m.id && loanDue(l, p)).forEach((l) => { const code = l.type === 'CR' ? 'PL502' : 'PL501'; out[code] = (out[code] || 0n) + l.monthly; });
    return out;
  }
  // the made-up differences: [period, member index, code, what payroll took ('' = no line)]
  const ODD = [['202609', 22, 'PL501', '5000'], ['202611', 24, 'PR401', '1500'], ['202611', 21, 'PR401', ''], ['202611', 35, 'PR401', '2000'], ['202611', 31, 'PR402', '2000'], ['202611', 22, 'PR401', ''],
    ['202612', 6, 'PR401', '5000'], ['202612', 13, 'PL501', '10000'], ['202612', 8, 'PR401', ''], ['202612', 19, 'PL501', '7500'], ['202612', 3, 'PR402', '2000'], ['202612', 15, 'PR401', '2000'],];
  // both contributions are collected once a year, each class in the month its money came in: three in November, the others in December.
  // Payroll left the codes active in two classes, so a few came a second time; and one it had left out in November came in December
  const COLLECTED = { 3: '202611', 4: '202611', 6: '202611', 1: '202612', 2: '202612', 5: '202612' };
  const AGAIN = [20, 30, 33, 36];
  const LATE = [21, 'PR401'];
  const contributionsOf = (m, p) => {
    const both = { PR401: dueOf('NVP', m, p), PR402: dueOf('DPF', m, p) };
    const mine = (code) => both[code] && (COLLECTED[m.cls] === p || (p === '202612' && (AGAIN.includes(m.id - 1) || (LATE[0] === m.id - 1 && LATE[1] === code))));
    return Object.fromEntries(Object.entries(both).filter(([code]) => mine(code)));
  };
  function linesFor(p, cls) {
    const lines = [];
    const comesFrom = (code) => (throughIppis(payCodes.find((c) => c.code === code), cls) ? 'ippis' : 'navy');
    const push = (svc, name, code, amount, from = comesFrom(code)) => lines.push({ n: lines.length + 1, svc, name, code, amount, from });
    members.filter((m) => m.cls === cls).forEach((m) => {
      const i = m.id - 1;
      const expected = { ...contributionsOf(m, p), ...expectedFor(m, p) };
      // until payroll learns a new number it can send the old one
      const svc = p === '202612' && i === 2 ? m.former[0].svc : m.svc;
      const name = `${m.surname} ${m.first}`;
      Object.entries(expected).forEach(([code, amount]) => {
        const odd = ODD.find((o) => o[0] === p && o[1] === i && o[2] === code);
        if (odd && odd[3] === '') return;
        push(svc, name, code, odd ? K(odd[3]) : amount);
      });
      if (active(m, p) && (i % 9 === 0 || i === 38)) push(svc, name, 'PR301', K('12500.00'));
    });
    if (p === '202612') {
      if (cls === 1) push('NN/9999', 'UNKNOWN PERSON', 'PR401', K('5000.00'));
      if (cls === 3) push('NN/9998', 'ADE TEST', 'PR401', K('1750.00'));
      if (cls === 2) push('NN/9014', 'BASSEY YEMI', 'PR409', K('1500.00'));
      if (cls === 3) push('NN/9029', 'ODILI FEMI', 'PR409', K('875.00'));
      if (cls === 4) push('NN/9032', 'OKAFOR GRACE', 'PL510', K('3000.00'));
      // in the table their code does not come from: one person has the line that counts too, the other has not
      if (cls === 2) push(members[13].svc, `${members[13].surname} ${members[13].first}`, 'PR401', rateFor('NVP', members[13].rank, p), 'ippis');
      if (cls === 3) push(members[22].svc, `${members[22].surname} ${members[22].first}`, 'PR401', rateFor('NVP', members[22].rank, p), 'ippis');
      // class 1's IPPIS lines have not come yet
      if (cls === 1) return lines.filter((l) => l.from === 'navy').map((l, i) => ({ ...l, n: i + 1 }));
    }
    return lines;
  }

  // ---- the payroll months taken in -------------------------------------------------------------------------
  const batches = [];
  ['202607', '202608', '202609', '202610', '202611', '202612'].forEach((p) => CLASSES.forEach(({ id: cls }) => {
    const b = { id: batches.length + 1, period: p, cls, status: 'posted', published: dayOf(p, 21), package: `PKG-${p}-${cls}`, takenBy: 'accountant', takenOn: dayOf(p, 22), sentOn: dayOf(p, 22), approvedBy: 'approver', approvedOn: dayOf(p, 23), ippisTotal: null, lines: linesFor(p, cls), matched: {}, docs: [], correction: null, withdrawn: null, snapshot: null };
    const ippis = b.lines.filter((l) => l.from === 'ippis');
    if (ippis.length) b.ippisTotal = sum(ippis, (l) => l.amount);
    if (p === '202612') {
      const state = { 1: 'ready', 2: 'waiting', 3: 'posted', 4: 'waiting', 5: 'taken', 6: 'unpublished' }[cls];
      b.status = state;
      if (state === 'ready') Object.assign(b, { takenBy: '', takenOn: '', sentOn: '', approvedBy: '', approvedOn: '', ippisTotal: null });
      if (state === 'unpublished') Object.assign(b, { published: '', package: '', takenBy: '', takenOn: '', sentOn: '', approvedBy: '', approvedOn: '', ippisTotal: null });
      if (state === 'waiting') Object.assign(b, { takenBy: cls === 4 ? 'admin' : 'accountant', takenOn: '2026-12-22', sentOn: '2026-12-22', approvedBy: '', approvedOn: '' });
      if (state === 'taken') Object.assign(b, { takenOn: '2026-12-23', sentOn: '', approvedBy: '', approvedOn: '', ippisTotal: null });
      if (state === 'posted') Object.assign(b, { takenOn: '2026-12-22', sentOn: '2026-12-22', approvedOn: '2026-12-23' });
    }
    if (p === '202611' && cls === 1) b.ippisTotal += K('6000.00'); // IPPIS paid a person payroll could not find
    batches.push(b);
  }));

  const book = { funds, fundRates, bsLines, mains, accounts, members, rates, loans, loanRates: loanSettings.rates, loanLimits: loanSettings.limits, docs, payCodes, batches, counters, claims: [], claimAmounts: seedClaimAmounts(), payments: [], receipts: [], benChanges: seedBeneficiaryChanges(members), navip: seedNavip(members), stocks: STOCKS, investments: [], investEvents: [], openings: {}, periods: {}, monthEnd: {} };

  // ---- the helpers every screen reads through -------------------------------------------------------------
  book.fund = (id) => funds.find((f) => f.id === id);
  book.member = (id) => members.find((m) => m.id === Number(id));
  book.memberBySvc = (svc) => members.find((m) => m.svc === svc) || members.find((m) => m.former.some((x) => x.svc === svc));
  book.memberAcct = memberAcct;
  book.isMemberAcct = (a) => a.includes('~');
  // a student's claim account hangs on the student the same way, with '#'
  const studentOfAcct = (a) => book.school.students.find((x) => x.id === Number(a.split('#')[1]));
  book.acctCode = (a) => {
    if (a.includes('#')) return `${a.split('#')[0]}-${studentOfAcct(a).reg}`;
    if (!a.includes('~')) return a;
    const [c, m] = a.split('~');
    return `${c}-${book.member(m).svc}`;
  };
  book.mainOf = (a) => a.slice(0, 4);
  book.acctName = (a) => {
    if (a.includes('#')) return studentName(studentOfAcct(a));
    if (!a.includes('~')) return (accounts.find((x) => x.code === a) || {}).name || a;
    const m = book.member(a.split('~')[1]);
    return `${m.surname} ${m.first}`;
  };
  book.acctTitle = (a) => (a.includes('~') || a.includes('#') ? `${(mains.find((x) => x.code === book.mainOf(a)) || {}).name}: ${book.acctName(a)}` : book.acctName(a));
  book.classOf = (a) => ['Assets', 'Liabilities', 'Capital and Reserves', 'Income', 'Expenses'][Number(a[0]) - 1];
  book.rateFor = rateFor;
  book.expectedFor = expectedFor;
  book.dueOf = dueOf;
  book.active = active;
  book.nextNo = (fund, kind) => nextNo(fund, PREFIX[kind]);
  book.peekNo = (fund, kind) => `${PREFIX[kind]}${YEAR}${String((counters[`${fund}-${PREFIX[kind]}`] || 0) + 1).padStart(4, '0')}`;
  book.addDoc = addDoc;

  // the closed months of each fund
  funds.forEach((f) => {
    book.periods[f.id] = f.id === 'CRF' ? [] : ['202607', '202608', '202609', '202610', '202611'].map((p) => ({ period: p, closedBy: 'accountant', approvedBy: 'approver', closedOn: dayOf(period.next(p), 3) }));
  });
  seedSchool(book);
  // each school's premiums due has an account of its own
  book.school.schools.forEach((x) => accounts.push({ code: x.account, name: `Premiums Due: ${x.name}`, active: true }));
  ['NVP', 'DPF', 'WLF'].forEach((id) => {
    const d = docs.find((x) => x.fund === id && x.kind === 'opening');
    book.openings[id] = { status: 'loaded', doc: d.id, file: 'opening-balances-2026.xlsx', enteredBy: 'accountant', approvedBy: 'approver', on: '2026-07-01' };
  });
  seedPaid(book, { loanBatch, claim });
  book.prior = priorYear(book);

  // numbers run in date order within each fund and kind of document
  Object.keys(counters).forEach((k) => delete counters[k]);
  [...docs].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id).forEach((d) => { d.no = nextNo(d.fund, PREFIX[d.kind]); });

  // payroll months that are posted post their documents now
  batches.filter((b) => b.status === 'posted').forEach((b) => postBatch(book, b, b.approvedBy, b.approvedOn));
  // and two that payroll changed after posting
  const corrected = batches.find((b) => b.period === '202611' && b.cls === 3);
  const l18 = corrected.lines.find((l) => l.svc === 'NN/9019' && l.code === 'PR401');
  const l19 = corrected.lines.find((l) => l.svc === 'NN/9020' && l.code === 'PL501');
  corrected.correction = { on: '2026-12-05', package: 'PKG-202611-3B', changes: [{ svc: l18.svc, name: l18.name, code: l18.code, was: l18.amount, now: l18.amount + K('250.00') }, { svc: l19.svc, name: l19.name, code: l19.code, was: l19.amount, now: 0n }] };
  batches.find((b) => b.period === '202611' && b.cls === 6).withdrawn = { on: '2026-12-07', reason: 'Payroll withdrew the published month to correct it.' };
  refreshFromPayroll(book, at);
  seedWaiting(book);
  return book;
}

// ---- loans, claims and investments already posted when the demo opens -----------------------------------
function seedPaid(book, { loanBatch, claim }) {
  const posted = (pay) => book.payments.push({ cheque: '', chequeDate: '', bank: '', status: 'posted', enteredBy: 'accountant', approvedBy: 'approver', approvedOn: pay.date, enteredOn: pay.date, ...pay, id: book.payments.length + 1 });
  posted({ kind: 'loan', items: book.loans.filter((l) => l.batch === 'WL-BATCH-10').map((l) => l.id), label: 'batch WL-BATCH-10', date: '2026-10-12', docs: [loanBatch.id] });
  Object.assign(claim, { module: 'claims', payment: 2 });
  book.claims.push({ id: 1, no: 'CLM-2610-0001', type: 'DPF', member: 14, reason: 'Death of a dependant', date: '2026-10-19', batch: '', status: 'paid', paidOn: '2026-10-22', enteredBy: 'accountant', enteredOn: '2026-10-19', approvedBy: 'approver', approvedOn: '2026-10-20', remark: '' });
  posted({ kind: 'claim', items: [1], label: 'CLM-2610-0001', cheque: '000398', date: '2026-10-22', docs: [claim.id] });
  const emergency = book.loans.find((l) => l.type === 'EL' && l.from === '202611');
  posted({ kind: 'loan', items: [emergency.id], label: applicationNo(book, emergency), cheque: '000412', chequeDate: '2026-10-06', date: '2026-10-06', docs: [] });
  const pay = book.payments[book.payments.length - 1];
  loanPayLines(book, [emergency]).forEach((x) => pay.docs.push(book.addDoc(x.fund, 'payment', '2026-10-06', 'Cheque 000412', `Loans paid out, ${pay.label}`, x.lines, { module: 'loans', payingOut: true, payment: pay.id }).id));

  const opened = {};
  book.docs.filter((d) => d.kind === 'opening').forEach((d) => { opened[d.fund] = sum(d.lines.filter((l) => l.acct === '1210-0001'), (l) => l.dr); });
  book.investments = seedInvestments(opened);
  const placement = book.docs.find((d) => d.ref === 'MM-1105');
  placement.module = 'investments';
  book.investments.find((i) => i.voucher === 'MM-1105').doc = placement.id;
  const back = book.investments.find((i) => i.voucher === 'MM-2604D');
  const taken = { id: 1, investment: back.id, kind: 'withdraw', interest: back.interest, ref: 'MM-2604D-W', date: '2026-10-01', status: 'waiting', enteredBy: 'accountant', enteredOn: '2026-10-01' };
  book.investEvents.push(taken);
  postInvestEvent(book, taken, 'approver', '2026-10-01');
  placeInvestment(book, book.investments.find((i) => i.kind === 'shares'), 'approver', '2026-12-04');
}

// ---- and what is waiting for a second person -------------------------------------------------------------
function seedWaiting(book) {
  const claim = (more) => {
    const c = { id: book.claims.length + 1, no: `CLM-2612-${String(book.claims.length + 1).padStart(4, '0')}`, batch: '', status: 'waiting', enteredBy: 'accountant', approvedBy: '', approvedOn: '', remark: '', ...more };
    c.enteredOn = c.enteredOn || c.date;
    c.calc = claimCalc(book, c);
    book.claims.push(c);
    return c;
  };
  book.claims[0].calc = { amount: K('150000.00'), bonus: 0n, gross: K('150000.00'), deductions: [], deducted: 0n, due: K('150000.00'), set: book.claimAmounts[1] };
  claim({ type: 'NVP', member: 29, reason: 'Leaving the service', date: '2026-12-21', enteredBy: 'loans' });
  claim({ type: 'DPF', member: 41, reason: 'Death of the member', date: '2026-11-16', status: 'approved', approvedBy: 'approver', approvedOn: '2026-11-18' });
  claim({ type: 'DIS', member: 18, reason: 'Leaving the service', date: '2026-12-15' });
  claim({ type: 'NVP', member: 14, reason: 'Retirement', date: '2026-12-22', enteredBy: 'admin' });

  book.payments.push({ id: book.payments.length + 1, kind: 'loan', items: book.loans.filter((l) => l.batch === 'WL-2612').map((l) => l.id), label: 'batch WL-2612', bank: '1010-0003', cheque: '000431', chequeDate: '2026-12-23', date: '2026-12-22', docs: [], status: 'waiting', enteredBy: 'accountant', enteredOn: '2026-12-22', approvedBy: '', approvedOn: '' });
  const short = book.loans.find((l) => l.member === 20 && l.status === 'paid');
  book.receipts.push({ id: 1, kind: 'receipt', loan: short.id, amount: K('2500.00'), ref: 'CASH-1223', date: '2026-12-23', note: 'Paid at the counter to make up December\'s short deduction', status: 'waiting', enteredBy: 'accountant', enteredOn: '2026-12-23', approvedBy: '', approvedOn: '' });
  const due = book.investments.find((i) => i.voucher === 'MM-2606');
  book.investEvents.push({ id: 2, investment: due.id, kind: 'rollover', interest: simpleInterest(due.amount, due.rate, due.days), addInterest: true, days: 180, rate: '12.00', ref: 'MM-2606-R', date: '2026-12-14', status: 'waiting', enteredBy: 'accountant', enteredOn: '2026-12-14' });
}

// ---- members, as the last refresh from payroll left them ------------------------------------------------
function refreshFromPayroll(book, at) {
  // payroll gave one member a new number: the copy follows it and keeps the former one
  Object.assign(at(10), { former: [{ svc: at(10).svc, until: '2026-12-28' }], svc: 'NN/8711' });
  // and one person new to payroll, who starts in January
  const added = {
    id: book.members.length + 1, svc: 'NN/9049', former: [], surname: 'Okonkwo', first: 'Adaobi', other: '', rank: 'OS', cls: 6, gender: 'Female', born: '', joined: '2027-01-01', left: '',
    phone: '', email: '', address: '', bank: '', account: '', photo: '', dpf: true, beneficiaries: [], spouse: null, children: [], kin: [],
  };
  book.members.push(added);
  book.refresh = {
    on: '28/12/2026 06:00', by: 'Daily job',
    added: [{ member: added.id }],
    changed: [
      { member: 6, what: 'Account Number', was: '1000021188', now: at(5).account },
      { member: 10, what: 'Phone', was: '0800000077', now: at(9).phone },
      { member: 22, what: 'Address', was: '', now: at(21).address },
    ],
    left: [{ member: 41, date: at(40).left }],
    renumbered: [{ member: 11, from: 'NN/9011', to: 'NN/8711' }],
    // a number that is gone, and a new record that may or may not be the same person: never guessed
    settle: [{ member: 39, status: 'open', record: { svc: 'NN/9539', surname: at(38).surname, first: at(38).first, born: at(38).born, rank: at(38).rank, cls: at(38).cls } }],
    runs: [
      ['28/12/2026 06:00', 'Daily job', 1, 3, 1, 1, 1, ''],
      ['27/12/2026 06:00', 'Daily job', 0, 0, 0, 0, 0, ''],
      ['26/12/2026 06:00', 'Daily job', 0, 0, 0, 0, 0, 'Payroll could not be reached. Nothing was changed.'],
      ['21/12/2026 14:12', 'Ibrahim Danjuma', 0, 2, 0, 0, 0, ''],
    ],
  };
}

// ---- payroll: what a month's lines are, and what posting it would write ----------------------------------
function matchLines(book, b) {
  if (b.snapshot) return b.snapshot.lines;
  return b.lines.map((l) => {
    const code = book.payCodes.find((c) => c.code === l.code);
    const manual = b.matched[l.n];
    const member = manual ? book.member(manual.member) : book.memberBySvc(l.svc);
    const says = code ? throughIppis(code, b.cls) : null;
    let state = 'matched';
    if (code && code.map === 'ignore') state = 'ignored';
    else if (!code || !code.map) state = 'code';
    // THE RULE: with Yes the IPPIS line counts, without it the Navy's. The other is held out, and it says whether the person has the line that counts
    else if ((l.from === 'ippis') !== says) state = member && b.lines.some((o) => o.from !== l.from && o.code === l.code && book.memberBySvc(o.svc) === member) ? 'both' : 'elsewhere';
    else if (!member) state = 'member';
    return { ...l, says, state, member: member || null, map: code && code.map && code.map !== 'ignore' ? code.map : null, former: !!member && !manual && member.svc !== l.svc, manual: manual || null };
  });
}
function classifyBatch(book, b) {
  if (b.snapshot) return b.snapshot;
  const lines = matchLines(book, b);
  // short and over: what each member should have had, against what this month carries for them
  const differences = [];
  const noIppis = !b.lines.some((l) => l.from === 'ippis'); // then what comes from IPPIS is still to come, and nobody is short of it
  // a fund collected once a year: against the year, up to this month
  const years = book.funds.filter((f) => f.contribution && f.how === 'year').map((f) => ({ fund: f.id, code: contributionCode(book, f.id), ...yearMonth(book, f.id, b.period, { upTo: b.period, also: b }) }));
  const twice = [];
  years.forEach((y) => y.rows.filter((r) => r.member.cls === b.cls).forEach((r) => {
    if (r.twice) twice.push({ ...r, fund: y.fund, code: y.code });
    if (['short', 'over', 'missing'].includes(r.status)) differences.push({ member: r.member, code: y.code, expected: r.expected, received: r.received, difference: r.difference, state: r.status === 'over' ? 'over' : 'short' });
  }));
  const ofYear = (code) => { const { map } = book.payCodes.find((c) => c.code === code); return map.type === 'contribution' && (map.arrears || book.fund(map.fund).how === 'year'); };
  book.members.filter((m) => m.cls === b.cls).forEach((m) => {
    const expected = book.expectedFor(m, b.period);
    const got = {};
    lines.filter((l) => l.state === 'matched' && l.member.id === m.id && !ofYear(l.code)).forEach((l) => { got[l.code] = (got[l.code] || 0n) + l.amount; });
    [...new Set([...Object.keys(expected), ...Object.keys(got)])].forEach((code) => {
      if (noIppis && throughIppis(book.payCodes.find((c) => c.code === code), b.cls)) return;
      const e = expected[code] || 0n;
      const g = got[code] || 0n;
      if (e !== g) differences.push({ member: m, code, expected: e, received: g, difference: g - e, state: g < e ? 'short' : 'over' });
    });
  });
  return { lines, differences, noIppis, twice };
}
/** What of some lines comes from the Navy and what from IPPIS. */
const partsOf = (lines) => ({ navy: sum(lines.filter((l) => l.from === 'navy'), (l) => l.amount), ippis: sum(lines.filter((l) => l.from === 'ippis'), (l) => l.amount) });

// one balanced posting for each fund the month's matched lines belong to
function postingFor(book, b) {
  const { lines } = classifyBatch(book, b);
  return book.funds.map((f) => {
    const mine = lines.filter((l) => l.state === 'matched' && l.map.fund === f.id);
    if (!mine.length) return null;
    const credits = {};
    mine.forEach((l) => {
      const control = l.map.type === 'loan' ? f.loan : f.contribution;
      const acct = book.memberAcct(control, l.member.id);
      credits[acct] = (credits[acct] || 0n) + l.amount;
    });
    const total = sum(mine, (l) => l.amount);
    return {
      fund: f.id, total, ...partsOf(mine),
      lines: [{ acct: f.trustee, dr: total, cr: 0n, memo: `Payroll ${className(b.cls)}` }, ...Object.entries(credits).map(([acct, amount]) => ({ acct, dr: 0n, cr: amount, memo: '' }))],
    };
  }).filter(Boolean);
}

function postBatch(book, b, approver, on) {
  const shot = classifyBatch(book, b);
  postingFor(book, b).forEach((p) => {
    const openOn = book.fund(p.fund).openPeriod;
    // a month that is already closed cannot be posted to: the posting goes to the open month
    const into = b.period < openOn && b.status !== 'posted' ? openOn : b.period;
    const d = book.addDoc(p.fund, 'payroll', into === b.period ? on : dayOf(into, 28), `Payroll, ${className(b.cls)}, ${b.period}`, `Payroll deductions, ${className(b.cls)}, ${period.label(b.period)}`, p.lines,
      { enteredBy: b.takenBy, enteredOn: b.takenOn, sentOn: b.sentOn, approvedBy: approver, approvedOn: on, batch: b.id, sourceKey: `${p.fund} · ${b.cls} · ${b.period}` });
    b.docs.push(d.id);
  });
  b.snapshot = shot;
  b.status = 'posted';
  b.approvedBy = approver;
  b.approvedOn = on;
}
