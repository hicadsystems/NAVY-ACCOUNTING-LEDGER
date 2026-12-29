'use strict';

/*
 * Staff accounts. An account is a person on the staff: user name, full name, e-mail, phone, role and
 * whether it is active. The user name is chosen when the account is added and does not change.
 *
 * An account may belong to a member (optional, and a member has one at most): an administrator says so. The name then
 * is the member's as payroll writes it, here and after every refresh, and the person approves nothing about themselves.
 *
 * Only a full-access role (an administrator) makes an administrator or changes an administrator's account: edit,
 * deactivate, reactivate, Reset Password, Reset 2FA and Unlock all answer 403 ADMINISTRATORS_ONLY to anyone else.
 *
 * Nobody else reaches beyond their own role (modules/access/access.rules): an account whose role holds a privilege
 * theirs lacks is not given that role by them, and none of the changes above is theirs to make on it (403
 * BEYOND_OWN_ROLE). Each account and role is sent to the screen with whether the person asking may.
 */
const db = require('../../db');
const audit = require('../../shared/audit');
const password = require('../../shared/password');
const { initials } = require('../../shared/initials');
const { photoUrl } = require('../../shared/account-photo');
const usersRepo = require('./users.repo');
const accessRepo = require('../access/access.repo');
const accessRules = require('../access/access.rules');
const { validationError, notFound, conflict, forbidden, AppError } = require('../../shared/errors');

const PAGE_SIZE = 25;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9][0-9 ()-]{5,28}$/;
const USERNAME = /^[a-z0-9][a-z0-9._-]{2,49}$/;

const text = (v, max) => {
  const s = String(v ?? '').trim();
  return s ? s.slice(0, max) : null;
};

function toDto(r, beyond) {
  return {
    id: r.id,
    username: r.username,
    fullName: r.full_name,
    initials: initials(r.full_name, r.username),
    photo: photoUrl(r),
    roleId: r.role_id,
    role: r.role_name,
    fullAccess: !!r.full_access,
    member: r.member_id ? { id: r.member_id, serviceNumber: r.member_number, name: r.member_name } : null,
    // may the person asking change this account?
    mayChange: !beyond.has(r.role_id),
    email: r.email || null,
    phone: r.phone || null,
    isActive: !!r.is_active,
    mustChangePassword: !!r.must_change_password,
    lastLoginAt: r.last_login_at || null,
    passwordChangedAt: r.password_changed_at || null,
    twoFactorEnabled: !!r.totp_enabled_at,
    // locked after too many failed sign-ins: the seconds until it opens again (the screen shows the time)
    lockedSecondsLeft: r.is_locked_out ? Math.max(1, Number.parseInt(r.locked_seconds, 10) || 0) : null,
    createdAt: r.created_at,
  };
}

/** The row as the audit trail keeps it: readable names, never the hash. */
function auditRow(r) {
  return {
    username: r.username,
    name: r.full_name,
    role: r.role_name,
    member: r.member_number,
    email: r.email,
    phone: r.phone,
    status: r.is_active ? 'Active' : 'Inactive',
  };
}

/** The ids of the roles the signed-in person may neither give nor change an account of. */
async function rolesBeyond(actor) {
  const holder = await accessRules.holderOf(actor.userId);
  if (holder.fullAccess) return new Set();
  const [roles, grants] = await Promise.all([usersRepo.listRoles(), accessRepo.listRolePrivilegeRows()]);
  return new Set(roles
    .filter((r) => !accessRules.withinReach(holder, !!r.full_access, grants.filter((g) => g.role_id === r.id)))
    .map((r) => r.id));
}

