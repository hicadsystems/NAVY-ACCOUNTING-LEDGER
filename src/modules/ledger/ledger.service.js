'use strict';

/*
 * The posting engine (docs/PLAN.md section 4). The only way into the journal and the balances: post() and reverse().
 * What the rest of the app may call, and how, is written in ledger.api.js.
 *
 * Order of the locks, the same in every posting, so that two of them wait for one another instead of blocking each
 * other: the caller's own record first, then the fund's month (fund_periods), the source key, the accounts in the
 * order of their ids, and last the balances in the same order. Month-end locks the same month row before it closes it,
 * so a posting is either wholly before the close or refused after it.
 */
const db = require('../../db');
const audit = require('../../shared/audit');
const money = require('../../shared/money');
const periods = require('../../shared/period');
const { parseIsoDate } = require('../../shared/dates');
const { AppError, conflict, notFound, validationError } = require('../../shared/errors');
const repo = require('./ledger.repo');

// how many times a posting is tried when MySQL breaks a deadlock
const ATTEMPTS = 6;
const MAX_LINES = 65000;
const SOURCE_KEY = /^[a-z][a-z0-9-]*(:[A-Za-z0-9][A-Za-z0-9/._-]*)+$/;
const KIND = /^[a-z][a-z-]{1,19}$/;
// the letters a document's number starts with. An opening balances document is numbered with the journals
const PREFIX = Object.freeze({ receipt: 'R', payment: 'P', journal: 'J', opening: 'J', payroll: 'PY', investment: 'IV', closing: 'J', school: 'SW', claim: 'CL' });

const refuse = (code, message, fields) => new AppError(422, code, message, fields);

/** Runs work that posts, in one transaction, again from the start when MySQL breaks a deadlock. */
function transaction(work) {
  return db.transaction(work, { attempts: ATTEMPTS });
}

function wholeId(value, what) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`The ledger needs ${what} as an id.`);
  return value;
}

function text(value, what, max) {
  const s = String(value ?? '').trim();
  if (!s) throw validationError(`Give ${what}.`);
  if (s.length > max) throw validationError(`${what[0].toUpperCase()}${what.slice(1)} is longer than ${max} characters.`);
  return s;
}

/** An amount of a line in kobo: nothing, '' and '0.00' are none; a negative one is refused. */
function side(value, line) {
  if (value === undefined || value === null || value === '') return 0n;
  let kobo;
  try {
    kobo = money.parse(value);
  } catch (err) {
    throw refuse('LEDGER_AMOUNT', `Line ${line}: ${err.message}`);
  }
  if (kobo < 0n) throw refuse('LEDGER_AMOUNT', `Line ${line}: an amount is above zero. Put it on the other side instead of making it negative.`);
  return kobo;
}

/** The lines checked by themselves: { lines (kobo), total, movements (per account, in the order of their ids) }. */
function readLines(input) {
  if (!Array.isArray(input) || input.length < 2) throw refuse('LEDGER_LINES', 'A posting has at least two lines.');
  if (input.length > MAX_LINES) throw refuse('LEDGER_LINES', `A posting has at most ${MAX_LINES} lines.`);
  const byAccount = new Map();
  let debits = 0n;
  let credits = 0n;
  const lines = input.map((l, i) => {
    const line = i + 1;
    const accountId = wholeId(l.accountId, `the account of line ${line}`);
    const debit = side(l.debit, line);
    const credit = side(l.credit, line);
    if (debit > 0n && credit > 0n) throw refuse('LEDGER_SIDE', `Line ${line} has both a debit and a credit. A line has one of them.`);
    if (debit === 0n && credit === 0n) throw refuse('LEDGER_SIDE', `Line ${line} has neither a debit nor a credit.`);
    debits = money.add(debits, debit);
    credits = money.add(credits, credit);
    const m = byAccount.get(accountId) || { accountId, debit: 0n, credit: 0n };
    m.debit = money.add(m.debit, debit);
    m.credit = money.add(m.credit, credit);
    byAccount.set(accountId, m);
    const memo = String(l.memo ?? '').trim();
    if (memo.length > 200) throw refuse('LEDGER_LINES', `Line ${line}: the remarks are longer than 200 characters.`);
    return { accountId, debit, credit, memo: memo || null };
  });
  if (debits !== credits) {
    const by = debits > credits ? debits - credits : credits - debits;
    throw refuse('LEDGER_UNBALANCED', `Debits (${money.format(debits)}) and credits (${money.format(credits)}) differ by ${money.format(by)}.`);
  }
  const movements = [...byAccount.values()].sort((a, b) => a.accountId - b.accountId);
  return { lines, total: debits, movements };
}

