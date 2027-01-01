'use strict';

/*
 * The students, with their parents and guardians. Each student passes the rules of New Student Upload. Nobody is linked to a
 * member by a guess: a parent whose service number is in the register, and whose name shares a word with the member's, is that
 * member; every other parent's name goes with the student to To Link, where a person chooses.
 */
const clock = require('../../../src/shared/clock');
const { keyOf } = require('../../../src/shared/service-number');
const origins = require('../../../src/shared/old-records');
const membersRepo = require('../../../src/modules/members/members.repo');
const parentalStatus = require('../parental-status');
const bringIn = require('../../../src/modules/school/bring-in.students');
const people = require('../../../src/modules/school/people.service');
const peopleRepo = require('../../../src/modules/school/people.repo');
const rules = require('../../../src/modules/school/school.rules');
const studentsRepo = require('../../../src/modules/school/students.repo');
const upload = require('../../../src/modules/school/upload.service');
const tidy = require('../tidy');
const { YOUNGEST, OLDEST } = require('../../../src/modules/school/students.service');
const { bring, TAKEN_AWAY } = require('../bring');

const { key } = tidy;
const parts = (list, n = 1000) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));

/** Map(old parent id → { name, member, why }). */
async function parents(ctx, say) {
  const of = new Map();
  const used = new Set(ctx.old.sr_StudentRecord.map((s) => s.Parentid));
  const numbers = [...new Set(ctx.old.sr_ParentRecord.map((p) => keyOf(tidy.filled(p.Reg_Number))).filter(Boolean))];
  const found = new Map();
  for (const part of parts(numbers)) (await membersRepo.byKeys(part, ctx.conn)).forEach((m) => found.set(m.key, m));
  for (const p of ctx.old.sr_ParentRecord) {
    const number = tidy.filled(p.Reg_Number);
    const name = [p.Surname, p.OtherNames].map(tidy.filled).filter(Boolean).join(' ').slice(0, 255);
    const member = found.get(keyOf(number));
    const civilian = key(p.Workclass) === 'CIVILIAN';
    const tell = (result, why) => say[result]('Parent', number, name, why);
    if (!used.has(p.id)) tell('out', 'No student names this parent.');
    else if (member && !civilian && tidy.shareAWord(member.full_name, name)) {
      of.set(p.id, { name, member });
      tell('here', `In the member register as ${member.full_name}, ${member.service_number}. The students are linked.`);
    } else if (!name) tell('refused', 'The parent has no name, so there is nobody to look for.');
    else {
      of.set(p.id, { name });
      tell('waits', member && !civilian ? `The number is ${member.full_name}’s in the register, and the names share no word. A person chooses on To Link.` : `${!number ? 'The old books have no service number for this parent.' : civilian ? 'The old books call this parent a civilian.' : 'The number is not in the register.'} A person chooses on To Link.`);
    }
  }
  return of;
}

/** Map(old guardian id → the person's id), of those the students to come need. */
async function guardians(ctx, say, needed) {
  const relationship = (await peopleRepo.relationships(ctx.conn)).find((r) => key(r.name) === 'GUARDIAN' && r.is_active);
  const rows = [];
  for (const g of ctx.old.sr_GuardianRecord) {
    const row = { oldKey: `guardian ${g.id}`, what: 'Guardian', number: g.id, name: [g.Surname, g.OtherNames].map(tidy.filled).filter(Boolean).join(' '), help: 'The student comes in without a guardian.',
      body: { surname: tidy.filled(g.Surname), otherNames: tidy.filled(g.OtherNames), phone: tidy.filled(g.PhoneNumber), email: tidy.filled(g.Email), address: tidy.filled(g.Address), relationshipId: relationship && relationship.id } };
    if (needed.has(g.id)) rows.push(row);
    else say.out(row.what, row.number, row.name, 'No student that comes in has only this guardian. A student here has a parent or a guardian, and the parent is taken first.');
  }
  const ids = await bring(ctx, say, 'person', rows, {
    find: async (row) => {
      const same = row.body.surname && await peopleRepo.same({ surname: row.body.surname, other_names: row.body.otherNames, phone: row.body.phone }, ctx.conn);
      if (!same) return null;
      await peopleRepo.giveRole(same.id, 'guardian', ctx.conn);
      return { id: same.id };
    },
    add: (row) => people.enter(ctx.tx, ctx.actor, row.body, 'guardian'),
  });
  return new Map([...ids].map(([k, p]) => [k.slice('guardian '.length), p.id]));
}

