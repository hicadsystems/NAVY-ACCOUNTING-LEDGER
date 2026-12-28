/*
 * The School's printouts: what goes on each, as data for its template in ../printouts/. Pure, like 07-print-data.js.
 * The old printouts carry no signature lines, so these carry none until S12 is answered.
 */
const inTerm = (session, term) => `${term} ${session}`;
const schoolSub = (what) => `${SCHEME_NAME}  |  ${what}  |  Printed ${printedOn}`;
const col = {
  no: { label: 'No', kind: 'index', w: '5%' },
  reg: { label: 'Reg No', key: 'reg', kind: 'code', w: '11%' },
  name: { label: 'Name', key: 'name', kind: 'name' },
  school: { label: 'School', key: 'school', w: '20%' },
  cls: { label: 'Class', key: 'cls', w: '9%' },
};

// the term's payment schedule, all schools or one: who pays what
function scheduleRows(book, session, term, schoolId) {
  return chargesWhere(book, { session, term, school: schoolId || undefined })
    .map((c) => ({ c, s: studentById(book, c.student), school: schoolById(book, c.school) }))
    .sort((a, b) => a.school.name.localeCompare(b.school.name) || studentName(a.s).localeCompare(studentName(b.s)));
}
function paymentScheduleData(book, session, term, schoolId) {
  const rows = scheduleRows(book, session, term, schoolId);
  const one = schoolId ? schoolById(book, schoolId).name : 'All Schools';
  return ['school-schedule', {
    title: 'PAYMENT SCHEDULE', subtitle: schoolSub(inTerm(session, term)), orientation: 'landscape',
    facts: [fact('School', one), fact('Term', inTerm(session, term)), fact('Students', String(rows.length))],
    table: {
      columns: [col.no, col.reg, col.name, col.school, { label: 'City', key: 'city', w: '12%' }, { label: 'Type', key: 'type', w: '9%' }, moneyCol('Amount', 'amount', '12%')],
      rows: rows.map(({ c, s, school }) => ({ reg: s.reg, name: studentName(s), school: school.name, city: school.city, type: school.type, amount: dec(c.amount) })),
      totals: { name: 'Total', amount: dec(sum(rows, (r) => r.c.amount)) }, empty: 'No student is on the schedule.',
    },
  }];
}

const DIFF_NAME = { missing: 'Missing', short: 'Short', over: 'Over', unknown: 'Unknown Student', matched: 'Matched' };
const ACTION_NAME = { defaulter: 'Record as Defaulter', hold: 'Hold the Money', match: 'Matched to a Student', drop: 'Row Left Out', correct: 'Amount Corrected' };
// the differences of the uploads still open, or of one upload
function openDifferences(book, batch) {
  return (batch ? [batch] : book.school.batches.filter((x) => x.status === 'draft' || x.status === 'waiting'))
    .flatMap((x) => batchFigures(book, x).lines.filter((l) => l.state !== 'matched' || l.action).map((l) => ({ ...l, batch: x })));
}
const rowName = (l) => (l.student ? studentName(l.student) : 'Not found');
function schoolDiscrepancyData(book, batch) {
  const rows = openDifferences(book, batch);
  return ['school-discrepancy', {
    title: 'PAYMENT DISCREPANCIES', ref: batch ? batch.no : undefined, subtitle: schoolSub(batch ? batch.label : 'Uploads not yet posted'), orientation: 'landscape',
    facts: [fact('Upload', batch ? batch.no : 'All open uploads'), fact('Differences', String(rows.length)), fact('Still to Settle', String(rows.filter((l) => rowEffect(l).open).length))],
    table: {
      columns: [col.no, col.reg, col.name, { ...col.school, w: '13%' }, { label: 'City', key: 'city', w: '8%' }, { label: 'Type', key: 'type', w: '8%' }, moneyCol('Amount', 'expected', '9%'), moneyCol('Paid', 'paid', '9%'), { label: 'What', key: 'what', w: '9%' }, { label: 'Action', key: 'action', w: '13%' }],
      rows: rows.map((l) => ({ reg: l.reg, name: rowName(l), school: l.schoolName, city: (book.school.schools.find((x) => x.name === l.schoolName) || {}).city || '', type: (book.school.schools.find((x) => x.name === l.schoolName) || {}).type || '', what: DIFF_NAME[l.state], expected: dec(l.expected), paid: dec(l.amount), action: l.action ? ACTION_NAME[l.action.kind] : 'Not settled' })),
      totals: { name: 'Total', expected: dec(sum(rows, (l) => l.expected)), paid: dec(sum(rows, (l) => l.amount)) }, empty: 'No difference.',
    },
  }];
}

