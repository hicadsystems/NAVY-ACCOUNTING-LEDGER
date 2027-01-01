'use strict';

/*
 * Members' balances and what they owe on loans, worked out from payroll's history (history/figures.js) and entered on Open Balance: one
 * batch for each fund, waiting for a second person (opening.history.js). Nothing is posted here, and the loans come into the register when
 * the batch is approved.
 *
 * Nothing is guessed about where money goes. What is not set up yet makes it wait, and the list says what to do:
 *
 *   all of it     a pay code of the history that Pay Codes does not say anything of, or that no loan type names; a loan type of the old
 *                 register, or an old claim's type, that is not here yet
 *   one fund      it is not active, its open month is not the first of the new books, an account of it is not chosen, a rate of its loans
 *                 waits, or there is a sum of numbers that are no member's and no account was named for it (--unnamed)
 *
 * Run again with the same files it adds nothing; with newer ones it takes the place of what still waits, and is refused once approved.
 */
const crypto = require('crypto');
const loanSetup = require('../../../src/modules/loans/loans.setup.repo');
const batches = require('../../../src/modules/opening/opening.history');
const openingRepo = require('../../../src/modules/opening/opening.repo');
const payCodes = require('../../../src/modules/payroll/payroll.codes.repo');
const money = require('../../../src/shared/money');
const periods = require('../../../src/shared/period');
const { keyOf } = require('../../../src/shared/service-number');
const figures = require('../history/figures');
const people = require('../history/people');
const reader = require('../history/read');
const { SOURCES } = require('../history/take');
const lists = require('../history/lists');
const settled = require('../history/settled');
const tidy = require('../tidy');

const AGAIN = 'Then run the load again.';
const PAID_OUT = '9';
const CLOSED = '10';
const SPANS = 12; // how many spans of missing months the head of the list names
/** Months as spans: '02/2015 to 12/2015, 10/2024'. */
function spans(months) {
  const out = [];
  for (const m of [...months].sort((a, b) => a - b)) { const s = out.at(-1); if (s && s[1] === m - 1) s[1] = m; else out.push([m, m]); }
  const text = out.slice(-SPANS).map(([a, b]) => (a === b ? reader.shown(a) : `${reader.shown(a)} to ${reader.shown(b)}`)).join(', ');
  return out.length > SPANS ? `${text}, and ${out.length - SPANS} times before those` : text;
}
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** Where each pay code of the history goes, as Pay Codes and Loan Type say. Answers Map(code → { to, fundId, typeId }). */
async function goesOf(ctx, say, types) {
  const known = new Map((await payCodes.latest(ctx.conn)).map((c) => [c.code.toUpperCase(), c]));
  const naming = (code) => types.filter((t) => t.pay_codes.split(',').some((c) => tidy.code(c) === code));
  const goes = new Map();
  for (const code of ctx.history.codes) {
    const now = known.get(code);
    const named = naming(code);
    const wait = (why) => say.waits('Pay Code', code, '', `${why} ${AGAIN}`);
    if (!now) { wait('Pay Codes does not say where it goes, or what was entered for it is not approved. Say it there.'); continue; }
    if (now.goes_to !== 'loan' && named.length) { wait(`Loan Type gives it to ${named[0].name}, and Pay Codes does not take it for a loan. Make the two agree.`); continue; }
    if (now.goes_to === 'none') { goes.set(code, { to: 'none' }); say.out('Pay Code', code, '', 'Pay Codes says it is not for the ledger, so its deductions are left out.'); continue; }
    if (now.goes_to === 'contribution') { goes.set(code, { to: 'contribution', fundId: now.fund_id }); continue; }
    const own = named.find((t) => t.fund_id === now.fund_id);
    if (!own) { wait('It is a loan’s, and no loan type of its fund names it. Write it on Loan Type.'); continue; }
    goes.set(code, { to: 'loan', fundId: now.fund_id, typeId: own.id });
  }
  return goes;
}

