'use strict';

/*
 * For the payroll link: what a month's contributions credit, inside the posting that takes them in.
 *
 *   await ledger.transaction(async (tx) => {
 *     const { lines, total } = await credits(tx, actor, {
 *       fundId, period: '202612', classCode: '3', sourceKey: 'payroll:NVP:3:202612',
 *       items: [{ memberId, amount: '2500.00', arrears: '500.00' }],   // one row a member, above zero; arrears: how much of it is arrears, if any
 *     });
 *     await documents.createPosted(tx, actor, { ..., sourceKey, lines: [{ accountId: trustee, debit: total, ... }, ...lines] });
 *   });
 *
 * It opens the account of any member who has none, keeps what came for each (the short, over and missed lists read it), the
 * arrears in a batch of their own (contributions.rules.js, Y7),
 * and answers a credit line for each member. It posts nothing itself: post with the SAME source key in the same
 * transaction. A receipt counts only while the ledger holds that key, so a month that is reversed is not received any
 * more, and may be taken in again under the same key.
 */
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { conflict, validationError } = require('../../shared/errors');
const ledger = require('../ledger/ledger.api');
const repo = require('./contributions.receipts.repo');

async function credits(tx, actor, { fundId, period, classCode, sourceKey, items }) {
  const month = periods.parse(period).code;
  if (!classCode || !sourceKey) throw new Error('Give the payroll class and the source key.');
  if (!Array.isArray(items) || !items.length) throw validationError('There is no contribution to take in.');
  const rows = [];
  const own = [];
  const seen = new Set();
  const late = [];
  for (const { memberId, amount, arrears = '0.00' } of items) {
    const kobo = money.parse(amount);
    const old = money.parse(arrears);
    if (kobo <= 0n) throw validationError('A contribution is above zero.');
    if (old < 0n || old > kobo) throw validationError('The arrears are a part of the amount.');
    if (seen.has(memberId)) throw validationError('A member is in the list twice. Add the amounts up first.');
    seen.add(memberId);
    rows.push([memberId, kobo]);
    if (old > 0n) late.push([memberId, old]);
    if (old < kobo) own.push([memberId, money.subtract(kobo, old)]);
  }
  if ((await ledger.standingKeys([sourceKey], tx.connection)).has(sourceKey)) throw conflict('These contributions are already taken in.', 'ALREADY_POSTED');
  for (const before of await repo.batchesByKey(sourceKey, tx.connection)) await repo.removeBatch(before.id, tx.connection);
  const accounts = await ledger.openMemberAccounts(tx, actor, { fundId, memberIds: [...seen], type: 'contribution' });
  for (const [arrears, part] of [[false, own], [true, late]]) {
    if (!part.length) continue;
    const batchId = await repo.insertBatch({ fundId, period: month, classCode: String(classCode), sourceKey, by: actor.userId, arrears }, tx.connection);
    await repo.insertReceipts(batchId, part.map(([id, kobo]) => [id, money.toDecimal(kobo)]), tx.connection);
  }
  return {
    lines: rows.map(([id, kobo]) => ({ accountId: accounts.get(id), debit: '0.00', credit: money.toDecimal(kobo), memo: '' })),
    total: money.toDecimal(rows.reduce((t, [, kobo]) => money.add(t, kobo), 0n)),
  };
}

module.exports = { credits };
