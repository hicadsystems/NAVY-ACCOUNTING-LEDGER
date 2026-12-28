'use strict';

/*
 * The landing page. It shows no figures yet, so it has no routes of its own: the privilege decides
 * who sees it. A module that puts a figure on it adds the route here (dashboard.routes.js, its SQL in
 * dashboard.repo.js) and shows it in public/js/sections/dashboard.js.
 */
module.exports = {
  key: 'dashboard',
  label: 'Dashboard',
  privileges: [
    { screen: 'dashboard.home', label: 'Dashboard', actions: ['view'] },
  ],
};