const REASON = [['graduated', 'GRADUAT'], ['suspended', 'SUSPEN'], ['expelled', 'EXPEL'], ['death', 'DEATH'], ['death', 'DIED'], ['death', 'DEAD'], ['absconded', 'ABSCOND']];
/** Whether the student has left, when and why: { left } or { wrong }. A day of leaving decides, whatever the status says. */
function leaving(old, today) {
  const on = tidy.date(old.ExitDate);
  const said = key(old.ExitReason);
  const reason = (REASON.find(([, word]) => said.includes(word)) || [])[0];
  if (!on && key(old.Status) !== 'INACTIVE') return { left: null, note: said ? 'The old books give a reason for leaving and no day, so the student stays.' : '' };
  if (!on) return { wrong: 'The old books say the student has left and not on what day.' };
  if (!reason) return { wrong: 'The old books say the student has left, and the reason is not one of Graduated, Suspended, Expelled, Death and Absconded.' };
  if (on > today) return { wrong: 'The day the student left is after today.' };
  return { left: { on, reason } };
}

const STATUS = 'parental status';
// what may be left blank: the key of upload.service, what the list calls it, what the old record has, and why that is not taken
const MAY_LACK = [
  ['sex', 'sex', (s) => s.Sex, 'is not M or F'], ['age', 'age', (s) => (tidy.text(s.Age) === '0' ? '' : s.Age), `is not an age from ${YOUNGEST} to ${OLDEST}`], ['started', 'commencement date', (s) => tidy.shownDate(tidy.date(s.CommencementDate) || ''), 'is after today'],
  ['status', STATUS, (s) => s.ParentalStatus, 'does not say which of ours'], ['phone', 'phone number', (s) => s.PhoneNumber, 'is not valid'], ['email', 'e-mail address', (s) => s.Email, 'is not valid'],
];
/** What the list says of the blanks: what the old books do not say, and what they say that is not taken. */
function blanksOf(old, blank) {
  const all = MAY_LACK.filter(([k]) => blank.includes(k)).map(([, label, of, why]) => ({ label, said: tidy.text(of(old)), why }));
  const silent = all.filter((b) => !b.said).map((b) => b.label);
  return { labels: all.map((b) => b.label), notes: [...(silent.length ? [`Not given in the old books: ${silent.join(', ')}.`] : []), ...all.filter((b) => b.said).map((b) => `Left blank: the ${b.label} “${b.said}” ${b.why}.`)] };
}
// a letter typed twice says what one does
const sexOf = (text) => (/^(m+|f+)$/i.test(tidy.text(text)) ? tidy.text(text)[0] : text);

/** Each old student through the upload's rules, with what the old books do not say left blank: { old, number, name, wrong, notes, lacks, row }. */
function read(ctx, old, at) {
  const school = ctx.schoolOf.get(old.SchoolId);
  const cls = ctx.classOf.get(old.ClassId);
  const r = upload.readRow({
    reg: tidy.text(old.Reg_Number), surname: old.Surname, first: old.FirstName, middle: tidy.filled(old.MiddleName), sex: sexOf(old.Sex), birth: '', age: tidy.text(old.Age) === '0' ? '' : tidy.text(old.Age),
    category: tidy.filled(old.ClassCategory), status: parentalStatus.read(old.ParentalStatus), school: school ? school.code : '', started: tidy.date(old.CommencementDate) || '', cls: cls ? cls.name : '', phone: tidy.filled(old.PhoneNumber), email: tidy.filled(old.Email),
  }, at);
  const wrong = r.wrong.filter((w) => !(/^The (school|class) is needed\.$/).test(w));
  if (!school) wrong.push(old.SchoolId ? 'The student’s school did not come in.' : 'The student has no school.');
  if (!cls) wrong.push(old.ClassId ? 'The student’s class did not come in.' : 'The student has no class.');
  const { left, wrong: gone, note } = leaving(old, at.today);
  if (gone) wrong.push(gone);
  if (left && r.row && r.row.enrolled_on && left.on < r.row.enrolled_on) wrong.push('The day the student left is before the day the student started.');
  const blanks = blanksOf(old, r.blank);
  return { old, lacks: blanks.labels, regKey: rules.regKey(old.Reg_Number), number: tidy.text(old.Reg_Number), name: r.shown.name, wrong, notes: [...blanks.notes, ...(note ? [note] : [])], row: r.row && { ...r.row, left, boarding: parentalStatus.boards(old.ParentalStatus) ? 'boarding' : r.row.boarding } };
}

