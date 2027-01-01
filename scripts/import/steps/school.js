'use strict';

/* The schools, classes and school fees, by the rules of School Administration. */
const rules = require('../../../src/modules/school/school.rules');
const setup = require('../../../src/modules/school/setup.service');
const repo = require('../../../src/modules/school/setup.repo');
const money = require('../../../src/shared/money');
const { validationError } = require('../../../src/shared/errors');
const tidy = require('../tidy');
const { bring, apart } = require('../bring');

const { key } = tidy;
const PAGE = 'School Administration';
const levelOf = (text) => Object.keys(rules.LEVELS).find((l) => key(text).startsWith(key(l))) || null;

async function schools(ctx, say) {
  const here = [];
  for (const s of await repo.allSchools(ctx.conn)) here.push(await repo.findSchool(s.id, ctx.conn));
  const place = (text) => ctx.placeOf.get(tidy.code(text)) || tidy.filled(text);
  const rows = ctx.old.sr_SchoolRecord.map((s) => ({
    oldKey: s.id, what: 'School', number: tidy.code(s.SchoolCode), name: tidy.text(s.Schoolname), level: levelOf(s.SchoolType), address: tidy.filled(s.SchoolAddress), city: place(s.SchoolCity), lga: place(s.SchoolLGA),
    stateId: ctx.stateOf.get(key(s.SchoolState)), strength: /^[1-9]\d*$/.test(tidy.text(s.SchoolCount)) ? tidy.text(s.SchoolCount) : '',
    help: `Its students wait for it: enter it on ${PAGE} under this name, and run the load again.`,
  }));
  const ids = await bring(ctx, say, 'school', rows, {
    find: (row) => {
      // the codes here are the program's own, so the name is surer
      const byName = row.name && here.find((s) => key(s.name) === key(row.name));
      const byCode = row.number && here.find((s) => key(s.code) === key(row.number));
      const same = byName || (row.name ? null : byCode);
      if (!same) {
        if (byCode) row.help = `Here the code ${row.number} is ${byCode.name}. If it is the same school, make the names the same on ${PAGE}; if not, enter this one there with another code. Then run the load again.`;
        return null;
      }
      if (row.level && same.level !== row.level) return { id: same.id, stops: `${same.name} is a ${same.level} school here and a ${row.level} one in the old books. Put it right on ${PAGE}, and run the load again.` };
      const other = [['code', row.number, same.code], ['address', row.address, same.address], ['state', row.stateId, same.state_id]].filter(([, old, now]) => old && key(old) !== key(now)).map(([label]) => label);
      if (other.length) say.differs('School', row.number, row.name, `The old books have another ${other.join(', ')} for it${other.includes('address') ? ` (address: ${row.address})` : ''}. It is left as it is here.`);
      return { id: same.id };
    },
    add: async (row) => {
      const made = await setup.addSchool(ctx.tx, { code: row.number, name: row.name, level: row.level, address: row.address, city: row.city, localGovernment: row.lga, stateId: row.stateId, strength: row.strength }, ctx.actor);
      here.push(await repo.findSchool(made.id, ctx.conn));
      return made.id;
    },
  });
  const now = new Map((await repo.allSchools(ctx.conn)).map((s) => [s.id, s]));
  ctx.schoolOf = new Map([...ids].map(([old, s]) => [old, now.get(s.id)]));
}

// "PRY 1", "Pri. 1" and "Primary 1" are one class, and so are "SSS 1" and "SS 1"
const classKey = (name) => key(name).replace(/^(PRIMARY|PRY|PRI|BASIC)(?=\d)/, 'PRIMARY').replace(/^(JSS|JS)(?=\d)/, 'JSS').replace(/^(SSS|SS)(?=\d)/, 'SS');

// the classes before Primary 1, in the old order. They alone are added, for they alone have a place that is known
const NURSERY = ['Creche', 'KG', 'NUR 1', 'NUR 2'];
const FIRST = 'PRIMARY1';

async function classes(ctx, say) {
  let here = await repo.classes(ctx.conn);
  const rows = ctx.old.sr_ClassRecord.map((c) => ({ oldKey: c.id, what: 'Class', number: c.id, name: tidy.text(c.ClassName), level: levelOf(c.SchoolType), fee: c.Schoolfee, help: '' }));
  for (const r of rows) {
    const { kobo, wrong } = tidy.tryAmount(r.fee);
    if (kobo || wrong) say.out('Fee of a Class', r.number, r.name, 'The old program reads the fee kept with a class nowhere. A fee here is set by term, level, parental status and day or boarding.');
  }
  const ids = await bring(ctx, say, 'class', rows, {
    find: (row) => {
      const same = here.filter((c) => classKey(c.name) === classKey(row.name) && (!row.level || c.level === row.level));
      return same.length === 1 ? { id: same[0].id, why: key(same[0].name) === key(row.name) ? '' : `It is ${same[0].name} here.` } : null;
    },
    add: async (row) => {
      const at = row.level === 'primary' ? NURSERY.findIndex((n) => key(n) === key(row.name)) : -1;
      const next = at < 0 ? null : [...NURSERY.slice(at + 1).map(key), FIRST].map((k) => here.find((c) => c.level === row.level && classKey(c.name) === k)).find(Boolean);
      if (!next) throw setupNeeded();
      const made = await setup.addClassBefore(ctx.tx, { name: NURSERY[at], level: row.level, beforeId: next.id }, ctx.actor);
      row.note = `It comes before ${next.name}.`;
      here = await repo.classes(ctx.conn);
      return made.id;
    },
  });
  const now = new Map(here.map((c) => [c.id, c]));
  ctx.classOf = new Map([...ids].map(([old, c]) => [old, now.get(c.id)]));
}
const setupNeeded = () => validationError(`There is no class of this name here, and the old books do not say where it comes among the classes, which decides who moves up to what. Enter it on ${PAGE}, and run the load again.`);

