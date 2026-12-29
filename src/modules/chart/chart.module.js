'use strict';

/* The chart of accounts: main accounts, the accounts under them, members' accounts and balance sheet lines. */
module.exports = {
  key: 'chart',
  label: 'Document Processing',
  basePath: '/api/chart',
  routes: './chart.routes',
  order: 210,
  privileges: [
    { screen: 'accounts.chart', label: 'Chart of Account', actions: ['view', 'add', 'edit', 'delete'] },
  ],
};
