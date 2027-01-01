'use strict';

/*
 * What a term, an upload, a claim and a deduction have in common: one person enters it and another approves, who posts it at
 * once; what is posted is undone by the opposite entry, asked for by one person with a reason and approved by another. Each
 * is a row of its own table with these same columns (src/db/migrations/20261231_2202 to 2204), and what is particular to it
 * is in its own service.
 *
 *   PEOPLE, JOINS             the columns and joins of a query on `p`, for told()
 *   told(row, user)           who did what, for the page
 *   take(tx, table, id, version)       the row, held; refused when somebody changed it meanwhile
 *   assertWaiting(p, actor)            it waits, and this is not who entered or sent it
 *   approve | reject                   writes the answer
 *   askReversal, assertReversal, approveReversal, refuseReversal
 */
const db = require('../../db');
const { person, personColumns, personJoin } = require('../../shared/person');
const { AppError, conflict, notFound } = require('../../shared/errors');
const { readReason, toId } = require('../../shared/request');
const documents = require('../documents/documents.service');
const { SAME_PERSON } = require('./accounts.service');

const TABLES = Object.freeze({ school_terms: 'That term is not here.', school_uploads: 'That upload is not here.', school_claims: 'That claim is not here.', school_deductions: 'That deduction is not here.' });
const OWN_CHILD = 'This concerns your own child, so another person must approve it.';
const NOW = { toSqlString: () => 'NOW()' };

const WHO = [['entered_by', 'entered'], ['decided_by', 'decided'], ['reversal_by', 'asked'], ['reversed_by', 'undone'], ['reversal_refused_by', 'refused']];
const PEOPLE = `${WHO.map(([, as]) => personColumns(`w_${as}`, as)).join(', ')}, doc.number AS document_number, doc.document_date, back.number AS reversal_number, back.document_date AS reversal_date`;
const JOINS = `${WHO.map(([column, as]) => personJoin(`w_${as}`, `p.${column}`)).join(' ')} LEFT JOIN documents doc ON doc.id = p.document_id LEFT JOIN documents back ON back.id = p.reversal_document_id`;

/** Whether its reversal waits: it stands, and somebody asked. */
const undoing = (p) => !!p.reversal_by && p.status !== 'reversed';

function told(p, user) {
  const doc = (id, number, date) => (id ? { id, number, date } : null);
  return {
    status: p.status, version: p.version, enteredBy: person(p, 'entered'), enteredAt: p.entered_at, decidedBy: person(p, 'decided'), decidedAt: p.decided_at, rejectReason: p.reject_reason,
    document: doc(p.document_id, p.document_number, p.document_date), reversalDocument: doc(p.reversal_document_id, p.reversal_number, p.reversal_date),
    reversalWaits: undoing(p),
    reversal: p.reversal_by ? { by: person(p, 'asked'), at: p.reversal_at, reason: p.reversal_reason, approvedBy: person(p, 'undone'), approvedAt: p.reversed_at, own: p.reversal_by === user.id } : null,
    refused: p.reversal_refused ? { by: person(p, 'refused'), reason: p.reversal_refused } : null,
    own: p.entered_by === user.id || (!!p.sent_by && p.sent_by === user.id),
  };
}

function known(table) {
  if (!TABLES[table]) throw new Error(`No paper of the school is kept in "${table}".`);
  return table;
}
async function take(tx, table, rawId, version) {
  const id = toId(rawId);
  const p = id ? (await db.query(`SELECT * FROM ${known(table)} WHERE id = ? FOR UPDATE`, [id], tx.connection))[0] : null;
  if (!p) throw notFound(TABLES[table]);
  if (version !== undefined && p.version !== toId(version)) throw conflict('Somebody else changed this after you opened it. Load the page again.', 'STATUS_CHANGED');
  return p;
}
const write = (table, id, fields, conn) => db.query(`UPDATE ${known(table)} SET ?, version = version + 1 WHERE id = ?`, [fields, id], conn);

// ---- the second person ----

function assertWaiting(p, actor) {
  if (p.status !== 'waiting') throw conflict(`This is ${p.status} already. Load the page again.`, 'STATUS_CHANGED');
  if (p.entered_by === actor.userId || (p.sent_by && p.sent_by === actor.userId)) throw new AppError(403, 'SAME_PERSON', SAME_PERSON);
}
/** `users`: the member ids of the children it is about. */
function assertNotOwnChild(user, memberIds) {
  if (user.memberId && memberIds.includes(user.memberId)) throw new AppError(403, 'OWN_RECORD', OWN_CHILD);
}
const approved = (actor, document, status) => ({ status, decided_by: actor.userId, decided_at: NOW, document_id: document ? document.id : null });
async function reject(tx, actor, table, p, rawReason, more = {}) {
  const reason = readReason(rawReason);
  await write(table, p.id, { status: 'rejected', decided_by: actor.userId, decided_at: NOW, reject_reason: reason, ...more }, tx.connection);
  return reason;
}

// ---- the reversal ----

async function askReversal(tx, actor, table, p, rawReason) {
  if (undoing(p)) throw conflict('Its reversal already waits for approval.', 'ALREADY_WAITING');
  const reason = readReason(rawReason, 'the reason for the reversal');
  await write(table, p.id, { reversal_by: actor.userId, reversal_at: NOW, reversal_reason: reason, reversal_refused_by: null, reversal_refused: null }, tx.connection);
  return reason;
}
function assertReversal(p, actor) {
  if (!undoing(p)) throw conflict('No reversal waits here. Load the page again.', 'STATUS_CHANGED');
  if (p.reversal_by === actor.userId) throw new AppError(403, 'SAME_PERSON', 'You asked for this reversal, so another person must approve it.');
}
/** Posts the opposite of its document, when it has one, in the open month: { id, number } or null. */
async function postReversal(tx, actor, set, p) {
  if (!p.document_id) return null;
  const day = await documents.dayInOpenMonth(set.fund_id, tx.connection);
  const [d] = await db.query('SELECT document_date FROM documents WHERE id = ?', [p.document_id], tx.connection);
  return documents.createReversal(tx, actor, { fundId: set.fund_id, documentId: p.document_id, date: day < d.document_date ? d.document_date : day, reason: p.reversal_reason, enteredBy: p.reversal_by, enteredAt: p.reversal_at });
}
const reversed = (actor, document) => ({ status: 'reversed', reversed_by: actor.userId, reversed_at: NOW, reversal_document_id: document ? document.id : null });
async function refuseReversal(tx, actor, table, p, rawReason) {
  assertReversal(p, actor);
  const reason = readReason(rawReason);
  await write(table, p.id, { reversal_by: null, reversal_at: null, reversal_reason: null, reversal_refused_by: actor.userId, reversal_refused: reason }, tx.connection);
  return reason;
}

module.exports = {
  PEOPLE, JOINS, NOW, OWN_CHILD, undoing, told, take, write, assertWaiting, assertNotOwnChild, approved, reject, askReversal, assertReversal, postReversal, reversed, refuseReversal,
};
