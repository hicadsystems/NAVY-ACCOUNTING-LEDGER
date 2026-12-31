#!/usr/bin/env node
'use strict';

/*
 * npm run check: the rules a machine can hold the code to (CONVENTIONS.md, "Checks"). It reads every file
 * Git tracks or would track, prints each breach as file:line and exits 1 when there is one.
 *
 *   sql       no stored procedure, function, trigger or view, in a .sql file or in SQL inside JavaScript
 *   money     money code never calls parseFloat, Number( or toFixed, and decimals are never read as numbers
 *   colour    the screens take their colours from the tokens: no hex value and no white
 *   inline    no inline event handler and no inline script
 *   ledger    only src/modules/ledger touches the journal and the balances, and it never changes a journal row
 *             (scripts/checks/ledger.js)
 *   payroll   only payroll-source/payroll.db.js opens payroll's database, by named columns and never a sign-in one, and
 *             only the refresh writes the member register (scripts/checks/payroll.js)
 *   names     no name of the system this app was made from
 *
 * It then runs the secrets check (scripts/checks/secrets.js: no key, token or password in what the branch adds) and
 * the commit check (scripts/checks/commits.js: no Co-Authored-By or session line in the branch's commit messages).
 *
 * Money code is every module in src/modules and every section in public/js/sections except the ones listed
 * below as holding no money, so a new module is checked without anyone adding it here; and any file that
 * uses a money helper.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const secrets = require('./checks/secrets');
const commits = require('./checks/commits');
const ledger = require('./checks/ledger');
const payroll = require('./checks/payroll');

const ROOT = path.join(__dirname, '..');

const NO_MONEY_MODULES = ['access', 'audit', 'auth', 'guide', 'lookups', 'profile', 'settings', 'tables', 'users'];
const NO_MONEY_SECTIONS = /^public\/js\/sections\/(admin-[a-z]+|app-shell|auth|guide(-[a-z]+)?|login-canvas|profile(-[a-z]+)?|static-table)\.js$/;
const MONEY_FILES = ['src/shared/money.js', 'public/js/core/money.js', 'src/templates/printouts/helpers.js'];

// written by others or built from checked files
const NOT_SCREENS = ['public/js/core/choices.js', 'public/css/output.css', 'public/assets/icons.svg'];
// documents that may name the old system: the plan, the briefs, the reports and the map of the old code; and the
// rehearsal, which drives payroll by payroll's own names of its classes, ranks and settings
const NAMES_ALLOWED_IN = /^(docs\/(PLAN|ADMIN|OPEN-QUESTIONS)\.md|docs\/(waves|legacy|reports)\/|scripts\/check\.js|scripts\/dev\/payroll-rehearsal\/)/;
// roles of this system, the navy's rank names that carry the word, and the payroll class of that name (only as
// the quoted class name itself, or after the payroll it came from; and payroll's own key of classes 1 and 2)
const ALLOWED_PHRASES = /Approving Officer|Loans Officer|School Officer|Petty Officer|Warrant Officers?|(?<=[12]: )'w?officers'|(?<=['"]|(?:Payroll|IPPIS)(?: deductions)?(?: ·|,)? )Officers(?=['",]| (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4})/g;
const BINARY = /\.(png|jpe?g|webp|gif|ico|pdf|xlsx|docx|woff2?|ttf|zip)$/i;

function listFiles() {
  return execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0')
    .filter((f) => f && fs.existsSync(path.join(ROOT, f)));
}

/*
 * The text with its comments blanked and every line kept in place, so a comment that talks about a rule is
 * not a breach of it. Strings are left as they are; a "//" inside one is not a comment.
 */
