'use strict';

/*
 * The backup: one encrypted archive holding the database and the uploaded files, and the way back.
 *
 *   create({ now })            a new backup in BACKUP_DIR, then the ones older than BACKUP_KEEP_DAYS days removed
 *   inspect(file)              what a backup holds (it is decrypted and checked, nothing is restored)
 *   open(file)                 decrypted into a temporary .tar: { tarPath, entries, manifest, cleanup() }
 *   restore(file, { database, uploadsDir, force, countTables })   the database and the files put back
 *
 * The archive, ledger-backup-<yyyymmdd>T<hhmmss>Z.tar.gz.enc, is a tar (tar.js) of
 *   database.sql     mysqldump of the whole database (no CREATE DATABASE line, so it restores into any empty one)
 *   uploads/...      every file under UPLOAD_DIR, in its folders
 *   manifest.json    when it was made, from which database, how many uploaded files are in it
 * gzipped, then encrypted with AES-256-GCM (src/shared/crypto/aes-gcm.js) under BACKUP_KEY, which is never the
 * encryption key. On disk: "NLBAK1\n", the 12-byte IV, the ciphertext, the 16-byte tag. A changed byte anywhere
 * fails the restore before anything is written. Never in it: the encryption key, .env, any key file,
 * storage/backups/ or storage/mail/: only the two things above are ever added.
 *
 * mysqldump and mysql (or MariaDB's mariadb-dump and mariadb) run as programs: MYSQLDUMP_PATH and MYSQL_PATH name
 * them when they are not on the PATH. The database password reaches them in a temporary file only this user can
 * read, never on the command line. Nothing here logs a key or a password.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { spawn, spawnSync } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const config = require('../../config');
const { backupCipher, backupDecipher, IV_BYTES, TAG_BYTES } = require('../crypto/aes-gcm');
const { tarWriter, readEntries, splitName } = require('./tar');

const MAGIC = Buffer.from('NLBAK1\n', 'ascii');
const FILE_RE = /^ledger-backup-(\d{8})T(\d{6})Z\.tar\.gz\.enc$/;
const UPLOADS = 'uploads';

/** BACKUP_KEY as 32 bytes. */
function backupKey() {
  const hex = String(process.env.BACKUP_KEY || '').trim();
  if (!hex) throw new Error('BACKUP_KEY is not set: no backup can be made or opened without it.');
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('BACKUP_KEY must be 64 hexadecimal characters.');
  return Buffer.from(hex, 'hex');
}

const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const fileName = (d) => `ledger-backup-${stamp(d)}.tar.gz.enc`;
const dateOf = (name) => {
  const m = FILE_RE.exec(name);
  if (!m) return null;
  const [d, t] = [m[1], m[2]];
  return new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4, 6)}Z`);
};

/** The program to run: the variable's path, or the first of the names found on the PATH. */
function program(variable, names) {
  const given = String(process.env[variable] || '').trim();
  if (given) return given;
  for (const name of names) {
    const r = spawnSync(name, ['--version'], { stdio: 'ignore' });
    if (!r.error) return name;
  }
  throw new Error(`Neither ${names.join(' nor ')} was found: install it, or set ${variable} to its path.`);
}

/** Runs fn(optionsFile) with the database's connection details in a temporary file only this user can read. */
async function withClientOptions(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-db-'));
  const file = path.join(dir, 'client.cnf');
  const { db } = config;
  const quote = (v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  // protocol=TCP: "localhost" would otherwise mean a socket file that a database in a container does not give
  fs.writeFileSync(file, `[client]\nprotocol=TCP\nhost=${quote(db.host)}\nport=${db.port}\nuser=${quote(db.user)}\npassword=${quote(db.password)}\n`, { mode: 0o600 });
  try {
    return await fn(file);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Runs a database program; resolves when it exits 0, rejects with its first lines of complaint otherwise. */
function run(cmd, args, { stdin = null, stdout = null } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: [stdin ? 'pipe' : 'ignore', stdout ? 'pipe' : 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (c) => { if (err.length < 2000) err += c.toString(); });
    child.on('error', reject);
    const done = new Promise((res) => child.on('close', res));
    const piping = [];
    if (stdout) piping.push(pipeline(child.stdout, stdout));
    // a program that stops early closes its input; its exit code and message say why
    if (stdin) piping.push(pipeline(stdin, child.stdin).catch((e) => { if (e.code !== 'EPIPE' && e.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw e; }));
    Promise.all([done, ...piping]).then(([code]) => {
      if (code === 0) resolve();
      else reject(new Error(`${path.basename(cmd)} failed (exit ${code}): ${err.trim().split('\n').slice(0, 3).join(' ') || 'no message'}`));
    }, reject);
  });
}

/** Every regular file under dir as a path relative to it (with /), never following a link. */
function filesUnder(dir, relative = '') {
  let entries;
  try {
    entries = fs.readdirSync(path.join(dir, relative), { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT' && !relative) return [];
    throw err;
  }
  const out = [];
  for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const rel = relative ? `${relative}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...filesUnder(dir, rel));
    else if (e.isFile() && e.name !== '.gitkeep') out.push(rel);
  }
  return out;
}