async function list(query, actor) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(query.pageSize, 10) || PAGE_SIZE));
  const roleId = Number.parseInt(query.roleId, 10) || null;
  let active = null;
  if (query.active === '1' || query.active === 'true') active = true;
  if (query.active === '0' || query.active === 'false') active = false;
  const { items, total } = await usersRepo.list({ q: text(query.q, 100), roleId, active }, { page, pageSize });
  const beyond = await rolesBeyond(actor);
  return { items: items.map((r) => toDto(r, beyond)), page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

async function get(idRaw, actor) {
  const row = await usersRepo.findById(Number.parseInt(idRaw, 10) || 0);
  if (!row) throw notFound('Account not found.');
  return toDto(row, await rolesBeyond(actor));
}

/** The choices for the dialogs and filters. */
async function meta(actor) {
  const [roles, beyond] = await Promise.all([usersRepo.listRoles(), rolesBeyond(actor)]);
  return { roles: roles.map((r) => ({ id: r.id, name: r.name, fullAccess: !!r.full_access, givable: !beyond.has(r.id) })) };
}

/** Finds one account by its user name, for Manage Password. */
async function lookup(term, actor) {
  const t = text(term, 50);
  if (!t) throw validationError('Enter a user name.', { q: 'Enter a user name.' });
  const row = await usersRepo.findByUsername(t);
  if (!row) throw notFound(`No account has the user name "${t}".`, 'ACCOUNT_NOT_FOUND');
  return toDto(row, await rolesBeyond(actor));
}

/**
 * Checks and cleans the fields of an add or an edit; `current` is the account being edited, whose user
 * name stays as it is.
 */
async function parseFields(body, { current = null } = {}, conn = null) {
  const errors = {};
  const f = {
    username: current ? current.username : String(body.username ?? '').trim().toLowerCase(),
    fullName: String(body.fullName ?? '').trim().replace(/\s+/g, ' '),
    roleId: Number.parseInt(body.roleId, 10) || null,
    email: text(body.email, 150),
    phone: text(body.phone, 30),
    // left out of the request, the link stays as it is
    memberId: body.memberId === undefined ? (current ? current.member_id : null) : Number.parseInt(body.memberId, 10) || null,
  };

  if (!current) {
    if (!f.username) errors.username = 'Enter a user name.';
    else if (!USERNAME.test(f.username)) errors.username = 'Use 3 to 50 letters, digits, dots, hyphens or underscores.';
  }
  if (f.memberId) {
    const member = await usersRepo.findMember(f.memberId, conn);
    if (!member) errors.memberId = 'Choose the member from the list.';
    else f.fullName = member.full_name;
  }
  if (!f.fullName) errors.fullName = 'Enter the full name.';
  else if (f.fullName.length > 150) errors.fullName = 'The full name is at most 150 characters.';
  if (!f.roleId) errors.roleId = 'Choose a role.';
  else if (!(await usersRepo.findRole(f.roleId, conn))) errors.roleId = 'That role does not exist.';
  if (f.email && !EMAIL.test(f.email)) errors.email = 'Enter a valid e-mail address.';
  if (f.phone && !PHONE.test(f.phone)) errors.phone = 'Enter a valid phone number.';

  if (Object.keys(errors).length) throw validationError('Check the highlighted fields.', errors);
  return f;
}

/**
 * Refuses a change that is not the signed-in person's to make: `account` is the account being changed, `giving` the
 * role it is about to get. Called inside the change's transaction.
 */
async function assertMayReach(actor, { account = null, giving = null, linking = false }, conn) {
  const holder = await accessRules.holderOf(actor.userId, conn);
  if (holder.fullAccess) return;
  if (linking) throw forbidden('Only an administrator may link an account to a member.', 'ADMINISTRATORS_ONLY');
  if ((account && account.full_access) || (giving && giving.full_access)) {
    throw forbidden('Only an administrator may add an administrator or change an administrator\'s account.', 'ADMINISTRATORS_ONLY');
  }
  const beyond = async (roleId) => accessRules.missing(holder, await accessRepo.listRoleGrants(roleId, conn, { share: true })).length > 0;
  if (account && await beyond(account.role_id)) {
    throw forbidden(`The ${account.role_name} role holds privileges your own role lacks, so this account is not yours to change. Ask an administrator.`, 'BEYOND_OWN_ROLE');
  }
  if (giving && await beyond(giving.id)) {
    const message = `You can only give a role whose privileges your own role has. ${giving.name} holds more.`;
    throw new AppError(403, 'BEYOND_OWN_ROLE', message, { roleId: message });
  }
}

/** What a unique key refused: the user name, or a member who already has an account. */
const duplicate = (err) => (/uq_users_member/.test(err.message)
  ? conflict('That member already has a user account.', 'MEMBER_HAS_ACCOUNT', { memberId: 'This member already has a user account.' })
  : duplicateUsername());
const duplicateUsername = () => conflict('That user name is already in use.', 'DUPLICATE_USERNAME', { username: 'That user name is already in use.' });

/** Adds an account with a random one-time password, returned once and kept nowhere in clear. */
async function create(body, actor) {
  const oneTime = password.generateOneTime();
  const passwordHash = await password.hash(oneTime);
  const isActive = !['false', '0'].includes(String(body.isActive));
  const id = await db.transaction(async (tx) => {
    const f = await parseFields(body, {}, tx.connection);
    await assertMayReach(actor, { giving: await usersRepo.findRole(f.roleId, tx.connection), linking: !!f.memberId }, tx.connection);
    if (await usersRepo.findByUsername(f.username, tx.connection)) throw duplicateUsername();
    let newId;
    try {
      newId = await usersRepo.insert({ ...f, isActive, passwordHash, createdBy: actor.userId }, tx.connection);
    } catch (err) {
      // two adds of one user name at the same moment: the unique key decides
      if (err.code === 'ER_DUP_ENTRY') throw duplicate(err);
      throw err;
    }
    const after = await usersRepo.findById(newId, tx.connection);
    const changes = audit.diff(null, auditRow(after));
    changes.push({ field: 'credentials', from: null, to: 'One-time password issued' });
    await audit.record(tx, actor, { action: 'INSERT', table: 'users', recordId: after.username, changes });
    return newId;
  });
  return { user: await get(id, actor), oneTimePassword: oneTime };
}

async function update(idRaw, body, actor) {
  const id = Number.parseInt(idRaw, 10) || 0;
  await db.transaction(async (tx) => {
    const before = await usersRepo.findById(id, tx.connection, { lock: true });
    if (!before) throw notFound('Account not found.');
    const f = await parseFields(body, { current: before }, tx.connection);
    const giving = f.roleId === before.role_id ? null : await usersRepo.findRole(f.roleId, tx.connection);
    await assertMayReach(actor, { account: before, giving, linking: f.memberId !== before.member_id }, tx.connection);
    if (f.roleId !== before.role_id) {
      if (id === actor.userId) {
        throw conflict('You cannot change the role of your own account.', 'SELF_ROLE_CHANGE', { roleId: 'You cannot change your own role.' });
      }
      const role = await usersRepo.findRole(f.roleId, tx.connection);
      if (before.full_access && before.is_active && !role.full_access
        && (await usersRepo.countOtherActiveAdministrators(id, tx.connection)) === 0) {
        throw conflict('This is the last active administrator. Make another account an administrator first.', 'LAST_ADMIN', { roleId: 'The last active administrator cannot be moved to another role.' });
      }
    }
    try {
      await usersRepo.update(id, f, tx.connection);
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') throw duplicate(err);
      throw err;
    }
    const after = await usersRepo.findById(id, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'users', recordId: before.username, before: auditRow(before), after: auditRow(after) });
  });
  return get(id, actor);
}

