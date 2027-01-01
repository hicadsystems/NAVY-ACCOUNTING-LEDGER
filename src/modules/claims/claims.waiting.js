'use strict';

/*
 * What of Claim Processing waits for a second person, for the dashboard: claims to approve (claims.register), and payments and
 * reversals of paid claims to decide (claims.payments), each for a person who may open its screen. Claims are of every fund (a claim
 * type names its own, and a Discharge is paid from several), so this is of every fund, whichever fund is in view, as the claim pages are.
 * It reads the claims tables alone, through claims.repo.js.
 */
const { person } = require('../../shared/person');
const { can } = require('../../middleware/access');
const repo = require('./claims.repo');

const count = (v) => Number.parseInt(String(v ?? '0'), 10) || 0; // a count of rows, never an amount

/** { items: [{ title, text, amount, by, href }], places: [{ name: 'Claims', href, count }] }, at most `limit` items of each kind. */
async function waiting(user, limit) {
  const sees = (screen) => can(user, `claims.${screen}`, 'view');
  const [register, payments] = [sees('register'), sees('payments')];
  if (!register && !payments) return { items: [], places: [] };
  const n = await repo.counts({});
  const items = [];
  let total = 0;
  if (register) {
    total += count(n.waiting);
    if (count(n.waiting) && limit) {
      for (const c of await repo.list({ status: 'waiting', sort: 'oldest' }, limit, 0)) {
        items.push({ title: `Claim Application ${c.number}`, text: `${c.full_name}, ${c.type_name}`, amount: c.due, by: person(await repo.find(c.id), 'entered_user'), href: `claims/${c.id}` });
      }
    }
  }
  if (payments) {
    const waitingPayments = count((await repo.payCounts()).waiting);
    total += waitingPayments + count(n.reversals);
    if (waitingPayments && limit) {
      items.push(...(await repo.payList({ status: 'waiting' }, limit, 0)).map((p) => ({
        title: 'Claim Payment', text: `${p.label}, cheque ${p.cheque_number}`, amount: p.amount, by: person(p, 'entered_user'), href: `claims/payments?open=${p.id}`,
      })));
    }
    if (count(n.reversals) && limit) {
      for (const c of await repo.list({ reversal: true, sort: 'oldest' }, limit, 0)) {
        items.push({ title: `Reversal: Claim ${c.number}`, text: `${c.full_name}, ${c.type_name}`, amount: c.due, by: person(await repo.find(c.id), 'reversal_user'), href: `claims/${c.id}` });
      }
    }
  }
  return { items, places: [{ name: 'Claims', href: register ? 'claims' : 'claims/payments?status=waiting', count: total }] };
}

module.exports = { waiting };
