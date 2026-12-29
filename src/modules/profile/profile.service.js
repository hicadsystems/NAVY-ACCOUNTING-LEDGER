'use strict';

/*
 * My Profile: what a signed-in person sees and changes about their own account. Every function takes `user`, the
 * person of the session (req.user), and acts on that account only; nothing here takes an account's id from a request.
 *
 *   get(user)                                     the page's details, without any secret
 *   saveContact(user, actor, body, { confirmed }) phone and e-mail; a changed e-mail needs a fresh confirmation, is
 *                                                 audited and is told to the OLD address
 *   savePhoto(user, actor, buffer) / removePhoto(user, actor)
 *   photoFile(user, name)                         where a picture is, for anyone signed in
 *   listSessions(user, query) / endSession(user, actor, ref) / endOtherSessions(user, actor)
 *   startTwoStep(user, actor) / confirmTwoStep(user, actor, { code })    set up again: the old key works until
 *                                                                        the new one's first code is entered
 *   newRecoveryCodes(user, actor)                 ten new codes, shown once; the old ones die
 *
 * A session is named to the browser by a reference worked out from its id (never the id or the token), and only
 * matched against the person's own open sessions.
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../../config');
const db = require('../../db');
const audit = require('../../shared/audit');
const mail = require('../../shared/mail');
const { photoUrl } = require('../../shared/account-photo');
const { initials } = require('../../shared/initials');
const { AppError, validationError, notFound, conflict, forbidden } = require('../../shared/errors');
const authRepo = require('../auth/auth.repo');
const authService = require('../auth/auth.service');
const twoFactor = require('../auth/auth.twofactor');
const { EMAIL, PHONE } = require('../users/users.service');
const members = require('../members/members.service');
const repo = require('./profile.repo');
const photo = require('./profile.photo');
const { deviceName } = require('./profile.device');
const { emailChangedMail } = require('./profile.mail');

const PAGE_SIZE = 25;
// how long a new authenticator key waits for its first code
const NEXT_KEY_MINUTES = 15;
const BAD_CODE = 'That code is not right. Wait for the next one and try again.';

/** The person's own member record, when an administrator has linked the account to one: what payroll says, to read. */
async function linkedMember(row, user) {
  if (!row.member_id) return null;
  const m = await members.get(row.member_id, user);
  return {
    id: m.id, serviceNumber: m.serviceNumber, name: m.name, rank: m.rank, class: m.class, status: m.status, joinedOn: m.joinedOn, location: m.location, command: m.command, branch: m.branch,
    bank: m.bank, accountNumber: m.accountNumber, notSent: m.notSent, refreshed: m.refreshed,
  };
}

async function get(user) {
  const row = await repo.findAccount(user.id);
  return {
    username: row.username,
    fullName: row.full_name,
    initials: initials(row.full_name, row.username),
    role: row.role_name,
    photo: photoUrl(row),
    phone: row.phone || '',
    email: row.email || '',
    twoStepSince: row.totp_enabled_at || null,
    recoveryCodesLeft: Number(row.codes_left),
    recoveryCodes: twoFactor.RECOVERY_COUNT,
    member: await linkedMember(row, user),
  };
}

// ---- phone and e-mail ----

function parseContact(body) {
  const phone = String(body.phone ?? '').trim() || null;
  const email = String(body.email ?? '').trim() || null;
  const errors = {};
  if (phone && !PHONE.test(phone)) errors.phone = 'Enter a valid phone number.';
  if (email && (email.length > 150 || !EMAIL.test(email))) errors.email = 'Enter a valid e-mail address.';
  if (Object.keys(errors).length) throw validationError('Check the highlighted fields.', errors);
  return { phone, email };
}

/** Name, user name and role are not read: they are not a person's own to change. */
async function saveContact(user, actor, body = {}, { confirmed = false } = {}) {
  const next = parseContact(body);
  const change = await db.transaction(async (tx) => {
    await authRepo.lockUser(user.id, tx.connection);
    const row = await repo.findAccount(user.id, tx.connection);
    const before = { phone: row.phone || null, email: row.email || null };
    const emailChanges = before.email !== next.email;
    // asked here, under the row lock, so the address cannot change between the question and the save
    if (emailChanges && !confirmed) {
      throw new AppError(403, 'REAUTH_REQUIRED', 'Confirm it is you to change your e-mail address: enter your password or a code.');
    }
    await repo.updateContact(user.id, next, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'users', recordId: row.username, before, after: next });
    return { emailChanges, oldEmail: before.email, username: row.username };
  });
  // after the save, and never holding it up: send() does not throw
  if (change.emailChanges && change.oldEmail) {
    mail.send({ to: change.oldEmail, ...emailChangedMail({ username: change.username }) });
  }
  return { ...next, emailChanged: change.emailChanges };
}