/** The loans of the old register that were paid out: Map(person → Map(type id → loans)); how many were `not`; and whether it `lacks` a type. */
function registerOf(ctx, say, types, members) {
  const typeOf = new Map(ctx.old.Pf_loanType.map((t) => [tidy.code(t.Id), types.find((x) => x.code === tidy.code(t.Code))]));
  const numberOf = new Map(ctx.old.person.map((p) => [tidy.code(p.PersonID), tidy.text(p.SVC_NO)]));
  const register = new Map();
  const lent = ctx.old.pf_LoanRegisters.filter((l) => [PAID_OUT, CLOSED].includes(tidy.code(l.Status)));
  const times = new Map();
  let lacks = false;
  lent.forEach((l) => { const n = tidy.code(tidy.filled(l.LoanAppNo)); times.set(n, (times.get(n) || 0) + 1); });
  for (const l of lent) {
    const number = tidy.code(tidy.filled(l.LoanAppNo));
    const service = numberOf.get(tidy.code(l.PersonID)) || '';
    const who = members.get(keyOf(service));
    const type = typeOf.get(tidy.code(l.LoanTypeID));
    const date = tidy.date(l.EffectiveDate) || tidy.date(l.ApproveDate);
    const { kobo, wrong } = tidy.tryAmount(l.Amount);
    const tell = (result, why) => say[result]('Old Loan', service || number, who ? who.name : '', why);
    if (!type) lacks = true;
    if (!type) tell('waits', `Its loan type is not here yet: approve it on Loan Type. ${AGAIN}`);
    else if (!service) tell('refused', 'It is of a person the old books do not have, so nobody is known to owe it.');
    else if (!date || wrong || !kobo || kobo <= 0n) tell('refused', wrong || (date ? 'It has no amount.' : 'It has no date, so what was deducted for it cannot be told.'));
    else {
      const person = who ? who.id : keyOf(service);
      const state = tidy.code(l.Status) === CLOSED ? 'closed' : tidy.key(l.loanstatus) === 'STOP' ? 'stopped' : 'running';
      const twice = number && times.get(number) > 1;
      const note = [twice && 'The old register gives its number to more than one loan, so it gets a new one.', tidy.key(l.loanstatus) === 'RTD' && 'The old register says the member has retired.'].filter(Boolean).join(' ');
      const mine = register.get(person) || register.set(person, new Map()).get(person);
      mine.set(type.id, [...(mine.get(type.id) || []), { number: number && !twice && number.length <= 60 ? number : null, batch: tidy.text(l.batchNo).slice(0, 20), date, amount: kobo, state, note }]);
    }
  }
  return { register, not: ctx.old.pf_LoanRegisters.length - lent.length, lacks };
}

/** What keeps a fund's figures waiting, in words, or ''. */
function waitsFor(fund, f, { begins, rates, unnamed, asked }) {
  const open = fund && fund.period;
  if (!fund || !fund.is_active) return 'The fund is not active. Set it up under Fund Type.';
  if (open !== begins) return `The books are to begin in ${periods.label(begins)}, and the fund’s open month is ${open ? periods.label(open) : 'not there'}. The two have to be the same month.`;
  if (!fund.surplus_account_id) return 'The fund has no account for its own balance. Choose it under Fund Type.';
  if (f.contributions.length && !fund.contribution_main_id) return 'The fund has no main account for members’ contributions. Choose it under Fund Type.';
  if (f.loans.length && !fund.loan_main_id) return 'The fund has no main account for members’ loans. Choose it under Fund Type.';
  const rate = rates.find((r) => r.status === 'waiting');
  if (rate) return 'An interest rate of one of its loan types waits for a second person. Have it approved on Loan Type.';
  if (f.unnamed <= 0n) return '';
  if (!asked) return `${many(f.numbers, 'number')} in it ${f.numbers === 1 ? 'is' : 'are'} no member’s, and no account is named for what they contributed. Add --unnamed ${fund.code}=the account to the command.`;
  if (!unnamed || !unnamed.of_fund || !unnamed.active) return `The account ${asked} named for the numbers that are no member’s is not an active account of this fund.`;
  return unnamed.id === fund.surplus_account_id ? 'The account named for the numbers that are no member’s is the fund’s own balance, which is worked out. Name another.' : '';
}

/** The rows, loans and hash of a fund's batch, as opening.history.js takes them. */
function batchOf(f, { begins, unnamed }) {
  const rows = f.contributions.filter((c) => c.balance > 0n).map((c) => ({ type: 'contribution', memberId: c.who.id, amount: c.balance }));
  const owed = new Map();
  f.loans.forEach((l) => owed.set(l.who.id, (owed.get(l.who.id) || 0n) + l.owed));
  owed.forEach((amount, memberId) => rows.push({ type: 'loan', memberId, amount }));
  const loans = f.loans.map((l) => ({
    memberId: l.who.id, typeId: l.type.id, number: l.number, amount: money.toDecimal(l.amount), rate: l.rate, months: l.months, owed: money.toDecimal(l.owed), effectiveOn: l.effectiveOn, firstPeriod: l.firstPeriod, batch: l.batch,
    remarks: `${l.from === 'register' ? 'From the old register' : 'Worked out from payroll’s history'}: ${many(l.taken, 'month')} deducted before these books.`,
  }));
  const one = f.unnamed > 0n ? { accountId: unnamed.id, amount: f.unnamed } : null;
  rows.sort((a, b) => a.memberId - b.memberId || a.type.localeCompare(b.type));
  const hash = crypto.createHash('sha256').update(JSON.stringify([begins, rows, loans, one], (_, v) => (typeof v === 'bigint' ? String(v) : v))).digest('hex');
  return { rows, loans, unnamed: one, hash };
}

