'use strict';

/* Personnel: the members, read from payroll and never edited here, and the beneficiaries of each. */
module.exports = {
  key: 'members',
  label: 'Personnel',
  basePath: '/api/members',
  routes: './members.routes',
  order: 300,
  privileges: [
    { screen: 'members.register', label: 'Personnel', actions: ['view'] },
    { screen: 'members.refresh', label: 'Refresh From Payroll', actions: ['view', 'add', 'approve'] },
    { screen: 'members.beneficiaries', label: 'Beneficiaries', actions: ['view', 'add', 'edit', 'approve'] },
  ],
};
