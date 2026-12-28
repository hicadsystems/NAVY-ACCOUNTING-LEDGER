'use strict';

/*
 * A secret scan of the branch's changes: a real key or password is never committed.
 *
 * Reads the lines the branch adds (from where it left main to the working files, committed or not, and files Git
 * does not track yet; CHECK_BASE to change the start) and reports anything that looks like a credential:
 *   - everywhere: a private key block; a key file's body; a provider token (GitHub, AWS, Slack, Stripe, Google,
 *     "sk-" API keys); a JSON Web Token; a URL carrying a password;
 *   - outside tests/, the demo seeds and docs/design/ (their values are invented): a 64-hex string (the shape of the
 *     encryption and backup keys); a quoted value given to a password, secret, token or key name; in a .env-style
 *     file, a value for such a name that is not an obvious placeholder.
 * A finding names the file, the line and the kind; the value itself is never printed.
 * package-lock.json is not scanned (its hashes are not secrets).
 */
const fs = require('fs');
const path = require('path');
const { ROOT, git, baseRef } = require('./lib');

const PLACEHOLDER = /^(|change_?me|changeme|replace[-_].*|your[-_].*|example.*|xxx+|\*+|<[^>]*>|\$\{[^}]*\}|\{\{[^}]*\}\}|process\.env.*|password|secret|redacted|dummy|test|none|null|undefined|false|true)$/i;
const SENSITIVE_NAME = '(?:[A-Za-z0-9_]*(?:password|passwd|pwd|secret|token|api[_-]?key|private[_-]?key|access[_-]?key|backup[_-]?key|encryption[_-]?key(?:_\\d+)?|client[_-]?secret))';

const ALWAYS = [
  { why: 'a private key', re: /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----/ },
  { why: 'an encryption key file', re: /"keys"\s*:\s*\{\s*"\d+"\s*:\s*"[0-9a-f]{64}"/i },
  { why: 'a GitHub token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b/ },
  { why: 'an AWS access key', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { why: 'a Slack token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { why: 'a Stripe key', re: /\b[rs]k_live_[A-Za-z0-9]{16,}/ },
  { why: 'a Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { why: 'an API key', re: /\bsk-(?:[A-Za-z0-9]+-)*[A-Za-z0-9_]{24,}/ },
  { why: 'a JSON Web Token', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { why: 'a URL with a password', re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/'"`]+:([^\s@/'"`]{3,})@/i, value: 1 },
];
const OUTSIDE_TESTS = [
  { why: 'a 64-hex key', re: /(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/i },
  { why: 'a hard-coded credential', re: new RegExp(`(?<![\\w-])${SENSITIVE_NAME}\\b["']?\\s*[:=]\\s*(['"\`])([^'"\`\\s#.][^'"\`\\s]{7,})\\1`, 'i'), value: 2, strong: true },
];
const ENV_LINE = new RegExp(`^\\s*(?:export\\s+)?${SENSITIVE_NAME}\\s*=\\s*['"]?([^'"#\\s]*)`, 'i');

// a value worth flagging: at least two of lower case, upper case, digits and symbols (not a word or a version)
const looksSecret = (v) => [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(v)).length >= 2 && !/^[\^~>=<]?\d+(\.\d+)*/.test(v);
const INVENTED = /^(tests\/|docs\/design\/|src\/db\/seeds\/[^/]*_demo_)/;
const LOCK = 'package-lock.json';

/** The kind of secret a line of `file` holds, or null. */
function findIn(file, text) {
  const invented = INVENTED.test(file);
  for (const r of invented ? ALWAYS : [...ALWAYS, ...OUTSIDE_TESTS]) {
    const m = text.match(r.re);
    if (m && !(r.value && PLACEHOLDER.test(m[r.value])) && !(r.strong && !looksSecret(m[r.value]))) return r.why;
  }
  if (!invented && /(^|\/)\.env(\.[^/]*)?$/.test(file)) {
    const m = text.match(ENV_LINE);
    if (m && !PLACEHOLDER.test(m[1])) return 'a value for a secret setting (leave it empty or a placeholder)';
  }
  return null;
}

/** [file, line number, text] for every line the branch adds. */
function addedLines(base) {
  const out = [];
  const diff = git(['diff', '--unified=0', '--no-color', '--no-ext-diff', '--diff-filter=AMR', base, '--', '.', `:(exclude)${LOCK}`]);
  let file = '';
  let lineNo = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) { file = line.slice(4).replace(/^b\//, ''); continue; }
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) { lineNo = Number.parseInt(hunk[1], 10); continue; }
    if (!line.startsWith('+')) continue;
    out.push([file, lineNo, line.slice(1)]);
    lineNo += 1;
  }
  for (const name of git(['ls-files', '--others', '--exclude-standard', '-z']).split('\0').filter((f) => f && f !== LOCK)) {
    const full = path.join(ROOT, name);
    const raw = fs.statSync(full).size < 4 * 1024 * 1024 ? fs.readFileSync(full) : Buffer.alloc(0);
    if (raw.includes(0)) continue; // a binary file
    raw.toString('utf8').split('\n').forEach((text, i) => out.push([name, i + 1, text]));
  }
  return out;
}

/** { problems: ['file:line  [secrets] why'], note } */
function scan() {
  const { base, how } = baseRef();
  if (!base) return { problems: [], note: 'secrets: no earlier commit to compare with' };
  const lines = addedLines(base);
  const problems = [];
  for (const [file, lineNo, text] of lines) {
    const why = findIn(file, text);
    if (why) problems.push(`${file}:${lineNo}  [secrets] ${why}: remove it, rewrite the commit that added it and change the credential`);
  }
  return { problems, note: `secrets: ${lines.length} added line(s), ${how}` };
}

module.exports = { scan, findIn };
