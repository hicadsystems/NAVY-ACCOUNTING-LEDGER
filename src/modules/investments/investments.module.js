'use strict';

/* Investments: money market deposits and shares, what they bring in, and what each of it posts. */
module.exports = {
  key: 'investments',
  label: 'Investment Register',
  basePath: '/api/investments',
  routes: './investments.routes',
  order: 330,
  privileges: [
    // add: place, buy, and enter what came; edit: the accounts, a company, and asking for a reversal
    { screen: 'investments.register', label: 'Investment Register', actions: ['view', 'add', 'edit', 'approve'] },
  ],
};
