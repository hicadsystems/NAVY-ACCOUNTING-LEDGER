/*
 * The School's sums and postings. Pure, like 05-books.js: the screens and check-data.js use the same functions, and
 * the made-up school data (02-school.js) is built with them. In the app this is the server's work.
 *
 * A rule nobody has confirmed is the old system's, shown as the working value; its number (S1 to S17, Q12) is the one
 * in docs/legacy/differences.md and docs/OPEN-QUESTIONS.md, and docs/reports/WP3.md lists them.
 */
const SCHOOL_FUND = 'SCH';
const SCHEME_NAME = 'Welfare Schools Insurance Scheme'; // the old report headings (S17)
const TERM_NAMES = ['First Term', 'Second Term', 'Third Term'];
const STUDENT_STATUS = { active: ['Active', 'success'], onclaim: ['On Claim', 'info'], inactive: ['Inactive', 'neutral'] };
const EXIT_REASONS = ['Graduated', 'Suspended', 'Expelled', 'Death', 'Absconded'];
// the school fund's own accounts, all made up (Q12)
const SCH_ACCT = { bank: '1010-0005', held: '2210-0002', premiums: '4030-0001', claims: '5040-0001' };
const claimAcct = (studentId) => `2310#${studentId}`;

// ---- finding things ------------------------------------------------------------------------------------
const schoolById = (book, id) => book.school.schools.find((s) => s.id === Number(id));
const classById = (book, id) => book.school.classes.find((c) => c.id === Number(id));
const studentById = (book, id) => book.school.students.find((s) => s.id === Number(id));
const studentByReg = (book, reg) => book.school.students.find((s) => s.reg.toLowerCase() === String(reg).trim().toLowerCase());
const civilianById = (book, id) => book.school.guardians.find((g) => g.id === Number(id));
const studentName = (s) => [s.surname, s.first, s.other].filter(Boolean).join(' ');
const civilianName = (g) => `${g.surname} ${g.others}`;
const classesFor = (book, type) => book.school.classes.filter((c) => c.type === type).sort((a, b) => a.order - b.order);
const schoolsSorted = (book) => [...book.school.schools].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));

/** A student's age: from the date of birth where there is one, otherwise the age as it was typed (S16). */
function ageOf(s) {
  if (!s.born) return s.age || '';
  const years = +TODAY.slice(0, 4) - +s.born.slice(0, 4) - (TODAY.slice(5) < s.born.slice(5) ? 1 : 0);
  return String(years);
}

/** A member's category as a parent: Officer or Rating, from the payroll class. */
const memberParentStatus = (m) => (m.cls === 1 ? 'Officer' : 'Rating');

/** Who a student's parent is. A member's details are payroll's; a civilian's are entered here. */
function parentOf(book, s) {
  if (s.member) {
    const m = book.member(s.member);
    return { kind: 'member', name: memberFull(m), status: memberParentStatus(m), phone: m.phone, email: m.email, address: m.address, member: m };
  }
  if (s.civilian) {
    const g = civilianById(book, s.civilian);
    return { kind: 'civilian', name: civilianName(g), status: 'Civilian', phone: g.phone, email: g.email, address: g.address, record: g };
  }
  return { kind: s.oldParent ? 'old' : 'none', name: s.oldParent || '', status: s.oldStatus || '', phone: '', email: '', address: '' };
}
const childrenOfMember = (book, memberId) => book.school.students.filter((s) => s.member === Number(memberId));

// ---- settings: the termly charge and the claim sum, each from a date ------------------------------------
const settingOn = (book, kind, date) => latestFrom(book.school.settings.filter((x) => x.kind === kind), date);
const amountFor = (book, kind, school, date) => {
  const set = settingOn(book, kind, date);
  return set ? set[school.type.toLowerCase()] : 0n;
};

// ---- terms ---------------------------------------------------------------------------------------------
const currentTerm = (book) => book.school.terms.find((t) => t.status === 'current');
const termLabel = (t) => `${t.term} ${t.session}`;
function termAfter(t) {
  const i = TERM_NAMES.indexOf(t.term);
  if (i < 2) return { session: t.session, term: TERM_NAMES[i + 1], kind: 'term' };
  const y = +t.session.slice(0, 4) + 1;
  return { session: `${y}/${y + 1}`, term: TERM_NAMES[0], kind: 'session' };
}

