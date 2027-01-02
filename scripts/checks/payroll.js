'use strict';

/*
 * The payroll rules of npm run check (docs/waves/wave-5-members.md, section 1).
 *
 *   one connection   only src/modules/payroll-source/payroll.db.js opens payroll's database: no other file reads its
 *                    settings, and no other program file makes a database connection than the ones listed
 *   named columns    nothing in src/modules/payroll-source selects * or names a sign-in column
 *   read-only copy   the register is written in src/modules/members/members.refresh.repo.js alone
 */
const OPENS = 'src/modules/payroll-source/payroll.db.js';
const SOURCE = /^src\/modules\/payroll-source\//;
const CONNECTS = [OPENS, 'src/db/index.js', 'scripts/dev/made-up-payroll.js', 'scripts/dev/demo-all.js', 'scripts/dev/payroll-rehearsal/databases.js'];
const SETTINGS = [OPENS, 'src/config/index.js', 'scripts/dev/made-up-payroll.js', 'scripts/dev/demo-all.js', 'scripts/dev/payroll-rehearsal/databases.js'];
const REGISTER = 'src/modules/members/members.refresh.repo.js';
const MIGRATION = /^src\/db\/migrations\//;
const SELF = 'scripts/checks/payroll.js';
// the one line that gives the login's own password to the driver
const OWN_LOGIN = /password: config\.payroll\.password,/g;

const applies = (file, kind) => file !== SELF && (kind === 'sql' || (kind === 'js' && /^(src\/|scripts\/|migrate\.js$)/.test(file)));

const find = (code, pattern, why) => [...code.matchAll(pattern)].map((m) => ({ index: m.index, found: m[0], why }));

function scan(file, code) {
  const out = [];
  if (!SETTINGS.includes(file)) out.push(...find(code, /\bconfig\.payroll\b|\bPAYROLL_DB_\w+/g, 'only payroll-source/payroll.db.js opens the payroll connection'));
  if (!CONNECTS.includes(file)) out.push(...find(code, /\bcreate(?:Pool|Connection|PoolCluster)\s*\(|require\(\s*['"]mysql2?(?:\/[^'"]*)?['"]\s*\)/g, 'database connections are opened in src/db and payroll-source/payroll.db.js alone'));
  if (SOURCE.test(file)) {
    const text = file === OPENS ? code.replace(OWN_LOGIN, (m) => ' '.repeat(m.length)) : code;
    out.push(...find(text, /\b(?:password\w*|token|reset_hash|reset_expires_at|force_change)\b/gi, 'a sign-in column of payroll is never named'));
    out.push(...find(text, /\bSELECT\s+(?:\w+\.)?\*/gi, 'payroll is read by named columns, never SELECT *'));
    out.push(...find(text, /\b(?:INSERT\s+(?:IGNORE\s+)?INTO|REPLACE\s+INTO|UPDATE\s+`?\w+`?\s+SET|DELETE\s+FROM|TRUNCATE|ALTER\s+TABLE|DROP\s+TABLE|CREATE\s+TABLE)\b/gi, 'payroll is only read'));
  }
  if (file !== REGISTER && !MIGRATION.test(file)) {
    out.push(...find(code, /\b(?:INSERT(?:\s+IGNORE)?\s+INTO|REPLACE\s+INTO|UPDATE|DELETE\s+(?:\w+\s+)?FROM|TRUNCATE(?:\s+TABLE)?)\s+`?(?:members|member_numbers|member_ranks|member_family)\b/gi, 'nobody edits a member: the register is written by the refresh alone (members.refresh.repo.js)'));
  }
  return out;
}

module.exports = { scan, applies };
