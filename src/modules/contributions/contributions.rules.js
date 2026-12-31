'use strict';

/*
 * The rules of contributions, all of them here (docs/legacy/differences.md 4.3). The owner agreed to M1 to M4 on 29/12/2026
 * (docs/decisions/Answers.md); nobody has been asked about M5 and M6, which are as the approved demo has them:
 *
 *   M1  contributions arrive by the payroll link alone (contributions.credits.js); no file is taken
 *   M2  an amount applies from its month on. Back months are not adjusted: a past month keeps its amount
 *   M3  whoever is due (below) is due the amount of the rank; Contract and Retired stand in the Rank table and
 *       may have an amount; blank, none is due (ref_rank.amount_optional). A member who has left is not due
 *   M4  every fund is alike, code "10" too: Pay Per-Rank prints its month for each
 *   M5  no 10 per cent is added
 *   M6  no interest is worked out on contributions
 *
 *   the month a person joins or leaves   due whole: joined on or before its last day, not left before its first
 *
 * And who is due (docs/PLAN.md section 10, 29/12/2026): who is due in a fund is said by the fund,
 * on Fund Type (funds.contributions_due):
 *
 *   everyone   every active member
 *   sent       those payroll sends: a member is due from the first month a contribution of theirs stands in the fund, and
 *              in every later month while active. One who was never sent is not missing; one who stops is. A month
 *              whose posting was reversed does not count
 *
 * And how often a fund collects (the owner, 31/12/2026; docs/waves/wave-6c-collection-month.md), said by the fund on Fund
 * Type, from a year on (fund_collections). No word from a fund is every month:
 *
 *   every month   the amount of the rank is due in every month
 *   once a year   it is due once in the year, and the month is the payroll month the money comes in. "So far tracked back down to
 *                 2021. Both were collected only in June. The ledger should be tuned for only the month both come in. They may
 *                 decide to activate it in any month." The month it is usually expected from only decides what is said, and when
 *
 *   Y1  the collection is found, not set, class by class: the first month of the year whose contributions are the class's and not
 *       a few people's (Y2). Until there is one, nobody of the class is due, missing or short in any month of the year
 *   Y2  a few people's lines are no collection of their class. WORKING CHOICE, nobody has been asked: it is one when it brings at
 *       least one in ten (ONE_IN) of those of the class who are due, and two people (A_FEW) unless only one is due. In a fund of
 *       those payroll sends, those due are the ones sent in the years before. A month with less than a tenth of the most any other
 *       month of the year brought for the class is none either: that is how a line before the first collection of such a fund is told apart.
 *       The lines are posted, count for their own members' year, and are shown to whoever approves (notes, stray)
 *   Y3  a member is due the amount of their rank, by the amounts and the rank of the month their class was collected in, when
 *       they were active in it. Every month of the year counts towards it, those before the collection too. Whoever was
 *       collected from with one class and is in another now belongs to the collection they were in
 *   Y4  collected twice: something came in the month, and something in another month of the year. It is shown first and to the approver
 *       before it is posted, and is never held out. Whoever comes to no more than what is due is counted too, and said to be: a class
 *       that was short as a whole must not pass in silence
 *   Y5  "the month before" is the collection before: the last year before with one. A year is never compared with a month
 *   Y6  those payroll sends are due from the first year a contribution of theirs stands in
 *   Y7  arrears are what a pay code matched as arrears brings, in a fund of either kind. They are posted and shown, and settle nothing:
 *       they make no month a collection, are never collected twice, and make nobody due. A member's lines that come to nought or
 *       less on one side are added to the other, so that nothing below zero is kept (payroll.repo.js, PARTS)
 *   Y8  a year with no collection yet is said from the usual month on, and one that ended with none is said to have; no names
 */
const periods = require('../../shared/period');

const WHO = Object.freeze({ everyone: 'Every active member', sent: 'Those payroll sends' });