// ---- school fees: by session, term, category, parent's status and day or boarding -----------------------
const feeRow = (book, session, term, category, parentStatus, boarding) => book.school.fees.find((f) => f.session === session && f.term === term && f.category === category && f.parentStatus === parentStatus && f.boarding === boarding);
function feeFor(book, s, session, term) {
  const school = schoolById(book, s.school);
  const row = feeRow(book, session, term, school.type, parentOf(book, s).status || 'Civilian', s.boarding);
  return row ? row.amount : null;
}
// the combinations a term has no fee for
function missingFees(book, session, term) {
  const out = [];
  ['Primary', 'Secondary'].forEach((category) => ['Rating', 'Officer', 'Civilian'].forEach((ps) => ['Day', 'Boarding'].forEach((boarding) => {
    if (!feeRow(book, session, term, category, ps, boarding)) out.push({ category, parentStatus: ps, boarding });
  })));
  return out;
}

// ---- the termly charge ----------------------------------------------------------------------------------
const owedOn = (c) => c.amount - c.paid;
const chargesWhere = (book, where = {}) => book.school.charges.filter((c) => Object.entries(where).every(([k, v]) => v === undefined || v === '' || c[k] === v));
function chargeFigures(book, where = {}) {
  const list = chargesWhere(book, where);
  return { list, count: list.length, due: sum(list, (c) => c.amount), received: sum(list, (c) => c.paid), owed: sum(list, owedOn) };
}
const defaulterCharges = (book) => book.school.charges.filter((c) => c.defaulter && owedOn(c) > 0n);
// money received that no charge takes yet: kept apart until S5 is answered
const heldTotal = (book) => sum(book.school.held.filter((h) => !h.reversed), (h) => h.amount);

// ---- claims --------------------------------------------------------------------------------------------
const claimOfStudent = (book, studentId) => book.school.claims.find((c) => c.student === Number(studentId) && !['rejected', 'reversed'].includes(c.status));
const deductionRows = (book, claimId, statuses) => book.school.deductions.filter((d) => statuses.includes(d.status))
  .flatMap((d) => d.rows.filter((r) => r.claim === claimId).map((r) => ({ ...r, deduction: d })));
const claimPaidOut = (book, c) => c.usedBefore + sum(deductionRows(book, c.id, ['posted']), (r) => r.amount);
const claimLeft = (book, c) => (c.status === 'approved' ? c.amount - claimPaidOut(book, c) : 0n);
// what is left once the deductions still waiting are counted: nothing more than this can be prepared
const claimFree = (book, c) => claimLeft(book, c) - sum(deductionRows(book, c.id, ['waiting']), (r) => r.amount);

/** The students on claim at a school and what a term's fee would take from each: never more than is left. */
function deductionPlan(book, schoolId, session, term) {
  return book.school.students.filter((s) => s.school === Number(schoolId) && s.status === 'onclaim')
    .map((s) => ({ s, claim: claimOfStudent(book, s.id) }))
    .filter((x) => x.claim && x.claim.status === 'approved')
    .map(({ s, claim }) => {
      const fee = feeFor(book, s, session, term);
      const free = claimFree(book, claim);
      const done = book.school.deductions.some((d) => ['posted', 'waiting'].includes(d.status) && d.kind === 'voucher' && d.session === session && d.term === term && d.rows.some((r) => r.claim === claim.id));
      const amount = done || fee === null || free <= 0n ? 0n : least(fee, free);
      const why = done ? 'Already deducted for this term.' : fee === null ? 'No school fee is set for this student’s group.' : free <= 0n ? 'Nothing is left of the claim.' : fee > free ? 'Only what is left of the claim is taken (S4).' : '';
      return { s, claim, fee, left: claimLeft(book, claim), free, amount, why, done };
    });
}

// ---- a payment upload: each row against what the student owes for the term ------------------------------
const chargeFor = (book, studentId, session, term) => book.school.charges.find((c) => c.student === studentId && c.session === session && c.term === term);

/**
 * The rows of a payment file and the students it leaves out. A row is matched, short, over, unknown (no such
 * registration number, or nothing owed), and a student of the schools covered with no row is missing. Each
 * difference carries the action chosen for it, if any.
 */
