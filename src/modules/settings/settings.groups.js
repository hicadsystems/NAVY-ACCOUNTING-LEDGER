'use strict';

/*
 * The Settings page's group list: which settings each module shows, in what order, with a plain
 * label, a unit and the limits a value must stay within. A module that adds a setting adds its
 * seed row (INSERT IGNORE into `settings`) and one entry here.
 *
 *   { key: 'loans', label: 'Loans', items: [
 *       { key: 'loans.max_months', label: 'Longest repayment', unit: 'months', min: 1, max: 120,
 *         help: 'What the number does, in plain words.' },
 *   ] }
 *
 * Values are whole numbers. An amount of money or a rate is not a whole number: a module that needs one
 * extends the page with that kind (read with shared/money.js, never as a JavaScript number).
 */
const GROUPS = [
  {
    key: 'security',
    label: 'Sign-In Security',
    items: [
      { key: 'auth.lockout_attempts', label: 'Attempts before lockout', unit: 'attempts', min: 3, max: 10, help: 'Wrong passwords or codes in a row that lock an account.' },
      { key: 'auth.lockout_minutes', label: 'Lockout time', unit: 'minutes', min: 1, max: 1440, help: 'A locked account opens again after this. Unlock on Manage Users opens it sooner.' },
      { key: 'auth.confirm_minutes', label: 'Confirm It Is You lasts', unit: 'minutes', min: 1, max: 60, help: 'A sensitive action asks for the password or a code again after this.' },
    ],
  },
  {
    key: 'members',
    label: 'Personnel',
    items: [
      { key: 'members.gone_percent', label: 'Refresh stops and asks above', unit: 'per cent', min: 1, max: 100, help: 'A refresh from payroll that would mark more than this share of the active members as gone or left changes nothing until a person says to go on.' },
    ],
  },
];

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
