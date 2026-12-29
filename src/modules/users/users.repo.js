'use strict';

const db = require('../../db');

const escapeLike = (s) => String(s).replace(/[\\%_]/g, (c) => `\\${c}`);

// never the hash
const COLUMNS = `u.id, u.username, u.full_name, u.email, u.phone, u.photo_file,
       u.role_id, r.name AS role_name, r.full_access,
       u.member_id, m.service_number AS member_number, m.full_name AS member_name,
       u.is_active, u.must_change_password, u.last_login_at, u.password_changed_at,
       u.totp_enabled_at, u.locked_until > NOW() AS is_locked_out, TIMESTAMPDIFF(SECOND, NOW(), u.locked_until) AS locked_seconds,
       u.created_at, u.updated_at`;
const FROM = `FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN members m ON m.id = u.member_id`;

function whereClause({ q, roleId, active }) {
  const where = [];
  const params = [];
  if (q) {
    const like = escapeLike(q);
    where.push(`(u.username LIKE CONCAT('%', ?, '%') OR u.full_name LIKE CONCAT('%', ?, '%')
                 OR u.email LIKE CONCAT('%', ?, '%'))`);
    params.push(like, like, like);
  }
  if (roleId) { where.push('u.role_id = ?'); params.push(roleId); }
  if (active !== null && active !== undefined) { where.push('u.is_active = ?'); params.push(active ? 1 : 0); }
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

async function list(filters, { page, pageSize }, conn = null) {
  const { sql, params } = whereClause(filters);
  const [count] = await db.query(`SELECT COUNT(*) AS total FROM users u ${sql}`, params, conn);
  const items = await db.query(
    `SELECT ${COLUMNS} ${FROM} ${sql} ORDER BY u.full_name, u.username LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
    conn
  );
  return { items, total: Number(count.total) || 0 };
}

async function findById(id, conn = null, { lock = false } = {}) {
  const rows = await db.query(`SELECT ${COLUMNS} ${FROM} WHERE u.id = ? LIMIT 1${lock ? ' FOR UPDATE OF u, r' : ''}`, [id], conn);
  return rows[0] || null;
}

/** One account by its exact user name. */
async function findByUsername(username, conn = null) {
  const rows = await db.query(`SELECT ${COLUMNS} ${FROM} WHERE u.username = ? LIMIT 1`, [username], conn);
  return rows[0] || null;
}

async function findRole(id, conn = null) {
  const rows = await db.query('SELECT id, name, full_access FROM roles WHERE id = ? LIMIT 1', [id], conn);
  return rows[0] || null;
}

/** The member an account is to belong to, held as it is: payroll's name for them becomes the account's. */
async function findMember(id, conn) {
  return (await db.query("SELECT id, service_number, LEFT(full_name, 150) AS full_name FROM members WHERE id = ? AND status <> 'joined' FOR SHARE", [id], conn))[0] || null;
}

async function listRoles(conn = null) {
  return db.query('SELECT id, name, full_access FROM roles ORDER BY full_access DESC, name', [], conn);
}

async function insert(f, conn) {
  const res = await db.query(
    `INSERT INTO users (username, password_hash, full_name, role_id, member_id, email, phone,
                        is_active, must_change_password, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    [f.username, f.passwordHash, f.fullName, f.roleId, f.memberId, f.email, f.phone, f.isActive ? 1 : 0, f.createdBy],
    conn
  );
  return res.insertId;
}

async function update(id, f, conn) {
  await db.query(
    'UPDATE users SET full_name = ?, role_id = ?, member_id = ?, email = ?, phone = ? WHERE id = ?',
    [f.fullName, f.roleId, f.memberId, f.email, f.phone, id],
    conn
  );
}

async function setActive(id, active, conn) {
  await db.query('UPDATE users SET is_active = ? WHERE id = ?', [active ? 1 : 0, id], conn);
}

/** A reset: the new hash, and the person must choose their own at next sign-in. */
async function setOneTimePassword(id, passwordHash, conn) {
  await db.query('UPDATE users SET password_hash = ?, must_change_password = 1, password_changed_at = NULL WHERE id = ?', [passwordHash, id], conn);
}

/** Reset 2FA: the secret and the recovery codes go; the person sets it up again at their next sign-in. */
async function clearTwoFactor(id, conn) {
  await db.query(
    `UPDATE users
        SET totp_key_version = NULL, totp_iv = NULL, totp_tag = NULL, totp_ciphertext = NULL, totp_enabled_at = NULL, totp_last_step = NULL
      WHERE id = ?`,
    [id],
    conn
  );
  await db.query('DELETE FROM user_recovery_codes WHERE user_id = ?', [id], conn);
}

/** Opens a locked account: the count of failures starts again. */
async function unlock(id, conn) {
  await db.query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?', [id], conn);
}

/** Ends every open or locked session of the account (all of them, or all but `exceptSessionId`). */
async function endSessions(userId, conn, exceptSessionId = null) {
  const res = await db.query(
    `UPDATE user_sessions SET ended_at = NOW()
      WHERE user_id = ? AND ended_at IS NULL${exceptSessionId ? ' AND id <> ?' : ''}`,
    exceptSessionId ? [userId, exceptSessionId] : [userId],
    conn
  );
  return res.affectedRows || 0;
}

/** Active accounts of full-access roles other than `exceptUserId`, locked for the rest of the transaction. */
async function countOtherActiveAdministrators(exceptUserId, conn) {
  const rows = await db.query(
    `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
      WHERE r.full_access = 1 AND u.is_active = 1 AND u.id <> ? FOR UPDATE`,
    [exceptUserId],
    conn
  );
  return rows.length;
}

module.exports = {
  list,
  findById,
  findByUsername,
  findRole,
  findMember,
  listRoles,
  insert,
  update,
  setActive,
  setOneTimePassword,
  clearTwoFactor,
  unlock,
  endSessions,
  countOtherActiveAdministrators,
};