function batchLines(book, b) {
  const lines = b.rows.map((row) => {
    const action = b.actions[`r${row.n}`] || null;
    const amount = action && action.kind === 'correct' ? action.amount : row.amount;
    const student = action && action.kind === 'match' ? studentById(book, action.student) : studentByReg(book, row.reg);
    const charge = student ? chargeFor(book, student.id, b.session, b.term) : null;
    const expected = charge ? (b.status === 'draft' || b.status === 'waiting' ? owedOn(charge) : (b.expected || {})[`r${row.n}`] || 0n) : 0n;
    // a payment made later may be part of what is owed
    const state = !student || !expected ? 'unknown' : amount === expected || (b.later && amount < expected) ? 'matched' : amount < expected ? 'short' : 'over';
    return { key: `r${row.n}`, n: row.n, reg: row.reg, schoolName: row.school, amount, was: row.amount, student, charge, expected, state, action };
  });
  const have = new Set(lines.filter((l) => l.student && l.charge).map((l) => l.student.id));
  const missing = b.later ? [] : (b.missing || chargesWhere(book, { session: b.session, term: b.term })
    .filter((c) => b.schools.includes(c.school) && owedOn(c) > 0n && !c.defaulter).map((c) => c.student))
    .filter((id) => !have.has(id))
    .map((id) => {
      const student = studentById(book, id);
      const charge = chargeFor(book, id, b.session, b.term);
      return { key: `m${id}`, n: 0, reg: student.reg, schoolName: schoolById(book, charge.school).name, amount: 0n, was: 0n, student, charge, expected: b.status === 'draft' || b.status === 'waiting' ? owedOn(charge) : (b.expected || {})[`m${id}`] || charge.amount, state: 'missing', action: b.actions[`m${id}`] || null };
    });
  return [...lines, ...missing];
}

/**
 * What a row does when the upload is posted. `applied` pays the charge; `held` is money received that no charge
 * takes. A short payment recorded as a defaulter leaves the whole charge owed, as the old system records it, and
 * the part received is held until S5 is answered.
 */
function rowEffect(l) {
  const none = { applied: 0n, held: 0n, defaulter: false, open: false };
  const kind = l.action ? l.action.kind : '';
  if (kind === 'drop') return none;
  if (l.state === 'matched') return { ...none, applied: l.amount };
  if (l.state === 'missing') return kind === 'defaulter' ? { ...none, defaulter: true } : { ...none, open: true };
  if (l.state === 'short') return kind === 'defaulter' ? { ...none, held: l.amount, defaulter: true } : { ...none, open: true };
  if (l.state === 'over') return kind === 'hold' ? { ...none, applied: l.expected, held: l.amount - l.expected } : { ...none, open: true };
  return kind === 'hold' ? { ...none, held: l.amount } : { ...none, open: true };
}

function batchFigures(book, b) {
  const lines = batchLines(book, b);
  const effects = lines.map(rowEffect);
  return {
    lines,
    control: sum(b.rows, (r) => r.amount),
    applied: sum(effects, (e) => e.applied),
    held: sum(effects, (e) => e.held),
    differences: lines.filter((l) => l.state !== 'matched'),
    open: lines.filter((l, i) => effects[i].open),
    matched: lines.filter((l) => l.state === 'matched').length,
  };
}

// ---- postings, each a balanced document of the school fund ----------------------------------------------
function schoolDoc(book, kind, date, ref, narration, lines, extra) {
  return book.addDoc(SCHOOL_FUND, kind, date, ref, narration, lines, { module: 'school', sentOn: date, approvedOn: date, enteredOn: extra.enteredOn || date, ...extra });
}
const addBySchool = (pairs) => pairs.reduce((o, [school, amount]) => ({ ...o, [school]: (o[school] || 0n) + amount }), {});

/** What posting an upload would write: the money into the bank, against each school's premiums due. */
function batchPosting(book, b) {
  const f = batchFigures(book, b);
  const by = addBySchool(f.lines.filter((l) => rowEffect(l).applied > 0n).map((l) => [l.charge.school, rowEffect(l).applied]));
  const total = f.applied + f.held;
  if (!total) return [];
  return [
    posting(SCH_ACCT.bank, total, 0n, b.file),
    ...Object.entries(by).map(([school, amount]) => posting(schoolById(book, school).account, 0n, amount, 'Premiums received')),
    ...(f.held ? [posting(SCH_ACCT.held, 0n, f.held, 'Received and not yet applied')] : []),
  ];
}

