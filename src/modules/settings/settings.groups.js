'use strict';

/*
 * The Settings page's group list: which settings each module shows, in what order, with a plain
 * label, a unit and the limits a value must stay within. A module that adds a setting adds its
 * seed row (INSERT IGNORE into `settings`) and one entry here. There are none yet.
 *
 *   { key: 'loans', label: 'Loans', items: [
 *       { key: 'loans.max_months', label: 'Longest repayment', unit: 'months', min: 1, max: 120,
 *         help: 'What the number does, in plain words.' },
 *   ] }
 *
 * Values are whole numbers. An amount of money or a rate is not a whole number: a module that needs one
 * extends the page with that kind (read with shared/money.js, never as a JavaScript number).
 */
const GROUPS = [];

/**
 * The values sent for a group's items, checked: { values: { key: 'n' }, errors: { key: message } }.
 * Only the keys sent are returned; a key the group does not hold is an error.
 */
function checkValues(group, sent) {
  const values = {};
  const errors = {};
  const items = new Map(group.items.map((i) => [i.key, i]));
  for (const [key, raw] of Object.entries(sent)) {
    const item = items.get(key);
    if (!item) { errors[key] = 'This is not a setting of this group.'; continue; }
    const text = typeof raw === 'number' || typeof raw === 'string' ? String(raw).trim() : '';
    if (!/^\d+$/.test(text)) { errors[key] = 'Enter a whole number.'; continue; }
    const n = Number.parseInt(text, 10);
    if (n < item.min || n > item.max) { errors[key] = `Use a whole number from ${item.min} to ${item.max}.`; continue; }
    values[key] = String(n);
  }
  return { values, errors };
}

module.exports = { GROUPS, checkValues };