const active = (first, last) => `m.status <> 'joined' AND (m.joined_on IS NULL OR m.joined_on <= ${last})
      AND (m.date_left IS NULL OR m.date_left >= ${first}) AND (m.gone_on IS NULL OR m.gone_on >= ${first})`;
// asked member by member, which stops at the first one found; joined, MySQL reads every month of everybody
const SENT = 'EXISTS (SELECT /*+ NO_SEMIJOIN() */ 1 FROM contribution_receipts e WHERE e.member_id = m.id AND e.batch_id IN (?))';
const orNone = (ids) => (ids.length ? ids : [0]);

/**
 * Who is due for a month, as SQL over m (members): { sql, params }.
 *   first, last   the month's days     who   the fund's rule     sent   the ids of the fund's standing batches up to and with the month
 *   pending       a payroll month being checked is counted too: whoever has something in it (c, what came this month) is sent
 */
function due({ first, last, who, sent, pending = null }) {
  if (who !== 'sent') return { sql: `(${active('?', '?')})`, params: [last, first, first] };
  return { sql: `(${active('?', '?')} AND (${SENT}${pending ? ' OR c.member_id IS NOT NULL' : ''}))`, params: [last, first, first, orNone(sent)] };
}

/** The same for a year, over t too (what came from the member in the year, and the days of the month their class was collected in). sent: the batches of the years before. */
function dueInYear({ who, sent }) {
  const on = active('t.first_day', 't.last_day');
  return who === 'sent' ? { sql: `(${on} AND (t.received > 0 OR ${SENT}))`, params: [orNone(sent)] } : { sql: `(${on})`, params: [] };
}

// ---- once a year ----

const HOW = Object.freeze({ month: 'Every Month', year: 'Once a Year' });
const USUAL = 6; // June, offered on Fund Type until a person says another
const ONE_IN = 10;
const A_FEW = 2;

const yearOf = (period) => periods.parse(period).year;
const inYear = (year, month) => periods.parse(`${year}${String(month).padStart(2, '0')}`).code;

/** How a fund collects in a month: { yearly, usual }. `said`: [{ from_year, how, usual_month }], in any order. */
function howIn(said, period) {
  const year = yearOf(period);
  const now = (said || []).filter((s) => s.from_year <= year).sort((a, b) => b.from_year - a.from_year)[0];
  return now && now.how === 'year' ? { yearly: true, usual: now.usual_month } : { yearly: false, usual: null };
}

/** Y2. came: the members of a class with something in the month; due: those of it who are due; most: the most any month of the year brought. */
const isCollection = ({ came, due, most }) => came >= (due === 1 ? 1 : A_FEW) && came * ONE_IN >= due && came * ONE_IN >= most;

/**
 * Y1. months: [{ classCode, period, came, due }], a class and month once. Answers { collected: Map(class code -> its row), stray: [rows] }:
 * stray are the months of a class before its collection, or all of them when it has none.
 */
function findCollections(months) {
  const collected = new Map();
  const stray = [];
  const byClass = new Map();
  for (const m of months.filter((x) => x.came > 0)) byClass.set(m.classCode, [...(byClass.get(m.classCode) || []), m]);
  for (const [code, own] of byClass) {
    own.sort((a, b) => periods.compare(a.period, b.period));
    const most = Math.max(...own.map((m) => m.came));
    const at = own.findIndex((m) => isCollection({ ...m, most }));
    if (at >= 0) collected.set(code, own[at]);
    stray.push(...own.slice(0, at < 0 ? own.length : at));
  }
  return { collected, stray };
}

// ---- what is said of a year ----

const list = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);
const count = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
const people = (n) => `${count(n)} ${n === 1 ? 'member' : 'members'}`;

/** "June 2027", or with more than one month "June 2027 (Trainees) and July 2027 (Ratings)". months: [{ period, classes: [names] }]. */
const monthsIn = (months) => list(months.map((m) => `${periods.label(m.period)}${months.length > 1 ? ` (${list(m.classes)})` : ''}`));

