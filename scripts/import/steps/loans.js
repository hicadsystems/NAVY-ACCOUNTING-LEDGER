'use strict';

/*
 * Loan types, their rates and the limits by rank, each entered as waiting for a second person. A rate and limits can only be
 * entered for a type that is approved, and one rate of a type at a time: so the load is run again after each approval, and
 * says what still waits. What was entered and then rejected on the page is not entered again.
 */
const setup = require('../../../src/modules/loans/loans.setup');
const repo = require('../../../src/modules/loans/loans.setup.repo');
const origins = require('../../../src/shared/old-records');
const money = require('../../../src/shared/money');
const tidy = require('../tidy');
const { attempt, bring, apart } = require('../bring');

const { key } = tidy;
const REJECTED = 'It was entered before and rejected on Loan Types, so it is not entered again.';
const stop = (text) => `${text} Make the two the same on Loan Types and Rates, and run the load again.`;
const plain = (number) => tidy.text(number).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');

async function types(ctx, say) {
  const conn = ctx.conn;
  const funds = new Map((await repo.funds(conn)).map((f) => [f.code, f]));
  const here = await repo.types(conn);
  const waiting = await repo.changesWaiting(conn);
  const all = ctx.old.Pf_loanType.map((t) => ({ oldKey: tidy.code(t.Code), what: 'Loan Type', number: tidy.code(t.Code), name: tidy.text(t.Description), months: plain(t.Tenure), main: tidy.code(t.loanacct).slice(0, 4) }));
  const [alone, twice] = apart(all, (r) => r.oldKey);
  twice.forEach((r) => say.refused(r.what, r.number, r.name, 'Two of the old books have this code. Neither is brought in: say which one is right.'));
  const known = await origins.known('loan_type', conn);
  const rows = [];
  for (const row of alone) {
    const fund = ctx.fundOf.get(row.main);
    if (known.has(row.oldKey)) rows.push(row);
    else if (!row.main) say.refused(row.what, row.number, row.name, 'It names no loan account, so its fund is not known.');
    else if (!fund) say.waits(row.what, row.number, row.name, `Its main account ${row.main} has no fund yet: write it in the fund file, and run the load again.`);
    else if (!funds.has(fund)) say.waits(row.what, row.number, row.name, `The fund ${fund} has no members’ loan account yet. Set it up under Fund Type, and run the load again.`);
    else rows.push({ ...row, fund: null, fundId: funds.get(fund).id, note: 'It waits for a second person on Loan Types and Rates. The old books have no pay codes for it: give them there.' });
  }
  await bring(ctx, say, 'loan_type', rows, {
    onKnown: async (row, before) => ({ rejected: REJECTED, waiting: 'It waits for a second person on Loan Types and Rates' })[(await repo.lock('loan_type_changes', before.recordId, conn)).status],
    find: async (row) => {
      const now = here.find((t) => t.code === row.number);
      const change = waiting.find((c) => c.code === row.number) || (now && (await repo.changesOf(now.id, conn)).find((c) => c.status === 'approved'));
      const same = now || change;
      if (!same) return null;
      const wrong = [key(same.name) !== key(row.name) && `The description is ${same.name} here and ${row.name} in the old books.`, String(same.months) !== row.months && `The tenure is ${same.months} months here and ${row.months || 'empty'} in the old books.`, same.fund_id !== row.fundId && 'It is of another fund here.'].filter(Boolean);
      return { id: change ? change.id : now.id, ...(wrong.length ? { stops: stop(wrong.join(' ')) } : {}) };
    },
    add: async (row) => (await setup.putType(ctx.tx, null, { code: row.number, name: row.name, fundId: row.fundId, months: row.months, payCodes: '' }, ctx.actor)).id,
  });
  // a rate or a limit is of an approved type
  return new Map((await repo.types(conn)).map((t) => [t.code, t]));
}

async function rates(ctx, say, typeOf) {
  const conn = ctx.conn;
  const known = await origins.known('loan_rate', conn);
  const here = await repo.rates(conn);
  const rows = ctx.old.npf_loantypereview.map((r) => ({ type: tidy.code(r.LoanType), from: tidy.date(r.ReviewDate), rate: plain(r.Interestrate) })).sort((a, b) => a.type.localeCompare(b.type) || String(a.from).localeCompare(String(b.from)));
  const keep = [];
  for (const [i, row] of rows.entries()) {
    const name = `${row.rate || 'No'}% from ${tidy.shownDate(row.from) || 'no date'}`;
    const t = typeOf.get(row.type);
    const before = known.get(`${row.type} ${row.from}`);
    const sameDay = rows.filter((r, j) => j !== i && r.type === row.type && r.from === row.from);
    const waits = t && here.find((r) => r.type_id === t.id && r.status === 'waiting');
    const now = t && here.find((r) => r.type_id === t.id && r.from_date === row.from);
    const tell = (result, why) => say[result]('Interest Rate', row.type, name, why);
    if (!ctx.old.Pf_loanType.some((x) => tidy.code(x.Code) === row.type)) tell('refused', 'It is of a loan type that is not in the old books.');
    else if (!row.from) tell('refused', 'It has no review date, so the day it starts is not known.');
    else if (sameDay.some((r) => r.rate !== row.rate)) tell('refused', 'The old books have two rates of this type from that day. Neither is brought in: say which one is right.');
    else if (before) tell('here', before.there && here.some((r) => r.id === before.recordId) ? '' : REJECTED);
    else if (!t) tell('waits', 'Its loan type is not approved yet. Approve it, and run the load again.');
    else if (now && plain(now.rate) !== row.rate) tell('stops', stop(`The rate from that day is ${plain(now.rate)}% here.`));
    else if (now) { keep.push({ oldKey: `${row.type} ${row.from}`, recordId: now.id, broughtIn: false }); tell('here', 'The same one is here'); }
    else if (waits) tell('waits', 'Another rate of this type waits for a second person, and one waits at a time. Approve that one, and run the load again.');
    else {
      const made = await attempt(ctx, () => setup.putRate(ctx.tx, { typeId: t.id, rate: row.rate, from: row.from }, ctx.actor));
      if (made.refused) tell('refused', made.refused);
      else {
        here.push({ id: made.value.id, type_id: t.id, from_date: row.from, rate: row.rate, status: 'waiting' });
        keep.push({ oldKey: `${row.type} ${row.from}`, recordId: made.value.id, broughtIn: true });
        known.set(`${row.type} ${row.from}`, { there: true, recordId: made.value.id });
        tell('added', 'It waits for a second person on Loan Types and Rates');
      }
    }
  }
  await origins.keep('loan_rate', keep, ctx.actor.userId, conn);

  for (const t of ctx.old.Pf_loanType) {
    const own = rows.filter((r) => r.type === tidy.code(t.Code) && r.from);
    const said = plain(t.Interest);
    if (!own.length) say.refused('Interest Rate', tidy.code(t.Code), tidy.text(t.Description), `The old books have no review of this type, so the day its rate starts is not known${said ? ` (the type itself says ${said}%)` : ''}. Enter it on Loan Types and Rates.`);
    else if (said && own.filter((r) => r.from === own.at(-1).from).every((r) => r.rate === own.at(-1).rate) && own.at(-1).rate !== said) say.differs('Interest Rate', tidy.code(t.Code), tidy.text(t.Description), `The type itself says ${said}%, and its last review ${own.at(-1).rate}%. The review’s is used.`);
  }
}

