'use strict';

/*
 * What every other module calls. Nothing outside src/modules/ledger reads or writes the journal, the balances or the
 * source keys by itself, and npm run check holds the code to it.
 *
 * Posting. A module posts at the moment a second person approves, inside one transaction with its own record:
 *
 *   const ledger = require('../ledger/ledger.api');
 *
 *   await ledger.transaction(async (tx) => {
 *     const loan = await repo.lock(id, tx.connection);             // 1. your own row first, FOR UPDATE
 *     if (loan.status !== 'waiting') throw conflict(...);
 *     const number = await ledger.nextNumber(tx, { fundId, kind: 'payment', date });
 *     const done = await ledger.post(tx, req.actor, {              // 2. req.actor is who approves
 *       fundId, date: '2026-12-10', kind: 'payment', number,
 *       reference: 'CHQ 000123', narration: 'Welfare loan',
 *       sourceKey: `loan:${loan.id}`,                              // what makes it impossible to post twice
 *       enteredBy: loan.entered_by, changedBy: loan.changed_by,    // neither may be who approves
 *       lines: [{ accountId, debit: '250000.00' }, { accountId: bankId, credit: '250000.00', memo: '' }],
 *     });
 *     if (!done.posted) throw conflict(`Already posted as ${done.number}.`);
 *     await repo.markPosted(loan.id, done.entryId, tx.connection); // 3. your row says so, in the same transaction
 *   });
 *
 *   transaction(work)         one transaction; run again from the start when MySQL breaks a deadlock, so `work` changes
 *                             only the database (no mail, no file)
 *   post(tx, actor, entry)    { posted: true, entryId, number }, or { posted: false, entryId, number } naming the
 *                             standing entry that holds the source key: nothing was posted then. Throws, and leaves
 *                             nothing of itself, when: fewer than two lines; a line without exactly one side above
 *                             zero; debits not equal to credits; an account missing, inactive or of another fund; the
 *                             month of the date not open; the approver entered or changed it
 *   reverse(tx, actor, { fundId, entryId, date, number, reason, enteredBy, changedBy })
 *                             the opposite entry, linked. Once per entry; a reversal cannot be reversed. The original's
 *                             source key is free from the same moment, so the thing can be posted again
 *   nextNumber(tx, { fundId, kind, date })    the document number: receipt, payment, journal, opening, payroll, investment,
 *                             closing, school, claim
 *   holdOpenPeriod(tx, fundId, period)        keeps the month open to the end of the transaction, or throws
 *
 * Source keys: <module>:<what it is>, for example `document:41`, `payroll:NVP:3:202612`. A key is one for the
 * whole ledger, so name the fund in it when the same thing posts to several funds. `reversal:` is the engine's own.
 *
 * Closing a year. The one entry that takes a fund's income and expenses to its Surplus Account is of kind 'closing', dated 31 December,
 * with the key yearKey(fundId, year); a reversal of it is of the same kind and in the same month. Whatever adds up income and expenses says
 * which it wants: incomeAndExpenses always leaves such entries out, movementsBy... with withoutClosings; every balance has them in.
 *
 * Member accounts:
 *   openMemberAccount(tx, actor, { fundId, memberId, type })  { accountId, opened }; type 'contribution' or 'loan'
 *   openMemberAccounts(tx, actor, { fundId, memberIds, type }) many at once: Map(member id → account id)
 *   findMemberAccount({ fundId, memberId, type }, conn)       the account id or null
 *   accountsOfMembers(memberIds, conn)                        every account of these members, in any fund
 *   giveMemberAccounts(tx, actor, { fromId, toId })           two records of one member: { given, both } (the settling)
 *   closeMemberAccount(tx, actor, { fundId, accountId })      an empty one, for good
 *
 * Reading (amounts are decimal text; a balance is debits less credits, so what is owed to someone is negative):
 *   balance({ fundId, accountId, upTo }, conn)                         one account; upTo is a month, now without it
 *   history({ fundId, accountId, from, to, page, pageSize })           lines with a running balance
 *   trialBalance({ fundId, upTo, mode, mainId, page, pageSize })       mode 'main', 'all' or 'one'
 *   trialAgrees(fundId, upTo, conn)     balances(fundId, ids, conn)     mainBalances(fundId, conn)
 *   balancesByFund({ accountId | mainId }, conn)                       incomeAndExpenses(fundId, from, to, conn)
 *   resultsAt({ fundId, year }, conn)   yearsClosed(fundIds, conn)     what a year's close will take to nil; the years closed
 *   movementsByMain({ fundIds, ranges }, conn)                         debits less credits of several ranges of months at
 *   movementsByAccount({ fundIds, mainIds, ranges }, conn)             once, for one fund or several: by main account; the
 *   movementsByMember({ fundIds, mainId, ranges, page }, conn)         accounts under some; the members under one (the statements)
 *   openPeriod(fundId, conn)            standingKeys(keys, conn)   which of these source keys hold a posted entry
 *   debitedBy(entryIds, conn)           the first account each entry debits: Map(entry id -> { code, name })
 *   latestEntries(fundId, limit, conn)  hasEntries(fundId, conn)       isPosted(accountId, conn)
 *   check({ fundId }, conn)             every difference between the journal and the balances (ledger.check.js)
 *   lastCheck(fundId)                   what the nightly check found last: { checked_at, differences } or null
 *   accountSql                          CODE, NAME, ORDER, JOIN: how an account is named in a query; OF_FUND: which are a fund's;
 *                                       search(q): the condition of a search box over code, name and service number
 */
const service = require('./ledger.service');
const accountSql = require('./ledger.accounts');
const { check } = require('./ledger.check');
const { last: lastCheck } = require('./ledger.check.repo');

module.exports = { ...service, check, lastCheck, accountSql };
