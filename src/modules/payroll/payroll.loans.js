'use strict';

/*
 * The one place the loans join in (WP7). Until `ready` is true every line whose code is a loan repayment is listed as
 * "Waiting for loans" and is not posted. To join:
 *
 *   1. set `ready` to true: such a line is then matched like a contribution, in months being checked and, by Match Again,
 *      in months posted before (they go as a supplement);
 *   2. give `credits` the work contributions.credits.js does for contributions. It is called inside the posting's
 *      transaction, once for each fund, with one row a member (the amounts of all their loan codes of the fund added up,
 *      above zero; `codes` says what each code brought), and answers the lines that credit them:
 *
 *        credits(tx, actor, { fundId, period, classCode, sourceKey, items: [{ memberId, amount, codes: [{ code, amount }] }] })
 *          -> { lines: [{ accountId, debit: '0.00', credit, memo }], total }
 *
 *      A repayment counts while the ledger holds `sourceKey` (ledger.standingKeys): a reversed month frees it.
 *
 * The trustee line, the document, the source key, the preview and the reversal are payroll's and stay as they are.
 */
module.exports = {
  ready: false,
  async credits() { throw new Error('Loans have not joined the payroll link yet.'); },
};
