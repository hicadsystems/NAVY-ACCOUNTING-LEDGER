'use strict';

/*
 * The chart: balance sheet lines, main accounts, and the accounts that are not a member's. Each keeps its old number. A main
 * account comes in when the fund file says which fund it goes to, and that is kept for the balances that come later.
 */
const chart = require('../../../src/modules/chart/chart.service');
const chartRepo = require('../../../src/modules/chart/chart.repo');
const origins = require('../../../src/shared/old-records');
const fundFile = require('../fund-file');
const tidy = require('../tidy');
const { bring, apart } = require('../bring');

const { key } = tidy;
const TWICE = 'Two of the old books have this number. Neither is brought in: say which one is right.';
const differ = (pairs) => pairs.filter(([, old, now]) => key(old) !== key(now)).map(([label, old, now]) => `${label} is ${now || 'empty'} here and ${old || 'empty'} in the old books`).join('; ');
const stop = (text) => `${text}. Make the two the same on Chart of Accounts, or take it away there, and run the load again.`;

async function lines(ctx, say) {
  const here = new Map((await chartRepo.lines.all(ctx.conn)).map((l) => [l.code, l]));
  const all = ctx.old.npf_Balsheets.map((l) => ({ oldKey: tidy.code(l.bl_code), what: 'Balance Sheet Line', number: tidy.code(l.bl_code), name: tidy.text(l.bl_desc) }));
  const [alone, twice] = apart(all, (r) => r.oldKey);
  twice.forEach((r) => say.refused(r.what, r.number, r.name, TWICE));
  const ids = await bring(ctx, say, 'line', alone, {
    find: (row) => {
      const same = here.get(row.number);
      const wrong = same && differ([['The description', row.name, same.name]]);
      return same && (wrong ? { id: same.id, stops: stop(wrong) } : { id: same.id });
    },
    add: async (row) => (await chart.addLine(ctx.tx, ctx.actor, { code: row.number, name: row.name })).id,
  });
  return new Map([...ids].map(([code, l]) => [code, l.id]));
}

/** The kind a main account's old sub type is: by what the old table calls it, or by its number in the fixed list of the old pages. */
function kindOf(ctx, old) {
  const said = ctx.old.sub_Types.find((t) => tidy.code(t.subtype) === tidy.code(old));
  const named = said && chart.KINDS.find((k) => key(k) === key(said.subtypedesc));
  return named || (/^[1-9]$/.test(tidy.code(old)) ? chart.KINDS[Number.parseInt(tidy.code(old), 10) - 1] : null);
}

function fixedLists(ctx, say) {
  ctx.old.ac_accounttypes.forEach((t) => say.out('Account Type', tidy.code(t.ac_type), tidy.text(t.ac_typedesc), 'The types are fixed here: the first digit of a main account’s number says it.'));
  for (const t of ctx.old.sub_Types) {
    const [number, name] = [tidy.code(t.subtype), tidy.text(t.subtypedesc)];
    const kind = kindOf(ctx, t.subtype);
    if (kind && key(kind) === key(name)) say.here('Sub Type', number, name, '');
    else if (kind) say.differs('Sub Type', number, name, `Here this one is called ${kind}. The sub types are fixed.`);
    else say.out('Sub Type', number, name, 'It is not one of the sub types here, which are fixed. A main account that has it is refused.');
  }
}