function defaultersData(book, session) {
  const rows = defaulterCharges(book).filter((c) => !session || c.session === session)
    .map((c) => ({ c, s: studentById(book, c.student), school: schoolById(book, c.school) }))
    .sort((a, b) => a.c.session.localeCompare(b.c.session) || TERM_NAMES.indexOf(a.c.term) - TERM_NAMES.indexOf(b.c.term) || a.school.name.localeCompare(b.school.name));
  return ['school-defaulters', {
    title: 'DEFAULTERS', subtitle: schoolSub(session ? `Session ${session}` : 'All sessions'), orientation: 'landscape',
    facts: [fact('Session', session || 'All'), fact('Students', String(new Set(rows.map((r) => r.s.id)).size)), fact('Total Owed', dec(sum(rows, (r) => owedOn(r.c))), { kind: 'money' })],
    table: {
      columns: [col.no, col.reg, col.name, col.school, { label: 'Session', key: 'session', w: '9%' }, { label: 'Term', key: 'term', w: '10%' }, moneyCol('Owed', 'amount', '12%')],
      rows: rows.map(({ c, s, school }) => ({ reg: s.reg, name: studentName(s), school: school.name, session: c.session, term: c.term, amount: dec(owedOn(c)) })),
      totals: { name: 'Total', amount: dec(sum(rows, (r) => owedOn(r.c))) }, empty: 'No defaulter.',
    },
  }];
}

// the students on claim, school by school, with this term's school fee
function onClaimRows(book, session, term) {
  return book.school.claims.filter((c) => c.status === 'approved' && studentById(book, c.student).status === 'onclaim')
    .map((c) => { const s = studentById(book, c.student); return { c, s, school: schoolById(book, s.school), fee: feeFor(book, s, session, term), left: claimLeft(book, c) }; })
    .sort((a, b) => a.school.name.localeCompare(b.school.name) || studentName(a.s).localeCompare(studentName(b.s)));
}
function claimReportData(book, session, term) {
  const rows = onClaimRows(book, session, term);
  const schools = [...new Set(rows.map((r) => r.school))];
  return ['school-claim-report', {
    title: 'CLAIM PAYMENT REPORT', subtitle: schoolSub(inTerm(session, term)), orientation: 'landscape',
    facts: [fact('Term', inTerm(session, term)), fact('Students on Claim', String(rows.length)), fact('Left of Claims', dec(sum(rows, (r) => r.left)), { kind: 'money' })],
    table: {
      columns: [col.reg, col.name, { label: 'Sex', key: 'sex', w: '6%' }, { label: 'Age', key: 'age', kind: 'num', w: '4%' }, { label: 'Type', key: 'type', w: '8%' }, col.cls, moneyCol('Claim Amount', 'claim', '12%'), moneyCol('School Fee', 'fee', '11%'), moneyCol('Left', 'left', '11%')],
      rows: schools.flatMap((school) => [{ group: school.name }, ...rows.filter((r) => r.school === school).map((r) => ({ reg: r.s.reg, name: studentName(r.s), sex: r.s.gender, age: ageOf(r.s), type: school.type, cls: classById(book, r.s.cls).name, claim: dec(r.c.amount), fee: r.fee === null ? '' : dec(r.fee), left: dec(r.left) }))]),
      totals: { name: 'Total', claim: dec(sum(rows, (r) => r.c.amount)), fee: dec(sum(rows, (r) => r.fee || 0n)), left: dec(sum(rows, (r) => r.left)) }, empty: 'No student is on claim.',
    },
  }];
}