/** Every account exists, is active, under an active main account, and is one this fund may post to. */
async function checkAccounts(fundId, movements, conn) {
  const ids = movements.map((m) => m.accountId);
  const found = new Map((await repo.accountsForPosting(ids, conn)).map((a) => [a.id, a]));
  const owners = await repo.bankOwners(ids, conn);
  for (const id of ids) {
    const a = found.get(id);
    if (!a) throw refuse('LEDGER_ACCOUNT', 'One of the accounts is not in the chart of accounts.');
    const called = `${a.code} ${a.name}`;
    if (!a.is_active) throw refuse('LEDGER_ACCOUNT', `${called} is inactive: nothing can be posted to it.`);
    if (!a.main_active) throw refuse('LEDGER_ACCOUNT', `${called} is under an inactive main account: nothing can be posted to it.`);
    if (a.fund_id !== null && a.fund_id !== fundId) throw refuse('LEDGER_ACCOUNT', `${called} belongs to another fund.`);
    // a bank or trustee account is of the fund (or funds) that name it
    const named = owners.filter((o) => o.account_id === id);
    if (named.length && !named.some((o) => o.fund_id === fundId)) {
      throw refuse('LEDGER_ACCOUNT', `${called} is the account of ${named[0].fund_name}, not of this fund.`);
    }
  }
}

function readDate(value) {
  const d = parseIsoDate(value);
  if (!d.valid || !d.value) throw validationError('Give the date.', { date: d.error || 'Give the date.' });
  return { date: d.value, period: periods.parse(d.value.slice(0, 4) + d.value.slice(5, 7)).code };
}

/** Throws unless the month row is there and open. */
async function assertOpen(row, fundId, period, conn) {
  if (row && row.status === 'open') return;
  const open = await repo.openPeriod(fundId, conn);
  const state = row ? `${periods.label(period)} is closed` : `${periods.label(period)} is not open`;
  throw conflict(`${state}: nothing can be posted to it.${open ? ` The open month is ${periods.label(open)}.` : ''}`, 'PERIOD_NOT_OPEN');
}

