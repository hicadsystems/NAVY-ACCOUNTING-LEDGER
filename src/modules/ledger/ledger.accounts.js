'use strict';

const { escapeLike } = require('../../shared/request');
const { keyOf, words } = require('../../shared/service-number');

/*
 * How an account is named, in one place, for every query that shows one (a = accounts, m = main_accounts, mb = members):
 *
 *   CODE    an ordinary account's own code (1010-0001); a member's account is its control main account and the
 *           member's service number, as payroll writes it (2110-NN/1234)
 *   NAME    an ordinary account's name; for a member's account, the member's
 *   ORDER   the order of the chart: by main account, then serial, then the member's number
 *   JOIN    what the three need beside accounts a
 *
 * A member's account is found by accounts.member_id only: the number in its code is the one payroll gives today. The
 * emptied account of a record that was joined to an older one says so, beside the account that took its balance.
 */
const CODE = "COALESCE(a.code, CONCAT(m.code, '-', mb.service_number))";
const NAME = "COALESCE(a.name, IF(mb.status = 'joined', CONCAT(mb.full_name, ' (joined record)'), mb.full_name))";
const ORDER = 'm.code, a.serial, mb.number_key, a.id';
const JOIN = 'JOIN main_accounts m ON m.id = a.main_id LEFT JOIN members mb ON mb.id = a.member_id';

/**
 * What a search box finds: a part of the code, every word of the name, or a service number however it is typed.
 * { sql, params }, for queries that have JOIN.
 */
function search(q) {
  const parts = [`${CODE} LIKE ?`];
  const params = [`%${escapeLike(q)}%`];
  const names = words(q);
  if (names.length) { parts.push(`(${names.map(() => `${NAME} LIKE ?`).join(' AND ')})`); params.push(...names.map((w) => `%${escapeLike(w)}%`)); }
  const key = keyOf(q);
  if (key) { parts.push('mb.number_key LIKE ?'); params.push(`%${escapeLike(key)}%`); }
  return { sql: `(${parts.join(' OR ')})`, params };
}

/** The class of an account: the first digit of its main account. */
const CLASSES = Object.freeze({ 1: 'Assets', 2: 'Liabilities', 3: 'Capital and Reserves', 4: 'Income', 5: 'Expenses' });
const classOf = (code) => CLASSES[String(code)[0]] || '';
/** Income and expenses: the classes a year is closed on. The first as constants, the second as SQL over m (main_accounts). */
const RESULT_CLASSES = Object.freeze(['4', '5']);
const IS_RESULT = `LEFT(m.code, 1) IN (${RESULT_CLASSES.map((c) => `'${c}'`).join(', ')})`;

/**
 * Which accounts are of a fund, as SQL over a (accounts): the ordinary accounts every fund shares, except those another
 * fund alone names as its bank or trustee account, and the fund's own member accounts. The posting engine checks the
 * same thing again, line by line. Takes the fund id twice.
 */
const OF_FUND = `(a.fund_id IS NULL OR a.fund_id = ?)
       AND (NOT EXISTS (SELECT 1 FROM funds o WHERE a.id IN (o.bank_account_id, o.trustee_account_id))
            OR EXISTS (SELECT 1 FROM funds o WHERE o.id = ? AND a.id IN (o.bank_account_id, o.trustee_account_id)))`;

module.exports = { CODE, NAME, ORDER, JOIN, search, OF_FUND, CLASSES, classOf, RESULT_CLASSES, IS_RESULT };
