'use strict';

/*
 * Who may work the made-up payroll: the first person of each class, with one role that has every page but those that manage users and roles.
 * The pages are the ones payroll's own rules name.
 */
const path = require('path');
const { insert } = require('./databases');
const { CENTRAL, CLASSES, payroll } = require('./settings');
const { operator, everybody } = require('./people');

const NOT = ['role-management', 'create-user', 'control-user', 'database-restore'];

async function fill(conn) {
  await conn.query(`USE \`${CENTRAL}\``);
  const rules = Object.values(require(path.join(payroll, 'lib/access/rules'))); // eslint-disable-line global-require, import/no-dynamic-require
  const keys = [...new Set(rules.flatMap((r) => (/^([a-z0-9|-]+):\w+/.exec(r) || [])[1]?.split('|') || []))].filter((k) => k !== 'emol' && !NOT.includes(k));
  await conn.query("INSERT INTO roles (name, description, mfa_level) VALUES ('Payroll Office', 'The rehearsal', 'strong')");
  const [[{ id }]] = await conn.query("SELECT id FROM roles WHERE name = 'Payroll Office'");
  await conn.query('INSERT IGNORE INTO menu_items (menu_key, menu_name) VALUES ?', [keys.map((k) => [k, k])]);
  await conn.query(`INSERT INTO role_menu_permissions (role_id, menu_item_id, can_view, can_create, can_edit, can_delete, can_approve, can_export)
    SELECT ?, id, 1, 1, 1, 1, 1, 1 FROM menu_items WHERE menu_key IN (?)`, [id, keys]);
  const people = new Map(everybody().map((p) => [p.Empl_ID, p]));
  await insert(conn, 'users', CLASSES.map((c) => {
    const p = people.get(operator(c.code));
    return { user_id: p.Empl_ID, full_name: `${p.Surname} ${p.OtherName}`, email: p.email, user_role: 'Payroll Office', status: 'active', primary_class: c.name };
  }));
}

module.exports = { fill };