/** What the old books give each rank here: { amounts: Map(rank id → kobo), wrong, notes }. */
function limitsOf(ctx, old) {
  const amounts = new Map();
  const notes = [];
  for (let n = 1; n <= 22; n += 1) {
    const { kobo, wrong } = tidy.tryAmount(old[`amount${String(n).padStart(2, '0')}`]);
    const rank = ctx.rankOf.get(n);
    if (wrong) return { wrong };
    if (!rank) { if (kobo) notes.push(`The amount of rank ${n} is left out: that rank did not come in.`); }
    else if (amounts.has(rank) && amounts.get(rank) !== (kobo || 0n)) return { wrong: 'Two old ranks are one rank here, and their limits differ. Enter these limits on Loan Types and Rates.' };
    else amounts.set(rank, kobo || 0n);
  }
  return { amounts, notes };
}

async function limits(ctx, say, typeOf) {
  const conn = ctx.conn;
  const ranks = await repo.ranks(conn);
  const sets = await repo.limitSets(conn);
  const amountsHere = await repo.limitsOf(sets.map((s) => s.id), conn);
  const known = await origins.known('loan_limits', conn);
  const [alone, twice] = apart(ctx.old.loanPerRank, (l) => tidy.code(l.loantype));
  twice.forEach((l) => say.refused('Limits by Rank', tidy.code(l.loantype), '', 'The old books have two sets of limits for this loan type. Neither is brought in: say which one is right.'));
  for (const old of alone) {
    const code = tidy.code(old.loantype);
    const t = typeOf.get(code);
    const tell = (result, why) => say[result]('Limits by Rank', code, t ? t.name : '', why);
    const { amounts, notes, wrong } = limitsOf(ctx, old);
    const before = known.get(code);
    const mine = t && sets.filter((s) => s.type_id === t.id);
    if (!ctx.old.Pf_loanType.some((x) => tidy.code(x.Code) === code)) tell('refused', 'They are of a loan type that is not in the old books.');
    else if (before) {
      // approved ones that were changed since are replaced: they did come in
      const row = await repo.lock('loan_limit_sets', before.recordId, conn);
      tell('here', !row || row.status === 'rejected' ? REJECTED : '');
    } else if (wrong) tell('refused', wrong);
    else if (!t) tell('waits', 'Their loan type is not approved yet. Approve it, and run the load again.');
    else if (mine.length) {
      const now = new Map(amountsHere.filter((a) => a.set_id === mine.at(-1).id).map((a) => [a.rank_id, money.parse(a.amount)]));
      if (ranks.some((r) => (now.get(r.id) || 0n) !== (amounts.get(r.id) || 0n))) tell('stops', stop('Other limits of this type are here.'));
      else { await origins.keep('loan_limits', [{ oldKey: code, recordId: mine.at(-1).id, broughtIn: false }], ctx.actor.userId, conn); tell('here', 'The same ones are here'); }
    } else {
      const none = ranks.filter((r) => !amounts.has(r.id)).map((r) => r.name);
      if (none.length) notes.push(`The old books have no limit for ${none.join(', ')}: entered as 0, so that rank may not borrow until it is changed.`);
      const made = await attempt(ctx, () => setup.putLimits(ctx.tx, { typeId: t.id, amounts: Object.fromEntries(ranks.map((r) => [r.id, money.toDecimal(amounts.get(r.id) || 0n)])) }, ctx.actor));
      if (made.refused) tell('refused', made.refused);
      else {
        await origins.keep('loan_limits', [{ oldKey: code, recordId: made.value.id, broughtIn: true }], ctx.actor.userId, conn);
        tell('added', 'They wait for a second person on Loan Types and Rates');
        notes.forEach((text) => tell('differs', text));
      }
    }
  }
}

async function run(ctx, say) {
  const typeOf = await types(ctx, say);
  await rates(ctx, say, typeOf);
  await limits(ctx, say, typeOf);
}

module.exports = { title: 'Loan Types', run };
