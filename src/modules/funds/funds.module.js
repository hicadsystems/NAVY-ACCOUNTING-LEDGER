'use strict';

/* Funds: each with its own books and open month, the accounts it uses, and its interest rates. */
module.exports = {
  key: 'funds',
  label: 'Accounting',
  basePath: '/api/funds',
  routes: './funds.routes',
  order: 270,
  privileges: [
    { screen: 'accounts.funds', label: 'Funds', actions: ['view', 'add', 'edit'] },
  ],
};
