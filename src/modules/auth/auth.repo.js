'use strict';

const db = require('../../db');

const USER_COLUMNS = `u.id, u.username, u.password_hash, u.full_name, u.photo_file, u.is_active, u.last_login_at,
       u.role_id, u.member_id, u.must_change_password, u.totp_enabled_at, u.failed_attempts,
       u.locked_until > NOW() AS is_locked_out, TIMESTAMPDIFF(SECOND, NOW(), u.locked_until) AS locked_seconds,
       r.name AS role_name, r.full_access`;

async function findByUsername(username, conn = null) {
  const rows = await db.query(
    `SELECT ${USER_COLUMNS}
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.username = ?
      LIMIT 1`,
    [username],
    conn
  );
  return rows[0] || null;
}

async function findById(id, conn = null) {
  const rows = await db.query(
    `SELECT ${USER_COLUMNS}
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.id = ?
      LIMIT 1`,
    [id],
    conn
  );
  return rows[0] || null;
}

/** A new password the person chose: the hash, and no more forced change. */
async function setPassword(id, passwordHash, conn = null) {
  await db.query(
    'UPDATE users SET password_hash = ?, must_change_password = 0, password_changed_at = NOW() WHERE id = ?',
    [passwordHash, id],
    conn
  );
}

/** Ends the user's sessions other than `exceptSessionId`; how many ended. */
async function endOtherSessions(userId, exceptSessionId, conn = null) {
  const res = await db.query(
    'UPDATE user_sessions SET ended_at = NOW() WHERE user_id = ? AND id <> ? AND ended_at IS NULL',
    [userId, exceptSessionId],
    conn
  );
  return res.affectedRows || 0;
}

/** Ends every open session of the user (a reset by e-mailed code); how many ended. */
async function endAllSessions(userId, conn = null) {
  const res = await db.query(
    'UPDATE user_sessions SET ended_at = NOW() WHERE user_id = ? AND ended_at IS NULL',
    [userId],
    conn
  );
  return res.affectedRows || 0;
}

async function touchLastLogin(id, conn = null) {
  await db.query('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?', [id], conn);
}

// ---- Forgot Password: the e-mailed codes (password_reset_codes) ----

/** The account for a reset: its id, user name, e-mail and whether it is active. */
async function findForReset(username, conn = null) {
  const rows = await db.query(
    'SELECT id, username, email, is_active FROM users WHERE username = ? LIMIT 1',
    [username],
    conn
  );
  return rows[0] || null;
}

/** Locks the account's row for the rest of the transaction, so two requests for one account queue. */
async function lockUser(userId, conn) {
  await db.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId], conn);
}

/** Codes made for the account in the last hour (replaced and dead ones included). */
async function countRecentCodes(userId, conn) {
  const rows = await db.query(
    'SELECT COUNT(*) AS n FROM password_reset_codes WHERE user_id = ? AND created_at > NOW() - INTERVAL 1 HOUR',
    [userId],
    conn
  );
  return Number(rows[0].n);
}

/** A new code replaces every earlier one: their hashes are cleared (the rows stay for the hourly count). */
async function replaceCodes(userId, codeHash, minutes, conn) {
  await db.query('UPDATE password_reset_codes SET code_hash = NULL WHERE user_id = ? AND code_hash IS NOT NULL', [userId], conn);
  await db.query(
    'INSERT INTO password_reset_codes (user_id, code_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL ? MINUTE)',
    [userId, codeHash, minutes],
    conn
  );
}

/** Rows older than an hour no longer count for anything. */
async function pruneCodes(conn) {
  await db.query('DELETE FROM password_reset_codes WHERE created_at < NOW() - INTERVAL 1 HOUR', [], conn);
}

