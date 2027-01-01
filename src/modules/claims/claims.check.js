'use strict';

/*
 * The check of claims (npm run claims:check, and on Claim Application): every claim paid here agrees with its documents, and every loan
 * settled out of a claim with the loans module, naming any difference. It repairs nothing.
 *
 *   paid       a document in each fund its money came from, each posted; together they take what the claim was worth (what the claim
 *              debits is its whole value); whoever was paid comes to what was due, and the loans settled to what was taken off
 *   reversed   each document reversed, and each loan owed again
 *   a loan     settled from another fund: loans' own receipt holds its source key while the claim is paid, and not after
 */
const money = require('../../shared/money');
const ledger = require('../ledger/ledger.api');
const repo = require('./claims.repo');

const eq = (a, b) => money.parse(a) === money.parse(b);
const naira = (v) => money.format(money.parse(v));
const count = (v) => Number.parseInt(String(v), 10); // a count of rows, never an amount

async function check(conn = null) {
  const claims = await repo.paidForCheck(conn);
  const loans = await repo.loansOf(claims.map((c) => c.id), conn);
  const standing = new Set(await ledger.standingKeys(loans.map((l) => l.source_key), conn));
  const differences = [];
  const say = (c, text) => differences.push({ claimId: c.id, number: c.number, name: c.full_name, says: `${c.number}, ${c.full_name} ${c.service_number}: ${text}` });
  for (const c of claims) {
    const own = loans.filter((l) => l.claim_id === c.id);
    if (c.status === 'paid') {
      if (!count(c.documents)) { say(c, 'paid, and no document posted for it.'); continue; }
      if (count(c.posted_documents) !== count(c.documents)) say(c, 'paid, and one of its documents is not posted.');
      if (!eq(c.posted, c.gross)) say(c, `its documents take ${naira(c.posted)}, and the claim is worth ${naira(c.gross)}.`);
      if (!eq(c.payees, c.due)) say(c, `${naira(c.payees)} was paid to its payees, and ${naira(c.due)} was due.`);
      if (!eq(c.loans, c.deducted)) say(c, `${naira(c.loans)} of loans was settled, and ${naira(c.deducted)} was taken off.`);
      for (const l of own) {
        if (l.unsettled) say(c, `loan ${l.application_number} is owed again, though the claim is paid.`);
        else if (l.fund_name !== l.loan_fund_name && !standing.has(l.source_key)) say(c, `loan ${l.application_number} of ${l.loan_fund_name} has no receipt standing in that fund.`);
      }
    } else {
      if (count(c.standing)) say(c, 'reversed, and a document of it still stands.');
      for (const l of own) if (!l.unsettled || standing.has(l.source_key)) say(c, `reversed, and loan ${l.application_number} is still settled by it.`);
    }
  }
  return { claims: claims.length, differences };
}

module.exports = { check };
