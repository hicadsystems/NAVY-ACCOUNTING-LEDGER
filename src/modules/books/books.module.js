'use strict';

/* Reading the books: one account's history, and the trial balance. */
module.exports = {
  key: 'books',
  label: 'Document Processing',
  basePath: '/api/books',
  routes: './books.routes',
  order: 220,
  privileges: [
    { screen: 'accounts.history', label: 'Account History', actions: ['view'] },
    { screen: 'accounts.trial', label: 'Trial Balance', actions: ['view'] },
  ],
};