/**
 * What is said of a fund's year, on the page of one of its months: [{ kind, text }].
 *   months     the collections of the year: [{ period, classes: [names] }], the first one first     waiting   the classes not collected yet: [names]
 *   came       what stands in the month: '', 'arrears' alone, or 'money'                             stray     [{ period, className, came, due }], of the month
 *   open       the fund's open month: a year before its year is over                                 usual     the number of the usual month
 */
function yearNotes({ fund, period, open, usual, months, waiting = [], came = '', stray = [] }) {
  const year = yearOf(period);
  const out = [];
  const over = !!open && yearOf(open) > year;
  if (!months.length) {
    out.push({ kind: 'none', text: over ? `${fund} was not collected in ${year}.` : `${fund} has not been collected in ${year}. It usually comes from ${periods.label(inYear(year, usual)).split(' ')[0]}.` });
  } else if (!came) {
    out.push({ kind: 'elsewhere', text: `${fund} was collected in ${monthsIn(months)}. Nothing came in ${periods.label(period)}.` });
  } else {
    out.push({ kind: 'collected', text: `${fund} was collected in ${monthsIn(months)}.${came === 'arrears' ? ` Only arrears came in ${periods.label(period)}.` : ''}` });
  }
  if (months.length && waiting.length) out.push({ kind: 'waiting', text: `Not collected ${over ? '' : 'yet '}in ${year}: ${list(waiting)}.` });
  if (months.some((m) => m.period === period) && periods.parse(period).month < usual) out.push({ kind: 'early', text: earlyText(period, usual) });
  for (const s of stray) out.push({ kind: 'stray', text: strayText(s) });
  return out;
}

const earlyText = (period, usual) => `${periods.label(period)} is before ${periods.label(inYear(yearOf(period), usual)).split(' ')[0]}, the month it is usually expected from.`;
const countsText = ({ className, months }) => `${className} was collected in ${monthsIn(months)}. What comes now counts for that collection.`;
const strayText = ({ period, className, came, due }) => `${people(came)} of ${className} had something in ${periods.label(period)}${due > came ? `, out of ${count(due)} who are due` : ''}. That is not taken for the class’s collection, so nobody else is said to be missing.`;

/** Y4: again: [{ period, members }], the other month each was collected from first; within: those who still come to no more than what is due. `already`: it is said before this month is posted. */
function againText({ again, within = 0, already = true }) {
  if (!again.length) return '';
  const total = again.reduce((n, a) => n + a.members, 0);
  const where = again.length === 1 ? periods.label(again[0].period) : list(again.map((a) => `${periods.label(a.period)} (${count(a.members)})`));
  const rest = !within ? '' : within === total ? ` ${total === 1 ? 'What came comes' : 'Each of them still comes'} to no more than the amount of the year.` : ` ${count(within)} of them still ${within === 1 ? 'comes' : 'come'} to no more than the amount of the year.`;
  return `${people(total)} ${already ? `${total === 1 ? 'has' : 'have'} been collected from already in ${where}` : `${total === 1 ? 'was' : 'were'} collected from in ${where} too`}.${rest}`;
}

/**
 * Y8: the one line of the dashboard, or null. months: the collections of the open month's year; before: null when the year before was not
 * one of once a year, else whether it had a collection.
 */
function yearLine({ fund, open, usual, collected, before }) {
  const { year, month } = periods.parse(open);
  if (collected) return null;
  if (month === 12) return `${fund} has not been collected in ${year}, and the year ends with this month.`;
  if (month >= usual) return `${fund} has not been collected in ${year}. It usually comes from ${periods.label(inYear(year, usual)).split(' ')[0]}.`;
  return before === false ? `${fund} was not collected in ${year - 1}.` : null;
}

module.exports = { WHO, HOW, USUAL, due, dueInYear, howIn, yearOf, inYear, isCollection, findCollections, yearNotes, yearLine, againText, countsText, monthsIn };
