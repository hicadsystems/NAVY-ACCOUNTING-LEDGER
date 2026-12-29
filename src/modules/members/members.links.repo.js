'use strict';

/* The user accounts linked to members. The link itself is made on Manage Users; the settling moves it. */
const db = require('../../db');

async function usersOf(memberIds, conn = null) {
  return db.query(`SELECT u.id, u.username, u.member_id, u.is_active, r.name AS role_name FROM users u JOIN roles r ON r.id = u.role_id WHERE u.member_id IN (?) ORDER BY u.id${conn ? ' FOR UPDATE OF u' : ''}`, [memberIds], conn);
}

async function moveUser(fromId, toId, conn) {
  await db.query('UPDATE users SET member_id = ? WHERE member_id = ?', [toId, fromId], conn);
}

module.exports = { usersOf, moveUser };
