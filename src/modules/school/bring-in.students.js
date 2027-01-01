'use strict';

/*
 * The students of the old books, many at once, in the caller's transaction. For the load of the old records (scripts/import);
 * no page has it. Each row is one that upload.service's readRow has passed, with the sex, the age, the
 * day of starting and the parental status left empty where the old books do not say, and with what an upload cannot say besides:
 *
 *   member_id          the parent, whose service number the old record has
 *   guardian_id        a guardian, when no parent is linked
 *   old_parent_name    the parent's name as the old record has it: To Link takes over from there
 *   left: { on, reason }   the student has left; `reason` is one of school.rules EXIT_REASONS
 *
 * The first line of each one's history says where it is from, on the day the student started or, when that is not given, today. Nothing of money is touched: claims come through bring-in.js.
 */
const audit = require('../../shared/audit');
const db = require('../../db');
const { BROUGHT } = require('../../shared/old-records');
const rules = require('./school.rules');
const repo = require('./students.repo');

const LINKED = 'The old record has this service number';

/** Answers Map(reg key → student id). */
async function students(tx, actor, rows, { today }) {
  const conn = tx.connection;
  if (!rows.length) return new Map();
  await repo.insertMany(rows, { by: actor.userId, what: BROUGHT, reason: null }, conn);

  // those who left on one day for one reason together: the old session's end took a whole class at a time
  const groups = new Map();
  rows.filter((r) => r.left).forEach((r) => {
    const key = `${r.left.on} ${r.left.reason}`;
    groups.set(key, [...(groups.get(key) || []), r.reg_key]);
  });
  for (const [key, keys] of groups) {
    const [on, reason] = key.split(' ');
    for (let i = 0; i < keys.length; i += 500) await repo.leaveMany(keys.slice(i, i + 500), { on, reason, what: `Status changed from Active to ${rules.STUDENT_STATUS.left}`, why: `${rules.EXIT_REASONS[reason]}. ${BROUGHT}`, by: actor.userId }, conn);
  }

  const ids = new Map();
  for (let i = 0; i < rows.length; i += 1000) (await repo.byRegKeys(rows.slice(i, i + 1000).map((r) => r.reg_key), conn)).forEach((s) => ids.set(s.reg_key, s.id));
  for (const r of rows.filter((x) => x.member_id)) await repo.addEvent(ids.get(r.reg_key), { kind: 'linked', on: today, what: `Parent linked to ${r.member_name}`, reason: LINKED, by: actor.userId }, conn);

  const count = (of) => rows.filter(of).length;
  await audit.record(tx, actor, { action: 'INSERT', table: 'school_students', recordId: 'Old books', changes: [
    { field: 'students', from: null, to: rows.length }, { field: 'of them left', from: null, to: count((r) => r.left) }, { field: 'linked to a member', from: null, to: count((r) => r.member_id) },
    { field: 'with a guardian', from: null, to: count((r) => r.guardian_id) },
  ] });
  return ids;
}

/** The live charges of these students that a term of this program made: a Set of student ids. A claim with something left would have spared them. */
async function charged(ids, conn) {
  if (!ids.length) return new Set();
  return new Set((await db.query("SELECT DISTINCT student_id FROM school_charges WHERE is_live = 1 AND origin <> 'brought' AND student_id IN (?)", [ids], conn)).map((r) => r.student_id));
}

module.exports = { students, charged };
