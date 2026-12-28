'use strict';

/* Receipts, payments and journals: entered by one person, approved and posted by another. */
module.exports = {
  key: 'documents',
  label: 'Accounting',
  basePath: '/api/documents',
  routes: './documents.routes',
  order: 200,
  privileges: [
    { screen: 'accounts.documents', label: 'Documents', actions: ['view', 'add', 'edit', 'delete', 'approve'] },
  ],
};
