'use strict';

/*
 * The ledger rule of npm run check: one way in to the journal and the balances (docs/PLAN.md section 4).
 *
 *   outside src/modules/ledger   no file names the journal, balance or source key tables, to write or to read:
 *                                everything goes through ledger.api.js
 *   migrations                   may create, alter and drop them, and refer to them in a foreign key; never INSERT,
 *                                UPDATE, DELETE, REPLACE or TRUNCATE them
 *   inside src/modules/ledger    no UPDATE, DELETE, REPLACE or TRUNCATE of journal_entries or journal_lines, and the
 *                                writes to any of the tables are in ledger.repo.js alone
 *
 * scan(file, code) takes the text with its comments blanked and answers [{ index, found, why }]; index is the place
 * in the text. It covers src/, scripts/, migrate.js and every .sql file. tests/ is not covered: the tests put a wrong
 * row in by hand to see ledger:check find it.
 */
const TABLES = 'journal_entries|journal_lines|account_balances|ledger_source_keys';
const NAME = `\`?(?:${TABLES})\\b\`?`;
const MODULE = /^src\/modules\/ledger\//;
const REPO = 'src/modules/ledger/ledger.repo.js';
const MIGRATION = /^src\/db\/migrations\//;
const SELF = 'scripts/checks/ledger.js';

// the words that write, with what may stand between them and the table's name
const WRITES = `(?:INSERT(?:\\s+(?:LOW_PRIORITY|DELAYED|HIGH_PRIORITY|IGNORE))*(?:\\s+INTO)?|REPLACE(?:\\s+(?:LOW_PRIORITY|DELAYED))*(?:\\s+INTO)?|UPDATE(?:\\s+(?:LOW_PRIORITY|IGNORE))*|DELETE(?:\\s+(?:LOW_PRIORITY|QUICK|IGNORE))*(?:\\s+[\\w.,*\`\\s]+?)??\\s+FROM|TRUNCATE(?:\\s+TABLE)?|LOAD\\s+DATA[^;]*?INTO\\s+TABLE)\\s+`;
const JOURNAL = '`?(?:journal_entries|journal_lines)\\b`?';

const applies = (file, kind) => file !== SELF && (kind === 'sql' || (kind === 'js' && /^(src\/|scripts\/|migrate\.js$)/.test(file)));

function find(code, pattern, why) {
  return [...code.matchAll(new RegExp(pattern, 'gi'))].map((m) => ({ index: m.index, found: m[0], why }));
}

function scan(file, code) {
  if (MODULE.test(file)) {
    const out = find(code, `(?:UPDATE|DELETE|REPLACE|TRUNCATE)\\b(?:(?!\\bFOR\\s+UPDATE\\b)[^;'"\`])*?\\s${JOURNAL}(?=\\s*(?:SET|WHERE|,|$|['"\`;]|\\w+\\s+SET))`, 'a journal row is never changed or deleted: post a reversal')
      .filter((f) => !/\bSELECT\b/i.test(f.found));
    if (file !== REPO) out.push(...find(code, WRITES + NAME, 'the journal and the balances are written in ledger.repo.js alone'));
    return out;
  }
  if (MIGRATION.test(file)) return find(code, WRITES + NAME, 'a migration makes the ledger\'s tables; it never writes their rows');
  return find(code, `\\b(?:${TABLES})\\b`, 'only src/modules/ledger touches the journal and the balances: use ledger.api.js');
}

module.exports = { scan, applies };
