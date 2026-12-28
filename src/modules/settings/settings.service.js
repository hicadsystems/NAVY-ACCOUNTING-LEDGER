'use strict';

const db = require('../../db');
const settings = require('../../shared/settings');
const { validationError, notFound } = require('../../shared/errors');
const { GROUPS, checkValues } = require('./settings.groups');

/** The groups with each setting's current value. */
async function listGroups() {
  const rows = new Map((await settings.list()).map((r) => [r.key, r]));
  return GROUPS.map((g) => ({
    key: g.key,
    label: g.label,
    items: g.items.map((i) => {
      const r = rows.get(i.key);
      return { key: i.key, label: i.label, unit: i.unit, min: i.min, max: i.max, help: i.help, value: r ? r.value : null };
    }),
  }));
}

/** Changes some of one group's settings; every changed key is saved and audited in one transaction. */
async function updateGroup(groupKey, body, actor) {
  const group = GROUPS.find((g) => g.key === groupKey);
  if (!group) throw notFound('Unknown settings group.');
  const sent = body && body.values;
  if (!sent || typeof sent !== 'object' || Array.isArray(sent)) throw validationError('Send the values to change.', { values: 'Send the values to change.' });
  const { values, errors } = checkValues(group, sent);
  if (Object.keys(errors).length) throw validationError('Check the highlighted fields.', errors);

  const changed = await db.transaction(async (tx) => {
    const out = [];
    for (const [key, value] of Object.entries(values)) {
      if ((await settings.get(key, tx.connection)) === value) continue;
      await settings.set(tx, actor, key, value);
      out.push(key);
    }
    return out;
  });
  return { changed, group: (await listGroups()).find((g) => g.key === group.key) };
}

module.exports = { listGroups, updateGroup };
