'use strict';

/*
 * What one member owes on loans of one type, out of the old register and what payroll deducted. Pure: no file and no SQL. The rules are
 * those of docs/waves/wave-11b-balances-from-payroll.md and docs/PLAN.md section 10 (01/01/2027, as the old system did).
 *
 *   the terms     the type's months (24), and its rate in force on the day of the loan, once on the whole; the monthly amount is the two
 *                 together over the months. What is owed is the whole less the monthly amount for each month deducted, which is (24 less
 *                 the months) times the monthly amount but for the kobo the last instalment carries (LN4)
 *   the register  a loan's months are counted in payroll's history at its monthly amount, a naira apart allowed (payroll often deducts
 *                 whole naira: 17,667.00 for 17,666.67), from the month of the loan on, the oldest loan first. The
 *                 register's own count is not used. Of a loan stopped there, or closed by a claim, the deductions are taken up, so that they
 *                 do not come back as a loan only payroll knows, and it is not brought in
 *   payroll only  a run of one amount with an IPPIS deduction in it, at most two months missing at a time; a month that source has for
 *                 nobody is not counted as missing. After the last instalment another loan begins. The amount lent is worked back: at the
 *                 rate in force, or at another rate of the type when that one gives an amount of ten thousands. What is owed is the same
 *   not known     left out and said: a loan or a run from before the history of its source begins, unless it is repaid; one deduction alone
 *                 that nothing follows; what the Navy's own payroll took of a loan nobody wrote down
 *   counted only  of that last, all but a run of one amount that is not finished and went on into the last two years: amounts that change
 *                 every month (the car loan's) and old ones are tens of thousands, and no loan could be told from them
 *
 *   lost months   named by whoever runs the load (--lost): months of IPPIS whose file is gone for good. When an amount was deducted in the month
 *                 before one and in the month after it, and nothing of the type is recorded in it, it counts as deducted then too
 *
 *   work({ register, deductions, months, rates, source, last, lost })
 *     register     [{ number, batch, date, amount, state: 'running' | 'stopped' | 'closed', note }]
 *     deductions   [{ month, kobo, source, lent }] of this type, in the order of the months (read.js)
 *     rates        [{ from_date, rate }] approved       source(name) → { first, last, absent }       last: the last month of the history
 *   → { bring: [{ number, batch, amount, rate, months, owed, monthly, taken, effectiveOn, firstPeriod, from: 'register' | 'payroll', whole, stopped, until,
 *                 told }],   `stopped`: its deductions ended early or never began; `until`: the last month deducted, or null; `told`: its row of `look`
 *       look: [{ what, amount, months, from, to, why, brought }], finished, unlent: { sum, months } | null, filled: how many lost months counted }
 */
const money = require('../../../src/shared/money');
const rules = require('../../../src/modules/loans/loans.rules');
const { monthOf, periodOf, shown } = require('./read');

const NEAR = 2n; // kobo, between two deductions of a run
const NAIRA = 100n; // kobo, between a loan's monthly amount and what payroll deducts for it
const GAP = 2; // months that may be missing in a run
const SOON = 12; // months within which payroll begins to deduct a loan of the register
const LATELY = 24; // months: an older run of the Navy's payroll is only counted
const HUNDRED = 10000n;
const ROUND = 1000000n; // ten thousand naira
const near = (a, b, by = NEAR) => (a > b ? a - b : b - a) <= by;
const firstDay = (month) => { const p = periodOf(month); return `${p.slice(0, 4)}-${p.slice(4)}-01`; };
const total = (list) => list.reduce((t, d) => t + d.kobo, 0n);
const naira = (kobo) => money.format(kobo, { symbol: false });

/** A rate '12.5000' in millionths of the whole. */
function millionths(rate) { const [w, p = ''] = String(rate).split('.'); return BigInt(w) * 10000n + BigInt(p.slice(0, 4).padEnd(4, '0')); }
/**
 * The amount lent, worked back from what was deducted each month: { amount, rate, whole }. Whole: a number of hundreds to the kobo, or of
 * ten thousands to the naira, at the first of `rates` that gives one. Otherwise it is what the first rate gives.
 */
