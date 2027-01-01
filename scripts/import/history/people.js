'use strict';

/*
 * Who the service numbers of the old records are here, by the key they are matched with; a number a member had before counts too.
 *
 *   find(keys, conn)     Map(key → { id, number, name })
 *
 * A key that two members had is nobody's: it is never guessed which of them.
 */
const members = require('../../../src/modules/members/members.repo');

const AT_ONCE = 1000;

async function find(keys, conn) {
  const out = new Map();
  const twice = new Set();
  const all = [...new Set(keys.filter(Boolean))];
  for (let i = 0; i < all.length; i += AT_ONCE) {
    for (const m of await members.byKeys(all.slice(i, i + AT_ONCE), conn)) {
      if (out.has(m.key) && out.get(m.key).id !== m.id) twice.add(m.key);
      out.set(m.key, { id: m.id, number: m.service_number, name: m.full_name });
    }
  }
  twice.forEach((key) => out.delete(key));
  return out;
}

module.exports = { find };
