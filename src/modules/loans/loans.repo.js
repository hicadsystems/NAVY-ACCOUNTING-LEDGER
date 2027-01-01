'use strict';

/* The register's SQL. A list takes the ids of the funds it is of; one loan is always looked for in its fund. */
const db = require('../../db');
const { escapeLike } = require('../../shared/request');
const { personColumns, personJoin } = require('../../shared/person');

const NOW = { toSqlString: () => 'NOW()' };
const JOINS = `JOIN members m ON m.id = l.member_id JOIN loan_types t ON t.id = l.type_id JOIN funds f ON f.id = l.fund_id
       LEFT JOIN ref_rank k ON k.id = m.rank_id LEFT JOIN loan_stops w ON w.waiting_loan_id = l.id`;
const COLUMNS = `l.*, m.service_number, m.full_name, m.class_code, COALESCE(k.name, m.rank_text) AS rank_name, k.code AS rank_code, k.sort_order AS rank_order, t.code AS type_code, t.name AS type_name,
       f.name AS fund_name, f.code AS fund_code, w.id AS stop_id, w.kind AS stop_kind`;

// ---- the list ----

const TABS = Object.freeze({
  approve: "l.status IN ('waiting', 'approved', 'paying')",
  progressing: "l.status = 'paid'",
  repaid: "l.status = 'repaid'",
  closed: "l.status IN ('rejected', 'reversed')",
  all: '1 = 1',
  waiting: "l.status = 'waiting'", // for the dashboard; no page has it as a tab
  stops: 'w.id IS NOT NULL',
});
const STANDING = Object.freeze({
  waiting: "l.status = 'waiting' AND l.passed = 1", failed: "l.status = 'waiting' AND l.passed = 0", approved: "l.status = 'approved'", paying: "l.status = 'paying'", paid: "l.status = 'paid'", stopped: "l.pause = 'stopped' AND l.status = 'paid'",
  retired: "l.pause = 'retired' AND l.status = 'paid'", repaid: "l.status = 'repaid'", rejected: "l.status = 'rejected'", reversed: "l.status = 'reversed'",
});

function filter(f) {
  const where = ['l.fund_id IN (?)', TABS[f.tab || 'all']];
  const params = [f.fundIds];
  if (f.standing && STANDING[f.standing]) where.push(STANDING[f.standing]);
  if (f.lent) where.push("l.status IN ('paid', 'repaid')");
  if (f.outstanding) where.push('l.owed > 0');
  if (f.typeId) { where.push('l.type_id = ?'); params.push(f.typeId); }
  if (f.batch) { where.push('l.batch = ?'); params.push(f.batch); }
  if (f.memberIds) { where.push('l.member_id IN (?)'); params.push(f.memberIds); }
  if (f.from) { where.push('l.applied_on >= ?'); params.push(f.from); }
  if (f.to) { where.push('l.applied_on <= ?'); params.push(f.to); }
  if (f.q) {
    const any = `%${escapeLike(f.q)}%`;
    where.push('(m.service_number LIKE ? OR m.number_key LIKE ? OR m.full_name LIKE ? OR l.batch LIKE ? OR l.application_number LIKE ?)');
    params.push(any, `%${escapeLike(f.q.replace(/[\s./_-]/g, '').toUpperCase()) || '\u0000'}%`, any, any, any);
  }
  return { sql: `WHERE ${where.join(' AND ')}`, params };
}

/** How many, and their sums: { n, amount, interest, total, owed }. */
async function totals(f, conn = null) {
  const { sql, params } = filter(f);
  return (await db.query(`SELECT COUNT(*) AS n, COALESCE(SUM(l.amount), 0.00) AS amount, COALESCE(SUM(l.interest), 0.00) AS interest, COALESCE(SUM(l.total), 0.00) AS total, COALESCE(SUM(l.owed), 0.00) AS owed
                            FROM loans l JOIN members m ON m.id = l.member_id ${sql}`, params, conn))[0];
}

