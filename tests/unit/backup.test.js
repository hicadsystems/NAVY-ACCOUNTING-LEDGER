'use strict';

/*
 * The backup while files are removed and changed under it. mysqldump and mysql are stand-ins (two small shell
 * scripts), so no database is needed; the archive, its encryption and the restore of the files are the real ones.
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-backup-test-'));
const script = (name, body) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o700 });
  return file;
};
process.env.NODE_ENV = 'test';
process.env.BACKUP_KEY = crypto.randomBytes(32).toString('hex');
process.env.MYSQLDUMP_PATH = script('dump', 'echo "-- a dump"');
process.env.MYSQL_PATH = script('load', 'cat > /dev/null');

const test = require('node:test');
const assert = require('node:assert/strict');
const backup = require('../../src/shared/backup');

test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const FILES = { 'a.txt': 'first file', 'photos/b.jpg': 'the second, a photo', 'z.bin': 'the last file' };

/** A new upload folder holding FILES, and a new backup folder. */
function folders() {
  const root = fs.mkdtempSync(path.join(dir, 'run-'));
  const uploadsDir = path.join(root, 'uploads');
  for (const [name, content] of Object.entries(FILES)) {
    fs.mkdirSync(path.dirname(path.join(uploadsDir, name)), { recursive: true });
    fs.writeFileSync(path.join(uploadsDir, name), content);
  }
  return { uploadsDir, dir: path.join(root, 'backups'), restored: path.join(root, 'restored') };
}

/** Runs `before(file)` when the backup opens the photo, and `during(file)` between its sizing and its reading. */
function meddle(t, { before, during }) {
  const open = fs.promises.open;
  t.mock.method(fs.promises, 'open', async (file, ...rest) => {
    const photo = String(file).endsWith('b.jpg');
    if (photo && before) before(file);
    const handle = await open(file, ...rest);
    if (photo && during) {
      const stat = handle.stat.bind(handle);
      handle.stat = async () => { const s = await stat(); during(file); return s; };
    }
    return handle;
  });
}

/** Makes the backup, then checks that it opens, that its count is true and that a restore gives these files. */
async function backsUp(at, expected) {
  const made = await backup.create({ dir: at.dir, uploadsDir: at.uploadsDir });
  const { manifest, entries } = await backup.inspect(made.file);
  const names = entries.map((e) => e.name).filter((n) => n.startsWith('uploads/')).map((n) => n.slice(8));
  assert.deepEqual(names, Object.keys(expected));
  assert.equal(manifest.uploads, names.length, 'the count --check gives is what is in the archive');
  assert.equal(made.uploads, names.length);
  const back = await backup.restore(made.file, { uploadsDir: at.restored });
  assert.equal(back.uploads, manifest.uploads, 'and what a restore puts back');
  for (const [name, content] of Object.entries(expected)) {
    assert.equal(fs.readFileSync(path.join(at.restored, name), 'utf8'), content, name);
  }
  return made;
}

test('a file removed after the listing is left out and counted; the night does not fail', async (t) => {
  meddle(t, { before: (file) => fs.unlinkSync(file) });
  const { 'photos/b.jpg': gone, ...rest } = FILES;
  const made = await backsUp(folders(), rest);
  assert.equal(made.leftOut, 1);
});

test('a file replaced during the run, or changed in size while read, leaves a whole archive', async (t) => {
  const longer = 'a replacement that is a good deal longer than the photo it took the place of'.repeat(20);
  for (const [what, how, content] of [
    ['replaced before it is read', { before: (file) => { fs.writeFileSync(`${file}.new`, longer); fs.renameSync(`${file}.new`, file); } }, longer],
    ['replaced while it is read', { during: (file) => { fs.writeFileSync(`${file}.new`, 'x'); fs.renameSync(`${file}.new`, file); } }, FILES['photos/b.jpg']],
    ['cut short while it is read', { during: (file) => fs.truncateSync(file, 3) }, 'the'],
  ]) {
    await t.test(what, async (st) => {
      meddle(st, how);
      const made = await backsUp(folders(), { 'a.txt': FILES['a.txt'], 'photos/b.jpg': content, 'z.bin': FILES['z.bin'] });
      assert.equal(made.leftOut, 0);
    });
  }
  await t.test('grown while it is read', async (st) => {
    meddle(st, { during: (file) => fs.appendFileSync(file, longer) });
    const at = folders();
    const made = await backup.create({ dir: at.dir, uploadsDir: at.uploadsDir });
    await backup.restore(made.file, { uploadsDir: at.restored });
    // as much of it as was there at one moment, and the entries after it unharmed
    assert.ok(`${FILES['photos/b.jpg']}${longer}`.startsWith(fs.readFileSync(path.join(at.restored, 'photos', 'b.jpg'), 'utf8')));
    assert.equal(fs.readFileSync(path.join(at.restored, 'z.bin'), 'utf8'), FILES['z.bin']);
  });
});

test('any other error still fails the backup, and leaves no half-made file', async (t) => {
  const at = folders();
  meddle(t, { before: () => { throw Object.assign(new Error('permission denied'), { code: 'EACCES' }); } });
  await assert.rejects(backup.create({ dir: at.dir, uploadsDir: at.uploadsDir }), { code: 'EACCES' });
  assert.deepEqual(fs.readdirSync(at.dir), []);
});

test('the nightly job says how many were left out', () => {
  const at = folders();
  const preload = path.join(dir, 'remove-the-photo.js');
  fs.writeFileSync(preload, `
    const fs = require('fs');
    const open = fs.promises.open;
    fs.promises.open = (file, ...rest) => { if (String(file).endsWith('b.jpg')) fs.unlinkSync(file); return open(file, ...rest); };
  `);
  const run = spawnSync(process.execPath, ['-r', preload, path.join(__dirname, '..', '..', 'scripts', 'cron', 'backup.js')], {
    encoding: 'utf8', env: { ...process.env, UPLOAD_DIR: at.uploadsDir, BACKUP_DIR: at.dir },
  });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /the database, 2 uploaded files; 1 removed while it ran was left out\)\./);
});