/** The one place a posting is written. `spec` is post()'s input, checked; `reverses` the entry it reverses. */
async function write(tx, actor, spec, reverses = null) {
  const conn = tx.connection;
  const { fundId, date, period, sourceKey, enteredBy } = spec;

  // 1. the month: from here on no other posting of the fund, and no month-end, can pass
  const month = await repo.lockPeriod(fundId, period, conn);

  // 2. the source key, before anything else can refuse: a repeated request is told what it posted the first time,
  //    even when the month has been closed since
  if (!(await repo.takeSourceKey(sourceKey, conn))) {
    const holder = await repo.sourceKeyHolder(sourceKey, conn, true);
    if (!holder) throw conflict('This is being posted by another request. Try again.', 'LEDGER_BUSY');
    return { posted: false, entryId: holder.entry_id, number: holder.number };
  }

  // 3. everything that can refuse
  await assertOpen(month, fundId, period, conn);
  if (enteredBy === actor.userId || (spec.changedBy && spec.changedBy === actor.userId)) {
    throw new AppError(403, 'SAME_PERSON', 'You entered this, so another person must approve it.');
  }
  const { lines, total, movements } = readLines(spec.lines);
  await checkAccounts(fundId, movements, conn);

  // 4. the entry, its lines, the balances and the audit row
  const entry = {
    ...spec,
    total: money.toDecimal(total),
    reversesId: reverses ? reverses.id : null,
    reason: spec.reason || null,
    approvedBy: actor.userId,
  };
  const entryId = await repo.insertEntry(entry, conn);
  const decimal = (l) => ({ ...l, debit: money.toDecimal(l.debit), credit: money.toDecimal(l.credit) });
  await repo.insertLines(entryId, entry, lines.map(decimal), conn);
  await repo.addMovements(fundId, period, movements.map(decimal), conn);
  await repo.giveSourceKey(sourceKey, entryId, conn);
  await audit.record(tx, actor, {
    action: 'INSERT',
    table: 'journal_entries',
    recordId: spec.number,
    changes: [
      { field: 'entry', from: null, to: entryId },
      { field: 'fund_id', from: null, to: fundId },
      { field: 'date', from: null, to: date },
      { field: 'amount', from: null, to: entry.total },
      { field: 'lines', from: null, to: lines.length },
      { field: 'posted_for', from: null, to: sourceKey },
      { field: 'entered_by', from: null, to: await repo.userName(enteredBy, conn) },
      ...(reverses ? [{ field: 'reverses', from: null, to: reverses.number }, { field: 'reason', from: null, to: spec.reason }] : []),
    ],
  });
  return { posted: true, entryId, number: spec.number };
}

/**
 * Runs `work` so that when it throws, nothing it did is left in the caller's transaction, even if the caller catches
 * the error and goes on.
 */
async function wholeOrNothing(tx, work) {
  await tx.query('SAVEPOINT ledger_posting');
  try {
    const result = await work();
    await tx.query('RELEASE SAVEPOINT ledger_posting');
    return result;
  } catch (err) {
    // after a deadlock there is no transaction left to go back in: db.js refuses everything that follows
    await tx.query('ROLLBACK TO SAVEPOINT ledger_posting').catch(() => {});
    if (err.code === 'ER_WARN_DATA_OUT_OF_RANGE') throw refuse('LEDGER_AMOUNT', 'The balance of an account would be larger than the system holds.');
    throw err;
  }
}

function assertCaller(tx, actor) {
  if (!tx || !tx.connection || typeof tx.query !== 'function') throw new Error('Post inside a transaction: ledger.transaction(async (tx) => ...).');
  if (!actor || !actor.userId || !actor.username) throw new Error('A posting needs the person who approves it (req.actor).');
}

function readSpec(input) {
  const { date, period } = readDate(input.date);
  if (!KIND.test(String(input.kind || ''))) throw new Error('A posting needs its kind, for example "receipt".');
  if (!SOURCE_KEY.test(String(input.sourceKey || '')) || input.sourceKey.length > 120) {
    throw new Error(`"${input.sourceKey}" is not a source key: write it like payroll:NVP:3:202612.`);
  }
  return {
    fundId: wholeId(input.fundId, 'the fund'),
    date,
    period,
    kind: input.kind,
    number: text(input.number, 'the number', 12),
    reference: text(input.reference, 'the reference', 50),
    narration: text(input.narration, 'the narration', 200),
    sourceKey: input.sourceKey,
    enteredBy: wholeId(input.enteredBy, 'who entered it'),
    changedBy: input.changedBy ? wholeId(input.changedBy, 'who changed it') : null,
    lines: input.lines,
  };
}

/** What makes it impossible to close a fund's year twice. */
const yearKey = (fundId, year) => `year-end:${fundId}:${year}`;

/** The entry that closes a year is dated its last day and holds the year's own key: the statements know it by its kind alone. */
function assertClosing(spec) {
  const isKey = spec.sourceKey.startsWith('year-end:');
  if (spec.kind !== 'closing' && !isKey) return;
  if (spec.kind !== 'closing' || !spec.date.endsWith('-12-31') || spec.sourceKey !== yearKey(spec.fundId, spec.date.slice(0, 4))) {
    throw new Error('A posting of kind "closing" is dated 31 December and posted for year-end:<fund>:<year>, and nothing else is.');
  }
}