const ORDER = Object.freeze({ newest: 'l.id DESC', oldest: 'l.id', rank: 'k.sort_order IS NULL, k.sort_order DESC, m.full_name, l.id', name: 'm.full_name, l.id' });
async function list(f, limit, offset, conn = null) {
  const { sql, params } = filter(f);
  return db.query(`SELECT ${COLUMNS} FROM loans l ${JOINS} ${sql} ORDER BY ${f.byFund ? 'f.name, l.fund_id, ' : ''}${ORDER[f.order || 'newest']} LIMIT ? OFFSET ?`, [...params, limit, offset], conn);
}

/** The loans a month may ask something of or brought something for, by name. */
const ofMonth = (fundIds, period, conn = null) => db.query(
  `SELECT ${COLUMNS} FROM loans l ${JOINS} WHERE l.fund_id IN (?) AND COALESCE(l.brought_period, l.first_period) <= ? AND (l.status = 'paid' OR (l.status = 'repaid' AND EXISTS (
       SELECT 1 FROM loan_receipt_parts p JOIN loan_receipts r ON r.id = p.receipt_id WHERE p.loan_id = l.id AND r.live_key IS NOT NULL AND r.period >= ?))) ORDER BY m.full_name, l.id`, [fundIds, period, period], conn
);

/** The figures over the register. */
async function tiles(fundIds, conn = null) {
  return (await db.query(
    `SELECT COALESCE(SUM(status = 'waiting'), 0) AS waiting, COALESCE(SUM(IF(status = 'waiting', amount, 0.00)), 0.00) AS waiting_amount,
            COALESCE(SUM(status IN ('approved', 'paying')), 0) AS approved, COALESCE(SUM(IF(status IN ('approved', 'paying'), amount, 0.00)), 0.00) AS approved_amount,
            COALESCE(SUM(status = 'paid'), 0) AS running, COALESCE(SUM(owed), 0.00) AS owed
       FROM loans WHERE fund_id IN (?)`,
    [fundIds],
    conn
  ))[0];
}
const inCredit = async (fundIds, conn = null) => (await db.query('SELECT COUNT(*) AS members, COALESCE(SUM(in_credit), 0.00) AS amount FROM loan_standings WHERE fund_id IN (?) AND in_credit > 0', [fundIds], conn))[0];
const batches = (fundIds, typeId = null, conn = null) => db.query(`SELECT DISTINCT batch FROM loans WHERE fund_id IN (?) AND batch <> '' ${typeId ? 'AND type_id = ?' : ''} ORDER BY batch DESC LIMIT 500`, [fundIds, typeId], conn).then((rows) => rows.map((r) => r.batch));

// ---- one loan ----

const PEOPLE = [['eu', 'entered_user', 'l.entered_by'], ['du', 'decided_user', 'l.decided_by']];
async function find(fundId, id, conn = null) {
  return (await db.query(
    `SELECT ${COLUMNS}, ${PEOPLE.map(([alias, as]) => personColumns(alias, as)).join(', ')} FROM loans l ${JOINS} ${PEOPLE.map(([alias, , column]) => personJoin(alias, column)).join(' ')} WHERE l.id = ? AND l.fund_id = ?`,
    [id, fundId],
    conn
  ))[0] || null;
}
const fundOf = async (id, conn = null) => (await db.query('SELECT fund_id, member_id FROM loans WHERE id = ?', [id], conn))[0] || null;
/** The row, locked to the end of the transaction. */
const lock = async (fundId, id, conn) => (await db.query('SELECT * FROM loans WHERE id = ? AND fund_id = ? FOR UPDATE', [id, fundId], conn))[0] || null;
/** These loans of the fund with whose they are, locked. */
const lockMany = (fundId, ids, conn) => db.query('SELECT l.*, m.service_number, m.full_name FROM loans l JOIN members m ON m.id = l.member_id WHERE l.fund_id = ? AND l.id IN (?) ORDER BY l.id FOR UPDATE OF l', [fundId, ids], conn);