function approveBatch(book, b, by, on) {
  const lines = batchPosting(book, b);
  const figures = batchFigures(book, b);
  b.expected = Object.fromEntries(figures.lines.map((l) => [l.key, l.expected]));
  b.missing = b.later ? [] : figures.lines.filter((l) => l.state === 'missing').map((l) => l.student.id);
  const doc = lines.length ? schoolDoc(book, 'receipt', on, b.no, `${b.label}: premiums received, ${b.term} ${b.session}`, lines, { enteredBy: b.enteredBy, enteredOn: b.enteredOn, approvedBy: by }) : null;
  figures.lines.forEach((l) => {
    const e = rowEffect(l);
    if (e.applied) l.charge.paid += e.applied;
    if (e.defaulter) l.charge.defaulter = { on, batch: b.id, reason: l.action.reason, by: l.action.by };
    if (e.held) book.school.held.push({ id: book.school.held.length + 1, batch: b.id, student: l.student ? l.student.id : 0, reg: l.reg, amount: e.held, why: l.action.reason, on });
  });
  Object.assign(b, { status: 'posted', approvedBy: by, approvedOn: on, docs: doc ? [doc.id] : [] });
}

// the opposite posting, linked to the one it undoes
function reverseDocs(book, ids, on, reason, by, enteredBy) {
  return ids.map((id) => {
    const d = book.docs.find((x) => x.id === id);
    const back = schoolDoc(book, 'journal', on, `Reversal of ${d.no}`, `Reversal of ${d.narration}`, d.lines.map((l) => posting(l.acct, l.cr, l.dr, l.memo)), { enteredBy, approvedBy: by, reversalOf: d.id, reason });
    d.status = 'reversed';
    d.reversedBy = back.id;
    return back.id;
  });
}
function reverseUpload(book, b, by, on) {
  const { reason, enteredBy } = b.reversal;
  const figures = batchFigures(book, b);
  figures.lines.forEach((l) => {
    const e = rowEffect(l);
    if (e.applied) l.charge.paid -= e.applied;
    if (e.defaulter && l.charge.defaulter && l.charge.defaulter.batch === b.id) l.charge.defaulter = null;
  });
  book.school.held.filter((h) => h.batch === b.id).forEach((h) => { h.reversed = true; });
  b.docs.push(...reverseDocs(book, b.docs, on, reason, by, enteredBy));
  Object.assign(b, { status: 'reversed', reversal: null, reversedBy: by, reversedOn: on, reason });
}

/**
 * A claim granted: the whole sum is set aside for the student at once (S2 asks whether it should instead be a
 * cost only as each term's fee is paid), and the student goes on claim from that day.
 */
function claimPosting(book, c) {
  return [posting(SCH_ACCT.claims, c.amount, 0n, 'Claim granted'), posting(claimAcct(c.student), 0n, c.amount, c.no)];
}
function approveClaim(book, c, by, on) {
  const s = studentById(book, c.student);
  const doc = schoolDoc(book, 'journal', on, c.no, `Claim granted to ${studentName(s)}, ${s.reg}`, claimPosting(book, c), { enteredBy: c.enteredBy, enteredOn: c.enteredOn, approvedBy: by });
  Object.assign(c, { status: 'approved', approvedBy: by, approvedOn: on, doc: doc.id });
  s.history.unshift({ on, by, what: 'Status changed from Active to On Claim', reason: `Claim ${c.no}: ${c.reason}` });
  s.status = 'onclaim';
}
function reverseClaim(book, c, by, on) {
  const { reason, enteredBy } = c.reversal;
  reverseDocs(book, [c.doc], on, reason, by, enteredBy);
  const s = studentById(book, c.student);
  Object.assign(c, { status: 'reversed', reversal: null, reason, reversedOn: on });
  if (s.status === 'onclaim') { s.status = 'active'; s.history.unshift({ on, by, what: 'Status changed from On Claim to Active', reason: `Claim ${c.no} reversed: ${reason}` }); }
}