// ---- the photo ----

/** Swaps the account's picture for `name` (or none) and resolves the one it had. */
function swapPhoto(user, actor, name) {
  return db.transaction(async (tx) => {
    await authRepo.lockUser(user.id, tx.connection);
    const row = await repo.findAccount(user.id, tx.connection);
    if (!name && !row.photo_file) throw conflict('There is no photo to remove.', 'NO_PHOTO');
    await repo.setPhoto(user.id, name, tx.connection);
    await audit.record(tx, actor, {
      action: 'UPDATE',
      table: 'users',
      recordId: row.username,
      // that it changed, never the picture or its file
      changes: [{ field: 'Photo', from: row.photo_file ? 'A photo' : 'None', to: name ? 'New photo' : 'Removed' }],
    });
    return row.photo_file;
  });
}

async function savePhoto(user, actor, buffer) {
  const { data } = photo.readPhoto(buffer);
  const name = await photo.write(data);
  let old;
  try {
    old = await swapPhoto(user, actor, name);
  } catch (err) {
    await photo.remove(name);
    throw err;
  }
  if (old) await photo.remove(old);
  return { photo: photoUrl({ photo_file: name }) };
}

async function removePhoto(user, actor) {
  const old = await swapPhoto(user, actor, null);
  await photo.remove(old);
  return { photo: null };
}

/**
 * The file of a picture some account has now. Anyone signed in may see it; a locked session, or one still setting
 * up, sees its own only (for the lock screen).
 */
async function photoFile(user, name) {
  const file = photo.pathOf(name);
  const owner = file ? await repo.findPhotoOwner(name) : null;
  if (!owner) throw notFound('There is no such photo.');
  if (owner !== user.id) {
    if (user.locked) throw authService.lockedError(user.lockReason);
    if (user.setupStep) throw forbidden('Finish setting up your account first.');
  }
  return file;
}

// ---- where I am signed in ----

/** Seconds a sign-in lasts, as the token is signed. */
function sessionLifetime() {
  const { iat, exp } = jwt.decode(jwt.sign({}, config.jwt.secret, { expiresIn: config.jwt.expiresIn }));
  return exp - iat;
}

/** What the browser calls a session: it cannot be turned back into the session's id. */
const sessionRef = (sessionId) => crypto.createHmac('sha256', config.jwt.secret).update(`session-ref:${sessionId}`).digest('base64url').slice(0, 22);