function withoutComments(text, kind) {
  const out = text.split('');
  const blank = (from, to) => { for (let i = from; i < to; i += 1) if (out[i] !== '\n') out[i] = ' '; };
  const end = (from, mark, keep) => {
    const at = text.indexOf(mark, from);
    return at < 0 ? text.length : at + (keep ? mark.length : 0);
  };
  let i = 0;
  let last = ''; // the last character that was not white space, to tell a regular expression from a division
  while (i < text.length) {
    const c = text[i];
    const two = text.slice(i, i + 2);
    if (kind === 'markup') {
      const mark = text.startsWith('<!--', i) ? '-->' : text.startsWith('{{!--', i) ? '--}}' : null;
      if (mark) { const to = end(i, mark, true); blank(i, to); i = to; } else i += 1;
      continue;
    }
    if (two === '/*') { const to = end(i + 2, '*/', true); blank(i, to); i = to; continue; }
    if ((kind === 'js' && two === '//') || (kind === 'sql' && (two === '--' || c === '#'))) {
      const to = end(i, '\n'); blank(i, to); i = to; continue;
    }
    const regex = kind === 'js' && c === '/' && (!last || '(,=:[!&|?{};+-*%<>^~'.includes(last) || /\breturn\s*$/.test(text.slice(Math.max(0, i - 8), i)));
    if (regex || ((kind === 'js' || kind === 'sql') && (c === "'" || c === '"' || c === '`')) || (kind === 'css' && (c === "'" || c === '"'))) {
      let j = i + 1;
      let inClass = false;
      for (; j < text.length; j += 1) {
        if (text[j] === '\\') { j += 1; continue; }
        if (regex && text[j] === '[') inClass = true;
        else if (regex && text[j] === ']') inClass = false;
        else if (text[j] === c && !inClass) break;
        if (text[j] === '\n' && c !== '`') break;
      }
      i = j + 1;
      last = c;
      continue;
    }
    if (!/\s/.test(c)) last = c;
    i += 1;
  }
  return out.join('');
}

const kindOf = (file) => (/\.(js|cjs|mjs)$/.test(file) ? 'js' : /\.sql$/.test(file) ? 'sql' : /\.css$/.test(file) ? 'css' : /\.(html|hbs)$/.test(file) ? 'markup' : null);

