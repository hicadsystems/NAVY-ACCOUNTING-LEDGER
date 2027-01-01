'use strict';

/*
 * The old claims of members on their funds (Npf_ClaimRegisters), as they stood: NAVIP and the Dependant Fund, through claims/bring-in.js.
 * Nothing is posted. They show a member what was paid, and no second claim of the kind can be made.
 *
 * What one paid comes off the member's contributions, whole: the contributions and what the fund added, the loan taken off it included,
 * for a claim is charged to the member's own account (docs/PLAN.md section 10, 01/01/2027). That is for the opening balances to do:
 * ctx.claims = { waits, paid: Map(fund id → Map(person → kobo)) }, where a person is a member's id, or the key of a number that is no
 * member's.
 *
 *   paid          approved, or with an amount paid: brought in and taken off
 *   anything else (pending, turned round, no status): nothing was paid, so it is listed and nothing is taken off
 *   refused       the fund it names is none of NAVIP or the Dependant Fund, or its own amounts do not agree: listed, and nothing is taken off
 */
const bringIn = require('../../../src/modules/claims/bring-in');
const claimsRepo = require('../../../src/modules/claims/claims.repo');
const setup = require('../../../src/modules/claims/claims.setup.repo');
const { conflict } = require('../../../src/shared/errors');
const money = require('../../../src/shared/money');
const { keyOf } = require('../../../src/shared/service-number');
const tidy = require('../tidy');
const people = require('../history/people');
const { bring } = require('../bring');

const KINDS = [['navip', /NAVIP/], ['dependant', /DEPEND/]];
const AMOUNTS = { TotalContribution: 'contribution', interest: 'addition', loan: 'loan', AmountDue: 'due', amountPaid: 'paid' };
const WAITS = 'Its claim type is not here yet. Enter it on Claim Type with the old code, have it approved, and run the load again.';

/** The claim type an old fund code is: by its old code, or by what the old books call that fund. */
function typesOf(ctx, types) {
  const ready = types.filter((t) => t.status === 'approved');
  return (code) => {
    const called = tidy.key((ctx.old.pf_Funds.find((f) => tidy.code(f.Code) === code) || {}).Description);
    const kind = (KINDS.find(([, word]) => word.test(called)) || [])[0];
    const own = ready.find((t) => t.old_code && tidy.code(t.old_code) === code);
    if (own) return own.calculation === 'discharge' ? {} : { type: own };
    return { kind, type: kind && ready.find((t) => t.calculation === kind) };
  };
}

/** An old claim as it is brought in, or { wrong }. */
function readClaim(old) {
  const a = {};
  for (const [column, name] of Object.entries(AMOUNTS)) {
    const { kobo, wrong } = tidy.tryAmount(old[column]);
    if (wrong) return { wrong };
    a[name] = kobo || 0n;
    if (a[name] < 0n) return { wrong: 'One of its amounts is below nothing.' };
  }
  const status = tidy.key(old.status);
  return { ...a, status, isPaid: status === 'APPROVED' || a.paid > 0n, date: tidy.date(old.appdate) || tidy.date(old.statusdate), on: tidy.date(old.statusdate) || tidy.date(old.appdate) };
}

