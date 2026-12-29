'use strict';

/* The statements: the balance sheet, and the surplus and deficit. The Reports page itself is a list the browser keeps. */
module.exports = {
  key: 'reports',
  label: 'Reports',
  basePath: '/api/reports',
  routes: './reports.routes',
  order: 800,
  privileges: [
    { screen: 'reports.statements', label: 'Balance Sheet, Surplus and Deficit', actions: ['view'] },
  ],
};