function isMoneyCode(file, code) {
  if (MONEY_FILES.includes(file)) return true;
  const mod = /^src\/modules\/([^/]+)\//.exec(file);
  if (mod && !NO_MONEY_MODULES.includes(mod[1])) return true;
  if (/^public\/js\/sections\//.test(file) && !NO_MONEY_SECTIONS.test(file)) return true;
  return /^(src|public)\//.test(file) && /(require\(|from\s+)['"][^'"]*\/money(\.js)?['"]/.test(code);
}

const RULES = [
  {
    name: 'sql',
    applies: (file, kind) => kind === 'sql' || (kind === 'js' && /^(src\/|scripts\/|migrate\.js$)/.test(file) && file !== 'scripts/check.js'),
    patterns: [
      /\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:(?:DEFINER|ALGORITHM)\s*=\s*\S+\s+|SQL\s+SECURITY\s+\w+\s+|AGGREGATE\s+)*(?:PROCEDURE|FUNCTION|TRIGGER|VIEW)\b/gi,
      /\bALTER\s+(?:PROCEDURE|FUNCTION|VIEW)\b/gi,
      /^\s*DELIMITER\b/gim,
      /\bCALL\s+`?[A-Za-z_]\w*`?\s*\(/g,
    ],
    why: 'no stored procedure, function, trigger or view: put the logic in a service and the SQL in a repo',
  },
  {
    // MariaDB's dump gives a generated column's value and MySQL refuses it, so such a backup cannot be restored
    name: 'generated',
    applies: (file, kind) => kind === 'sql' || (kind === 'js' && /^(src\/|scripts\/|migrate\.js$)/.test(file) && file !== 'scripts/check.js'),
    patterns: [
      /\bGENERATED\s+ALWAYS\b/gi,
      /\)\s*(?:VIRTUAL|STORED)\b/g,
      // the short form: a column's type straight before AS (
      /\b(?:(?:TINY|SMALL|MEDIUM|BIG)?INT|DECIMAL|NUMERIC|FLOAT|DOUBLE|CHAR|VARCHAR|TEXT|DATE|DATETIME|TIMESTAMP|TIME|YEAR|JSON|ENUM|BINARY|VARBINARY)\b(?:\s*\([^)]*\))?(?:\s+UNSIGNED)?\s+AS\s*\(/gi,
    ],
    why: 'no generated column: an ordinary one, tied to the others by a CHECK (CONVENTIONS.md, Database and migrations)',
  },
  {
    name: 'money',
    applies: (file, kind, code) => kind === 'js' && isMoneyCode(file, code),
    patterns: [/\bparseFloat\b/g, /(?<![\w$])Number\s*\(/g, /\btoFixed\b/g],
    why: 'money code works in BigInt kobo through the money helper',
  },
  {
    name: 'money',
    applies: (file, kind) => kind === 'js' && /^(src\/|migrate\.js$)/.test(file),
    patterns: [/\bdecimalNumbers\s*:\s*true\b/g],
    why: 'DECIMAL columns are read as text',
  },
  {
    name: 'colour',
    applies: (file, kind) => kind !== null && /^public\//.test(file) && !NOT_SCREENS.includes(file),
    patterns: [
      /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g,
      /(?<![\w-])white(?![\w-])/g,
      /\b(?:bg|text|border|ring|from|via|to|fill|stroke|shadow|divide|outline|decoration|accent|caret|placeholder)-white\b/g,
      /\brgba?\(\s*255[\s,]+255[\s,]+255\b/g,
    ],
    // the browser's own bars need a literal colour
    skipLine: (line) => /<meta\s+name="theme-color"/.test(line),
    why: 'use a colour token (public/css/input.css); white is the token on-fill or card',
  },
  {
    name: 'inline',
    applies: (file, kind) => (kind === 'markup' && /^(public|src)\//.test(file)) || (kind === 'js' && /^(public\/js|src)\//.test(file) && !NOT_SCREENS.includes(file)),
    patterns: [
      /<[a-zA-Z][^<>]*\son[a-z]+\s*=/g,
      /setAttribute\(\s*['"`]on[a-z]+/g,
      /<script(?![^>]*\ssrc=)[^>]*>/g,
    ],
    why: 'no inline handler or inline script: bind the event in a script file',
  },
];

// another system's database as its owner exported it, kept to be read and rehearsed with; no code of ours
const REFERENCE = /^docs\/legacy\/(payroll|ledger)-structure\//;

const problems = [];
const files = listFiles();

for (const file of files) {
  if (BINARY.test(file) || REFERENCE.test(file)) continue;
  const raw = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const lines = raw.split('\n');
  const kind = kindOf(file);
  const report = (rule, index, found, why) => problems.push(`${file}:${index + 1}  [${rule}] "${found.trim().slice(0, 60)}": ${why}`);

  if (kind) {
    const code = withoutComments(raw, kind);
    const codeLines = code.split('\n');
    for (const rule of RULES) {
      if (!rule.applies(file, kind, code)) continue;
      for (const pattern of rule.patterns) {
        for (const m of code.matchAll(pattern)) {
          const index = code.slice(0, m.index).split('\n').length - 1;
          if (rule.skipLine && rule.skipLine(codeLines[index])) continue;
          report(rule.name, index, m[0], rule.why);
        }
      }
    }
  }

  for (const [name, rule] of [['ledger', ledger], ['payroll', payroll]]) {
    if (!kind || !rule.applies(file, kind)) continue;
    const code = withoutComments(raw, kind);
    for (const b of rule.scan(file, code)) report(name, code.slice(0, b.index).split('\n').length - 1, b.found, b.why);
  }

  if (!NAMES_ALLOWED_IN.test(file)) {
    const why = 'a name from the system this app was made from';
    const bad = /navalpers|navpers|cirerms|officer/i;
    if (bad.test(file)) report('names', 0, file, why);
    lines.forEach((line, index) => {
      const found = bad.exec(line.replace(ALLOWED_PHRASES, ''));
      if (found) report('names', index, line, why);
    });
  }
}

const notes = [];
for (const check of [secrets, commits]) {
  const found = check.scan();
  problems.push(...found.problems);
  notes.push(found.note);
}
notes.forEach((n) => console.log(n));

// exitCode, not exit(): a long list piped to another program must arrive whole
if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\ncheck: ${problems.length} problem(s) in ${files.length} files`);
  process.exitCode = 1;
} else {
  console.log(`check: ${files.length} files, no problems`);
}
