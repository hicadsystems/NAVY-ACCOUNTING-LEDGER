'use strict';

/* Civilian parents and guardians. A parent who is a member is never entered: the member is chosen from the register. */
const audit = require('../../shared/audit');
const db = require('../../db');
const { conflict, notFound, validationError } = require('../../shared/errors');
const { PAGE_SIZE, toId, searchText, paging, readFields, throwIf } = require('../../shared/request');
const { can } = require('../../middleware/access');
const { EMAIL, PHONE } = require('../users/users.service');
const repo = require('./people.repo');
const students = require('./students.repo');

const FIELDS = { surname: ['Surname', 100, true], otherNames: ['Other names', 150, true], phone: ['Phone number', 30, true], email: ['E-mail', 150, false], address: ['Address', 255, false] };
const ROLES = ['parent', 'guardian'];
const TAKEN = 'This person is already in the list. Choose them there.';

const shape = (p) => ({ id: p.id, version: p.version, name: `${p.surname} ${p.other_names}`, surname: p.surname, otherNames: p.other_names, relationshipId: p.relationship_id, relationship: p.relationship, phone: p.phone, email: p.email || '', address: p.address || '', isParent: !!p.is_parent, isGuardian: !!p.is_guardian });

/** Which 'parents' or 'guardians'. */
async function list(which, query) {
  const q = searchText(query.q);
  const p = paging(await repo.count(which, q), query.page);
  const rows = await repo.list(which, q, { limit: PAGE_SIZE, offset: p.offset });
  return { ...p, rows: rows.map((r) => ({ key: `${r.kind}-${r.id}`, kind: r.kind, id: r.id, name: r.name, serviceNumber: r.service_number || '', rank: r.rank_name || '', relationship: r.relationship || '', address: r.address || '', phone: r.phone || '', email: r.email || '', children: r.children || '' })) };
}
async function options(query) {
  const q = searchText(query.q);
  if (!q) return { rows: [], more: false };
  const rows = await repo.options(q, PAGE_SIZE + 1);
  return { more: rows.length > PAGE_SIZE, rows: rows.slice(0, PAGE_SIZE).map(shape) };
}
async function get(rawId) {
  const p = await repo.find(toId(rawId) || 0);
  if (!p) throw notFound('This person is not in the list.');
  return { ...shape(p), students: (await students.ofPerson(p.id)).map((s) => ({ id: s.id, name: s.full_name, regNumber: s.reg_number, school: s.school_name })) };
}

/** The fields of a person; each mistake goes under `prefix` + its field. */
async function read(body, errors, { conn, prefix = '', old = null }) {
  const { values: v, errors: found } = readFields(body, FIELDS);
  if (v.phone && !PHONE.test(v.phone)) found.phone = 'Enter a valid phone number.';
  if (v.email && !EMAIL.test(v.email)) found.email = 'Enter a valid e-mail address.';
  const relationship = (await repo.relationships(conn)).find((r) => r.id === toId(body.relationshipId));
  if (!relationship || (!relationship.is_active && !(old && old.relationship_id === relationship.id))) found.relationshipId = 'Choose the relationship.';
  for (const [k, text] of Object.entries(found)) errors[prefix + k] = text;
  return { surname: v.surname, other_names: v.otherNames, relationship_id: relationship ? relationship.id : null, phone: v.phone, email: v.email || null, address: v.address || null };
}

async function add(tx, actor, row, role) {
  if (await repo.same(row, tx.connection)) throw conflict(TAKEN, 'DUPLICATE');
  const id = await repo.insert(row, role, actor.userId, tx.connection);
  await audit.record(tx, actor, { action: 'INSERT', table: 'school_people', recordId: `${row.surname} ${row.other_names}`, after: { ...row, role } });
  return id;
}

/** For the student's form: the one chosen (`id`), or a new one entered there. Answers the id, or null with the mistakes noted. */
async function chosen(tx, sent, role, errors, { user, actor }) {
  const field = role === 'parent' ? 'parentId' : 'guardianId';
  if (sent.id) {
    const p = await repo.find(toId(sent.id) || 0, tx.connection, true);
    if (!p) { errors[field] = 'Choose the person from the list.'; return null; }
    if (!p[role === 'parent' ? 'is_parent' : 'is_guardian']) await repo.giveRole(p.id, role, tx.connection);
    return p.id;
  }
  if (!can(user, 'school.parents', 'add')) { errors[field] = `Choose the ${role} from the list. You do not have permission to add one.`; return null; }
  const row = await read(sent, errors, { conn: tx.connection, prefix: `${role}.` });
  // written only when the whole form is right
  return Object.keys(errors).length ? null : add(tx, actor, row, role);
}

/** A person in the caller's transaction, by the form's rules: the id. For the load of the old books. */
async function enter(tx, actor, body, role) {
  const errors = {};
  const row = await read(body, errors, { conn: tx.connection });
  throwIf(errors);
  return add(tx, actor, row, role);
}

const again = (err) => (err && err.code === 'ER_DUP_ENTRY' ? conflict(TAKEN, 'DUPLICATE') : err);

async function create(body, { actor }) {
  if (!body || !ROLES.includes(body.role)) throw validationError('Say whether this is a parent or a guardian.');
  try {
    return await db.transaction(async (tx) => {
      const errors = {};
      const row = await read(body, errors, { conn: tx.connection });
      throwIf(errors);
      return shape(await repo.find(await add(tx, actor, row, body.role), tx.connection));
    });
  } catch (err) { throw again(err); }
}

async function update(rawId, body, { actor }) {
  try {
    return await db.transaction(async (tx) => {
      const old = await repo.find(toId(rawId) || 0, tx.connection, true);
      if (!old) throw notFound('This person is not in the list.');
      if (old.version !== toId(body && body.version)) throw conflict('Somebody else changed this person while you had them open. Open them again to see the change.', 'CHANGED');
      const errors = {};
      const row = await read(body, errors, { conn: tx.connection, old });
      throwIf(errors);
      if (!Object.keys(row).some((k) => String(row[k] ?? '') !== String(old[k] ?? ''))) throw validationError('Nothing was changed.');
      await repo.update(old.id, row, tx.connection);
      const now = await repo.find(old.id, tx.connection);
      await audit.record(tx, actor, { action: 'UPDATE', table: 'school_people', recordId: `${old.surname} ${old.other_names}`, before: old, after: now });
      return shape(now);
    });
  } catch (err) { throw again(err); }
}

module.exports = { list, options, get, create, update, chosen, enter };