async function enter(ctx, say, fundId, f, { begins, rates }) {
  const fund = await openingRepo.fundAccounts(fundId, ctx.conn);
  const tell = (result, why) => say[result]('Opening Balances', fund.code, fund.name, why);
  const asked = ctx.history.unnamedOf.get(fund.code);
  const [found] = asked ? await openingRepo.accountsByCode(fundId, [asked], ctx.conn) : [];
  const unnamed = found || null;
  const live = await openingRepo.live(fundId, ctx.conn);
  const loaded = live && live.status === 'loaded';
  const waits = loaded ? '' : waitsFor(fund, f, { begins, rates, unnamed, asked });
  if (waits) { tell('waits', `${waits} ${AGAIN}`); return; }
  if (!f.contributions.length && !f.loans.length && f.unnamed <= 0n) { tell('out', 'Nobody has or owes anything in it.'); return; }
  const batch = batchOf(f, { begins, unnamed: unnamed || { id: null } });
  const last = periods.label(reader.periodOf(ctx.history.last));
  const what = `${many(f.contributions.filter((c) => c.balance > 0n).length, 'member')} with contributions, ${many(f.loans.length, 'loan')}, ${many(f.numbers, 'number')} that ${f.numbers === 1 ? 'is' : 'are'} no member’s`;
  if (loaded) { tell(live.figures_hash === batch.hash ? 'here' : 'refused', live.figures_hash === batch.hash ? 'They are approved and in the books' : 'This fund’s opening balances are approved and in the books. They are not replaced: put a difference right with a journal.'); return; }
  if (batch.rows.length > batches.MOST) { tell('refused', `It has ${batch.rows.length} balances, and one posting holds ${batches.MOST} of members’. Give the contributions and the loans each a fund of their own, or ask for the opening balances to be posted in parts.`); return; }
  const r = await batches.bring(ctx.tx, ctx.actor, { fund: { id: fund.id, code: fund.code, period: fund.period, surplusId: fund.surplus_account_id }, name: `Payroll’s history to ${last}`, ...batch });
  if (r.done === 'file') tell('refused', 'A file of opening balances is on Open Balance for this fund. One or the other: reject the file there to have these.');
  else if (r.done === 'here') tell('here', 'The same figures wait for a second person on Open Balance');
  else tell('added', `${what}. ${r.done === 'replaced' ? 'They took the place of those that waited; what the office had added stays. ' : ''}They wait for a second person on Open Balance.`);
}

function headOf(ctx, r, notLent) {
  const { history } = ctx;
  const out = [['Payroll’s history', `${history.files.join(', ')}: ${history.rows} rows`], ['The books begin on', `01/${reader.shown(history.begins)}`]];
  for (const [source, name] of Object.entries(SOURCES)) {
    const m = history.months(source);
    const absent = m ? [...m.absent].filter((x) => x <= history.last) : [];
    out.push([`Months of ${name}`, m ? `${reader.shown(m.first)} to ${reader.shown(m.last)}${m.last < history.last ? ', and nothing since' : ''}` : 'None in the files']);
    if (absent.length) out.push([`Months of ${name} that are missing for everybody`, spans(absent)]);
  }
  const quiet = history.quiet(history.last);
  if (quiet.length) out.push([`With nothing in ${reader.shown(history.last)}, though they had in the year before`, quiet.map((q) => `${q.payroll || 'no class'} (${SOURCES[q.source]})`).join(', ')]);
  if (history.lost.length) out.push(['Lost months, counted as deducted for a loan deducted before and after', `${history.lost.map(reader.shown).join(', ')}: ${r.filled} deductions`]);
  const counted = [
    [r.after, 'Deductions of later months, left out'], [history.rounded, 'Loan deductions of a part of a kobo, taken to the nearest kobo'], [r.differ.length, 'Deductions that differ between two classes'], [r.both, 'Deductions that differ between IPPIS and the Navy’s payroll, IPPIS’s taken'],
    [[...r.funds.values()].reduce((n, f) => n + f.finished, 0), 'Loans repaid in full before the books begin, not brought in'], [notLent, 'Loans of the old register that were never paid out, not brought in'],
  ];
  return [...out, ...counted.filter(([n]) => n).map(([n, label]) => [label, String(n)])];
}

