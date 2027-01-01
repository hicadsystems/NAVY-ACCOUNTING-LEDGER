'use strict';

/* Claims and NAVIP: Claim Processing (the claims, their payment, the claim types, the reports) and Navip (the records and the schedule). */
module.exports = {
  key: 'claims',
  label: 'Claim Processing',
  basePath: '/api/claims',
  routes: './claims.routes',
  order: 330,
  privileges: [
    // add: a claim and its upload; approve: Claim Approval, the second person
    { screen: 'claims.register', label: 'Claim Application', actions: ['view', 'add', 'approve'] },
    // add: prepare a payment and ask for a claim's reversal; approve: posts it, or the reversal
    { screen: 'claims.payments', label: 'Claim Application Approval', actions: ['view', 'add', 'approve'] },
    // add: a new type, new figures, a fund's accounts; edit: change a type
    { screen: 'claims.types', label: 'Claim Type', actions: ['view', 'add', 'edit', 'approve'] },
    { screen: 'claims.reports', label: 'Claim Report', actions: ['view'] },
    // add: a member's first record; edit: change it
    { screen: 'navip.records', label: 'Navip', actions: ['view', 'add', 'edit'] },
    { screen: 'navip.reports', label: 'Navip Report', actions: ['view'] },
  ],
};
