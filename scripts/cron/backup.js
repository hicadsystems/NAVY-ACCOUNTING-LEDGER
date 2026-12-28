#!/usr/bin/env node
'use strict';

/*
 * The nightly backup's cron entry (npm run cron:backup): the database (mysqldump) and the uploaded files in one
 * archive, compressed and encrypted with BACKUP_KEY (AES-256-GCM, never the encryption key) into BACKUP_DIR, and
 * the backups older than BACKUP_KEEP_DAYS days removed (src/shared/backup). It prints one line and exits 0; when it
 * fails it says why, e-mails the active administrators that no backup was made, and exits 1, so cron's own e-mail
 * reports it too.
 *
 *   npm run cron:backup
 *
 * Restoring: npm run backup:restore (docs/runbooks/keys-mail-and-backups.md).
 */
const path = require('path');
const db = require('../../src/db');
const mail = require('../../src/shared/mail');
const backup = require('../../src/shared/backup');

const kb = (n) => `${Math.max(1, Math.round(n / 1024))} KB`;

/** Tells the administrators the backup failed: the reason only, never a key or a password. */
async function tellAdministrators(reason, when) {
  const admins = await db.query(
    `SELECT u.email FROM users u JOIN roles r ON r.id = u.role_id
      WHERE r.full_access = 1 AND u.is_active = 1 AND u.email IS NOT NULL AND u.email <> ''`
  );
  const day = when.toISOString().slice(0, 10).split('-').reverse().join('/');
  const message = mail.compose({
    subject: `NAVY ACCOUNTING LEDGER: the nightly backup FAILED (${day})`,
    title: 'The Nightly Backup Failed',
    intro: 'No backup was made. The earlier backups are untouched.',
    rows: [['Date', day], ['Reason', reason]],
    note: 'See the runbook on keys, mail and backups.',
  });
  let sent = 0;
  for (const { email } of admins) {
    const r = await mail.send({ to: email, ...message });
    if (r.sent) sent += 1;
  }
  return sent;
}

async function main() {
  const now = new Date();
  try {
    const r = await backup.create({ now });
    const files = `${r.uploads} uploaded ${r.uploads === 1 ? 'file' : 'files'}`;
    const leftOut = r.leftOut ? `; ${r.leftOut} removed while it ran ${r.leftOut === 1 ? 'was' : 'were'} left out` : '';
    const removed = r.removed.length ? `; removed ${r.removed.length} older than the keep days` : '';
    console.log(`[navy-ledger] Backup made: ${path.basename(r.file)} (${kb(r.bytes)}; the database, ${files}${leftOut})${removed}.`);
    return 0;
  } catch (err) {
    console.error(`[navy-ledger] The nightly backup FAILED: ${err.message}`);
    try {
      const sent = await tellAdministrators(err.message, now);
      console.error(`[navy-ledger] ${sent ? `Told ${sent} administrator${sent === 1 ? '' : 's'} by e-mail.` : 'No administrator could be e-mailed.'}`);
    } catch (mailErr) {
      console.error(`[navy-ledger] The administrators could not be e-mailed either: ${mailErr.message}`);
    }
    return 1;
  }
}

main().then(async (code) => {
  await db.close().catch(() => {});
  process.exit(code);
});