async function run(ctx, say) {
  const { history, conn } = ctx;
  const title = module.exports.title;
  if (!history) { ctx.heads.set(title, [['Payroll’s history', 'No file of it is in the folder, so no balance and no loan was worked out']]); return; }
  if (history.waits) { say.waits('Payroll’s History', '', '', history.waits); return; }
  const types = await loanSetup.types(conn);
  const goes = await goesOf(ctx, say, types);
  const members = await people.find([...history.numbers.map((n) => n.key), ...ctx.old.person.map((p) => keyOf(p.SVC_NO)), ...ctx.old.Npf_ClaimRegisters.map((c) => keyOf(c.svcno))], conn);
  const { register, not, lacks } = registerOf(ctx, say, types, members);
  history.bad.forEach((b) => say.refused('Row of Payroll’s History', b.number, `${b.file}${b.sheet ? `, ${b.sheet}` : ''}, row ${b.row}`, `${b.why} It is left out.`));
  const lack = [history.codes.some((c) => !goes.has(c)) && 'some of its pay codes', lacks && 'a loan type of the old register', ctx.claims.waits && 'the type of old claims'].filter(Boolean);
  if (lack.length) { say.waits('Opening Balances', '', '', `They cannot be worked out before ${lack.join(' and ')} can be told. See the other rows that wait.`); return; }

  const allRates = await loanSetup.rates(conn);
  const ratesOf = (id) => allRates.filter((r) => r.type_id === id);
  const inUse = new Map(types.map((t) => [t.id, { id: t.id, name: t.name, fundId: t.fund_id, months: t.months, rates: ratesOf(t.id).filter((r) => r.status === 'approved') }]));
  const r = figures.work({ history, members, goes, types: inUse, register, paid: ctx.claims.paid });
  const names = new Map();
  for (const id of r.funds.keys()) names.set(id, (await openingRepo.fundAccounts(id, conn)).name);
  // what the accounts office said was paid, or is owed no more, is left out of everything below
  const office = settled.apply(r, names, ctx.settled, history.last);
  office.wrong.forEach(({ row, why }) => say.refused('Settled', row.number, row.name, `${row.fund}, ${row.what}: ${why}`));
  ctx.toSettle = office.rows;
  const used = new Set([...[...goes.values()].map((g) => g.typeId), ...[...register.values()].flatMap((m) => [...m.keys()])]);

  for (const d of r.differ) say.differs('Deduction in Two Classes', d.number, d.who ? d.who.name : '', `${d.code} of ${reader.shown(d.month)} is ${money.format(d.taken)} in ${d.from || 'one class'} and ${money.format(d.other)} in ${d.by || 'another'}. The first counts: it is the class the member was in last.`);
  for (const f of r.funds.values()) for (const c of f.contributions.filter((x) => x.short > 0n)) say.differs('Contributions', c.who.number, c.who.name, `Old claims paid ${money.format(c.claimed)}, which is ${money.format(c.short)} more than payroll deducted. Brought in at nothing.`);
  for (const t of r.unlent) say.out('Deductions With No Loan', t.type.code || '', t.type.name, `${many(t.members, 'person', 'people')}, ${money.format(t.sum)} in all: the Navy’s payroll took amounts that change from month to month, or stopped more than two years ago, and the old register has no loan for them. No loan is made of them.`);
  const begins = reader.periodOf(history.begins);
  for (const [fundId, f] of [...r.funds].sort((a, b) => a[0] - b[0])) await enter(ctx, say, fundId, f, { begins, rates: allRates.filter((x) => used.has(x.type_id) && inUse.get(x.type_id) && inUse.get(x.type_id).fundId === fundId) });

  ctx.heads.set(title, [...headOf(ctx, r, not), [`In ${settled.FILE} for the accounts office`, String(office.rows.length)], ['Of them settled, and left out', String(office.settled)]]);
  ctx.sheets.set(title, lists.of(r, names, { begins, files: history.files }));
  const count = (k) => [...r.funds.values()].reduce((n, f) => n + f[k].length, 0);
  ctx.counts.set(title, [`From payroll’s history: ${count('contributions')} balances of contributions, ${count('loans')} loans, ${count('look')} loans to look at, ${[...r.funds.values()].reduce((n, f) => n + f.numbers, 0)} contributions of numbers that are no member’s.`, `For the accounts office, in ${settled.FILE}: ${office.rows.length} to look at, ${office.settled} of them settled`]);
}

module.exports = { title: 'Opening Balances', run };