/** Deactivates (active = false) or reactivates an account. Deactivating ends its sessions. */
async function setActive(idRaw, active, actor) {
  const id = Number.parseInt(idRaw, 10) || 0;
  await db.transaction(async (tx) => {
    const before = await usersRepo.findById(id, tx.connection, { lock: true });
    if (!before) throw notFound('Account not found.');
    await assertMayReach(actor, { account: before }, tx.connection);
    if (!!before.is_active === active) {
      throw conflict(active ? 'This account is already active.' : 'This account is already deactivated.', 'NO_CHANGE');
    }
    if (!active) {
      if (id === actor.userId) throw conflict('You cannot deactivate your own account.', 'SELF_DEACTIVATE');
      if (before.full_access && (await usersRepo.countOtherActiveAdministrators(id, tx.connection)) === 0) {
        throw conflict('This is the last active administrator and cannot be deactivated.', 'LAST_ADMIN');
      }
    }
    await usersRepo.setActive(id, active, tx.connection);
    if (!active) await usersRepo.endSessions(id, tx.connection);
    const after = await usersRepo.findById(id, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'users', recordId: before.username, before: auditRow(before), after: auditRow(after) });
  });
  return get(id, actor);
}

/**
 * An administrator's reset: a new one-time password, shown once; the person's sessions end, a lockout is lifted and
 * they choose their own password at next sign-in. Two-step sign-in stays on. The password is in the response only.
 */