async function listSessions(user, query = {}) {
  const lifetime = sessionLifetime();
  const total = await repo.countOpenSessions(user.id, lifetime);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(totalPages, Math.max(1, Number.parseInt(query.page, 10) || 1));
  const rows = await repo.listOpenSessions(user.id, lifetime, user.sessionId, { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  // sent as moments worked out from "seconds ago", so no time zone of the database can shift them
  const ago = (seconds) => new Date(Date.now() - Number(seconds) * 1000).toISOString();
  return {
    items: rows.map((r) => ({
      ref: sessionRef(r.id),
      device: deviceName(r.user_agent),
      current: r.id === user.sessionId,
      signedInAt: ago(r.signed_in_ago),
      lastUsedAt: ago(r.used_ago),
    })),
    page,
    pageSize: PAGE_SIZE,
    total,
    totalPages,
  };
}

const signedOutRow = (actor, what) => ({
  action: 'SIGN OUT',
  table: 'users',
  recordId: actor.username,
  changes: [{ field: 'Session', from: 'Open', to: what }],
});

/** Signs out one of the person's other sessions. A reference that is not one of theirs finds nothing. */
async function endSession(user, actor, ref) {
  const wanted = String(ref || '');
  await db.transaction(async (tx) => {
    const rows = await repo.lockOpenSessions(user.id, sessionLifetime(), tx.connection);
    const target = rows.find((r) => sessionRef(r.id) === wanted);
    if (!target) throw notFound('That session is not open any more.', 'SESSION_NOT_FOUND');
    if (target.id === user.sessionId) throw conflict('Use Sign Out in the account menu to sign out of this device.', 'CURRENT_SESSION');
    await repo.endSession(user.id, target.id, tx.connection);
    await audit.record(tx, actor, signedOutRow(actor, `Signed out from My Profile: ${deviceName(target.user_agent)}`));
  });
  return { ended: 1 };
}

async function endOtherSessions(user, actor) {
  const ended = await db.transaction(async (tx) => {
    const rows = await repo.lockOpenSessions(user.id, sessionLifetime(), tx.connection);
    const others = rows.filter((r) => r.id !== user.sessionId);
    for (const r of others) await repo.endSession(user.id, r.id, tx.connection);
    if (others.length) {
      await audit.record(tx, actor, signedOutRow(actor, `${others.length} other ${others.length === 1 ? 'session' : 'sessions'} signed out from My Profile`));
    }
    return others.length;
  });
  return { ended };
}

// ---- two-step sign-in and recovery codes ----

const startAgain = () => conflict('Start again: press Set Up Again for a new key.', 'ENROLMENT_NOT_STARTED');

/** A new key and its QR picture, for this person only. The old key still signs them in. */
async function startTwoStep(user, actor) {
  const made = twoFactor.newSecret();
  await db.transaction(async (tx) => {
    await authRepo.lockUser(user.id, tx.connection);
    await repo.setNextTotp(user.id, user.sessionId, made.box, tx.connection);
    await audit.record(tx, actor, {
      action: 'UPDATE',
      table: 'users',
      recordId: user.username,
      changes: [{ field: 'Two-step sign-in', from: 'On', to: 'On, with a new set-up started' }],
    });
  });
  return twoFactor.enrolment(made.secret, user.username);
}

/** The first code of the new key: from here on it is the key. */
async function confirmTwoStep(user, actor, { code } = {}) {
  if (!String(code ?? '').trim()) throw validationError('Enter the 6-digit code from the app.', { code: 'Enter the 6-digit code.' });
  const waiting = await repo.findNextTotp(user.id, user.sessionId, NEXT_KEY_MINUTES);
  if (!waiting) throw startAgain();
  const result = await twoFactor.checkCode(twoFactor.openSecret(waiting), code, null);
  if (!result.ok) throw new AppError(422, 'INVALID_CODE', BAD_CODE, { code: BAD_CODE });
  await db.transaction(async (tx) => {
    await authRepo.lockUser(user.id, tx.connection);
    const again = await repo.findNextTotp(user.id, user.sessionId, NEXT_KEY_MINUTES, tx.connection);
    // replaced by a newer set-up since the code was checked: that code proves nothing about the new key
    if (!again || !again.totp_iv.equals(waiting.totp_iv)) throw startAgain();
    await repo.adoptNextTotp(user.id, result.step, tx.connection);
    await audit.record(tx, actor, {
      action: 'UPDATE',
      table: 'users',
      recordId: user.username,
      changes: [{ field: 'Two-step sign-in', from: 'On, with the old authenticator', to: 'On, with a new authenticator' }],
    });
  });
  return { done: true };
}

async function newRecoveryCodes(user, actor) {
  const { codes, hashes } = await twoFactor.newRecoveryCodes();
  await db.transaction(async (tx) => {
    await authRepo.lockUser(user.id, tx.connection);
    const row = await repo.findAccount(user.id, tx.connection);
    await authRepo.replaceRecoveryCodes(user.id, hashes, tx.connection);
    await audit.record(tx, actor, {
      action: 'UPDATE',
      table: 'users',
      recordId: row.username,
      changes: [{ field: 'Recovery codes', from: `${Number(row.codes_left)} not used`, to: `${codes.length} new ones, shown once` }],
    });
  });
  return { recoveryCodes: codes };
}

module.exports = {
  get,
  saveContact,
  savePhoto,
  removePhoto,
  photoFile,
  listSessions,
  endSession,
  endOtherSessions,
  startTwoStep,
  confirmTwoStep,
  newRecoveryCodes,
  sessionRef,
  PAGE_SIZE,
  NEXT_KEY_MINUTES,
};
