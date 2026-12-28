'use strict';

/*
 * Dropdown lists. No screen of its own: readable by anyone who may open a screen that uses them.
 * A module whose screens pick from these lists adds its screen to the check in lookups.routes.js.
 */
module.exports = {
  key: 'lookups',
  basePath: '/api/lookups',
  routes: './lookups.routes',
  privileges: [],
};
