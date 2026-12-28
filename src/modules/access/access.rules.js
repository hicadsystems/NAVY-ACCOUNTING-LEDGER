'use strict';

/*
 * Nobody reaches beyond their own role. A person who is not an administrator gives no privilege their own role lacks,
 * to a role or to an account, and changes neither a role that already holds one nor an account that has such a role:
 * otherwise whoever manages users could reset an approver's password, or send the approver's Forgot Password code to
 * their own e-mail, and sign in as the approver.
 *
 * A `holder` is { fullAccess, privileges: Set of 'screen:action' }, the shape of req.user.
 */
const accessRepo = require('./access.repo');

const key = (grant) => `${grant.screen}:${grant.action}`;

/** The grants among `grants` that the holder lacks. */
function missing(holder, grants) {
  if (holder && holder.fullAccess) return [];
  return grants.filter((g) => !holder || !holder.privileges.has(key(g)));
}

/** May the holder give this role, change it, or change an account that has it? */
function withinReach(holder, roleHasFullAccess, grants) {
  if (!holder) return false;
  return holder.fullAccess || (!roleHasFullAccess && missing(holder, grants).length === 0);
}

/** What an account's own role holds, read now. */
async function holderOf(userId, conn = null) {
  const role = await accessRepo.findRoleOfUser(userId, conn);
  if (!role) return { fullAccess: false, privileges: new Set() };
  const grants = await accessRepo.listRoleGrants(role.role_id, conn);
  return { fullAccess: !!role.full_access, privileges: new Set(grants.map(key)) };
}

module.exports = { missing, withinReach, holderOf };