/** Posts one entry. See ledger.api.js. */
async function post(tx, actor, input) {
  assertCaller(tx, actor);
  const spec = readSpec(input);
  if (spec.sourceKey.startsWith('reversal:')) throw new Error('Reverse an entry with reverse(), not with post().');
  assertClosing(spec);
  return wholeOrNothing(tx, () => write(tx, actor, spec));
}

/** Reverses one entry with exactly the opposite lines. See ledger.api.js. */
async function reverse(tx, actor, input) {
  assertCaller(tx, actor);
  const entryId = wholeId(input.entryId, 'the entry to reverse');
  const fundId = wholeId(input.fundId, 'the fund');
  const original = await repo.findEntry(entryId, tx.connection);
  // an entry never changes, so reading it before the locks is safe
  if (!original || original.fund_id !== fundId) throw notFound('That entry is not in this fund.');
  if (original.reverses_id) throw conflict('A reversal is not itself reversed. Enter a new document instead.', 'IS_A_REVERSAL');
  const reason = text(input.reason, 'the reason for the reversal', 255);
  const lines = (await repo.entryLines(entryId, tx.connection)).map((l) => ({ accountId: l.account_id, debit: l.credit, credit: l.debit, memo: l.memo }));
  const spec = readSpec({
    ...input,
    // what takes a year's closing back is left out of the statements as the closing is
    kind: original.kind === 'closing' ? 'closing' : input.kind || 'journal',
    reference: input.reference || `Reversal of ${original.number}`,
    narration: input.narration || `Reversal of ${original.narration}`.slice(0, 200),
    sourceKey: `reversal:${entryId}`,
    lines,
  });
  if (spec.date < original.entry_date) {
    throw validationError('A reversal is not dated before the entry it reverses.', { date: 'Not before the date of the entry it reverses.' });
  }
  if (original.kind === 'closing' && spec.period !== original.period) {
    throw conflict(`${original.number} closed the year ${original.period.slice(0, 4)}: it is reversed in December ${original.period.slice(0, 4)} or not at all.`, 'CLOSED_A_YEAR');
  }
  return wholeOrNothing(tx, async () => {
    const done = await write(tx, actor, { ...spec, reason }, original);
    // what was reversed may be posted again: its source key is free from the same moment
    if (done.posted && (await repo.freeSourceKey(entryId, tx.connection)) !== 1) {
      throw conflict(`${original.number} no longer holds its source key, so it was not reversed. Run npm run ledger:check.`, 'LEDGER_KEY_MISSING');
    }
    return done;
  });
}

/** The number of a new document: R, P, J, PY or IV, the year, and the fund's next serial in that year. */
async function nextNumber(tx, { fundId, kind, date }) {
  const prefix = PREFIX[kind];
  if (!prefix) throw new Error(`No number is set for documents of kind "${kind}".`);
  // A1, agreed by the owner on 29/12/2026: numbering starts again each year. Only this line knows it.
  const year = date.slice(0, 4);
  const serial = await repo.nextNumber(fundId, prefix, year, tx.connection);
  return `${prefix}${year}${String(serial).padStart(4, '0')}`;
}

/** Holds the month open to the end of the transaction, or refuses: for a document being entered in it. */
async function holdOpenPeriod(tx, fundId, period) {
  await assertOpen(await repo.holdPeriod(fundId, periods.parse(period).code, tx.connection), fundId, period, tx.connection);
}

// ---- a member's account ----

