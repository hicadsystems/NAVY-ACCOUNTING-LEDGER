'use strict';

/* Contribution: the amount of each rank, what each member should give, what came, and the differences. */
module.exports = {
  key: 'contributions',
  label: 'Contribution',
  basePath: '/api/contributions',
  routes: './contributions.routes',
  order: 310,
  privileges: [
    { screen: 'contributions.monthly', label: 'Contribution Generated', actions: ['view'] },
    { screen: 'contributions.rates', label: 'Pay Per-Rank', actions: ['view', 'add', 'approve'] },
  ],
};
