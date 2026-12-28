'use strict';

/*
 * Manage Users and Manage Password (System Administration): staff sign-in accounts, their one-time
 * passwords, deactivation, Unlock and the administrator's password and 2FA resets. A reset (password or 2FA) is
 * the edit action on Manage Password; the Reset buttons in an account's dialog need it too.
 */
module.exports = {
  key: 'users',
  label: 'System Administration',
  basePath: '/api/users',
  routes: './users.routes',
  order: 905,
  privileges: [
    { screen: 'admin.users', label: 'Manage Users', actions: ['view', 'add', 'edit'] },
    { screen: 'admin.password', label: 'Manage Password', actions: ['view', 'edit'] },
  ],
};