/** The main account members' accounts of this type hang on in the fund, or a refusal. */
async function memberMain(fundId, type, conn) {
  wholeId(fundId, 'the fund');
  if (!['contribution', 'loan'].includes(type)) throw new Error('A member account is of type "contribution" or "loan".');
  const fund = await repo.fundMains(fundId, conn);
  if (!fund) throw notFound('That fund does not exist.');
  const mainId = type === 'loan' ? fund.loan_main_id : fund.contribution_main_id;
  if (!mainId) throw conflict(`${fund.name} has no members’ ${type} account: set it on Fund Type.`, 'NO_CONTROL_ACCOUNT');
  return mainId;
}

/**
 * The member's contribution or loan account in a fund, opened when there is none: { accountId, opened }. Found by the
 * member's id, never by a service number.
 */
async function openMemberAccount(tx, actor, { fundId, memberId, type }) {
  wholeId(memberId, 'the member');
  const mainId = await memberMain(fundId, type, tx.connection);
  const known = await repo.findMemberAccount(fundId, mainId, memberId, tx.connection);
  if (known) return { accountId: known, opened: false };
  const made = await repo.insertMemberAccount(fundId, mainId, memberId, actor.userId, tx.connection);
  // another request opened it a moment ago: read what it committed
  if (!made) return { accountId: await repo.findMemberAccount(fundId, mainId, memberId, tx.connection, true), opened: false };
  await audit.record(tx, actor, {
    action: 'INSERT',
    table: 'accounts',
    recordId: made,
    changes: [{ field: 'member_id', from: null, to: memberId }, { field: 'fund_id', from: null, to: fundId }, { field: 'type', from: null, to: type }],
  });
  return { accountId: made, opened: true };
}

const OPEN_AT_ONCE = 1000;

/**
 * The same for many members at once, for a file or a payroll month: Map(member id → account id). One audit row says
 * how many were opened.
 */
async function openMemberAccounts(tx, actor, { fundId, memberIds, type }) {
  const mainId = await memberMain(fundId, type, tx.connection);
  const ids = [...new Set(memberIds)].sort((a, b) => a - b);
  const out = new Map();
  let opened = 0;
  for (let i = 0; i < ids.length; i += OPEN_AT_ONCE) {
    const part = ids.slice(i, i + OPEN_AT_ONCE);
    part.forEach((id) => wholeId(id, 'the member'));
    for (const a of await repo.memberAccounts(fundId, mainId, part, tx.connection)) out.set(a.member_id, a.id);
    const without = part.filter((id) => !out.has(id));
    if (!without.length) continue;
    opened += await repo.insertMemberAccounts(fundId, mainId, without, actor.userId, tx.connection);
    for (const a of await repo.memberAccounts(fundId, mainId, without, tx.connection, true)) out.set(a.member_id, a.id);
  }
  if (opened) {
    await audit.record(tx, actor, {
      action: 'INSERT', table: 'accounts', recordId: `Fund ${fundId}`, changes: [{ field: 'members’ accounts opened', from: null, to: opened }, { field: 'type', from: null, to: type }],
    });
  }
  return out;
}

/** The member's account id, or null when none is open. */
async function findMemberAccount({ fundId, memberId, type }, conn = null) {
  const fund = await repo.fundMains(fundId, conn);
  const mainId = fund && (type === 'loan' ? fund.loan_main_id : fund.contribution_main_id);
  return mainId ? repo.findMemberAccount(fundId, mainId, memberId, conn) : null;
}

/**
 * The accounts of a record that turned out to be another member's go to that member. An account of a kind the other
 * does not have is simply theirs from now on, with everything posted to it. When both have one, nothing here moves
 * the money: `both` names the two and what the first still holds, for the caller to post, and closeMemberAccount
 * shuts the first one after.
 */
async function giveMemberAccounts(tx, actor, { fromId, toId }) {
  wholeId(fromId, 'the member');
  wholeId(toId, 'the member');
  const given = [];
  const both = [];
  for (const a of await repo.lockMemberAccounts(fromId, toId, tx.connection)) {
    if (a.other_id) {
      const held = (await repo.lockedMovements(a.fund_id, a.id, tx.connection)).reduce((t, r) => money.add(t, net(r)), 0n);
      both.push({ fundId: a.fund_id, accountId: a.id, toAccountId: a.other_id, balance: money.toDecimal(held) });
      continue;
    }
    await repo.giveAccount(a.id, toId, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'accounts', recordId: a.id, changes: [{ field: 'member_id', from: fromId, to: toId }] });
    given.push(a.id);
  }
  return { given, both };
}

