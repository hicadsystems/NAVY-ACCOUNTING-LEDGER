'use strict';

/*
 * The branch's commit messages (the owner's rule): no Co-Authored-By line, no session line or link, and no forbidden
 * name.
 *
 *   FORBIDDEN_WORDS="word1,word2" npm run check
 *
 * The forbidden names come only from FORBIDDEN_WORDS, comma or newline separated, matched as whole words in any
 * case: they are never written in this code. Unset, the names are not checked (the line at the end says so). The
 * commits checked are the branch's own (lib.js, CHECK_BASE to change them). A failure names the commit and the
 * line, and a forbidden word only by its place in the list.
 */
const { git, baseRef } = require('./lib');

const RULES = [
  { why: 'a Co-Authored-By line', re: /^\s*co-?authored-?by\s*:/i },
  { why: 'a session line', re: /^\s*[\w-]*session[\w-]*\s*:/i },
  { why: 'a session link', re: /https?:\/\/\S*\/session[s]?[_/-]?\w+|https?:\/\/\S*[?&]session(_id)?=/i },
];
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The problems of one message, as ['line n: why']. */
function findIn(message, words = []) {
  const wordRes = words.map((w) => new RegExp(`(?<![\\p{L}\\p{N}_])${escape(w)}(?![\\p{L}\\p{N}_])`, 'iu'));
  const problems = [];
  String(message).split(/\r?\n/).forEach((line, i) => {
    for (const r of RULES) if (r.re.test(line)) problems.push(`line ${i + 1}: ${r.why}`);
    wordRes.forEach((re, n) => { if (re.test(line)) problems.push(`line ${i + 1}: forbidden word #${n + 1} of FORBIDDEN_WORDS`); });
  });
  return problems;
}

/** { problems: ['commit sha  [commits] why'], note } */
function scan() {
  const { base, how } = baseRef();
  if (!base) return { problems: [], note: 'commits: no earlier commit to compare with' };
  const words = (process.env.FORBIDDEN_WORDS || '').split(/[,\n]/).map((w) => w.trim()).filter(Boolean);
  const commits = git(['log', '--format=%h%x00%B%x1e', `${base}..HEAD`])
    .split('\x1e')
    .map((c) => c.replace(/^\s+/, ''))
    .filter(Boolean)
    .map((c) => c.split('\0'));
  const problems = [];
  for (const [sha, body = ''] of commits) {
    for (const why of findIn(body, words)) problems.push(`commit ${sha}  [commits] ${why}: reword the message`);
  }
  const names = words.length ? `${words.length} forbidden word(s)` : 'FORBIDDEN_WORDS not set, so no names checked';
  return { problems, note: `commits: ${commits.length} commit(s) ${how}, ${names}` };
}

module.exports = { scan, findIn };
