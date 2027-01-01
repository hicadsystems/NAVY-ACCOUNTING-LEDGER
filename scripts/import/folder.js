'use strict';

/*
 * The folder the old records are read into: given by the person, outside any repository, readable by them alone. Every file in
 * it is written for them alone too.
 */
const fs = require('fs');
const path = require('path');
const { Refusal } = require('./refusal');

const ROOT = fs.realpathSync(path.join(__dirname, '..', '..'));
const posix = process.platform !== 'win32';

const within = (dir, root) => { const r = path.relative(root, dir); return !r || (!r.startsWith(`..${path.sep}`) && r !== '..' && !path.isAbsolute(r)); };
/** The real place of a folder that may not be there yet: a link on the way is followed. */
function realOf(dir) {
  if (fs.existsSync(dir)) return fs.realpathSync(dir);
  const up = path.dirname(dir);
  return up === dir ? dir : path.join(realOf(up), path.basename(dir));
}
function assertOutside(dir) {
  const inRepository = 'That folder is inside the repository. The old records must never be there: give a folder somewhere else.';
  if (within(dir, ROOT)) throw new Refusal(inRepository);
  for (let at = dir; ; at = path.dirname(at)) {
    if (fs.existsSync(path.join(at, '.git'))) throw new Refusal(inRepository);
    if (path.dirname(at) === at) return;
  }
}

/** Opens the folder, making it when `make`. Answers { dir, write, drop, list, read, has }. */
function open(raw, { make = false } = {}) {
  if (!raw || raw.startsWith('--')) throw new Refusal('Say which folder: --folder /path/to/a/folder, outside the repository.');
  const dir = realOf(path.resolve(raw));
  assertOutside(dir);
  if (!fs.existsSync(dir)) {
    if (!make) throw new Refusal('That folder is not there. Read the old books into it first: npm run import:read.');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const s = fs.statSync(dir);
  if (!s.isDirectory()) throw new Refusal('That is a file, not a folder.');
  if (posix && (s.uid !== process.getuid() || (s.mode & 0o077))) throw new Refusal('Others on this computer can open that folder. Make it yours alone first (chmod 700), or give a new one.');

  const at = (name) => path.join(dir, name);
  function write(name, data) {
    const part = at(`.${name}.part`);
    fs.rmSync(part, { force: true });
    fs.writeFileSync(part, data, { mode: 0o600, flag: 'wx' });
    fs.renameSync(part, at(name));
    return name;
  }
  const drop = (name) => fs.rmSync(at(name), { force: true });
  return { dir, write, drop, list: () => fs.readdirSync(dir), has: (name) => fs.existsSync(at(name)), read: (name) => fs.readFileSync(at(name)) };
}

module.exports = { open };