/** Shuts a member's account that holds nothing: nothing can be posted to it again, and its history stays. */
async function closeMemberAccount(tx, actor, { fundId, accountId }) {
  const held = (await repo.lockedMovements(fundId, accountId, tx.connection)).reduce((t, r) => money.add(t, net(r)), 0n);
  if (held !== 0n) throw conflict(`The account still holds ${money.sided(held)}.`, 'ACCOUNT_NOT_EMPTY');
  await repo.closeAccount(accountId, tx.connection);
  await audit.record(tx, actor, { action: 'UPDATE', table: 'accounts', recordId: accountId, changes: [{ field: 'is_active', from: 1, to: 0 }] });
}

/** Of these source keys, the ones a standing entry holds: Set. A reversed entry holds its key no more. */
const standingKeys = async (keys, conn = null) => new Set(await repo.standingKeys(keys, conn));

// ---- reading ----

/** Reads that must agree with one another, taken at one moment. */
const atOneMoment = (work) => db.transaction((tx) => work(tx.connection));

const net = (row) => money.subtract(money.parse(row.debit), money.parse(row.credit));
const LAST = '999912';

/** An account's balance in a fund at the end of a month (now, without one): debits less credits, as decimal text. */
async function balance({ fundId, accountId, upTo = LAST }, conn = null) {
  return money.toDecimal(net(await repo.movement(fundId, accountId, null, periods.parse(upTo).code, conn)));
}


/**
 * One account from a month to a month: what was brought forward, a page of its lines with the balance after each, the
 * movement and the closing balance. Amounts are decimal text; a balance is debits less credits.
 */
async function history({ fundId, accountId, from, to, page = 1, pageSize = 25 }) {
  if (periods.compare(from, to) > 0) throw validationError('The first month is after the last.', { from: 'Not after the last month.' });
  const first = periods.firstDay(from);
  const last = periods.lastDay(to);
  return atOneMoment(async (conn) => {
    const before = net(await repo.movement(fundId, accountId, null, periods.previous(from), conn));
    const moved = await repo.movement(fundId, accountId, from, to, conn);
    const total = await repo.countHistory(fundId, accountId, first, last, conn);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const at = Math.min(Math.max(1, page), totalPages);
    const offset = (at - 1) * pageSize;
    let running = offset ? money.add(before, net(await repo.sumBefore(fundId, accountId, first, last, offset, conn))) : before;
    const rows = (await repo.historyPage(fundId, accountId, first, last, pageSize, offset, conn)).map((r) => {
      running = money.add(running, net(r));
      return {
        id: r.id, entryId: r.entry_id, date: r.entry_date, number: r.number, kind: r.kind, reference: r.reference,
        narration: r.memo || r.narration, debit: r.debit, credit: r.credit, balance: money.toDecimal(running),
      };
    });
    return {
      opening: money.toDecimal(before),
      debit: moved.debit,
      credit: moved.credit,
      closing: money.toDecimal(money.add(before, net(moved))),
      rows,
      page: at,
      pageSize,
      total,
      totalPages,
    };
  });
}

const TRIAL_MODES = Object.freeze(['main', 'all', 'one']);

/**
 * The trial balance at the end of a month. mode 'all': every account with a balance; 'main': the debit balances and
 * the credit balances under each main account added up apart, as the old system does; 'one': the accounts of one main
 * account. The totals are of the whole list, whatever the page. beforeClosing: of a December whose year is closed, as it was before.
 */