function workedBack(monthly, rates, months) {
  const top = monthly * BigInt(months) * 1000000n;
  const exact = (rate) => { const under = 1000000n + millionths(rate); return (2n * top + under) / (2n * under); };
  for (const [step, by] of [[ROUND, NEAR], [ROUND, NAIRA / 2n], [HUNDRED, NEAR]]) {
    for (const rate of rates) {
      const amount = ((exact(rate) + step / 2n) / step) * step;
      if (amount > 0n && near(rules.terms(amount, rate, months).monthly, monthly, by)) return { amount, rate, whole: true };
    }
  }
  return { amount: exact(rates[0]), rate: rates[0], whole: false };
}

/** The deductions with those of the lost months put in, in the order of the months. */
function withLost(list, lost) {
  const added = [];
  for (const m of lost) {
    if (list.some((d) => d.month === m)) continue;
    for (const d of list.filter((x) => x.month === m - 1)) {
      const same = list.find((x) => x.month === m + 1 && near(x.kobo, d.kobo, NAIRA));
      if (same && [d, same].some((x) => x.source === 'ippis')) added.push({ ...d, month: m, source: 'ippis' });
    }
  }
  return { list: added.length ? [...list, ...added].sort((a, b) => a.month - b.month) : list, filled: added.length };
}

