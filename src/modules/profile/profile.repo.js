'use strict';

const db = require('../../db');

// ---- the account ----

/** The account's own details; FOR UPDATE with lock, so two changes to one account queue. */
async function findAccount(userId, conn = null, { lock = false } = {}) {
  const rows = await db.query(
    `SELECT u.id, u.username, u.full_name, u.phone, u.email, u.photo_file, u.totp_enabled_at, r.name AS role_name,
            (SELECT COUNT(*) FROM user_recovery_codes c WHERE c.user_id = u.id AND c.used_at IS NULL) AS codes_left
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.id = ?
      LIMIT 1${lock ? ' FOR UPDATE' : ''}`,
    [userId],
    conn
  );
  return rows[0] || null;
}

async function updateContact(userId, { phone, email }, conn) {
  await db.query('UPDATE users SET phone = ?, email = ? WHERE id = ?', [phone, email, userId], conn);
}

async function setPhoto(userId, name, conn) {
  await db.query('UPDATE users SET photo_file = ? WHERE id = ?', [name, userId], conn);
}

/** Whose picture a stored name is, or null: a replaced or removed picture is nobody's and is not served. */
async function findPhotoOwner(name, conn = null) {
  const rows = await db.query('SELECT id FROM users WHERE photo_file = ? LIMIT 1', [name], conn);
  return rows[0] ? rows[0].id : null;
}

// ---- setting up two-step sign-in again ----

/** A new key waiting for its first code, beside the one that still works. */
async function setNextTotp(userId, sessionId, box, conn) {
  await db.query(
    `UPDATE users
        SET totp_next_key_version = ?, totp_next_iv = ?, totp_next_tag = ?, totp_next_ciphertext = ?,
            totp_next_session = ?, totp_next_at = NOW()
      WHERE id = ?`,
    [box.keyVersion, box.iv, box.tag, box.ciphertext, sessionId, userId],
    conn
  );
}

/** The waiting key, only for the session that asked for it and only for `minutes`. */
async function findNextTotp(userId, sessionId, minutes, conn = null) {
  const rows = await db.query(
    `SELECT totp_next_key_version AS totp_key_version, totp_next_iv AS totp_iv, totp_next_tag AS totp_tag,
            totp_next_ciphertext AS totp_ciphertext
       FROM users
      WHERE id = ? AND totp_next_session = ? AND totp_next_at > NOW() - INTERVAL ? MINUTE
        AND totp_next_ciphertext IS NOT NULL`,
    [userId, sessionId, minutes],
    conn
  );
  return rows[0] || null;
}

/** The waiting key becomes the key: the old authenticator stops working here. */
async function adoptNextTotp(userId, step, conn) {
  await db.query(
    `UPDATE users
        SET totp_key_version = totp_next_key_version, totp_iv = totp_next_iv, totp_tag = totp_next_tag,
            totp_ciphertext = totp_next_ciphertext, totp_enabled_at = NOW(), totp_last_step = ?,
            totp_next_key_version = NULL, totp_next_iv = NULL, totp_next_tag = NULL, totp_next_ciphertext = NULL,
            totp_next_session = NULL, totp_next_at = NULL
      WHERE id = ?`,
    [step, userId],
    conn
  );
}

// ---- open sessions ----

// open: not signed out, and young enough that its cookie still signs in
const OPEN = 'user_id = ? AND ended_at IS NULL AND created_at > NOW() - INTERVAL ? SECOND';
const SESSION_COLUMNS = `id, user_agent,
       TIMESTAMPDIFF(SECOND, created_at, NOW()) AS signed_in_ago, TIMESTAMPDIFF(SECOND, last_seen_at, NOW()) AS used_ago`;

async function countOpenSessions(userId, lifetime, conn = null) {
  const rows = await db.query(`SELECT COUNT(*) AS n FROM user_sessions WHERE ${OPEN}`, [userId, lifetime], conn);
  return Number(rows[0].n);
}

/** A page of the account's open sessions, this one first. */
async function listOpenSessions(userId, lifetime, currentId, { limit, offset }, conn = null) {
  return db.query(
    `SELECT ${SESSION_COLUMNS} FROM user_sessions WHERE ${OPEN}
      ORDER BY id = ? DESC, last_seen_at DESC, created_at DESC, id
      LIMIT ? OFFSET ?`,
    [userId, lifetime, currentId, limit, offset],
    conn
  );
}

/** Every open session of the account, locked: a reference is matched against these and no others. */
async function lockOpenSessions(userId, lifetime, conn) {
  return db.query(`SELECT ${SESSION_COLUMNS} FROM user_sessions WHERE ${OPEN} FOR UPDATE`, [userId, lifetime], conn);
}

/** The account's id is in the statement too, so one person can never end another's session. */
async function endSession(userId, sessionId, conn) {
  const res = await db.query(
    'UPDATE user_sessions SET ended_at = NOW() WHERE id = ? AND user_id = ? AND ended_at IS NULL',
    [sessionId, userId],
    conn
  );
  return res.affectedRows || 0;
}

module.exports = {
  findAccount,
  updateContact,
  setPhoto,
  findPhotoOwner,
  setNextTotp,
  findNextTotp,
  adoptNextTotp,
  countOpenSessions,
  listOpenSessions,
  lockOpenSessions,
  endSession,
};