/** The account's live code (hash still set), locked; expired is true once its time is up. */
async function findLiveCode(userId, conn) {
  const rows = await db.query(
    `SELECT id, code_hash, wrong_tries, expires_at <= NOW() AS expired
       FROM password_reset_codes
      WHERE user_id = ? AND code_hash IS NOT NULL
      ORDER BY id DESC
      LIMIT 1
      FOR UPDATE`,
    [userId],
    conn
  );
  return rows[0] || null;
}

/** One wrong try; the code is dead (hash cleared) at `maxTries`. */
async function countWrongTry(codeId, maxTries, conn) {
  await db.query(
    `UPDATE password_reset_codes
        SET wrong_tries = wrong_tries + 1,
            code_hash = IF(wrong_tries + 1 >= ?, NULL, code_hash)
      WHERE id = ?`,
    [maxTries, codeId],
    conn
  );
}

async function killCode(codeId, conn) {
  await db.query('UPDATE password_reset_codes SET code_hash = NULL WHERE id = ?', [codeId], conn);
}

async function deleteCode(codeId, conn) {
  await db.query('DELETE FROM password_reset_codes WHERE id = ?', [codeId], conn);
}

// ---- sessions ----

async function insertSession({ id, userId, fundId = null, ip, userAgent }, conn = null) {
  await db.query(
    'INSERT INTO user_sessions (id, user_id, fund_id, ip_address, user_agent) VALUES (?, ?, ?, ?, ?)',
    [id, userId, fundId, ip, userAgent],
    conn
  );
}

/** The session with its user and role, and how long it has been idle (seconds, by the database clock). */
async function findSession(sessionId, conn = null) {
  const rows = await db.query(
    `SELECT s.id AS session_id, s.user_id, s.locked_at, s.lock_reason, s.ended_at,
            TIMESTAMPDIFF(SECOND, s.last_seen_at, NOW()) AS idle_seconds,
            TIMESTAMPDIFF(SECOND, s.confirmed_at, NOW()) AS confirmed_seconds,
            f.id AS fund_id, f.code AS fund_code, f.name AS fund_name, fp.period AS fund_period,
            ${USER_COLUMNS}
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN funds f ON f.id = s.fund_id AND f.is_active = 1
       LEFT JOIN fund_periods fp ON fp.open_fund_id = f.id
      WHERE s.id = ?
      LIMIT 1`,
    [sessionId],
    conn
  );
  return rows[0] || null;
}

// ---- the fund a session works in ----

/**
 * The active funds, by name, with their open month and what each has (`uses`), which the menu follows: `contributions` and
 * `loans` when it has the members' account for them, `navip` when NAVIP is paid from it, `school` when the school's money is
 * kept in it. Until that is set up for any fund, NAVIP is offered by the funds with contributions, and the school by all.
 */
async function listFunds(conn = null) {
  return db.query(
    `SELECT f.id, f.code, f.name, fp.period, f.contribution_main_id IS NOT NULL AS contributions, f.loan_main_id IS NOT NULL AS loans,
            IF(EXISTS (SELECT 1 FROM claim_types t WHERE t.calculation = 'navip' AND t.status = 'approved'),
               EXISTS (SELECT 1 FROM claim_types t WHERE t.calculation = 'navip' AND t.status = 'approved' AND t.fund_id = f.id), f.contribution_main_id IS NOT NULL) AS navip,
            IF(EXISTS (SELECT 1 FROM school_account_sets s WHERE s.current_one = 1), EXISTS (SELECT 1 FROM school_account_sets s WHERE s.current_one = 1 AND s.fund_id = f.id), 1) AS school
       FROM funds f LEFT JOIN fund_periods fp ON fp.open_fund_id = f.id
      WHERE f.is_active = 1 ORDER BY f.name`,
    [],
    conn
  );
}

