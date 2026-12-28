'use strict';

/*
 * The landing page: the figures of the fund in view, what waits for a second person, month-end and the latest
 * postings. A module that puts something on it adds to dashboard.service.js and public/js/sections/dashboard.js.
 */
module.exports = {
  key: 'dashboard',
  label: 'Dashboard',
  basePath: '/api/dashboard',
  routes: './dashboard.routes',
  privileges: [
    { screen: 'dashboard.home', label: 'Dashboard', actions: ['view'] },
  ],
};