// one student's claim and each fee paid from it
function claimLines(book, claim) {
  return [
    ...(claim.usedBefore ? [{ date: '2026-07-01', voucher: 'Brought in', session: '', term: 'Before 01/07/2026', amount: claim.usedBefore }] : []),
    ...deductionRows(book, claim.id, ['posted']).map((r) => ({ date: r.deduction.date, voucher: r.deduction.voucher, session: r.deduction.session, term: r.deduction.term, amount: r.amount })),
  ];
}
function claimSummaryData(book, studentId) {
  const s = studentById(book, studentId);
  const claim = claimOfStudent(book, studentId);
  const rows = claim && claim.status === 'approved' ? claimLines(book, claim) : [];
  return ['school-claim-summary', {
    title: 'CLAIM SUMMARY', ref: s.reg, subtitle: schoolSub(claim ? claim.no : 'No claim'),
    facts: [fact('Name', studentName(s)), fact('School', schoolById(book, s.school).name), fact('Class', classById(book, s.cls).name), fact('Claim Amount', claim ? dec(claim.amount) : '', { kind: 'money' }), fact('Paid to Date', claim ? dec(claimPaidOut(book, claim)) : '', { kind: 'money' }), fact('Left', claim ? dec(claimLeft(book, claim)) : '', { kind: 'money' })],
    table: {
      columns: [{ label: 'Date', key: 'date', kind: 'date', w: '13%' }, { label: 'Voucher No', key: 'voucher', kind: 'code', w: '20%' }, { label: 'Session', key: 'session', w: '14%' }, { label: 'Term', key: 'term', kind: 'name' }, moneyCol('Amount', 'amount', '18%')],
      rows: rows.map((r) => ({ ...r, amount: dec(r.amount) })), totals: rows.length ? { term: 'Total', amount: dec(sum(rows, (r) => r.amount)) } : null, empty: 'No school fee has been paid from the claim.',
    },
  }];
}

// the nominal roll, filtered and sorted as on the screen
const ROLL_SORTS = [['name', 'Name'], ['reg', 'Registration Number'], ['school', 'School'], ['class', 'Class'], ['age', 'Age']];
function nominalRows(book, f = {}) {
  const key = {
    name: (s) => studentName(s), reg: (s) => s.reg, school: (s) => schoolById(book, s.school).name,
    class: (s) => String(classById(book, s.cls).id).padStart(3, '0'), age: (s) => String(ageOf(s)).padStart(3, '0'),
  }[f.sort || 'name'];
  return book.school.students
    .filter((s) => (!f.school || s.school === Number(f.school)) && (!f.cls || s.cls === Number(f.cls)) && (!f.status ? s.status !== 'inactive' : f.status === 'all' || s.status === f.status) && (!f.parentStatus || parentOf(book, s).status === f.parentStatus))
    .sort((a, b) => key(a).localeCompare(key(b)) || studentName(a).localeCompare(studentName(b)));
}
function nominalRollData(book, f = {}) {
  const rows = nominalRows(book, f);
  const term = currentTerm(book);
  return ['nominal-roll', {
    title: 'NOMINAL ROLL', subtitle: schoolSub(termLabel(term)), orientation: 'landscape',
    facts: [fact('School', f.school ? schoolById(book, f.school).name : 'All'), fact('Class', f.cls ? classById(book, f.cls).name : 'All'), fact('Status', f.status && f.status !== 'all' ? STUDENT_STATUS[f.status][0] : f.status === 'all' ? 'All' : 'Current'), fact('Parent Status', f.parentStatus || 'All'), fact('Sorted By', (ROLL_SORTS.find((x) => x[0] === (f.sort || 'name')) || [])[1]), fact('Students', String(rows.length))],
    table: {
      dense: true,
      columns: [col.no, col.reg, col.name, { label: 'Parent Name', key: 'parent', w: '15%' }, { label: 'Gender', key: 'sex', w: '7%' }, { label: 'Age', key: 'age', kind: 'num', w: '4%' }, { ...col.school, label: 'School Name', w: '15%' }, { label: 'School Type', key: 'type', w: '9%' }, col.cls, { label: 'Parent Status', key: 'status', w: '8%' }],
      rows: rows.map((s) => ({ reg: s.reg, name: studentName(s), parent: parentOf(book, s).name, sex: s.gender, age: ageOf(s), school: schoolById(book, s.school).name, type: schoolById(book, s.school).type, cls: classById(book, s.cls).name, status: parentOf(book, s).status })),
      empty: 'No student.',
    },
  }];
}

// the list of one school's students, as the old system prints it
function studentListData(book, schoolId) {
  const rows = nominalRows(book, { school: schoolId, sort: 'name' });
  return ['student-list', {
    title: 'STUDENT LIST', subtitle: schoolSub(schoolId ? schoolById(book, schoolId).name : 'All schools'), orientation: 'landscape',
    facts: [fact('School', schoolId ? schoolById(book, schoolId).name : 'All'), fact('Students', String(rows.length))],
    table: {
      dense: true,
      columns: [col.reg, col.name, { label: 'Parent Name', key: 'parent', w: '17%' }, { label: 'Gender', key: 'sex', w: '7%' }, { label: 'Age', key: 'age', kind: 'num', w: '4%' }, col.cls, { ...col.school, w: '17%' }, { label: 'Phone', key: 'phone', kind: 'code', w: '12%' }],
      rows: rows.map((s) => ({ reg: s.reg, name: studentName(s), parent: parentOf(book, s).name, sex: s.gender, age: ageOf(s), cls: classById(book, s.cls).name, school: schoolById(book, s.school).name, phone: s.phone || parentOf(book, s).phone })),
      empty: 'No student.',
    },
  }];
}

