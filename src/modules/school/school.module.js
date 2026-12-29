'use strict';

/*
 * The school scheme's records: schools, classes, fees, students, and their parents and guardians. Nothing in it posts or
 * shows a balance: the terms, charges, payments and claims are a later package (docs/reports/WP9A.md says where it joins).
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
    { screen: 'school.parents', label: 'Parents and Guardians', actions: ['view', 'add', 'edit'] },
    { screen: 'school.setup', label: 'School Administration: Tables', actions: ['view', 'add', 'edit', 'approve'] },
    { screen: 'school.reports', label: 'School Reports', actions: ['view'] },
  ],
};