async function run(ctx, say) {
  const conn = ctx.conn;
  const list = ctx.old.Npf_ClaimRegisters;
  ctx.claims = { waits: 0, paid: new Map() };
  if (!list.length) return;
  const typeOf = typesOf(ctx, await setup.types(conn));
  const members = await people.find(list.map((c) => keyOf(c.svcno)), conn);
  const banks = new Map(ctx.old.py_Banks.map((b) => [tidy.code(b.Id), tidy.code(tidy.filled(b.bankcode))]));
  const bankHere = new Map((await claimsRepo.banks(conn)).map((b) => [tidy.code(b.code), b.id]));

  const rows = new Map();
  let strangers = 0;
  for (const old of list) {
    const number = tidy.text(old.svcno);
    const who = members.get(keyOf(number));
    const tell = (result, why) => say[result]('Old Claim', number, who ? who.name : tidy.text(old.Beneficiary), why);
    const { kind, type } = typeOf(tidy.code(old.FundTypeID));
    const c = readClaim(old);
    if (!type && !kind) { tell('refused', `It is of the old fund ${tidy.text(old.FundTypeID) || 'with no code'}, which is neither NAVIP nor the Dependant Fund, so what it took from which fund is not known. Nothing is taken off for it.`); continue; }
    if (!type) { ctx.claims.waits += 1; tell('waits', WAITS); continue; }
    if (c.wrong) { tell('refused', `${c.wrong} Nothing is taken off for it: put it right by hand.`); continue; }
    if (!c.isPaid) { tell('out', `It stood as ${tidy.text(old.status) || 'nothing at all'} and nothing was paid. Nothing is taken off for it. If it was paid, say so.`); continue; }
    if (c.contribution + c.addition - c.loan !== c.due) { tell('refused', `Contributions ${money.format(c.contribution)} and addition ${money.format(c.addition)} less loan ${money.format(c.loan)} is not the amount due, ${money.format(c.due)}. Nothing is taken off for it: say which is right.`); continue; }
    const person = who ? who.id : keyOf(number);
    const fund = ctx.claims.paid.get(type.fund_id) || ctx.claims.paid.set(type.fund_id, new Map()).get(type.fund_id);
    fund.set(person, (fund.get(person) || 0n) + c.contribution + c.addition);
    if (!who) { strangers += 1; tell('out', 'The number is no member’s here, so there is nobody to show it to. What it paid is taken off what that number contributed.'); continue; }
    if (!c.date) { tell('refused', 'It has no date, so it cannot be shown as a claim. What it paid is taken off the member’s contributions all the same.'); continue; }
    const dependant = type.calculation === 'dependant' ? tidy.text(old.Beneficiary) : null;
    const at = `${type.id}:${who.id}:${dependant ? tidy.key(dependant) : ''}`;
    const had = rows.get(at);
    if (had) {
      // the old key is the number, the fund and the beneficiary: a NAVIP claim paid to two people is two rows there and one claim here
      for (const k of ['contribution', 'addition', 'loan', 'due']) had.c[k] += c[k];
      had.note = 'The old books have it in more than one row. They are one claim here.';
      continue;
    }
    rows.set(at, { oldKey: tidy.code(old.Id), what: 'Old Claim', number, name: who.name, old, c, type, who, dependant });
  }

  const standing = new Map();
  await bring(ctx, say, 'old_claim', [...rows.values()], {
    find: async () => null,
    add: async (r) => {
      if (!standing.has(r.who.id)) standing.set(r.who.id, await claimsRepo.standing(r.who.id, conn));
      if (standing.get(r.who.id).some((s) => s.type_id === r.type.id && tidy.key(s.dependant) === tidy.key(r.dependant))) throw conflict('A claim of this kind stands here already, and a member has one of a kind. What the old one paid is taken off all the same. Look at the two.');
      const account = tidy.code(tidy.filled(r.old.acctno));
      const made = await bringIn.claim(ctx.tx, ctx.actor, {
        typeId: r.type.id, memberId: r.who.id, dependant: r.dependant ? r.dependant.slice(0, 150) : null, date: r.c.date, gross: money.toDecimal(r.c.contribution), addition: money.toDecimal(r.c.addition), deducted: money.toDecimal(r.c.loan), due: money.toDecimal(r.c.due),
        beneficiary: tidy.text(r.old.Beneficiary).slice(0, 150) || null, bankId: bankHere.get(banks.get(tidy.code(r.old.bank))) || null, accountNumber: /^\d{10}$/.test(account) ? account : null,
        remarks: tidy.text(r.old.Remark).slice(0, 255) || null, batch: tidy.text(r.old.BatchNo).slice(0, 30) || null, status: 'paid', paidOn: r.c.on,
      });
      return made.id;
    },
  });
  if (strangers) ctx.heads.set('Old Claims', [['Old claims of numbers that are no member’s', String(strangers)]]);
}

module.exports = { title: 'Old Claims', run };
