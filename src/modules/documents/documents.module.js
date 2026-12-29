'use strict';

/* Receipts, payments and journals: entered by one person, approved and posted by another. */
module.exports = {
  key: 'documents',
  label: 'Document Processing',
  basePath: '/api/documents',
  routes: './documents.routes',
  order: 200,
  privileges: [
    { screen: 'accounts.documents', label: 'Document Enquiry', actions: ['view', 'add', 'edit', 'delete', 'approve'] },
  ],
};
