'use strict';

/*
 * The school scheme: schools, classes, fees, students, their parents and guardians (docs/reports/WP9A.md); and the terms,
 * payments and claims, which post to the ledger, each when a second person approves it (docs/reports/WP9.md).
 */
module.exports = {
  key: 'school',
  label: 'School',
  basePath: '/api/school',
  routes: './school.routes',
  order: 700,
  privileges: [
    { screen: 'school.home', label: 'Overview', actions: ['view'] },
    { screen: 'school.students', label: 'Student Records', actions: ['view', 'add', 'edit'] },
    { screen: 'school.payments', label: 'Payment Processing', actions: ['view', 'add', 'approve'] },
    { screen: 'school.claims', label: 'Student Claims', actions: ['view', 'add', 'approve'] },
    { screen: 'school.parents', label: 'Parents and Guardians', actions: ['view', 'add', 'edit'] },
    { screen: 'school.setup', label: 'School Administration: Tables and Accounts', actions: ['view', 'add', 'edit', 'approve'] },
    { screen: 'school.terms', label: 'School Administration: Terms', actions: ['view', 'add', 'approve'] },
    { screen: 'school.reports', label: 'School Reports', actions: ['view'] },
  ],
};