const FIELDS = ['member_id', 'fund_id', 'type_id', 'origin', 'application_number', 'rank_id', 'applied_on', 'effective_on', 'batch', 'remarks', 'amount', 'rate', 'interest', 'total', 'months', 'monthly', 'status', 'passed', 'tests', 'entered_by', 'decided_by', 'decided_at',
  'paid_on', 'first_period', 'brought_owed', 'brought_period', 'receipts_before', 'owed', 'repaid_on', 'created_by'];
const DEFAULTS = { origin: 'entered', batch: '', remarks: '', status: 'waiting', passed: 1, owed: '0.00' };
async function insertMany(rows, conn) {
  await db.query(`INSERT INTO loans (${FIELDS.join(', ')}) VALUES ?`, [rows.map((r) => { const v = { ...DEFAULTS, created_by: r.entered_by, ...r }; return FIELDS.map((k) => v[k] ?? null); })], conn);
}
const insert = async (row, conn) => { await insertMany([row], conn); return (await db.query('SELECT id FROM loans WHERE application_number = ?', [row.application_number], conn))[0].id; };
/** Changes the row and its version. */
const update = (ids, values, conn) => db.query('UPDATE loans SET ?, version = version + 1 WHERE id IN (?)', [{ ...values, updated_at: NOW }, [ids].flat()], conn);

/** The application numbers that begin so: a second one of a month gets a number behind it. */
const numbersLike = async (starts, conn) => (starts.length ? (await db.query(`SELECT application_number FROM loans WHERE ${starts.map(() => 'application_number = ? OR application_number LIKE ?').join(' OR ')}`, starts.flatMap((s) => [s, `${escapeLike(s)}-%`]), conn)).map((r) => r.application_number) : []);

/** Which of these application numbers are taken. */
const numbersAmong = async (numbers, conn) => (numbers.length ? (await db.query('SELECT application_number FROM loans WHERE application_number IN (?)', [numbers], conn)).map((r) => r.application_number) : []);
const idsOf = (numbers, conn) => db.query('SELECT id, application_number FROM loans WHERE application_number IN (?)', [numbers], conn);

// ---- the member an application is for ----

const MEMBER = `SELECT m.id, m.service_number, m.number_key, m.full_name, m.status, m.in_payroll, m.date_left, m.exit_type, m.rank_id, COALESCE(k.name, m.rank_text) AS rank_name, k.code AS rank_code
                  FROM members m LEFT JOIN ref_rank k ON k.id = m.rank_id`;
const member = async (id, conn = null) => (await db.query(`${MEMBER} WHERE m.id = COALESCE((SELECT joined_into_id FROM members WHERE id = ?), ?)`, [id, id], conn))[0] || null;
const members = (ids, conn = null) => (ids.length ? db.query(`${MEMBER} WHERE m.id IN (?)`, [ids], conn) : []);
/** What these members still owe, in every fund: [{ id, member_id, application_number, type_name, fund_name, owed }]. */
const owing = (memberIds, conn = null) => (memberIds.length ? db.query(
  `SELECT l.id, l.member_id, l.application_number, l.owed, t.name AS type_name, f.name AS fund_name FROM loans l JOIN loan_types t ON t.id = l.type_id JOIN funds f ON f.id = l.fund_id
    WHERE l.member_id IN (?) AND l.status = 'paid' ORDER BY l.paid_on, l.id`, [memberIds], conn
) : []);
/** Which of these members are in a batch of a type already, but for one loan. */
const inBatch = async (typeId, batch, memberIds, exceptId = 0, conn = null) => (batch && memberIds.length ? (await db.query("SELECT member_id FROM loans WHERE member_id IN (?) AND type_id = ? AND batch = ? AND id <> ? AND status NOT IN ('rejected', 'reversed')", [memberIds, typeId, batch, exceptId], conn)).map((r) => r.member_id) : []);

