'use strict';

/* Loans: applications, paying them out, what comes back through payroll and at the counter, the loan types, and the reports. */
module.exports = {
  key: 'loans',
  label: 'Loan Processing',
  basePath: '/api/loans',
  routes: './loans.routes',
  order: 320,
  privileges: [
    // add: an application, its upload, and stopping or starting a loan; approve: the second person
    { screen: 'loans.register', label: 'Loan Register', actions: ['view', 'add', 'approve'] },
    // add: prepare a payment and ask for its reversal
    { screen: 'loans.payments', label: 'Batch Approval', actions: ['view', 'add', 'approve'] },
    // add: record a repayment, its upload, and ask for its reversal
    { screen: 'loans.repayments', label: 'Loan Repayment', actions: ['view', 'add', 'approve'] },
    // add: a new type and a new rate; edit: change a type and the limits
    { screen: 'loans.types', label: 'Loan Type', actions: ['view', 'add', 'edit', 'approve'] },
    { screen: 'loans.reports', label: 'Loan Reports', actions: ['view'] },
  ],
};