/** The fund a new session opens in: the one chosen, else the one the person last worked in, else the first by name. */
async function fundForSession(userId, chosenId, conn = null) {
  const rows = await db.query(
    `SELECT f.id FROM funds f
      WHERE f.is_active = 1
      ORDER BY f.id <=> ? DESC,
               f.id <=> (SELECT s.fund_id FROM user_sessions s WHERE s.user_id = ? AND s.fund_id IS NOT NULL ORDER BY s.last_seen_at DESC LIMIT 1) DESC,
               f.name
      LIMIT 1`,
    [chosenId, userId],
    conn
  );
  return rows[0] ? rows[0].id : null;
}

/** Puts an open session in an active fund; false when either is not there. */
async function setSessionFund(sessionId, fundId, conn = null) {
  const res = await db.query(
    `UPDATE user_sessions s JOIN funds f ON f.id = ? AND f.is_active = 1
        SET s.fund_id = f.id WHERE s.id = ? AND s.ended_at IS NULL`,
    [fundId, sessionId],
    conn
  );
  return res.affectedRows > 0;
}

async function touchSession(sessionId, conn = null) {
  await db.query(
    'UPDATE user_sessions SET last_seen_at = NOW() WHERE id = ? AND ended_at IS NULL AND locked_at IS NULL',
    [sessionId],
    conn
  );
}

/** Locks an open session; false when it was already locked or has ended. */
async function lockSession(sessionId, reason, conn = null) {
  const res = await db.query(
    `UPDATE user_sessions SET locked_at = NOW(), lock_reason = ?
      WHERE id = ? AND locked_at IS NULL AND ended_at IS NULL`,
    [reason, sessionId],
    conn
  );
  return res.affectedRows > 0;
}

async function unlockSession(sessionId, conn = null) {
  const res = await db.query(
    `UPDATE user_sessions SET locked_at = NULL, lock_reason = NULL, last_seen_at = NOW()
      WHERE id = ? AND locked_at IS NOT NULL AND ended_at IS NULL`,
    [sessionId],
    conn
  );
  return res.affectedRows > 0;
}

async function endSession(sessionId, conn = null) {
  const res = await db.query(
    'UPDATE user_sessions SET ended_at = NOW() WHERE id = ? AND ended_at IS NULL',
    [sessionId],
    conn
  );
  return res.affectedRows > 0;
}

/** Stamps the session: the person has just given their password or a code. */
async function confirmSession(sessionId, conn = null) {
  await db.query('UPDATE user_sessions SET confirmed_at = NOW() WHERE id = ? AND ended_at IS NULL', [sessionId], conn);
}

// ---- the lockout ----

/**
 * One more failure for the account. At `limit` the account is locked for `minutes` and the count starts again.
 * Resolves the row's failed_attempts, is_locked_out and locked_seconds after the change. The caller holds the
 * account's row lock.
 */
async function recordFailure(userId, limit, minutes, conn) {
  // MySQL assigns left to right: locked_until is worked out from the count before it changes
  await db.query(
    `UPDATE users
        SET locked_until = IF(failed_attempts + 1 >= ?, NOW() + INTERVAL ? MINUTE, locked_until),
            failed_attempts = IF(failed_attempts + 1 >= ?, 0, failed_attempts + 1)
      WHERE id = ?`,
    [limit, minutes, limit, userId],
    conn
  );
  const rows = await db.query(
    `SELECT failed_attempts, locked_until > NOW() AS is_locked_out, TIMESTAMPDIFF(SECOND, NOW(), locked_until) AS locked_seconds
       FROM users WHERE id = ?`,
    [userId],
    conn
  );
  return rows[0] || null;
}

/** A sign-in that worked: no failures counted, and an expired lock forgotten. */
async function clearFailures(userId, conn) {
  await db.query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?', [userId], conn);
}

/** Refused sign-ins from one address in the last `minutes`, since its last sign-in that worked. */
async function countRefusedFrom(ip, minutes, conn = null) {
  const address = String(ip).slice(0, 45);
  const rows = await db.query(
    `SELECT COUNT(*) AS n FROM audit_trail
      WHERE ip_address = ? AND action = 'SIGN IN FAILED' AND created_at > NOW(3) - INTERVAL ? MINUTE
        AND created_at > COALESCE((SELECT MAX(created_at) FROM audit_trail WHERE ip_address = ? AND action = 'SIGN IN'), '1970-01-01')`,
    [address, minutes, address],
    conn
  );
  return Number(rows[0].n);
}

