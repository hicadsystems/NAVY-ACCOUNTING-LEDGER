'use strict';

/* Opening balances: loaded once per fund from a file, by two people. */
module.exports = {
  key: 'opening',
  label: 'Accounting',
  basePath: '/api/opening',
  routes: './opening.routes',
  order: 240,
  privileges: [
    { screen: 'accounts.opening', label: 'Opening Balances', actions: ['view', 'add', 'approve'] },
  ],
};