const TERM = { 1: 1, 2: 2, 3: 3, '1st': 1, '2nd': 2, '3rd': 3, first: 1, second: 2, third: 3 };
const termOf = (text) => TERM[tidy.text(text).toLowerCase().replace(/ ?term ?/, '').replace(/^0/, '')] || null;
/** '2022/2023', '2022-2023' and '2022/23' to '2022/2023'. */
function sessionOf(text) {
  const m = /^(20\d{2})[/-](?:20)?(\d{2})$/.exec(tidy.code(text));
  return m && rules.isSession(`${m[1]}/20${m[2]}`) ? `${m[1]}/20${m[2]}` : null;
}

async function fees(ctx, say) {
  const given = (text) => !['', '0'].includes(tidy.text(text));
  const rows = [];
  for (const f of ctx.old.sr_SchoolFeeTB) {
    const v = { session: sessionOf(f.Period), term: termOf(f.term), level: levelOf(f.ClassCategory), parentStatus: rules.readParentStatus(f.ParentStatus), boarding: Object.keys(rules.BOARDING).find((b) => key(b) === key(f.Type)) };
    const row = { what: 'School Fee', number: f.id, name: [f.Period, f.term, f.ClassCategory, f.ParentStatus, f.Type].map(tidy.text).filter(Boolean).join(', '), ...v, ...tidy.tryAmount(f.Amount) };
    const unread = [['session', v.session], ['term', v.term], ['class category', v.level], ['parental status', v.parentStatus], ['day or boarding', v.boarding]].filter(([, x]) => !x).map(([label]) => label);
    if (given(f.School) || given(f.Class)) say.out(row.what, row.number, row.name, `It is of one school or class. A fee here is by level, parental status and day or boarding, the same in every school. The fees of today are entered on ${PAGE}.`);
    else if (unread.length) say.refused(row.what, row.number, row.name, `Its ${unread.join(', ')} cannot be read.`);
    else if (row.wrong) say.refused(row.what, row.number, row.name, row.wrong);
    else rows.push({ ...row, oldKey: `${v.session} ${v.term} ${v.level} ${v.parentStatus} ${v.boarding}` });
  }
  const [alone, twice] = apart(rows, (r) => r.oldKey);
  const one = new Map();
  for (const r of twice) {
    if (twice.some((x) => x.oldKey === r.oldKey && x.kobo !== r.kobo)) say.refused(r.what, r.number, r.name, 'The old books have two amounts for this group. Neither is brought in: say which one is right.');
    else if (one.has(r.oldKey)) say.out(r.what, r.number, r.name, 'The same fee is twice in the old books. It comes in once.');
    else one.set(r.oldKey, r);
  }
  const all = [...alone, ...one.values()];
  const here = new Map();
  for (const session of new Set(all.map((r) => r.session))) (await repo.fees({ session }, ctx.conn)).forEach((f) => here.set(`${f.session} ${f.term} ${f.level} ${f.parent_status} ${f.boarding}`, f));
  await bring(ctx, say, 'fee', all, {
    find: (row) => {
      const same = here.get(row.oldKey);
      if (!same) return null;
      return money.parse(same.amount) === row.kobo ? { id: same.id } : { id: same.id, stops: `Here this group’s fee is another amount. Make the two the same on ${PAGE}, and run the load again.` };
    },
    add: async (row) => (await setup.addFee(ctx.tx, { session: row.session, term: row.term, level: row.level, parentStatus: row.parentStatus, boarding: row.boarding, amount: row.kobo === null ? '' : money.toDecimal(row.kobo) }, ctx.actor)).id,
  });
}

async function run(ctx, say) {
  await schools(ctx, say);
  await classes(ctx, say);
  await fees(ctx, say);
  ctx.old.sr_SchoolRecordControl.forEach((c) => say.out('Session and Term', '', `${tidy.text(c.Period)}, term ${tidy.text(c.term)}`, 'Where the old program stood. The day the term started is not in the old books, and terms are opened on Terms here.'));
}

module.exports = { title: 'Schools and Fees', run };