async function run(ctx, say) {
  const today = clock.today();
  const at = { today, blanks: true, schools: new Map([...ctx.schoolOf.values()].map((s) => [s.code.toLowerCase(), s])), classes: [...new Set(ctx.classOf.values())] };
  const all = ctx.old.sr_StudentRecord.map((s) => read(ctx, s, at));
  const count = new Map();
  all.forEach((s) => count.set(s.regKey, (count.get(s.regKey) || 0) + 1));
  const known = await origins.known('student', ctx.conn);
  const here = new Map();
  for (const part of parts(all.map((s) => s.regKey).filter(Boolean))) (await studentsRepo.byRegKeys(part, ctx.conn)).forEach((s) => here.set(s.reg_key, s));

  ctx.studentOf = new Map();
  const tell = (s, result, why) => say[result]('Student', s.number, s.name, why);
  const keep = [];
  const coming = [];
  for (const s of all) {
    const before = known.get(s.regKey);
    const same = here.get(s.regKey);
    if (s.regKey && count.get(s.regKey) > 1) tell(s, 'refused', 'Two students of the old books have this registration number. Neither is brought in: say which one is right.');
    else if (before && before.there) { ctx.studentOf.set(s.regKey, { id: before.recordId, name: s.name }); tell(s, 'here', before.broughtIn ? 'Brought in before' : 'Here already, as the run before found'); }
    else if (before) tell(s, 'out', TAKEN_AWAY);
    else if (same && key(same.full_name) !== key(s.name)) { ctx.studentOf.set(s.regKey, { id: same.id, name: s.name }); tell(s, 'stops', `Here this registration number is ${same.full_name}’s. Put the name or the number right on Student Records, and run the load again.`); }
    else if (same) { ctx.studentOf.set(s.regKey, { id: same.id, name: s.name }); keep.push({ oldKey: s.regKey, recordId: same.id, broughtIn: false }); tell(s, 'here', 'The same one is here'); }
    else if (s.wrong.length) tell(s, 'refused', s.wrong.join(' '));
    else coming.push(s);
  }

  const parentOf = await parents(ctx, say);
  const guardianOf = await guardians(ctx, say, new Set(coming.filter((s) => !(parentOf.get(s.old.Parentid) || {}).member).map((s) => s.old.Guardianid)));
  for (const s of coming) {
    const parent = parentOf.get(s.old.Parentid);
    const guardian = guardianOf.get(s.old.Guardianid);
    if (parent && parent.member) {
      // from now on the member's payroll class gives the parental status, whatever the old books say
      const status = rules.parentStatus({ memberId: parent.member.id, classCode: parent.member.class_code });
      Object.assign(s.row, { member_id: parent.member.id, member_name: parent.member.full_name });
      s.notes.push(status ? 'Linked to the member, whose payroll class gives the parental status.' : 'Linked to the member, whose payroll class is not known here yet: the parental status is Not Given until it is.');
      s.lacks = [...s.lacks.filter((l) => l !== STATUS), ...(status ? [] : [STATUS])];
    }
    else {
      if (parent) { s.row.old_parent_name = parent.name; s.notes.push(s.row.left ? 'The parent’s name is kept with the student.' : 'The parent’s name goes to To Link.'); }
      if (guardian) { s.row.guardian_id = guardian; s.notes.push('With the guardian.'); }
      if (!parent && !guardian) s.notes.push(`The old books name no parent${s.row.left ? '' : ': To Link'}.`);
    }
    if (s.row.left) s.notes.push(`Inactive: left ${tidy.shownDate(s.row.left.on)}, ${rules.EXIT_REASONS[s.row.left.reason]}.`);
  }
  const ids = await bringIn.students(ctx.tx, ctx.actor, coming.map((s) => s.row), { today });
  for (const s of coming) {
    ctx.studentOf.set(s.regKey, { id: ids.get(s.regKey), name: s.name });
    keep.push({ oldKey: s.regKey, recordId: ids.get(s.regKey), broughtIn: true });
    tell(s, 'added', s.notes.join(' '));
  }
  await origins.keep('student', keep, ctx.actor.userId, ctx.conn);

  // for the head of the list: how many lack what, and the words of the parental status nobody has explained yet
  const many = (texts) => { const n = new Map(); texts.forEach((t) => n.set(t, (n.get(t) || 0) + 1)); return [...n].sort((a, b) => b[1] - a[1]).map(([t, c]) => `${t}: ${c}`).join(', '); };
  const words = coming.filter((s) => s.lacks.includes(STATUS) && !parentalStatus.read(s.old.ParentalStatus)).map((s) => tidy.text(s.old.ParentalStatus).toUpperCase()).filter(Boolean);
  if (coming.length) ctx.heads.set('Students', [['Students added without', many(coming.flatMap((s) => s.lacks)) || 'Nothing is missing'], ...(words.length ? [['Parental status, words not known', many(words)]] : [])]);
}

module.exports = { title: 'Students', run };