async function resetPassword(idRaw, actor) {
  const id = Number.parseInt(idRaw, 10) || 0;
  const oneTime = password.generateOneTime();
  const passwordHash = await password.hash(oneTime);
  const username = await db.transaction(async (tx) => {
    const target = await usersRepo.findById(id, tx.connection, { lock: true });
    if (!target) throw notFound('Account not found.');
    await assertMayReach(actor, { account: target }, tx.connection);
    if (id === actor.userId) throw conflict('Use Change Password in the account menu for your own account.', 'SELF_RESET');
    if (!target.is_active) throw conflict('This account is deactivated. Reactivate it before resetting its password.', 'ACCOUNT_INACTIVE');
    await usersRepo.setOneTimePassword(id, passwordHash, tx.connection);
    await usersRepo.unlock(id, tx.connection);
    const ended = await usersRepo.endSessions(id, tx.connection);
    await audit.record(tx, actor, {
      action: 'UPDATE',
      table: 'users',
      recordId: target.username,
      changes: [
        { field: 'credentials', from: null, to: 'Reset by an administrator: one-time password issued' },
        { field: 'sessions', from: ended ? `${ended} open` : 'None open', to: 'Ended' },
      ],
    });
    return target.username;
  });
  return { user: await get(id, actor), username, oneTimePassword: oneTime };
}

/**
 * Reset 2FA, for a lost phone: two-step sign-in is turned off, the recovery codes die, the person's sessions end and
 * they set it up again at their next sign-in (after their password). Never on your own account.
 */
async function resetTwoFactor(idRaw, actor) {
  const id = Number.parseInt(idRaw, 10) || 0;
  await db.transaction(async (tx) => {
    const target = await usersRepo.findById(id, tx.connection, { lock: true });
    if (!target) throw notFound('Account not found.');
    await assertMayReach(actor, { account: target }, tx.connection);
    if (id === actor.userId) throw conflict('You cannot reset the 2FA of your own account. Ask another administrator.', 'SELF_RESET_2FA');
    if (!target.is_active) throw conflict('This account is deactivated. Reactivate it before resetting its 2FA.', 'ACCOUNT_INACTIVE');
    await usersRepo.clearTwoFactor(id, tx.connection);
    const ended = await usersRepo.endSessions(id, tx.connection);
    await audit.record(tx, actor, {
      action: 'UPDATE',
      table: 'users',
      recordId: target.username,
      changes: [
        { field: 'Two-step sign-in', from: target.totp_enabled_at ? 'On' : 'Not set up', to: 'Reset by an administrator' },
        { field: 'sessions', from: ended ? `${ended} open` : 'None open', to: 'Ended' },
      ],
    });
  });
  return get(id, actor);
}

/** Unlock: an account locked by too many failed sign-ins opens now, before its lockout ends. */
async function unlock(idRaw, actor) {
  const id = Number.parseInt(idRaw, 10) || 0;
  await db.transaction(async (tx) => {
    const target = await usersRepo.findById(id, tx.connection, { lock: true });
    if (!target) throw notFound('Account not found.');
    await assertMayReach(actor, { account: target }, tx.connection);
    if (!target.is_locked_out) throw conflict('This account is not locked.', 'NOT_LOCKED');
    await usersRepo.unlock(id, tx.connection);
    await audit.record(tx, actor, {
      action: 'UPDATE',
      table: 'users',
      recordId: target.username,
      changes: [{ field: 'Account', from: 'Locked after failed sign-ins', to: 'Open (unlocked by an administrator)' }],
    });
  });
  return get(id, actor);
}

module.exports = { list, get, meta, lookup, create, update, setActive, resetPassword, resetTwoFactor, unlock, EMAIL, PHONE };
