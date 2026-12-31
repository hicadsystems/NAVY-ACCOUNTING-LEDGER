'use strict';

/* Month-end and year-end, by two people. */
module.exports = {
  key: 'periods',
  label: 'Period Processing',
  basePath: '/api/periods',
  routes: './periods.routes',
  order: 250,
  privileges: [
    { screen: 'accounts.monthend', label: 'Month End Processing', actions: ['view', 'add', 'approve'] },
    { screen: 'accounts.yearend', label: 'Year End Processing', actions: ['view', 'add', 'approve'] },
  ],
};