function work({ register = [], deductions, months, rates, source, last, lost = [] }) {
  const [bring, look] = [[], []];
  let finished = 0;
  const absent = (name, m) => { const s = source(name); return !s || s.absent.has(m); };
  /** The months between two deductions in which there should have been one. */
  const missing = (from, to, name) => { let n = 0; for (let m = from + 1; m < to && n <= GAP; m += 1) if (!absent(name, m)) n += 1; return n; };
  const ended = (d) => missing(d.month, last + 1, d.source) > GAP;
  const { list: taken, filled } = withLost(deductions.filter((d) => d.kobo > 0n), lost);
  const left = taken.map((d) => ({ ...d, used: false }));
  const back = deductions.filter((d) => d.kobo < 0n);
  const tell = (what, list, amount, why, brought = false) => look.push({ what, amount, months: list.length, from: list.length ? shown(list[0].month) : '', to: list.length ? shown(list.at(-1).month) : '', why, brought });
  if (back.length) tell('Given back', back, total(back), 'Payroll has amounts below nothing here. They are not counted among the months deducted.');

  // ---- the old register ----
  for (const r of [...register].sort((a, b) => a.date.localeCompare(b.date))) {
    const rate = rules.rateOn(rates, r.date);
    const name = `Loan ${r.number || 'with no number'} of ${rules.dmy(r.date)}`;
    if (!rate) { tell(name, [], r.amount, 'Loan Type has no rate in force on the day of this loan. Not brought in.'); continue; }
    const t = rules.terms(r.amount, rate.rate, months);
    const from = monthOf(rules.periodOf(r.date));
    const own = [];
    for (const d of left) if (!d.used && d.month >= from && near(d.kobo, t.monthly, NAIRA) && own.length < months) own.push(d);
    const take = () => own.forEach((d) => { d.used = true; });
    if (r.state === 'closed') { take(); finished += 1; continue; }
    if (own.length === months) { take(); finished += 1; continue; }
    const owed = t.total - t.monthly * BigInt(own.length);
    if (r.state === 'stopped') { take(); tell(name, own, owed, 'The old register says it is stopped. Not brought in: say whether what is left is still owed.'); continue; }

    const due = own.length && own[0].month === from ? from : from + 1;
    const first = Math.min(...['payroll', 'ippis'].map(source).filter(Boolean).map((s) => s.first));
    const cut = own.length && own[0].month > due && own[0].month === source(own[0].source).first;
    if (due < first || cut) { take(); tell(name, own, owed, 'It was lent before the history begins, so the months deducted until then are not known. Not brought in.'); continue; }
    if (!own.length) {
      const others = left.filter((d) => !d.used && d.month >= from && d.month <= from + SOON);
      if (others.length > 1) { tell(name, others, r.amount, `Payroll deducts other amounts than this loan’s ${naira(t.monthly)} a month. The register’s loan is not brought in; what payroll deducted is looked at by itself.`); continue; }
    }
    take();
    const notes = [r.note, !own.length && 'Payroll never deducted it, so all of it is owed.', own.length && ended(own.at(-1)) && `The deductions stopped in ${shown(own.at(-1).month)}. What is left is still owed.`].filter(Boolean);
    bring.push({ number: r.number, batch: r.batch, amount: r.amount, rate: rate.rate, months, owed, monthly: t.monthly, taken: own.length, effectiveOn: r.date, firstPeriod: periodOf(due), from: 'register', whole: true, stopped: !own.length || ended(own.at(-1)), until: own.length ? own.at(-1).month : null });
    if (notes.length) { tell(name, own, owed, notes.join(' '), true); bring.at(-1).told = look.at(-1); }
  }

  // ---- runs of one amount ----
  const runs = [];
  for (const d of left.filter((x) => !x.used)) {
    const by = d.source === 'ippis' ? NAIRA / 2n : NEAR;
    const run = runs.find((c) => near(c[0].kobo, d.kobo, by) && c.at(-1).month < d.month && missing(c.at(-1).month, d.month, d.source) <= GAP);
    if (run) run.push(d); else runs.push([d]);
  }
  let unlent = null;
  const count = (list) => { unlent = { sum: (unlent ? unlent.sum : 0n) + total(list), months: (unlent ? unlent.months : 0) + list.length }; };
  for (const whole of runs) {
    const ippis = whole.some((d) => d.source === 'ippis');
    const undated = whole[0].month === source(whole[0].source).first;
    const name = ippis ? 'Loan payroll alone knows' : 'Deducted by the Navy’s payroll';
    if (!ippis && (whole.length <= GAP || whole.at(-1).month <= last - LATELY)) { count(whole); continue; }
    if (whole.length === 1 && ended(whole[0])) { tell('One deduction alone', whole, whole[0].kobo, 'Nothing of the same amount follows it, so no loan is made of it. Not brought in.'); continue; }
    if (undated && whole.length % months) { tell(name, whole, whole[0].kobo, `It began before the history does, and the old register has no such loan, so it cannot be dated. Not brought in.`); continue; }
    for (let i = 0; i < whole.length; i += months) {
      const run = whole.slice(i, i + months);
      if (run.length === months) { finished += 1; continue; }
      if (!ippis) { tell(name, run, run[0].kobo, `The old register has no such loan${run.some((d) => d.lent) ? ', though payroll holds an amount lent' : ''}. No loan is made of it. Not brought in.`); continue; }
      const day = firstDay(run[0].month);
      const rate = rules.rateOn(rates, day);
      if (!rate) { tell(name, run, run[0].kobo, 'Loan Type has no rate in force in its first month. Not brought in.'); continue; }
      const w = workedBack(run[0].kobo, [...new Set([rate.rate, ...rates.map((r) => r.rate)])], months);
      const t = rules.terms(w.amount, w.rate, months);
      const owed = t.total - t.monthly * BigInt(run.length);
      const next = ended(run.at(-1)) && runs.find((o) => o !== whole && o[0].month > run.at(-1).month && o[0].month <= run.at(-1).month + GAP + 1);
      const notes = [!w.whole && `The amount lent, worked back, is ${naira(w.amount)}: not a whole number of hundreds.`, ended(run.at(-1)) && `The deductions stopped in ${shown(run.at(-1).month)}. What is left is still owed.`, next && `Deductions of ${naira(next[0].kobo)} began in ${shown(next[0].month)}: it may be the same loan, changed.`].filter(Boolean);
      bring.push({ number: null, batch: '', amount: w.amount, rate: w.rate, months, owed, monthly: t.monthly, taken: run.length, effectiveOn: day, firstPeriod: periodOf(run[0].month), from: 'payroll', whole: w.whole, stopped: ended(run.at(-1)), until: run.at(-1).month });
      if (notes.length) { tell(name, run, owed, notes.join(' '), true); bring.at(-1).told = look.at(-1); }
    }
  }
  return { bring, look, finished, unlent, filled };
}

module.exports = { work, workedBack };