async function trialBalance({ fundId, upTo, beforeClosing = false, mode = 'main', mainId = null, page = 1, pageSize = 25 }) {
  if (!TRIAL_MODES.includes(mode)) throw validationError('Choose what the trial balance shows.', { mode: 'Choose main, all or one.' });
  if (mode === 'one' && !mainId) throw validationError('Choose the main account.', { main: 'Choose the main account.' });
  const month = periods.parse(upTo).code;
  return atOneMoment(async (conn) => {
    const totals = await repo.trialTotals(fundId, month, { mainId: mode === 'one' ? mainId : null, beforeClosing }, conn);
    const total = mode === 'main' ? totals.mains : totals.accounts;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const at = Math.min(Math.max(1, page), totalPages);
    const window = { beforeClosing, limit: pageSize, offset: (at - 1) * pageSize };
    const rows = mode === 'main'
      ? await repo.trialMains(fundId, month, window, conn)
      : await repo.trialAccounts(fundId, month, { ...window, mainId: mode === 'one' ? mainId : null }, conn);
    const difference = net(totals);
    return {
      rows, debit: totals.debit, credit: totals.credit, difference: money.toDecimal(difference), agrees: difference === 0n,
      page: at, pageSize, total, totalPages,
    };
  });
}

/** Whether a fund's debit balances equal its credit balances at the end of a month: { agrees, difference }. */
async function trialAgrees(fundId, upTo, conn = null) {
  const difference = net(await repo.trialTotals(fundId, upTo, {}, conn));
  return { agrees: difference === 0n, difference: money.toDecimal(difference) };
}

const asMap = (rows, key) => new Map(rows.map((r) => [r[key], r.balance]));

/** Balances now, for lists: Map of account id (or main account id, or fund id) to decimal text; nil accounts are absent. */
const balances = async (fundId, accountIds, conn = null) => asMap(await repo.balancesOf(fundId, LAST, accountIds, conn), 'account_id');
const mainBalances = async (fundId, conn = null) => asMap(await repo.balancesByMain(fundId, LAST, conn), 'main_id');
const balancesByFund = async (what, conn = null) => asMap(await repo.balancesByFund(what, conn), 'fund_id');

/**
 * Income, expenses and the surplus of a range of months, with the accounts they are made of. Income is shown as the
 * credit it is, expenses as the debit. What closed a year is left out, so a closed year still answers what it earned and spent.
 */
async function incomeAndExpenses(fundId, from, to, conn = null) {
  const read = async (digit, sign) => (await repo.classMovement(fundId, digit, from, to, conn)).map((r) => {
    const kobo = money.parse(r.balance);
    return { id: r.id, code: r.code, name: r.name, kobo: sign < 0 ? -kobo : kobo };
  });
  const income = await read('4', -1);
  const expenses = await read('5', 1);
  const total = (rows) => rows.reduce((t, r) => money.add(t, r.kobo), 0n);
  const shown = (rows) => rows.map(({ kobo, ...r }) => ({ ...r, amount: money.toDecimal(kobo) }));
  return {
    income: money.toDecimal(total(income)),
    expenses: money.toDecimal(total(expenses)),
    surplus: money.toDecimal(money.subtract(total(income), total(expenses))),
    incomeAccounts: shown(income),
    expenseAccounts: shown(expenses),
  };
}

// ---- closing a year ----

/**
 * What stands on the income and expense accounts at the end of a year, account by account: [{ id, class, code, name, active,
 * balance, earlier }]. balance is debits less credits; earlier is the part from the years before it, when they were not closed.
 */
async function resultsAt({ fundId, year }, conn = null) {
  return (await repo.resultsAt(fundId, `${year}01`, `${year}12`, conn)).map(({ main_code: main, ...r }) => ({ ...r, class: main[0], active: !!r.active }));
}

// ---- the statements ----

/*
 * Movements over one or more ranges of months, for one fund or several added together: what the balance sheet and the
 * surplus are made of. A range is { from, to } (both months; from null is from the beginning), or null for a time there
 * is nothing to show for; its `except` names funds it leaves out. withoutClosings leaves out what closed a year. Every row has nets: one per range, debits less credits as decimal text, and posted: whether
 * anything was posted in it; a null range gives null for both. Read them inside one transaction, passed as conn.
 */
