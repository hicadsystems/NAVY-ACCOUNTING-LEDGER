'use strict';

/*
 * The rules of contributions, all of them here. Nobody has confirmed these (docs/legacy/differences.md 4.3, M1 to M6);
 * each is as the approved demo has it:
 *
 *   M1  contributions arrive by the payroll link alone (contributions.credits.js); no file is taken
 *   M2  an amount applies from its month on. Back months are not adjusted: a past month keeps its amount
 *   M3  whoever is due (below) is due the amount of the rank; no amount for contract or retired people
 *   M4  nothing is done about fund code "10"
 *   M5  no 10 per cent is added
 *   M6  no interest is worked out on contributions
 *
 *   the month a person joins or leaves   due whole: joined on or before its last day, not left before its first
 *
 * And the one the owner has answered (docs/PLAN.md section 10, 29/12/2026): who is due in a fund is said by the fund,
 * on Fund Type (funds.contributions_due):
 *
 *   everyone   every active member
 *   sent       those payroll sends: a member is due from the first month a contribution of theirs stands in the fund, and
 *              in every later month while active. One who was never sent is not missing; one who stops is. A month
 *              whose posting was reversed does not count
 */

const WHO = Object.freeze({ everyone: 'Every active member', sent: 'Those payroll sends' });

/**
 * Who is due for a month, as SQL over m (members): { sql, params }.
 *   first, last   the month's days     who   the fund's rule     sent   the ids of the fund's standing batches up to and with the month
 *   pending       a payroll month being checked is counted too: whoever has something in it (c, what came this month) is sent
 */
function due({ first, last, who, sent, pending = null }) {
  const active = `m.status <> 'joined' AND (m.joined_on IS NULL OR m.joined_on <= ?)
      AND (m.date_left IS NULL OR m.date_left >= ?) AND (m.gone_on IS NULL OR m.gone_on >= ?)`;
  if (who !== 'sent') return { sql: `(${active})`, params: [last, first, first] };
  return {
    // asked member by member, which stops at the first one found; joined, MySQL reads every month of everybody
    sql: `(${active} AND (EXISTS (SELECT /*+ NO_SEMIJOIN() */ 1 FROM contribution_receipts e WHERE e.member_id = m.id AND e.batch_id IN (?))${pending ? ' OR c.member_id IS NOT NULL' : ''}))`,
    params: [last, first, first, sent.length ? sent : [0]],
  };
}

module.exports = { WHO, due };
