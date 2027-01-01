'use strict';

/*
 * What is left of each student's claim. The old record has it in two places: ClaimAmount of the student is what is left, and
 * sr_ClaimRecord has a row for the claim as it was granted (no voucher, nothing taken to date) and one for each fee paid out of
 * it (a voucher, or an amount to date). So the claim is what is left and what was taken, together; when the row of the claim as
 * granted says another sum, nobody chooses between them here.
 *
 * It goes through bring-in.js, which posts nothing and sets On Claim when something is left. The old status is not believed.
 */
const bringIn = require('../../../src/modules/school/bring-in');
const claimsRepo = require('../../../src/modules/school/claims.repo');
const accounts = require('../../../src/modules/school/accounts.service');
const { charged } = require('../../../src/modules/school/bring-in.students');
const rules = require('../../../src/modules/school/school.rules');
const money = require('../../../src/shared/money');
const { conflict } = require('../../../src/shared/errors');
const { BROUGHT } = require('../../../src/shared/old-records');
const tidy = require('../tidy');
const { bring } = require('../bring');

const taken = (r) => !!tidy.filled(r.VoucherNumber) || (tidy.tryAmount(r.AmountToDate).kobo || 0n) > 0n;
const total = (list) => list.reduce((sum, r) => sum + (r.kobo || 0n), 0n);

/** One student's claim: { amount, used, left, date } in kobo, { wrong }, or null when there is none. */
function claimOf(student, records) {
  const left = tidy.tryAmount(student ? student.ClaimAmount : null);
  const rows = records.filter((r) => !tidy.date(r.DeletedDate)).map((r) => ({ ...tidy.tryAmount(r.Amount), taken: taken(r) }));
  const date = tidy.date(student && student.ClaimDate);
  if (!left.kobo && !left.wrong && !date && !rows.length) return null;
  const wrong = [left, ...rows].find((x) => x.wrong);
  if (wrong) return { wrong: wrong.wrong };
  const used = total(rows.filter((r) => r.taken));
  const granted = rows.filter((r) => !r.taken);
  const amount = (left.kobo || 0n) + used;
  if ((left.kobo || 0n) < 0n || rows.some((r) => (r.kobo || 0n) < 0n)) return { wrong: 'The old books have an amount below zero for this claim.' };
  if (!amount) return { wrong: 'The old books have a claim with no amount in the student’s record, so what is left of it is not known.' };
  if (granted.length && total(granted) !== amount) return { wrong: 'The claim as it was granted is not what is left and what was taken, together. Somebody has to say which is right.' };
  return { amount, used, left: left.kobo || 0n, date };
}

async function run(ctx, say) {
  const records = new Map();
  ctx.old.sr_ClaimRecord.forEach((r) => records.set(rules.regKey(r.Reg_Number), [...(records.get(rules.regKey(r.Reg_Number)) || []), r]));
  const students = new Map(ctx.old.sr_StudentRecord.map((s) => [rules.regKey(s.Reg_Number), s]));
  const { set } = await accounts.hold(ctx.tx);
  const rows = [];
  for (const regKey of new Set([...students.keys(), ...records.keys()])) {
    const old = students.get(regKey);
    const mine = ctx.studentOf.get(regKey);
    const claim = claimOf(old, records.get(regKey) || []);
    const name = mine ? mine.name : '';
    const row = { oldKey: regKey, what: 'Claim', number: regKey, name, studentId: mine && mine.id, claim };
    if (mine && !claim && tidy.key(old.Status) === 'ONCLAIM') say.differs('Claim', regKey, name, 'The old status says On Claim, and the old books have no claim for the student. The status is not believed: the student is Active.');
    if (claim) {
      if (!old) say.refused(row.what, regKey, '', 'Its registration number is no student’s in the old books.');
      else if (!mine) say.refused(row.what, regKey, '', 'Its student did not come in.');
      else if (claim.wrong) say.refused(row.what, regKey, name, claim.wrong);
      else if (!set) say.waits(row.what, regKey, name, 'The accounts of the school are not approved yet (School Administration). Approve them, and run the load again.');
      else rows.push({ ...row, note: claim.left ? 'Something is left: On Claim, unless the student has left' : 'Nothing is left: the claim is used up' });
    }
  }
  const late = await charged(rows.map((r) => r.studentId), ctx.conn);
  await bring(ctx, say, 'claim', rows, {
    find: async (row) => {
      const same = await claimsRepo.ofStudent(row.studentId, ctx.conn);
      if (!same) return null;
      const now = [same.amount, same.claim_left].map(money.parse);
      return now[0] === row.claim.amount && now[1] === row.claim.left ? { id: same.id } : { id: same.id, stops: 'The student has another claim here. Put it right on Student Claims, and run the load again.' };
    },
    add: async (row) => {
      if (late.has(row.studentId)) throw lateClaim();
      const { amount, used, date } = row.claim;
      return (await bringIn.claim(ctx.tx, ctx.actor, { studentId: row.studentId, basis: 'other', reason: `${BROUGHT}${date ? `, where it is of ${tidy.shownDate(date)}` : ''}`, amount: money.toDecimal(amount), usedBefore: money.toDecimal(used), termId: null })).id;
    },
  });
}
const lateClaim = () => conflict('A term has charged the student since, which a student on claim is not. Reverse that charge first, or enter the claim on Student Claims.');

module.exports = { title: 'Claims', run };