// ---- two-step sign-in (TOTP) ----

/** The encrypted TOTP secret and the last 30-second step a code was accepted for. */
async function findTotp(userId, conn = null) {
  const rows = await db.query(
    `SELECT totp_key_version, totp_iv, totp_tag, totp_ciphertext, totp_enabled_at, totp_last_step
       FROM users WHERE id = ?`,
    [userId],
    conn
  );
  return rows[0] || null;
}

/** A new secret, not yet on. */
async function setPendingTotp(userId, box, conn) {
  await db.query(
    `UPDATE users
        SET totp_key_version = ?, totp_iv = ?, totp_tag = ?, totp_ciphertext = ?, totp_enabled_at = NULL, totp_last_step = NULL
      WHERE id = ?`,
    [box.keyVersion, box.iv, box.tag, box.ciphertext, userId],
    conn
  );
}

async function enableTotp(userId, conn) {
  await db.query('UPDATE users SET totp_enabled_at = NOW() WHERE id = ?', [userId], conn);
}

/**
 * Takes a code's time step: true when no code of that step or a later one has been accepted. One statement, so
 * two requests with the same code cannot both take it.
 */
async function takeTotpStep(userId, step, conn) {
  const res = await db.query(
    'UPDATE users SET totp_last_step = ? WHERE id = ? AND (totp_last_step IS NULL OR totp_last_step < ?)',
    [step, userId, step],
    conn
  );
  return res.affectedRows === 1;
}

// ---- recovery codes ----

async function replaceRecoveryCodes(userId, hashes, conn) {
  await db.query('DELETE FROM user_recovery_codes WHERE user_id = ?', [userId], conn);
  for (const hash of hashes) {
    await db.query('INSERT INTO user_recovery_codes (user_id, code_hash) VALUES (?, ?)', [userId, hash], conn);
  }
}

async function listUnusedRecoveryCodes(userId, conn) {
  return db.query(
    'SELECT id, code_hash FROM user_recovery_codes WHERE user_id = ? AND used_at IS NULL ORDER BY id FOR UPDATE',
    [userId],
    conn
  );
}

/** False when the code was used in the meantime. */
async function useRecoveryCode(codeId, conn) {
  const res = await db.query('UPDATE user_recovery_codes SET used_at = NOW() WHERE id = ? AND used_at IS NULL', [codeId], conn);
  return res.affectedRows === 1;
}

// ---- privileges ----

async function listRolePrivileges(roleId, conn = null) {
  return db.query(
    `SELECT p.screen, p.action
       FROM role_privileges rp
       JOIN privileges p ON p.id = rp.privilege_id
      WHERE rp.role_id = ?
      ORDER BY p.sort_order, p.screen, p.action`,
    [roleId],
    conn
  );
}

module.exports = {
  findByUsername,
  findById,
  touchLastLogin,
  setPassword,
  endOtherSessions,
  endAllSessions,
  findForReset,
  lockUser,
  countRecentCodes,
  replaceCodes,
  pruneCodes,
  findLiveCode,
  countWrongTry,
  killCode,
  deleteCode,
  insertSession,
  listFunds,
  fundForSession,
  setSessionFund,
  findSession,
  touchSession,
  lockSession,
  unlockSession,
  endSession,
  listRolePrivileges,
  confirmSession,
  recordFailure,
  clearFailures,
  countRefusedFrom,
  findTotp,
  setPendingTotp,
  enableTotp,
  takeTotpStep,
  replaceRecoveryCodes,
  listUnusedRecoveryCodes,
  useRecoveryCode,
};