// ---- what came, and when it is due ----

const PARTS = `FROM loan_receipt_parts p JOIN loan_receipts r ON r.id = p.receipt_id WHERE r.live_key IS NOT NULL`;
/** What came of these loans, by month: [{ loan_id, period, amount }]. */
const byMonth = (loanIds, conn = null) => (loanIds.length ? db.query(`SELECT p.loan_id, r.period, SUM(p.amount) AS amount ${PARTS} AND p.loan_id IN (?) GROUP BY p.loan_id, r.period`, [loanIds], conn) : []);
/** Of every loan of the funds: what came before a month and in it, and in it from payroll: [{ loan_id, before, now, payroll }]. */
const aroundMonth = (fundIds, period, conn = null) => db.query(
  `SELECT p.loan_id, SUM(IF(r.period < ?, p.amount, 0.00)) AS before_it, SUM(IF(r.period = ?, p.amount, 0.00)) AS in_it, SUM(IF(r.period = ? AND r.kind = 'payroll', p.amount, 0.00)) AS by_payroll
     ${PARTS} AND r.fund_id IN (?) AND r.period <= ? AND p.loan_id IS NOT NULL GROUP BY p.loan_id`,
  [period, period, period, fundIds, period],
  conn
);
/** What came in a year of each loan. */
const inYear = (fundIds, year, conn = null) => db.query(`SELECT p.loan_id, SUM(p.amount) AS amount ${PARTS} AND r.fund_id IN (?) AND r.period BETWEEN ? AND ? AND p.loan_id IS NOT NULL GROUP BY p.loan_id`, [fundIds, `${year}01`, `${year}12`], conn);
/** What came in a month above everything the member owed, and was not taken up by a later loan; what was refunded of it since is in it: [{ fund_id, fund_name, member_id, service_number, full_name, class_code, amount }]. */
const above = (fundIds, period, conn = null) => db.query(
  `SELECT r.fund_id, f.name AS fund_name, r.member_id, m.service_number, m.full_name, m.class_code, SUM(p.amount) AS amount
     FROM (SELECT receipt_id, amount FROM loan_receipt_parts WHERE loan_id IS NULL UNION ALL SELECT receipt_id, amount FROM loan_refund_parts WHERE reversed_at IS NULL) p
     JOIN loan_receipts r ON r.id = p.receipt_id JOIN members m ON m.id = r.member_id JOIN funds f ON f.id = r.fund_id WHERE r.live_key IS NOT NULL AND r.fund_id IN (?) AND r.period = ?
    GROUP BY r.fund_id, f.name, r.member_id, m.service_number, m.full_name, m.class_code`, [fundIds, period], conn
);

/** The money received on a loan, each with the document it was posted by. */
const receiptsOf = (loanId, conn = null) => db.query(
  `SELECT r.id, r.kind, r.period, r.received_on, r.amount AS whole, r.reversed_at, p.amount, r.repayment_id, r.source_key, d.id AS document_id, d.number AS document_number, d.document_date, n.reference, n.version AS repayment_version, n.item_count, n.reversal_by,
          (SELECT GROUP_CONCAT(CONCAT(c.code, ' ', c.amount) ORDER BY c.code SEPARATOR ', ') FROM loan_receipt_codes c WHERE c.receipt_id = r.id) AS codes
     FROM loan_receipt_parts p JOIN loan_receipts r ON r.id = p.receipt_id LEFT JOIN loan_repayments n ON n.id = r.repayment_id
     LEFT JOIN documents d ON d.id = COALESCE(r.document_id, n.document_id, (SELECT g.document_id FROM payroll_postings g WHERE g.source_key = r.source_key AND r.kind = 'payroll' ORDER BY g.id DESC LIMIT 1))
    WHERE p.loan_id = ? AND r.live_key IS NOT NULL ORDER BY r.period, r.id`,
  [loanId],
  conn
);