/** Fees paid from claims: off each student's claim, out of the school fund's bank. */
function deductionPosting(book, d) {
  return [...d.rows.map((r) => posting(claimAcct(r.student), r.amount, 0n, r.remark || d.voucher)), posting(SCH_ACCT.bank, 0n, sum(d.rows, (r) => r.amount), d.voucher)];
}
function approveDeduction(book, d, by, on) {
  const what = d.kind === 'voucher' ? `School fees paid from claims, ${schoolById(book, d.school).name}, ${d.term} ${d.session}` : `Claim reimbursement upload, ${d.file}`;
  const doc = schoolDoc(book, 'payment', on, d.voucher, what, deductionPosting(book, d), { enteredBy: d.enteredBy, enteredOn: d.enteredOn, approvedBy: by });
  Object.assign(d, { status: 'posted', approvedBy: by, approvedOn: on, docs: [doc.id] });
}
function reverseDeduction(book, d, by, on) {
  const { reason, enteredBy } = d.reversal;
  d.docs.push(...reverseDocs(book, d.docs, on, reason, by, enteredBy));
  Object.assign(d, { status: 'reversed', reversal: null, reversedOn: on, reason });
}

// ---- a new term or session: what would move, and what stops it ------------------------------------------
function movePlan(book, starts) {
  const now = currentTerm(book);
  const next = termAfter(now);
  const session = next.kind === 'session';
  const active = book.school.students.filter((s) => s.status === 'active');
  const promotions = [];
  const leavers = [];
  if (session) {
    book.school.students.filter((s) => s.status !== 'inactive').forEach((s) => {
      const c = classById(book, s.cls);
      const up = classesFor(book, c.type).find((x) => x.order === c.order + 1);
      if (up) promotions.push({ s, from: c, to: up });
      else leavers.push({ s, from: c, why: 'Graduated' });
    });
  }
  const gone = new Set(leavers.map((x) => x.s.id));
  const charges = active.filter((s) => !gone.has(s.id)).map((s) => ({ s, school: schoolById(book, s.school), amount: amountFor(book, 'charge', schoolById(book, s.school), starts || TODAY) }));
  return { from: now, to: next, promotions, leavers, charges, total: sum(charges, (c) => c.amount), checks: moveChecks(book, now, next) };
}

function moveChecks(book, now, next) {
  const open = book.school.batches.filter((b) => b.status === 'draft' || b.status === 'waiting');
  const unpaid = chargesWhere(book, { session: now.session, term: now.term }).filter((c) => owedOn(c) > 0n && !c.defaulter);
  const unpaidSchools = [...new Set(unpaid.map((c) => c.school))];
  const waitingDeductions = book.school.deductions.filter((d) => d.status === 'waiting' || d.reversal);
  const waitingClaims = book.school.claims.filter((c) => c.status === 'waiting' || c.reversal);
  const fees = missingFees(book, next.session, next.term);
  const n = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const test = (ok, title, detail, href) => ({ ok, title, detail: ok ? 'Done.' : detail, href });
  return [
    test(!open.length, 'Every payment upload is posted', `${n(open.length, 'upload is', 'uploads are')} still being settled or waiting for approval.`, 'school/payments:update'),
    test(!unpaid.length, `Every ${now.term} charge is paid or recorded as a defaulter`, `${n(unpaid.length, 'charge is', 'charges are')} neither, in ${n(unpaidSchools.length, 'school')}.`, 'school/payments:uploads'),
    test(!waitingClaims.length, 'No claim is waiting for approval', `${n(waitingClaims.length, 'claim is', 'claims are')} waiting.`, 'school/claims:claims'),
    test(!waitingDeductions.length, 'No fee deduction is waiting for approval', `${n(waitingDeductions.length, 'deduction is', 'deductions are')} waiting.`, 'school/claims:deductions'),
    test(!fees.length, `School fees are entered for ${next.term} ${next.session}`, `${n(fees.length, 'combination has', 'combinations have')} no fee.`, 'school/setup:fees'),
  ];
}