const BEGINNING = '100001';
function readRanges(ranges) {
  const asked = ranges.map((r) => (r ? { from: r.from ? periods.parse(r.from).code : BEGINNING, to: periods.parse(r.to).code, except: r.except || [] } : null));
  const shown = asked.filter(Boolean);
  const at = asked.map((r) => (r ? shown.indexOf(r) : -1));
  return {
    shown,
    nets: (row) => at.map((i) => (i < 0 ? null : row[`net${i}`])),
    posted: (row) => at.map((i) => (i < 0 ? null : row[`posted${i}`] === 1)),
  };
}

/** [{ mainId, nets, posted }], the main accounts anything was posted under. */
async function movementsByMain({ fundIds, ranges, withoutClosings = false }, conn) {
  const r = readRanges(ranges);
  if (!r.shown.length || !fundIds.length) return [];
  return (await repo.movedByMain(fundIds, r.shown, withoutClosings, conn)).map((row) => ({ mainId: row.main_id, nets: r.nets(row), posted: r.posted(row) }));
}

/**
 * The accounts under these main accounts: [{ mainId, mainCode, mainName, accountId, fundId, code, name, accounts, live,
 * nets, posted }]. The members' accounts of a main account are one row, with accountId and fundId null; accounts is how
 * many there are and live how many are not at nil.
 */
async function movementsByAccount({ fundIds, mainIds, ranges, withoutClosings = false }, conn) {
  const r = readRanges(ranges);
  if (!r.shown.length || !fundIds.length || !mainIds.length) return [];
  return (await repo.movedByAccount(fundIds, mainIds, r.shown, withoutClosings, conn)).map((row) => ({
    mainId: row.main_id, mainCode: row.main_code, mainName: row.main_name, accountId: row.account_id, fundId: row.fund_id,
    code: row.code, name: row.name, accounts: row.accounts, live: Number.parseInt(row.live, 10), nets: r.nets(row), posted: r.posted(row),
  }));
}

/** The members behind such a row, a page at a time in the order of their numbers: { rows, nets, nil, page, ... }. */
async function movementsByMember({ fundIds, mainId, ranges, withoutClosings = false, page = 1, pageSize = 25 }, conn) {
  const r = readRanges(ranges);
  if (!r.shown.length || !fundIds.length) return { rows: [], nets: ranges.map(() => null), nil: 0, page: 1, pageSize, total: 0, totalPages: 1 };
  const totals = await repo.movedMembersTotal(fundIds, mainId, r.shown, withoutClosings, conn);
  const total = Number.parseInt(totals.live, 10);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const at = Math.min(Math.max(1, page), totalPages);
  const rows = (await repo.movedMembers(fundIds, mainId, r.shown, withoutClosings, pageSize, (at - 1) * pageSize, conn))
    .map((row) => ({ accountId: row.account_id, fundId: row.fund_id, code: row.code, name: row.name, nets: r.nets(row) }));
  return { rows, nets: r.nets(totals), nil: totals.accounts - total, page: at, pageSize, total, totalPages };
}

module.exports = {
  transaction, post, reverse, nextNumber, holdOpenPeriod, openMemberAccount, openMemberAccounts, findMemberAccount,
  giveMemberAccounts, closeMemberAccount, standingKeys, openPeriod: repo.openPeriod, accountsOfMembers: repo.accountsOfMembers,
  balance, balances, mainBalances, balancesByFund, history, trialBalance, trialAgrees, incomeAndExpenses,
  movementsByMain, movementsByAccount, movementsByMember, resultsAt, yearsClosed: repo.yearsClosed, yearKey,
  debitedBy: repo.debitedBy, latestEntries: repo.latestEntries, hasEntries: repo.hasEntries, isPosted: repo.isPosted,
  TRIAL_MODES, ATTEMPTS,
};
