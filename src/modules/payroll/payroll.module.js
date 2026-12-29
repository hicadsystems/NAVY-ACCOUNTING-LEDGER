'use strict';

/* Payroll: the months payroll publishes, taken in, checked and posted; and what each pay code is to the ledger. */
module.exports = {
  key: 'payroll',
  label: 'Payroll',
  basePath: '/api/payroll',
  routes: './payroll.routes',
  order: 320,
  privileges: [
    // add: take in, match and discard; edit: send for approval and ask for a reversal
    { screen: 'payroll.months', label: 'Months', actions: ['view', 'add', 'edit', 'approve'] },
    { screen: 'payroll.codes', label: 'Pay Codes', actions: ['view', 'edit', 'approve'] },
  ],
};
