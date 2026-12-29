'use strict';

/* Month-end, by two people, and the year-end page. */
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