/**
 * An uploaded file's bytes and time, read through one open handle, so the archive's entry is as long as what it holds
 * however the file is changed meanwhile. Null when the file is no longer there; any other error is thrown.
 */
async function readUpload(file) {
  let handle;
  try {
    handle = await fs.promises.open(file, 'r');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  try {
    const { mtime } = await handle.stat();
    return { data: await handle.readFile(), mtime };
  } finally {
    await handle.close();
  }
}

/** Removes the backups older than keepDays days (by the time in their names) and abandoned partial files. */
function prune(dir, keepDays, now) {
  const removed = [];
  const cutoff = now.getTime() - keepDays * 86400000;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const made = dateOf(name);
    const stalePart = name.endsWith('.part') && FILE_RE.test(name.slice(0, -5)) && fs.statSync(full).mtimeMs < now.getTime() - 86400000;
    if ((made && made.getTime() < cutoff) || stalePart) {
      fs.unlinkSync(full);
      removed.push(name);
    }
  }
  return removed;
}

/**
 * Makes a backup. Options (all optional; the defaults come from .env): now, dir, keepDays, database, uploadsDir.
 * Resolves { file, bytes, uploads: <number of files in it>, leftOut: <listed but gone before they were read>,
 * removed: [old backups] }.
 */
async function create({ now = new Date(), dir = config.backup.dir, keepDays = config.backup.keepDays, database = config.db.database, uploadsDir = config.uploads.rootDir } = {}) {
  const key = backupKey();
  const dump = program('MYSQLDUMP_PATH', ['mysqldump', 'mariadb-dump']);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-backup-'));
  const name = fileName(now);
  const finalPath = path.join(dir, name);
  const partPath = `${finalPath}.part`;
  try {
    // 1. the database, into a temporary file (the dump is streamed, never held in memory)
    const sqlPath = path.join(work, 'database.sql');
    await withClientOptions((opts) => run(dump, [
      `--defaults-extra-file=${opts}`, '--single-transaction', '--quick', '--skip-lock-tables', '--no-tablespaces',
      '--default-character-set=utf8mb4', '--hex-blob', database,
    ], { stdout: fs.createWriteStream(sqlPath, { mode: 0o600 }) }));
    if (!fs.statSync(sqlPath).size) throw new Error('mysqldump wrote nothing.');

    // 2. the uploaded files; a name the archive cannot hold stops the backup rather than being left out quietly
    const files = filesUnder(uploadsDir);
    files.forEach((f) => splitName(`${UPLOADS}/${f}`));

    // 3. tar -> gzip -> AES-256-GCM -> the .part file, renamed once it is whole
    const { iv, cipher } = backupCipher(key);
    fs.writeFileSync(partPath, Buffer.concat([MAGIC, iv]), { mode: 0o600 });
    const gzip = zlib.createGzip({ level: 6 });
    const written = pipeline(gzip, cipher, fs.createWriteStream(partPath, { flags: 'a' }));
    const tar = tarWriter(gzip);
    await tar.addFile('database.sql', sqlPath);
    // a file removed since the listing (a photo replaced, say) is left out and counted, not a failed night
    let uploads = 0;
    for (const f of files) {
      const upload = await readUpload(path.join(uploadsDir, f));
      if (!upload) continue;
      await tar.addBuffer(`${UPLOADS}/${f}`, upload.data, upload.mtime);
      uploads += 1;
    }
    // last, so that it counts what is in the archive
    const manifest = { format: 1, createdAt: now.toISOString(), database, uploads };
    await tar.addBuffer('manifest.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`), now);
    await tar.finish();
    gzip.end();
    await written;
    fs.appendFileSync(partPath, cipher.getAuthTag());
    fs.renameSync(partPath, finalPath);

    const removed = prune(dir, keepDays, now);
    return { file: finalPath, bytes: fs.statSync(finalPath).size, uploads, leftOut: files.length - uploads, removed };
  } catch (err) {
    fs.rmSync(partPath, { force: true });
    throw err;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Decrypts and unzips a backup into a temporary .tar; resolves { tarPath, entries, manifest, cleanup }. */
async function open(file) {
  const key = backupKey();
  const size = fs.statSync(file).size;
  const head = Buffer.alloc(MAGIC.length + IV_BYTES);
  const tag = Buffer.alloc(TAG_BYTES);
  const fd = fs.openSync(file, 'r');
  try {
    if (size < head.length + TAG_BYTES) throw new Error('This is not a backup of this system (it is too short).');
    fs.readSync(fd, head, 0, head.length, 0);
    fs.readSync(fd, tag, 0, TAG_BYTES, size - TAG_BYTES);
  } finally {
    fs.closeSync(fd);
  }
  if (!head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('This is not a backup of this system.');
  const iv = head.subarray(MAGIC.length);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-restore-'));
  const tarPath = path.join(work, 'backup.tar');
  const cleanup = () => fs.rmSync(work, { recursive: true, force: true });
  try {
    await pipeline(
      fs.createReadStream(file, { start: head.length, end: size - TAG_BYTES - 1 }),
      backupDecipher(key, iv, tag),
      zlib.createGunzip(),
      fs.createWriteStream(tarPath, { mode: 0o600 })
    );
  } catch (err) {
    cleanup();
    // a changed byte can break the unzipping before the tag is checked: the same answer
    if (/auth|unable to authenticate|header check|invalid|unexpected end/i.test(err.message)) {
      throw new Error('The backup could not be decrypted: the BACKUP_KEY is not the one it was made with, or the file was changed.');
    }
    throw err;
  }
  try {
    const entries = readEntries(tarPath);
    const m = entries.find((e) => e.name === 'manifest.json');
    if (!m || !entries.some((e) => e.name === 'database.sql')) throw new Error('The backup is incomplete (no manifest or no database).');
    const buf = Buffer.alloc(m.size);
    const tfd = fs.openSync(tarPath, 'r');
    fs.readSync(tfd, buf, 0, m.size, m.offset);
    fs.closeSync(tfd);
    return { tarPath, entries, manifest: JSON.parse(buf.toString('utf8')), cleanup };
  } catch (err) {
    cleanup();
    throw err;
  }
}

/** What a backup holds, once it is checked: its manifest and its entries' names and sizes. */
async function inspect(file) {
  const o = await open(file);
  o.cleanup();
  return { manifest: o.manifest, entries: o.entries.map(({ name, size }) => ({ name, size })) };
}

/**
 * Puts a backup back: the database into `database` (which must have no tables, unless force), and the uploaded files
 * into uploadsDir (a file already there with the same name is replaced). countTables(database) resolves the number of
 * tables the database holds (the caller asks the server).
 */
async function restore(file, { database = config.db.database, uploadsDir = config.uploads.rootDir, force = false, countTables } = {}) {
  const client = program('MYSQL_PATH', ['mysql', 'mariadb']);
  const o = await open(file);
  try {
    if (countTables && !force) {
      const n = await countTables(database);
      if (n > 0) throw new Error(`The database ${database} already has ${n} tables. Restore into a new, empty database (or add --force to load over it).`);
    }
    const bytesOf = (e) => (e.size ? fs.createReadStream(o.tarPath, { start: e.offset, end: e.offset + e.size - 1 }) : Readable.from([]));
    const sql = o.entries.find((e) => e.name === 'database.sql');
    await withClientOptions((opts) => run(client, [`--defaults-extra-file=${opts}`, '--default-character-set=utf8mb4', database], {
      stdin: bytesOf(sql),
    }));
    let uploads = 0;
    for (const e of o.entries) {
      if (!e.name.startsWith(`${UPLOADS}/`)) continue;
      splitName(e.name); // refuses a path that climbs or is absolute
      const target = path.join(uploadsDir, ...e.name.slice(UPLOADS.length + 1).split('/'));
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
      await pipeline(bytesOf(e), fs.createWriteStream(target, { mode: 0o600 }));
      uploads += 1;
    }
    return { manifest: o.manifest, database, uploads };
  } finally {
    o.cleanup();
  }
}

module.exports = { create, open, inspect, restore, prune, fileName, FILE_RE };
