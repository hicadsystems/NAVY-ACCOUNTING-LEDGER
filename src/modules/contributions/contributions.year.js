'use strict';

/*
 * A fund collected once a year (contributions.rules.js, Y1 to Y8): which month was the collection of each class, found from what stands in the
 * ledger, and what a month of the year is worked out from.
 *
 *   f          one of contributions.repo.js funds()          batches   its standing batches, of every month up to and with the end of the year or later
 *   pending    a payroll month not posted yet: { classCode, period, sql, params }, counted as if it were
 *   classes    only these are looked at: null for all
 */
const periods = require('../../shared/period');
const rules = require('./contributions.rules');
const repo = require('./contributions.repo');
const yearRepo = require('./contributions.year.repo');

const endOf = (year) => rules.inYear(year, 12);
const ids = (list) => list.map((b) => b.id);

/** The collections of a year: { collected: Map(class code -> { period, came, due }), stray: [{ classCode, period, came, due }], came: Set(months with something) }. */
async function find(f, year, { batches, pending = null, classes = null }, conn = null) {
  const own = batches.filter((b) => !b.arrears);
  const inIt = own.filter((b) => rules.yearOf(b.period) === year && (!classes || classes.includes(b.class_code)));
  const counted = pending && pending.period && rules.yearOf(pending.period) === year ? pending : null;
  const months = (await yearRepo.cameByClass(ids(inIt), counted, conn)).map((r) => ({ classCode: r.class_code, period: r.period, came: r.came, due: 0 }));
  const most = new Map();
  for (const m of months) most.set(m.classCode, Math.max(m.came, most.get(m.classCode) || 0));
  const sent = ids(own.filter((b) => rules.yearOf(b.period) < year));
  // month by month, and only as long as a class is still looked for: who is due is asked of every member
  const found = new Set();
  for (const period of [...new Set(months.map((m) => m.period))].sort()) {
    const open = months.filter((m) => m.period === period && !found.has(m.classCode));
    if (!open.length) continue;
    const due = await yearRepo.dueByClass({ first: periods.firstDay(period), last: periods.lastDay(period), who: f.who, sent, classes: open.map((m) => m.classCode) }, conn);
    for (const m of open) {
      m.due = due.get(m.classCode) || 0;
      if (rules.isCollection({ ...m, most: most.get(m.classCode) })) found.add(m.classCode);
    }
  }
  return { ...rules.findCollections(months), came: new Set(months.map((m) => m.period)) };
}

/** The collection before a year's: the last year before it with one, as far back as the fund was collected once a year. { year, collected } or null. */
async function findBefore(f, year, { batches, classes = null }) {
  const years = [...new Set(batches.filter((b) => !b.arrears).map((b) => rules.yearOf(b.period)))].filter((y) => y < year).sort((a, b) => b - a);
  for (const y of years) {
    if (!rules.howIn(f.said, endOf(y)).yearly) return null; // a year of months has nothing to be compared with
    const { collected } = await find(f, y, { batches, classes });
    if (collected.size) return { year: y, collected };
  }
  return null;
}

/** What a month of the year is worked out from, for contributions.year.repo.js yearSql(). `found`: find()'s, of the year; `waiting`: the classes with more to bring, by month. */
async function monthOf(f, period, { batches, waiting, found, before, pending = null, only = null }) {
  const year = rules.yearOf(period);
  const own = batches.filter((b) => !b.arrears);
  const inIt = own.filter((b) => rules.yearOf(b.period) === year);
  const collected = [...found.collected].map(([classCode, m]) => ({ classCode, period: m.period }));
  const done = (c, p) => !(waiting.get(p) || new Set()).has(c);
  const times = [];
  for (const p of [...new Set([period, ...collected.map((c) => c.period)])]) {
    const set = await repo.setFor(f.id, p);
    times.push({ period: p, setId: set ? set.id : null, first: periods.firstDay(p), last: periods.lastDay(p) });
  }
  const here = collected.filter((c) => c.period === period).map((c) => c.classCode);
  return {
    yearly: true, period, who: f.who, collected, times, setId: times[0].setId, first: times[0].first, last: times[0].last, classes: here,
    sent: ids(own.filter((b) => rules.yearOf(b.period) < year)), year: ids(inIt), own: ids(inIt.filter((b) => b.period === period)), late: ids(batches.filter((b) => b.arrears && b.period === period)),
    collecting: ids(inIt.filter((b) => collected.some((c) => c.classCode === b.class_code && c.period === b.period))), taken: here.filter((c) => done(c, period)),
    before: before ? ids(own.filter((b) => rules.yearOf(b.period) === before.year)) : [], beforeYear: before ? before.year : null,
    takenBefore: before ? [...before.collected].filter(([c, m]) => done(c, m.period)).map(([c]) => c) : [],
    pending, pendingCollects: !!pending && collected.some((c) => c.classCode === pending.classCode && c.period === period), only,
  };
}

/** What is said of the year on the page of a month (rules.yearNotes), with the collections it was found to have: { year, usual, months: [{ period, label, classes }], notes }. `late`: arrears come in it that are not posted yet. */
async function sayOf(f, period, { batches, found, late = false }) {
  const year = rules.yearOf(period);
  const { usual } = rules.howIn(f.said, period);
  const names = await yearRepo.classNames();
  const nameOf = (code) => names.get(code) || code;
  const months = [...new Set([...found.collected.values()].map((m) => m.period))].sort()
    .map((p) => ({ period: p, label: periods.label(p), classes: [...found.collected].filter(([, m]) => m.period === p).map(([c]) => nameOf(c)) }));
  let waiting = [];
  if (months.length) {
    // the classes with anybody due who have had no collection
    const due = await yearRepo.dueByClass({ first: periods.firstDay(period), last: periods.lastDay(period), who: f.who, sent: ids(batches.filter((b) => !b.arrears && rules.yearOf(b.period) < year)) });
    waiting = [...names.keys()].filter((c) => due.get(c) && !found.collected.has(c)).map(nameOf);
  }
  const came = found.came.has(period) ? 'money' : late || batches.some((b) => b.arrears && b.period === period) ? 'arrears' : '';
  return {
    year, usual, months,
    notes: rules.yearNotes({ fund: f.name, period, open: f.open, usual, months, waiting, came, stray: found.stray.filter((s) => s.period === period).map((s) => ({ ...s, className: nameOf(s.classCode) })) }),
  };
}

module.exports = { endOf, find, findBefore, monthOf, sayOf };
