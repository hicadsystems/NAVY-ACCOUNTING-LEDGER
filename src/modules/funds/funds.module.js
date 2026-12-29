'use strict';

/* Funds: each with its own books and open month, the accounts it uses, and its interest rates. */
module.exports = {
  key: 'funds',
  label: 'Document Processing',
  basePath: '/api/funds',
  routes: './funds.routes',
  order: 270,
  privileges: [
    { screen: 'accounts.funds', label: 'Fund Type', actions: ['view', 'add', 'edit'] },
  ],
};
