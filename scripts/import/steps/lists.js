'use strict';

/* Banks, ranks, states and local governments: matched by code and then by name. Only what is missing is added; what differs is listed. */
const tables = require('../../../src/modules/tables/tables.service');
const tidy = require('../tidy');
const { bring } = require('../bring');

const { key } = tidy;
const LAST_RANK = 22; // the old limits have an amount for each of these, and what comes after them are titles (Chief, Alhaji)

async function ranks(ctx, say) {
  const here = await tables.every('rank', ctx.conn);
  let order = Math.max(0, ...here.map((r) => r.sort_order));
  const rows = [];
  for (const old of ctx.old.ranks) {
    const name = tidy.text(old.Description);
    if (!name) say.refused('Rank', old.Id, '', 'It has no name.');
    else if (Number.parseInt(old.Id, 10) > LAST_RANK) say.out('Rank', old.Id, name, 'The old program takes the ranks after the 22nd for titles and not for ranks: no limit has an amount for one.');
    else rows.push({ oldKey: old.Id, what: 'Rank', number: old.Id, name, code: tidy.code(name), help: 'Enter it under Static Tables, with a short code, and run the load again.' });
  }
  const ids = await bring(ctx, say, 'rank', rows, {
    find: (row) => {
      const same = here.find((r) => key(r.code) === key(row.name)) || here.find((r) => key(r.name) === key(row.name));
      return same && { id: same.id, why: key(same.name) === key(row.name) ? '' : `It is ${same.name} here.` };
    },
    add: async (row) => {
      const id = await tables.add(ctx.tx, 'rank', { name: row.name, code: row.code, sort_order: order + 1 }, ctx.actor);
      order += 1;
      here.push({ id, name: row.name, code: row.code });
      return id;
    },
  });
  ctx.rankOf = new Map([...ids].map(([old, r]) => [Number.parseInt(old, 10), r.id]));
}

/** The old table has a row for each branch of a bank; here a bank is one row. */
async function banks(ctx, say) {
  const here = await tables.every('bank', ctx.conn);
  const groups = new Map();
  for (const old of ctx.old.py_Banks) {
    const b = { code: tidy.code(tidy.filled(old.bankcode)), name: tidy.text(old.bankname), branch: tidy.filled(old.branchname) };
    const at = b.code || `name:${key(b.name)}`;
    if (!b.name) say.refused('Bank', b.code, '', 'It has no name.');
    else groups.set(at, [...(groups.get(at) || []), b]);
  }
  const rows = [...groups].map(([oldKey, list]) => {
    const [first] = list;
    const names = [...new Map(list.map((b) => [key(b.name), b.name])).values()];
    if (names.length > 1) say.differs('Bank', first.code, first.name, `The old books give this code to ${names.join(' and ')}. The first name is used.`);
    const branches = new Set(list.map((b) => key(b.branch)));
    return { oldKey: oldKey.slice(0, 60), what: 'Bank', number: first.code, name: first.name, branch: branches.size === 1 ? first.branch : '', note: branches.size > 1 ? `The old books have ${branches.size} branches of it. A bank is one row here, so the branch is left empty.` : '' };
  });
  await bring(ctx, say, 'bank', rows, {
    find: (row) => {
      const same = (row.number && here.find((b) => key(b.code) === key(row.number))) || here.find((b) => key(b.name) === key(row.name));
      if (!same) return null;
      if (key(same.name) !== key(row.name)) say.differs('Bank', row.number, row.name, `Here this code is ${same.name}. It is left as it is.`);
      else if (row.number && key(same.code) !== key(row.number)) say.differs('Bank', row.number, row.name, `Here its code is ${same.code || 'empty'}. It is left as it is.`);
      return { id: same.id };
    },
    add: async (row) => {
      const id = await tables.add(ctx.tx, 'bank', { name: row.name, code: row.number, branch: row.branch }, ctx.actor);
      here.push({ id, name: row.name, code: row.number });
      return id;
    },
  });
}

// the Federal Capital Territory has as many names as people who typed it; "Lagos State" is Lagos
const CAPITAL = new Set(['FCT', 'ABUJA', 'FCTABUJA', 'ABUJAFCT', 'FEDERALCAPITALTERRITORY', 'FEDERALCAPITALTERRITORYABUJA']);
const stateKey = (name) => { const k = key(name).replace(/STATE$/, ''); return CAPITAL.has(k) ? 'FCT' : k; };

