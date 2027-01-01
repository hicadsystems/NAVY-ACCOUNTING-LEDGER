'use strict';

/*
 * What each member has and owes, out of payroll's history: the opening figures of every fund, and what the list has to say of them. Pure:
 * no file and no SQL. The loans are history/loans.js.
 *
 *   work({ history, members, goes, types, register, paid })
 *     history      take.js's: read.js's, with the first month of the books in `begins` and the month before it in `last`
 *     members      people.js's Map(key → { id, number, name })
 *     goes         Map(pay code → { to: 'contribution' | 'loan' | 'none', fundId, typeId })
 *     types        Map(type id → { id, name, fundId, months, rates })
 *     register     Map(person → Map(type id → loans as history/loans.js takes them)); a person is a member's id or a number's key
 *     paid         Map(fund id → Map(person → kobo)), what the old claims paid (steps/claims-paid.js)
 *   → { funds: Map(fund id → { contributions, loans, look, strangers, unnamed, finished, numbers }), differ, both, after, filled, unlent }
 *
 * A balance is never below nothing. Of a number that is no member's, what it contributed goes into `unnamed` with the others, each by
 * itself never below nothing; a loan of one is listed and no more, for there is nobody who owes it.
 */
const { work: workLoans } = require('./loans');

/** How many deductions, and the first and last month: two million of them are not kept. */
const spell = (list) => ({ times: list.length, first: list.length ? list[0].month : null, last: list.length ? list.at(-1).month : null });
const sumOf = (list) => list.reduce((t, d) => t + d.kobo, 0n);

function work({ history, members, goes, types, register, paid }) {
  const funds = new Map();
  const at = (id) => funds.get(id) || funds.set(id, { contributions: [], loans: [], look: [], strangers: [], unnamed: 0n, finished: 0, numbers: 0 }).get(id);
  const [differ, unlent] = [[], new Map()];
  let [both, after, filled] = [0, 0, 0];
  const windows = { payroll: history.months('payroll'), ippis: history.months('ippis') };
  const source = (name) => windows[name];
  const seen = new Set();

  function loansOf(who, person, name, own, mine) {
    const ids = new Set([...own.keys(), ...mine.keys()]);
    for (const id of ids) {
      const t = types.get(id);
      const f = at(t.fundId);
      const deductions = own.get(id) || [];
      const r = workLoans({ register: mine.get(id) || [], deductions, months: t.months, rates: t.rates, source, last: history.last, lost: history.lost });
      filled += r.filled;
      f.finished += r.finished;
      const looked = new Map(r.look.map((l) => [l, { who, type: t, ...l }]));
      if (who) r.bring.forEach((l) => f.loans.push({ who, type: t, ...l, told: looked.get(l.told) || null }));
      else if (r.bring.length || r.look.length) f.strangers.push({ number: name, what: `Loan, ${t.name}`, ...spell(deductions), kobo: sumOf(deductions), why: 'The number is no member’s here, so nobody owes it. Not brought in.' });
      if (who) f.look.push(...looked.values());
      if (r.unlent) { const n = unlent.get(id) || { type: t, members: 0, sum: 0n }; n.members += 1; n.sum += r.unlent.sum; unlent.set(id, n); }
    }
  }
  function contributionsOf(who, person, name, fundId, list, latest = null) {
    const f = at(fundId);
    const deducted = sumOf(list);
    const claimed = (paid.get(fundId) && paid.get(fundId).get(person)) || 0n;
    const left = deducted - claimed;
    const balance = left > 0n ? left : 0n;
    const row = { ...spell(list), latest, deducted, claimed, balance, short: left < 0n ? -left : 0n };
    if (who) { f.contributions.push({ who, ...row }); return; }
    f.numbers += 1;
    f.unnamed += balance;
    f.strangers.push({ number: name, what: 'Contributions', contributed: true, latest, ...spell(list), kobo: balance, why: claimed ? 'In the one sum of the fund, less what an old claim paid.' : 'In the one sum of the fund.' });
  }

  const idOf = (key) => { const m = members.get(key); return m ? m.id : null; };
  const byId = new Map([...members.values()].map((m) => [m.id, m]));
  for (const p of history.people(idOf)) {
    const who = p.id === null ? null : byId.get(p.id);
    const person = who ? who.id : p.key;
    seen.add(person);
    const [byFund, byType] = [new Map(), new Map()];
    let latest = null; // the last month payroll deducted anything from this person
    for (const d of p.deductions) {
      if (d.month > history.last) { after += 1; continue; }
      if (latest === null || d.month > latest) latest = d.month;
      const g = goes.get(d.code);
      if (g.to === 'none') continue;
      const [map, id] = g.to === 'contribution' ? [byFund, g.fundId] : [byType, g.typeId];
      if (map.has(id)) map.get(id).push(d); else map.set(id, [d]);
    }
    for (const [fundId, list] of byFund) contributionsOf(who, person, p.text, fundId, list, latest);
    loansOf(who, person, p.text, byType, register.get(person) || new Map());
    p.differ.filter((d) => d.month <= history.last && goes.get(d.code).to !== 'none').forEach((d) => differ.push({ who, number: p.text, ...d }));
    both += p.both.filter((d) => d.month <= history.last && goes.get(d.code).to !== 'none').length;
  }
  // those of the old register payroll never deducted anything from
  for (const [person, mine] of register) if (!seen.has(person)) loansOf(byId.get(person) || null, person, String(person), new Map(), mine);
  // an old claim of a member from whom payroll's history has nothing for that fund
  for (const [fundId, claims] of paid) {
    const have = new Set(at(fundId).contributions.map((c) => c.who.id));
    for (const person of claims.keys()) if (byId.has(person) && !have.has(person)) contributionsOf(byId.get(person), person, '', fundId, []);
  }
  return { funds, differ, both, after, filled, unlent: [...unlent.values()] };
}

module.exports = { work };