/** Whether anything came of a loan since it was paid out, which keeps its payment from being reversed. */
const repaidOn = async (loanId, conn = null) => (await db.query('SELECT 1 FROM loan_receipt_parts p JOIN loan_receipts r ON r.id = p.receipt_id AND r.live_key IS NOT NULL JOIN loans l ON l.id = p.loan_id WHERE l.id = ? AND p.receipt_id > COALESCE(l.receipts_before, 0) LIMIT 1', [loanId], conn)).length > 0;
/** The documents of a loan: its pay-out, what was received of it, and the reversal of each. */
const postingsOf = (loanId, conn = null) => db.query(
  `SELECT d.id, d.number, d.kind, d.document_date AS date, d.narration, d.status, d.total_debit AS amount FROM documents d WHERE d.id IN (
       SELECT y.document_id FROM loan_payment_items i JOIN loan_payments y ON y.id = i.payment_id WHERE i.loan_id = ? AND y.document_id IS NOT NULL UNION SELECT y.reversal_document_id FROM loan_payment_items i JOIN loan_payments y ON y.id = i.payment_id WHERE i.loan_id = ? AND y.reversal_document_id IS NOT NULL
       UNION SELECT COALESCE(r.document_id, n.document_id, g.document_id) FROM loan_receipt_parts p JOIN loan_receipts r ON r.id = p.receipt_id LEFT JOIN loan_repayments n ON n.id = r.repayment_id LEFT JOIN payroll_postings g ON g.source_key = r.source_key AND g.reversal_document_id IS NULL WHERE p.loan_id = ?
       UNION SELECT n.document_id FROM loan_repayment_items i JOIN loan_repayments n ON n.id = i.repayment_id WHERE i.loan_id = ? AND n.document_id IS NOT NULL UNION SELECT n.reversal_document_id FROM loan_repayment_items i JOIN loan_repayments n ON n.id = i.repayment_id WHERE i.loan_id = ? AND n.reversal_document_id IS NOT NULL)
    ORDER BY d.document_date, d.id LIMIT 200`, [loanId, loanId, loanId, loanId, loanId], conn
);
const creditOf = (fundIds, memberId, conn = null) => db.query('SELECT s.fund_id, s.in_credit, f.name AS fund_name FROM loan_standings s JOIN funds f ON f.id = s.fund_id WHERE s.fund_id IN (?) AND s.member_id = ? AND s.in_credit > 0', [fundIds, memberId], conn);

// ---- stopping and starting ----

const STOP_PEOPLE = [['eu', 'entered_user', 's.entered_by'], ['du', 'decided_user', 's.decided_by']];
const stopsOf = (loanId, conn = null) => db.query(
  `SELECT s.*, ${STOP_PEOPLE.map(([alias, as]) => personColumns(alias, as)).join(', ')} FROM loan_stops s ${STOP_PEOPLE.map(([alias, , column]) => personJoin(alias, column)).join(' ')} WHERE s.loan_id = ? ORDER BY s.id`, [loanId], conn
);
const lockStop = async (loanId, conn) => (await db.query('SELECT * FROM loan_stops WHERE waiting_loan_id = ? FOR UPDATE', [loanId], conn))[0] || null;
const insertStop = async (row, conn) => (await db.query('INSERT INTO loan_stops SET ?', [{ ...row, waiting_loan_id: row.loan_id, created_by: row.entered_by }], conn)).insertId;
const decideStop = (id, { status, by, reason = null }, conn) => db.query('UPDATE loan_stops SET status = ?, decided_by = ?, decided_at = NOW(), reason = ?, waiting_loan_id = NULL WHERE id = ?', [status, by, reason, id], conn);

// ---- what waits, and what the audit trail says of a loan ----