async function mains(ctx, say, lineOf) {
  const here = new Map((await chartRepo.mains.all(ctx.conn)).map((m) => [m.code, m]));
  const known = await origins.known('main', ctx.conn);
  const all = ctx.old.mainacts.map((m) => ({ oldKey: tidy.code(m.maincode), what: 'Main Account', number: tidy.code(m.maincode), name: tidy.text(m.description), old: m }));
  const [alone, twice] = apart(all, (r) => r.oldKey);
  twice.forEach((r) => say.refused(r.what, r.number, r.name, TWICE));

  const rows = [];
  ctx.leftOut = new Set(); // main accounts with no fund: what is under them is left out, and not wrong
  for (const row of alone) {
    row.fund = ctx.funds.get(row.number) || (known.get(row.oldKey) || {}).fund || '';
    row.kind = kindOf(ctx, row.old.subtype);
    row.lineCode = tidy.code(row.old.npf_balsheet_bl_code);
    row.lineId = lineOf.get(row.lineCode);
    row.short = tidy.text(row.old.shortname);
    if (!row.fund) {
      ctx.leftOut.add(row.number);
      say.out(row.what, row.number, row.name, `No fund is written beside it in ${fundFile.FILE}.`);
    } else if (!/^[A-Z]{3}$/.test(row.fund)) say.refused(row.what, row.number, row.name, `What is written beside it in ${fundFile.FILE} is not a fund’s code of three letters.`);
    else if (!/^[1-5]\d{3}$/.test(row.number)) say.refused(row.what, row.number, row.name, 'The number of a main account is four digits, the first from 1 to 5.');
    else if (!row.kind) say.refused(row.what, row.number, row.name, 'Its sub type is not in the list.');
    else if (!row.lineId) say.refused(row.what, row.number, row.name, row.lineCode ? 'It names a balance sheet line that is not in the list.' : 'It names no balance sheet line.');
    else {
      if (row.short.length > 10) { say.differs(row.what, row.number, row.name, 'Its short name is longer than 10 characters, so it is left empty.'); row.short = ''; }
      rows.push({ ...row, note: `For the fund ${row.fund}` });
    }
  }
  const ids = await bring(ctx, say, 'main', rows, {
    onKnown: async (row, before) => {
      if (before.fund === row.fund) return '';
      await origins.giveFund(before.id, row.fund, ctx.conn);
      return `Given to the fund ${row.fund} from now on, and to ${before.fund || 'none'} before`;
    },
    find: (row) => {
      const same = here.get(row.number);
      const wrong = same && differ([['The description', row.name, same.name], ['The sub type', row.kind, same.kind], ['The balance sheet line', row.lineCode, same.line_code]]);
      return same && (wrong ? { id: same.id, stops: stop(wrong) } : { id: same.id });
    },
    add: async (row) => (await chart.addMain(ctx.tx, ctx.actor, { name: row.name, kind: row.kind, shortCode: row.short, lineId: row.lineId }, row.number)).id,
  });
  ctx.fundOf = new Map(rows.filter((r) => ids.has(r.oldKey)).map((r) => [r.number, r.fund]));
  return new Map([...ids].map(([code, m]) => [code, m.id]));
}

async function accounts(ctx, say, mainOf) {
  const here = new Map((await chartRepo.accounts.list('', 100000, 0, ctx.conn)).map((a) => [a.code, a]));
  const members = new Map(ctx.old.membersUnder.map((m) => [tidy.code(m.main), m.count]));
  const all = ctx.old.npf_Charts.map((a) => ({ oldKey: tidy.code(a.acctcode), what: 'Account', number: tidy.code(a.acctcode), name: tidy.text(a.description), main: tidy.code(a.mainAccountCode) }));
  const [alone, twice] = apart(all, (r) => r.oldKey);
  twice.forEach((r) => say.refused(r.what, r.number, r.name, TWICE));
  const rows = [];
  for (const row of alone) {
    const m = /^([1-5]\d{3})-(\d{4})$/.exec(row.number);
    if (!m || m[2] === '0000') say.refused(row.what, row.number, row.name, 'An account’s number is the four digits of its main account, a hyphen and four digits from 0001.');
    else if (row.main && row.main !== m[1]) say.refused(row.what, row.number, row.name, `Its number is under ${m[1]}, and the old books say its main account is ${row.main}.`);
    else if (ctx.leftOut.has(m[1])) say.out(row.what, row.number, row.name, `Its main account has no fund in ${fundFile.FILE}.`);
    else if (!mainOf.has(m[1])) say.refused(row.what, row.number, row.name, `Its main account ${m[1]} did not come in.`);
    else if (members.has(m[1])) say.refused(row.what, row.number, row.name, `The old books have members’ accounts under ${m[1]} too. Here a main account holds members’ accounts or ordinary ones, never both, and a general account is no member’s: the accounts office says where it goes.`);
    else rows.push({ ...row, mainId: mainOf.get(m[1]), serial: Number.parseInt(m[2], 10) });
  }
  await bring(ctx, say, 'account', rows, {
    find: (row) => {
      const same = here.get(row.number);
      const wrong = same && differ([['The description', row.name, same.name]]);
      return same && (wrong ? { id: same.id, stops: stop(wrong) } : { id: same.id });
    },
    add: async (row) => (await chart.addAccount(ctx.tx, ctx.actor, { mainId: row.mainId, name: row.name }, row.serial)).id,
  });
  for (const [main, count] of members) say.out('Members’ Accounts', main, '', `Accounts of members under it in the old books: ${count}. Here a member’s account is opened with the member.`);
}

async function run(ctx, say) {
  fixedLists(ctx, say);
  await accounts(ctx, say, await mains(ctx, say, await lines(ctx, say)));
}

module.exports = { title: 'Chart', run };