/** Raise a term's charges and post them: owed from the day the term starts (Q12 asks which accounts). */
function raiseCharges(book, term, list, date, by, enteredBy, enteredOn) {
  const rows = list.filter((x) => x.amount > 0n);
  rows.forEach(({ s, school, amount }) => book.school.charges.push({ id: book.school.charges.length + 1, student: s.id, school: school.id, session: term.session, term: term.term, amount, paid: 0n, defaulter: null }));
  const by_ = addBySchool(rows.map((x) => [x.school.id, x.amount]));
  const lines = [...Object.entries(by_).map(([id, amount]) => posting(schoolById(book, id).account, amount, 0n, 'Premiums due')), posting(SCH_ACCT.premiums, 0n, sum(rows, (x) => x.amount), termLabel(term))];
  return rows.length ? schoolDoc(book, 'journal', date, `CHG ${termLabel(term)}`, `${termLabel(term)}: premiums charged to ${rows.length} students`, lines, { enteredBy, enteredOn, approvedBy: by }) : null;
}

function approveMove(book, by, on) {
  const m = book.school.move;
  const plan = movePlan(book, m.starts);
  if (plan.checks.some((c) => !c.ok) || plan.to.term !== m.term || plan.to.session !== m.session) return false;
  plan.promotions.forEach(({ s, from, to }) => { s.cls = to.id; s.history.unshift({ on, by, what: `Promoted from ${from.name} to ${to.name}`, reason: `New session ${m.session}` }); });
  plan.leavers.forEach(({ s, from }) => {
    s.history.unshift({ on, by, what: 'Status changed to Inactive', reason: `Graduated from ${from.name}` });
    Object.assign(s, { status: 'inactive', exit: on, exitReason: 'Graduated' });
  });
  plan.from.status = 'past';
  const term = { session: m.session, term: m.term, starts: m.starts, status: 'current', enteredBy: m.enteredBy, approvedBy: by, approvedOn: on };
  book.school.terms.push(term);
  const doc = raiseCharges(book, term, plan.charges, on, by, m.enteredBy, m.enteredOn);
  term.doc = doc ? doc.id : 0;
  book.school.move = null;
  return true;
}

// ---- old parents, by name only: who each might be -------------------------------------------------------
const NAME_TITLES = new Set(['mr', 'mrs', 'miss', 'dr', 'alhaji', 'alhaja', 'chief', 'engr', 'pastor', 'capt', 'cdr', 'lt', 'slt', 'po', 'ls', 'ab', 'wo']);
const nameParts = (text) => String(text).toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !NAME_TITLES.has(w));

/** Members and civilian records an old parent name might mean, best first. Only ever a proposal. */
function parentProposals(book, text) {
  const parts = nameParts(text);
  const score = (surname, others) => {
    const sur = parts.includes(surname.toLowerCase());
    const first = others.filter(Boolean).some((o) => parts.includes(o.toLowerCase()));
    return sur && first ? 2 : sur ? 1 : 0;
  };
  const members = book.members.map((m) => ({ kind: 'member', id: m.id, m, score: score(m.surname, [m.first, m.other]) }));
  const civilians = book.school.guardians.map((g) => ({ kind: 'civilian', id: g.id, g, score: score(g.surname, g.others.split(' ')) }));
  return [...members, ...civilians].filter((x) => x.score).sort((a, b) => b.score - a.score || a.id - b.id);
}

// ---- reports -------------------------------------------------------------------------------------------
/** The old school summary: each school's strength against its students in the scheme. */
function schoolSummary(book) {
  return schoolsSorted(book).map((school) => {
    const mine = book.school.students.filter((s) => s.school === school.id && s.status !== 'inactive');
    return { school, strength: school.strength, insured: mine.length, onclaim: mine.filter((s) => s.status === 'onclaim').length };
  });
}
/** One student's charges, payments, claim and fees paid from it, for the financial record. */
function studentRecord(book, s) {
  const charges = chargesWhere(book, { student: s.id });
  const claim = claimOfStudent(book, s.id);
  const fees = claim ? deductionRows(book, claim.id, ['posted']) : [];
  return {
    charges, claim, fees,
    charged: sum(charges, (c) => c.amount), paid: sum(charges, (c) => c.paid), owed: sum(charges, owedOn),
    feesPaid: claim ? claimPaidOut(book, claim) : 0n, left: claim ? claimLeft(book, claim) : 0n,
  };
}