const waitingCounts = async (fundIds, conn = null) => (await db.query(
  `SELECT (SELECT COUNT(*) FROM loans WHERE fund_id IN (?) AND status = 'waiting') AS applications, (SELECT COUNT(*) FROM loan_payments WHERE fund_id IN (?) AND (status = 'waiting' OR (status = 'posted' AND reversal_by IS NOT NULL))) AS payments,
          (SELECT COUNT(*) FROM loan_repayments WHERE fund_id IN (?) AND (status = 'waiting' OR (status = 'posted' AND reversal_by IS NOT NULL))) AS repayments,
          (SELECT COUNT(*) FROM loan_refunds WHERE fund_id IN (?) AND (status = 'waiting' OR (status = 'posted' AND reversal_by IS NOT NULL))) AS refunds,
          (SELECT COUNT(*) FROM loan_stops s JOIN loans l ON l.id = s.waiting_loan_id WHERE l.fund_id IN (?)) AS stops`,
  [fundIds, fundIds, fundIds, fundIds, fundIds],
  conn
))[0];

/** Who entered each application and each stop that waits: [{ kind: 'loan'|'stop', id: the loan's, entered_user... }]. */
const enteredBy = (fundId, conn = null) => db.query(
  `SELECT 'loan' AS kind, l.id, ${personColumns('eu', 'entered_user')} FROM loans l ${personJoin('eu', 'l.entered_by')} WHERE l.fund_id = ? AND l.status = 'waiting'
    UNION ALL SELECT 'stop', l.id, ${personColumns('eu', 'entered_user')} FROM loan_stops s JOIN loans l ON l.id = s.waiting_loan_id ${personJoin('eu', 's.entered_by')} WHERE l.fund_id = ?`, [fundId, fundId], conn
);

// ---- the check: the register against the ledger ----