async function states(ctx, say) {
  const here = await tables.every('states', ctx.conn);
  const rows = ctx.old.sr_state.map((s) => ({ oldKey: s.id, what: 'State', number: tidy.code(s.code), name: tidy.text(s.description) }));
  rows.filter((r) => !r.name).forEach((r) => say.refused('State', r.number, '', 'It has no name.'));
  const ids = await bring(ctx, say, 'state', rows.filter((r) => r.name), {
    find: (row) => {
      // the codes here are the program's own, and two states' codes can be crossed: the name is surer
      const byName = here.find((s) => stateKey(s.name) === stateKey(row.name));
      const byCode = row.number && here.find((s) => key(s.code) === key(row.number));
      if (byName) {
        if (row.number && key(byName.code) !== key(row.number)) say.differs('State', row.number, row.name, `Here its code is ${byName.code}. It is left as it is.`);
        return { id: byName.id };
      }
      if (!byCode) return null;
      say.differs('State', row.number, row.name, `Here this code is ${byCode.name}. It is left as it is.`);
      return { id: byCode.id };
    },
    add: async (row) => {
      const id = await tables.add(ctx.tx, 'states', { name: row.name, code: row.number }, ctx.actor);
      here.push({ id, name: row.name, code: row.number });
      return id;
    },
  });
  ctx.stateById = new Map([...ids].map(([old, s]) => [old, s.id]));
  ctx.stateOf = new Map(rows.filter((r) => ids.has(r.oldKey)).flatMap((r) => [[key(r.name), ids.get(r.oldKey).id], ...(r.number ? [[key(r.number), ids.get(r.oldKey).id]] : [])]));
}

// "Chanchaga (Minna)" is Chanchaga, and Minna
const placeKeys = (name) => { const m = /^(.*?)\((.*?)\)/.exec(name); return new Set([key(name), ...(m ? [key(m[1]), key(m[2])] : [])].filter(Boolean)); };
const samePlace = (a, b) => { const of = placeKeys(b); return [...placeKeys(a)].some((k) => of.has(k)); };

async function places(ctx, say) {
  const here = await tables.every('local-government', ctx.conn);
  const rows = [];
  ctx.placeOf = new Map(); // an old code → the name: what a school's city holds
  for (const old of ctx.old.sr_lga) {
    const row = { oldKey: old.id, what: 'Local Government', number: tidy.code(old.code), name: tidy.text(old.description) };
    const byCode = ctx.stateOf.get(key(old.statecode));
    const byId = ctx.stateById.get(old.stateid);
    if (!row.name) say.refused(row.what, row.number, '', 'It has no name.');
    else if (!byCode && !byId) say.refused(row.what, row.number, row.name, 'It names no state that is in the list.');
    else if (byCode && byId && byCode !== byId) say.refused(row.what, row.number, row.name, 'Its state’s code and its state’s number are two different states.');
    else rows.push({ ...row, stateId: byCode || byId });
    if (row.number && row.name) ctx.placeOf.set(row.number, row.name);
  }
  await bring(ctx, say, 'lga', rows, {
    find: (row) => {
      const same = here.find((p) => p.state_id === row.stateId && samePlace(p.name, row.name));
      return same && { id: same.id, why: key(same.name) === key(row.name) ? '' : `It is ${same.name} here.` };
    },
    add: async (row) => {
      const taken = row.number && here.find((p) => key(p.code) === key(row.number));
      if (taken) say.differs(row.what, row.number, row.name, `Its code is ${taken.name}’s here, so it is added without one.`);
      const code = taken ? '' : row.number;
      const id = await tables.add(ctx.tx, 'local-government', { name: row.name, state_id: row.stateId, code }, ctx.actor);
      here.push({ id, name: row.name, code, state_id: row.stateId });
      return id;
    },
  });
}

async function run(ctx, say) {
  await ranks(ctx, say);
  await banks(ctx, say);
  await states(ctx, say);
  await places(ctx, say);
}

module.exports = { title: 'Lists', run };
