/*
 * The School's made-up records: schools, classes, fees, students and their parents, the term's charges and
 * payments, claims and the fees paid from them, all posted into the same journal as the rest of the demo.
 *
 * Every person, amount and account is made up. The school names are those the old system's home page lists (S11).
 * The sums and postings are in 09-school-sums.js, the same ones the screens use.
 */
function seedSchool(book) {
  const by = 'school';
  const ok = 'approver';

  // ---- settings, each taking effect from a date (the old system has these in its code: S1) ---------------
  const setting = (id, kind, from, primary, secondary, more = {}) => ({ id, kind, from, primary: K(primary), secondary: K(secondary), status: 'approved', enteredBy: by, enteredOn: from, approvedBy: ok, approvedOn: from, ...more });
  const settings = [
    setting(1, 'charge', '2024-09-01', '500', '1000'),
    setting(2, 'claim', '2024-09-01', '200000', '400000'),
  ];

  // ---- schools and classes (the table, never a fixed list on a screen) -----------------------------------
  const PLACES = { Ojo: ['Ojo', 'Ojo', 'Lagos'], 'Mobil Road': ['Apapa', 'Apapa', 'Lagos'], Okokomaiko: ['Okokomaiko', 'Ojo', 'Lagos'], Abeokuta: ['Abeokuta', '', 'Ogun'], 'Port Harcourt': ['Port Harcourt', 'Port Harcourt', 'Rivers'], Calabar: ['Calabar', '', 'Cross River'], Ogbomoso: ['Ogbomoso', '', 'Oyo'], Imeri: ['Imeri', '', 'Ondo'], Okura: ['Okura', '', 'Kogi'], Kuje: ['Kuje', '', 'FCT - Abuja'], Onne: ['Onne', '', 'Rivers'], Borikiri: ['Port Harcourt', 'Port Harcourt', 'Rivers'], Pathfinder: ['Calabar', '', 'Cross River'], Oghara: ['Oghara', '', 'Delta'] };
  const school = (type, prefix) => (place, strength, i) => {
    const [city, lga, state] = PLACES[place];
    return { type, code: `${prefix}${String(i + 1).padStart(2, '0')}`, name: `${prefix === 'S' ? 'NNSS' : 'NNPS'} ${place}`, address: `${prefix === 'S' ? 'Naval Secondary School' : 'Naval Primary School'}, ${city}`, city, lga, state, strength, active: true };
  };
  const schools = [
    ...[['Ojo', 1240], ['Abeokuta', 610], ['Port Harcourt', 780], ['Calabar', 540], ['Ogbomoso', 420], ['Imeri', 310], ['Okura', 260], ['Kuje', 290]].map(([p, n], i) => school('Secondary', 'S')(p, n, i)),
    ...[['Ojo', 980], ['Mobil Road', 460], ['Okokomaiko', 520], ['Calabar', 380], ['Onne', 240], ['Borikiri', 330], ['Pathfinder', 210], ['Oghara', 180], ['Kuje', 220]].map(([p, n], i) => school('Primary', 'P')(p, n, i)),
  ].map((s, i) => ({ ...s, id: i + 1, account: `1420-${String(i + 1).padStart(4, '0')}` }));
  const classes = [...[1, 2, 3, 4, 5, 6].map((n) => ({ name: `Primary ${n}`, type: 'Primary', order: n })), ...['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'].map((name, i) => ({ name, type: 'Secondary', order: i + 1 }))].map((c, i) => ({ ...c, id: i + 1, active: true }));

  // ---- school fees: session, term, category, parent's status, day or boarding ------------------------------
  const FEES = { Primary: { 'Ratings': ['25000', '62000'], 'Officers': ['30000', '75000'], 'Civilians': ['42000', '98000'] }, Secondary: { 'Ratings': ['35000', '90000'], 'Officers': ['45000', '110000'], 'Civilians': ['62000', '140000'] } };
  const fees = [];
  [['2026/2027', 'First Term', '2026-08-18'], ['2026/2027', 'Second Term', '2026-12-10']].forEach(([session, term, on]) => Object.entries(FEES).forEach(([category, by_]) => Object.entries(by_).forEach(([parentStatus, amounts]) => ['Day', 'Boarding'].forEach((boarding, k) => {
    fees.push({ id: fees.length + 1, session, term, category, parentStatus, boarding, amount: K(amounts[k]), enteredBy: by, enteredOn: on });
  }))));

  const terms = [
    { session: '2025/2026', term: 'Third Term', starts: '2026-04-27', status: 'past' },
    { session: '2026/2027', term: 'First Term', starts: '2026-09-07', status: 'current', enteredBy: by, approvedBy: ok, approvedOn: '2026-09-07' },
  ];
  const data = { settings, schools, classes, fees, terms, guardians: [], students: [], charges: [], batches: [], held: [], claims: [], deductions: [], move: null };
  book.school = data;
  book.students = data.students;

  // ---- parents and guardians who are not members ----------------------------------------------------------
  const guardian = (surname, others, relationship, more = {}) => {
    const n = data.guardians.length;
    data.guardians.push({ id: n + 1, surname, others, relationship, phone: `0800000${String(6000 + n)}`, email: n % 3 === 0 ? `${others.split(' ')[0].toLowerCase()}.${surname.toLowerCase()}@example.test` : '', address: n % 4 === 3 ? '' : `${3 + n} Demo Crescent, ${['Ojo, Lagos', 'Apapa, Lagos', 'Calabar', 'Port Harcourt'][n % 4]}`, ...more });
    return n + 1;
  };

  // ---- students ------------------------------------------------------------------------------------------
  const BOYS = 'Chisom Ayo Nnamdi Femi Ikechukwu Tayo Musa Kunle Obinna Sola Emeka Dapo Ibrahim Seyi Chuka Tobi'.split(' ');
  const GIRLS = 'Amaka Bisi Chinwe Damilola Efe Funke Gift Hadiza Ifunanya Kunbi Nneka Simi Adanna Ronke Zainab Halima'.split(' ');
  const FAMILIES = 'Akande Chukwu Eneh Fagbemi Jolayemi Kehinde Mbah Nnamani Oko Pepple Quadri Rotimi Shehu Tarfa Ugwu Wakili Anozie Bello Coker Dakuku Essien Falana'.split(' ');
  const isGirl = (name) => GIRLS.includes(name);
  const yearsOld = (born) => +ageOf({ born });
  const classFor = (type, age) => classesFor(book, type)[Math.min(5, Math.max(0, age - (type === 'Primary' ? 6 : 11)))].id;
  const enrolledOn = (n) => `${2021 + (n % 5)}-09-${String(6 + (n % 9)).padStart(2, '0')}`;
  function student(more) {
    const id = data.students.length + 1;
    const s = {
      id, reg: `SWS-${String(1000 + id)}`, surname: '', first: '', other: '', gender: '', born: '', age: '', email: '', phone: '', school: 1, cls: 1, category: '', boarding: 'Day',
      status: 'active', enrolled: enrolledOn(id), exit: '', exitReason: '', member: 0, civilian: 0, oldParent: '', oldStatus: '', source: 'entered', name: '', guardian: 0, history: [], ...more,
    };
    const type = schools[s.school - 1].type;
    if (!more.cls) s.cls = classFor(type, s.born ? yearsOld(s.born) : +s.age);
    if (!s.category) s.category = classes[s.cls - 1].order > 3 && type === 'Secondary' ? (id % 2 ? 'Science' : 'Arts') : '';
    s.history.push({ on: s.enrolled, by, what: 'Enrolled', reason: '' });
    data.students.push(s);
    return s;
  }
  // a child of a member: the parent's details are payroll's; a child payroll does not have is entered
  function memberChild(memberIndex, child, more) {
    const m = book.members[memberIndex];
    const from = child === null ? null : m.children[child];
    const first = from ? from.name.split(' ')[0] : more.first;
    const s = student({
      member: m.id, surname: m.surname, first, gender: from ? from.gender : isGirl(first) ? 'Female' : 'Male', born: from ? from.born : more.born || '',
      source: from ? 'payroll' : 'entered', name: from ? from.name : `${first} ${m.surname}`, ...more,
    });
    const spouse = m.spouse ? m.spouse.name.split(' ')[0] : '';
    s.guardian = spouse ? guardian(m.surname, spouse, 'Guardian') : guardian(FAMILIES[s.id % FAMILIES.length], GIRLS[s.id % GIRLS.length], 'Aunt');
    return s;
  }
  // the five the member screens were approved with
  memberChild(0, 0, { school: 1 });
  memberChild(13, 0, { school: 9 });
  memberChild(13, 1, { school: 9 });
  memberChild(6, 0, { school: 3 });
  memberChild(1, null, { school: 1, first: 'Halima', born: '2015-03-09' });

  // how many more each school has, by the id of the school
  const MORE = [[1, 8], [2, 5], [3, 4], [4, 5], [5, 4], [6, 5], [7, 3], [8, 3], [9, 7], [10, 4], [11, 5], [12, 4], [13, 3], [14, 3], [15, 3], [16, 2], [17, 2]];
  const taken = new Set([0, 1, 5, 6, 13]);
  const parents = book.members.map((m, i) => i).filter((i) => !taken.has(i) && !book.members[i].left && book.members[i].joined <= '2026-06-30');
  const payrollPool = parents.flatMap((i) => book.members[i].children.map((c, j) => ({ i, j, c }))).filter((x) => x.c.born);
  const usedChild = new Set();
  let next = 0;
  // old records hold a parent's name only: matched by a person on the screen, never by itself
  const oldNames = [
    () => `${book.members[11].surname.toUpperCase()} ${book.members[11].first}`,
    () => `Mr. ${book.members[29].surname}`,
    () => 'Alhaji Bature Danbaba',
    () => `${book.members[19].surname} ${book.members[19].first}`,
    () => 'MRS. ENEH B.',
    () => `${book.members[33].first} ${book.members[33].surname}`,
  ];
  let oldCount = 0;
  let n = 0;
  MORE.forEach(([schoolId, count]) => {
    const type = schools[schoolId - 1].type;
    for (let k = 0; k < count; k += 1, n += 1) {
      const girl = n % 2 === 0;
      const first = (girl ? GIRLS : BOYS)[(n * 5 + 3) % 16];
      const age = (type === 'Primary' ? 6 : 11) + ((n * 5 + k) % 6);
      const born = n % 4 === 1 ? '' : `${2026 - age}-${String(1 + (n % 11)).padStart(2, '0')}-${String(2 + (n % 26)).padStart(2, '0')}`;
      const more = { school: schoolId, born, age: born ? '' : String(age), boarding: type === 'Secondary' && n % 5 === 2 ? 'Boarding' : 'Day', phone: n % 7 === 0 ? `0800000${String(7000 + n)}` : '' };
      const kind = n % 10 === 8 && oldCount < oldNames.length ? 'old' : [5, 6, 7].includes(n % 10) ? 'civilian' : 'member';
      if (kind === 'old') {
        const text = oldNames[oldCount]();
        const parts = text.replace(/\./g, '').split(' ').filter((w) => !['Mr', 'MRS', 'Alhaji'].includes(w) && w.length > 1);
        const surname = [0, 3].includes(oldCount) ? parts[0] : oldCount === 4 ? 'Eneh' : parts[parts.length - 1];
        oldCount += 1;
        const s = student({ ...more, surname: surname[0] + surname.slice(1).toLowerCase(), first, gender: girl ? 'Female' : 'Male', oldParent: text, oldStatus: oldCount % 2 ? 'Ratings' : 'Civilians' });
        s.guardian = guardian(FAMILIES[(n + 4) % FAMILIES.length], BOYS[n % 16], 'Uncle');
      } else if (kind === 'civilian') {
        const family = FAMILIES[n % FAMILIES.length];
        const mother = n % 3 !== 0;
        const id = guardian(family, (mother ? GIRLS : BOYS)[(n + 7) % 16], mother ? 'Mother' : 'Father');
        student({ ...more, surname: family, first, gender: girl ? 'Female' : 'Male', civilian: id, guardian: id });
      } else {
        const fit = payrollPool.find((x) => !usedChild.has(`${x.i}-${x.j}`) && (type === 'Primary' ? yearsOld(x.c.born) <= 11 : yearsOld(x.c.born) >= 11));
        if (fit && n % 3 !== 0) {
          usedChild.add(`${fit.i}-${fit.j}`);
          memberChild(fit.i, fit.j, { school: schoolId, boarding: more.boarding, phone: more.phone });
        } else {
          const i = parents[(next * 7 + 2) % parents.length];
          next += 1;
          const free = book.members[i].children.some((c) => c.name.split(' ')[0] === first);
          memberChild(i, null, { ...more, first: free ? (girl ? GIRLS : BOYS)[(n * 5 + 9) % 16] : first });
        }
      }
    }
  });
  // the Approving Officer's own child, so that the screens show what they may not approve
  const approverMember = USERS.find((u) => u.username === 'approver').member;
  const theirs = memberChild(approverMember - 1, null, { school: 11, first: 'Tobi', born: '2017-05-14' });
  // and those who have left
  const FORMER = [[1, 'Graduated', '2026-07-24'], [1, 'Graduated', '2026-07-24'], [3, 'Graduated', '2026-07-24'], [9, 'Graduated', '2026-07-24'], [9, 'Suspended', '2026-05-12'], [2, 'Absconded', '2026-06-03'], [11, 'Graduated', '2026-07-24'], [4, 'Expelled', '2026-02-17'], [10, 'Death', '2026-03-30']];
  FORMER.forEach(([schoolId, reason, exit], k) => {
    const type = schools[schoolId - 1].type;
    const family = FAMILIES[(k * 3 + 1) % FAMILIES.length];
    const first = (k % 2 ? GIRLS : BOYS)[(k * 3 + 2) % 16];
    const id = guardian(family, (k % 2 ? BOYS : GIRLS)[k], k % 2 ? 'Father' : 'Mother');
    const s = student({ school: schoolId, surname: family, first, gender: k % 2 ? 'Female' : 'Male', age: String(type === 'Primary' ? 11 : 17), civilian: id, guardian: id, status: 'inactive', exit, exitReason: reason, enrolled: '2020-09-07' });
    s.history.unshift({ on: exit, by, what: 'Status changed from Active to Inactive', reason });
  });

  // ---- claims brought in: granted before these books began, with fees already paid from them ----------------
  const of = (schoolId, at) => data.students.filter((s) => s.school === schoolId && s.status !== 'inactive' && s.id > 5)[at];
  const claim = (s, more) => {
    const c = {
      id: data.claims.length + 1, no: `SCL-${String(data.claims.length + 1).padStart(4, '0')}`, student: s.id, school: s.school, cls: s.cls, session: '2026/2027', term: 'First Term',
      amount: amountFor(book, 'claim', schools[s.school - 1], more.date), usedBefore: 0n, reason: 'Approved by the scheme’s committee', status: 'waiting', enteredBy: by, enteredOn: more.date, approvedBy: '', approvedOn: '', doc: 0, reversal: null, ...more,
    };
    data.claims.push(c);
    return c;
  };
  [[1, 1, '70000', '2025-10-06', 'Loss of the parent in service'], [1, 2, '186000', '2025-02-11', 'Parent medically discharged'], [9, 0, '75000', '2025-10-14', 'Loss of the parent in service'], [4, 0, '388000', '2024-11-05', 'Loss of the parent in service'], [3, 1, '105000', '2025-11-20', 'Parent medically discharged'], [12, 0, '50000', '2026-02-09', 'Loss of the parent in service']].forEach(([schoolId, at, used, date, reason]) => {
    const s = of(schoolId, at);
    const c = claim(s, { date, reason, usedBefore: K(used), session: date < '2025-09-01' ? '2024/2025' : '2025/2026', status: 'approved', approvedBy: ok, approvedOn: date });
    s.status = 'onclaim';
    s.history.unshift({ on: c.date, by, what: 'Status changed from Active to On Claim', reason: `Claim ${c.no}: ${reason}` });
  });

  // balances brought in at 30/06/2026: the bank, what is left of each claim, and what schools still owed
  const arrears = [of(2, 0), of(10, 1), of(13, 0)].map((s) => ({ s, amount: amountFor(book, 'charge', schools[s.school - 1], '2026-04-27') }));
  arrears.forEach(({ s, amount }) => data.charges.push({ id: data.charges.length + 1, student: s.id, school: s.school, session: '2025/2026', term: 'Third Term', amount, paid: 0n, defaulter: { on: '2026-07-01', batch: 0, reason: 'Brought in as a defaulter from the old records', by } }));
  const lines = [
    ...arrears.map(({ s, amount }) => posting(schools[s.school - 1].account, amount, 0n, 'Balance brought in')),
    ...data.claims.map((c) => posting(claimAcct(c.student), 0n, c.amount - c.usedBefore, 'Balance brought in')),
    posting(SCH_ACCT.bank, K('2450000.00'), 0n, 'Balance brought in'),
  ];
  const difference = sum(lines, (l) => l.dr) - sum(lines, (l) => l.cr);
  lines.push(posting('3010-0001', difference < 0n ? -difference : 0n, difference > 0n ? difference : 0n, 'Balance brought in'));
  const opening = schoolDoc(book, 'opening', '2026-07-01', 'Opening balances', 'Balances brought in at 30/06/2026', lines, { enteredBy: 'accountant', approvedBy: ok });
  delete opening.module;
  book.openings[SCHOOL_FUND] = { status: 'loaded', doc: opening.id, file: 'school-opening-balances-2026.xlsx', enteredBy: 'accountant', approvedBy: ok, on: '2026-07-01' };

  // ---- First Term 2026/2027: a charge for every active student --------------------------------------------
  const term = terms[1];
  const charged = data.students.filter((s) => s.status === 'active').map((s) => ({ s, school: schools[s.school - 1], amount: amountFor(book, 'charge', schools[s.school - 1], term.starts) }));
  term.doc = raiseCharges(book, term, charged, term.starts, ok, by, term.starts).id;

  // ---- the payment uploads ---------------------------------------------------------------------------------
  const owing = (ids) => data.charges.filter((c) => c.session === term.session && c.term === term.term && ids.includes(c.school));
  const upload = (no, label, file, date, ids, change) => {
    const rows = owing(ids).map((c) => ({ reg: data.students[c.student - 1].reg, school: schools[c.school - 1].name, amount: c.amount }));
    change(rows);
    const b = { id: data.batches.length + 1, no, label, file, date, session: term.session, term: term.term, schools: ids, later: false, rows: rows.map((r, i) => ({ ...r, n: i + 2 })), actions: {}, status: 'draft', enteredBy: by, enteredOn: date, approvedBy: '', approvedOn: '', docs: [], reversal: null, expected: null, missing: null };
    data.batches.push(b);
    return b;
  };
  // every difference gets an action with a reason, as the screen asks
  const settle = (b, reasons) => batchLines(book, b).filter((l) => l.state !== 'matched').forEach((l) => {
    const kind = l.state === 'over' || l.state === 'unknown' ? 'hold' : 'defaulter';
    b.actions[l.key] = { kind, reason: reasons[l.state], by, on: b.date };
  });
  const primary = schools.filter((s) => s.type === 'Primary').map((s) => s.id);
  const b1 = upload('SWS-UP-2610-01', 'Primary schools', 'primary-schools-first-term.xlsx', '2026-10-09', primary, (rows) => {
    rows.splice(4, 1);
    rows[7].amount = K('350');
    rows[12].amount = K('600');
  });
  settle(b1, { missing: 'Not on the school’s list of payers', short: 'Only part was paid to the school', over: 'Paid twice by mistake; the school is to say what to do' });
  Object.assign(b1, { status: 'waiting' });
  approveBatch(book, b1, ok, '2026-10-12');
  const b2 = upload('SWS-UP-2611-01', 'NNSS Ojo, Abeokuta and Port Harcourt', 'secondary-first-term-1.xlsx', '2026-11-13', [1, 2, 3], (rows) => { rows[3].amount = K('500'); });
  settle(b2, { short: 'Half paid; the parent was told' });
  approveBatch(book, b2, ok, '2026-11-16');
  const b3 = upload('SWS-UP-2612-01', 'NNSS Calabar and Ogbomoso', 'secondary-first-term-2.xlsx', '2026-12-18', [4, 5], () => {});
  b3.status = 'waiting';
  const b4 = upload('SWS-UP-2612-02', 'NNSS Imeri', 'imeri-first-term.xlsx', '2026-12-22', [6], (rows) => {
    rows.splice(1, 1);
    rows[1].amount = K('600');
    rows[2].amount = K('1500');
    rows.push({ reg: 'SWS-9120', school: 'NNSS Imeri', amount: K('1000') });
  });
  b4.status = 'draft';

  // ---- a claim granted this term, and the fees paid from claims ---------------------------------------------
  const granted = claim(of(4, 1), { date: '2026-10-13', reason: 'Loss of the parent in service' });
  approveClaim(book, granted, ok, '2026-10-14');
  const deduct = (schoolId, voucher, date, status) => {
    const rows = deductionPlan(book, schoolId, term.session, term.term).filter((x) => x.amount > 0n).map((x) => ({ claim: x.claim.id, student: x.s.id, fee: x.fee, amount: x.amount, remark: '' }));
    const d = { id: data.deductions.length + 1, kind: 'voucher', school: schoolId, session: term.session, term: term.term, voucher, file: '', date, rows, status: 'waiting', enteredBy: by, enteredOn: date, approvedBy: '', approvedOn: '', docs: [], reversal: null };
    data.deductions.push(d);
    if (status === 'posted') approveDeduction(book, d, ok, date);
  };
  deduct(1, 'SWS-PV-0001', '2026-10-20', 'posted');
  deduct(9, 'SWS-PV-0002', '2026-10-21', 'posted');
  deduct(3, 'SWS-PV-0003', '2026-12-21', 'waiting');
  claim(of(2, 2), { date: '2026-12-22', reason: 'Parent medically discharged' });
  claim(theirs, { date: '2026-12-23', reason: 'Parent invalided out of sea duty' });
}