/** Every member's loan account of these funds with what the register has on it: [{ fund_id, fund_name, account_id, member_id, service_number, owed, in_credit }]. */
const accounts = (fundIds, conn = null) => db.query(
  `SELECT f.id AS fund_id, f.name AS fund_name, a.id AS account_id, k.code AS main_code, m.id AS member_id, m.service_number, m.full_name, COALESCE(o.owed, 0.00) AS owed, COALESCE(s.in_credit, 0.00) AS in_credit
     FROM funds f JOIN accounts a ON a.fund_id = f.id AND a.main_id = f.loan_main_id JOIN members m ON m.id = a.member_id
     JOIN main_accounts k ON k.id = f.loan_main_id
     LEFT JOIN (SELECT fund_id, member_id, SUM(owed) AS owed FROM loans WHERE status = 'paid' GROUP BY fund_id, member_id) o ON o.fund_id = f.id AND o.member_id = a.member_id
     LEFT JOIN loan_standings s ON s.fund_id = f.id AND s.member_id = a.member_id
    WHERE f.id IN (?) ORDER BY f.name, m.number_key, a.id`,
  [fundIds],
  conn
);
/** Loans owed by a member who has no loan account open in the fund, which cannot be. */
const withoutAccount = (fundIds, conn = null) => db.query(
  `SELECT f.name AS fund_name, m.service_number, l.application_number, l.owed FROM loans l JOIN funds f ON f.id = l.fund_id JOIN members m ON m.id = l.member_id
    WHERE l.fund_id IN (?) AND l.owed > 0 AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.fund_id = f.id AND a.main_id = f.loan_main_id AND a.member_id = l.member_id) ORDER BY f.name, l.id LIMIT 200`, [fundIds], conn
);
/** Loans whose own story does not come to what they owe, receipts not divided whole, and payments, repayments and refunds whose document is not as they say. */
const broken = (fundIds, conn = null) => db.query(
  `SELECT f.name AS fund_name, l.application_number AS what, CONCAT('the register has ', l.owed, ' owed, and what was lent and received comes to ', COALESCE(l.brought_owed, l.total) - COALESCE(t.came, 0.00)) AS says
     FROM loans l JOIN funds f ON f.id = l.fund_id LEFT JOIN (SELECT p.loan_id, SUM(p.amount) AS came ${PARTS} GROUP BY p.loan_id) t ON t.loan_id = l.id
    WHERE l.fund_id IN (?) AND l.status IN ('paid', 'repaid') AND l.owed <> COALESCE(l.brought_owed, l.total) - COALESCE(t.came, 0.00)
   UNION ALL
   SELECT f.name, r.source_key, CONCAT('the receipt of ', r.amount, ' is divided into ', COALESCE(t.divided, 0.00) + COALESCE(g.given, 0.00)) FROM loan_receipts r JOIN funds f ON f.id = r.fund_id
     LEFT JOIN (SELECT receipt_id, SUM(amount) AS divided FROM loan_receipt_parts GROUP BY receipt_id) t ON t.receipt_id = r.id LEFT JOIN (SELECT receipt_id, SUM(amount) AS given FROM loan_refund_parts WHERE reversed_at IS NULL GROUP BY receipt_id) g ON g.receipt_id = r.id
    WHERE r.fund_id IN (?) AND r.live_key IS NOT NULL AND r.amount <> COALESCE(t.divided, 0.00) + COALESCE(g.given, 0.00)
   UNION ALL
   SELECT f.name, y.label, 'its document is not as the register has it' FROM loan_payments y JOIN funds f ON f.id = y.fund_id LEFT JOIN documents d ON d.id = y.document_id
    WHERE y.fund_id IN (?) AND y.document_id IS NOT NULL AND NOT (d.fund_id = y.fund_id AND d.status = y.status AND d.total_debit = y.amount + y.interest)
   UNION ALL
   SELECT f.name, y.reference, 'its document is not as the register has it' FROM loan_repayments y JOIN funds f ON f.id = y.fund_id LEFT JOIN documents d ON d.id = y.document_id
    WHERE y.fund_id IN (?) AND y.document_id IS NOT NULL AND NOT (d.fund_id = y.fund_id AND d.status = y.status AND d.total_debit = y.amount)
   UNION ALL
   SELECT f.name, CONCAT('the refund of ', y.amount, ' to ', y.label), 'its document is not as the register has it' FROM loan_refunds y JOIN funds f ON f.id = y.fund_id LEFT JOIN documents d ON d.id = y.document_id
    WHERE y.fund_id IN (?) AND y.document_id IS NOT NULL AND NOT (d.fund_id = y.fund_id AND d.status = y.status AND d.total_debit = y.amount)
   UNION ALL
   SELECT f.name, CONCAT('the refund of ', y.amount, ' to ', y.label), CONCAT('what it was taken from comes to ', COALESCE(SUM(IF(r.live_key IS NULL, 0.00, x.amount)), 0.00)) FROM loan_refunds y JOIN funds f ON f.id = y.fund_id
     LEFT JOIN loan_refund_parts x ON x.refund_id = y.id AND x.reversed_at IS NULL LEFT JOIN loan_receipts r ON r.id = x.receipt_id
    WHERE y.fund_id IN (?) GROUP BY y.id, f.name, y.amount, y.label, y.status HAVING COALESCE(SUM(IF(r.live_key IS NULL, 0.00, x.amount)), 0.00) <> IF(y.status = 'posted', y.amount, 0.00)
   LIMIT 200`,
  [fundIds, fundIds, fundIds, fundIds, fundIds, fundIds],
  conn
);

module.exports = {
  NOW, TABS, STANDING, totals, list, tiles, inCredit, batches, find, fundOf, lock, lockMany, insert, insertMany, update, numbersLike, numbersAmong, idsOf, member, members, owing, inBatch, byMonth, aroundMonth, inYear, above, ofMonth, receiptsOf, repaidOn, postingsOf, creditOf,
  stopsOf, lockStop, insertStop, decideStop, waitingCounts, enteredBy, accounts, withoutAccount, broken,
};