// claim history and payment history of one student
function studentRecordData(book, studentId) {
  const s = studentById(book, studentId);
  const r = studentRecord(book, s);
  const claims = r.claim && r.claim.status === 'approved' ? claimLines(book, r.claim) : [];
  return ['student-record', {
    title: 'STUDENT FINANCIAL RECORD', ref: s.reg, subtitle: schoolSub(schoolById(book, s.school).name),
    facts: [fact('Name', studentName(s)), fact('School', schoolById(book, s.school).name), fact('Class', classById(book, s.cls).name), fact('Status', STUDENT_STATUS[s.status][0]), fact('Parent', parentOf(book, s).name), fact('Parent Status', parentOf(book, s).status)],
    groups: [
      {
        heading: 'Claim History', empty: 'No claim.',
        columns: [{ label: 'Date', key: 'date', kind: 'date', w: '13%' }, { label: 'Voucher No', key: 'voucher', kind: 'code', w: '20%' }, { label: 'Term', key: 'term', kind: 'name' }, moneyCol('School Fee Paid', 'amount', '20%')],
        rows: claims.map((x) => ({ date: x.date, voucher: x.voucher, term: x.session ? inTerm(x.session, x.term) : x.term, amount: dec(x.amount) })), totals: claims.length ? { term: 'Total', amount: dec(sum(claims, (x) => x.amount)) } : null,
      },
      {
        heading: 'Payment History', empty: 'No charge.',
        columns: [{ label: 'Term', key: 'term', kind: 'name' }, moneyCol('Charged', 'due', '18%'), moneyCol('Paid', 'paid', '18%'), moneyCol('Owed', 'owed', '18%')],
        rows: r.charges.map((c) => ({ term: inTerm(c.session, c.term), due: dec(c.amount), paid: dec(c.paid), owed: dec(owedOn(c)) })), totals: r.charges.length ? { term: 'Total', due: dec(r.charged), paid: dec(r.paid), owed: dec(r.owed) } : null,
      },
    ],
  }];
}

function schoolFeesData(book, session) {
  const rows = book.school.fees.filter((f) => f.session === session).sort((a, b) => TERM_NAMES.indexOf(a.term) - TERM_NAMES.indexOf(b.term) || a.id - b.id);
  return ['school-fees', {
    title: 'SCHOOL FEES', subtitle: schoolSub(`Session ${session}`),
    facts: [fact('Session', session), fact('Entries', String(rows.length))],
    table: {
      columns: [{ label: 'Session', key: 'session', w: '14%' }, { label: 'Term', key: 'term', w: '16%' }, { label: 'Parent Status', key: 'parentStatus', w: '16%' }, { label: 'Type', key: 'boarding', w: '13%' }, { label: 'Category', key: 'category', kind: 'name' }, moneyCol('Amount', 'amount', '18%')],
      rows: rows.map((f) => ({ ...f, amount: dec(f.amount) })), empty: 'No fee is entered for this session.',
    },
  }];
}

function schoolSummaryData(book) {
  const all = schoolSummary(book);
  const session = currentTerm(book).session;
  const part = (heading, type) => {
    const rows = all.filter((r) => r.school.type === type);
    return {
      heading,
      columns: [{ label: 'SN', kind: 'index', w: '7%' }, { label: 'School', key: 'name', kind: 'name' }, { label: 'Strength', key: 'strength', kind: 'num', w: '18%' }, { label: 'No of Students on Insurance', key: 'insured', kind: 'num', w: '30%' }],
      rows: rows.map((r) => ({ name: r.school.name, strength: String(r.strength), insured: String(r.insured) })),
      totals: { name: 'Total', strength: String(rows.reduce((n, r) => n + r.strength, 0)), insured: String(rows.reduce((n, r) => n + r.insured, 0)) },
    };
  };
  return ['school-summary', {
    title: 'SCHOOL SUMMARY', subtitle: schoolSub(`Session ${session}`),
    facts: [fact('Analysis Of', `Nigerian Navy ${SCHEME_NAME}`), fact('Academic Session', session)],
    groups: [part('NNSS (Secondary)', 'Secondary'), part('NNPS (Primary)', 'Primary')],
  }];
}
