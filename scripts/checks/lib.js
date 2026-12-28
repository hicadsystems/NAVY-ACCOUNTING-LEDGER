'use strict';

/*
 * What the secrets and commit checks share: git, and the range a branch is checked over. Plain Node and git only.
 *
 * The range: the branch's own commits, from where it left main to HEAD.
 *   CHECK_BASE=<ref>    checks from that ref instead (for example CHECK_BASE=HEAD~3)
 *   on main itself (where the branch's own commits are none) the range is the last commit: HEAD's first parent
 */
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const MAIN = 'main';

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

function tryGit(args) {
  try { return git(args).trim(); } catch (_) { return ''; }
}

/** The main to compare with: origin's when it is there, the local branch otherwise. */
function mainRef() {
  if (tryGit(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${MAIN}`])) return `origin/${MAIN}`;
  if (tryGit(['rev-parse', '--verify', '--quiet', `refs/heads/${MAIN}`])) return MAIN;
  return '';
}

/** The commit the branch is checked from: { base, how }. base is '' when there is nothing to compare with. */
function baseRef() {
  if (process.env.CHECK_BASE) return { base: process.env.CHECK_BASE, how: `CHECK_BASE=${process.env.CHECK_BASE}` };
  const main = mainRef();
  if (tryGit(['rev-parse', '--abbrev-ref', 'HEAD']) !== MAIN && main) {
    const mb = tryGit(['merge-base', 'HEAD', main]);
    if (mb) return { base: mb, how: `since the branch left ${main}` };
  }
  const parent = tryGit(['rev-parse', '--verify', '--quiet', 'HEAD^1']);
  return parent ? { base: parent, how: 'the last commit' } : { base: '', how: 'no earlier commit' };
}

module.exports = { ROOT, git, tryGit, baseRef };
