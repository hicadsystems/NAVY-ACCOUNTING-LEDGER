'use strict';

/*
 * The Static Tables, one config per table. The engine (tables.repo.js, tables.service.js,
 * tables.routes.js and the screen public/js/sections/static-table.js) is generic: it reads
 * everything it needs from here. To add a table, add an entry below (and its migration, and its
 * page and tab in public/js/core/nav.js); to add a column, add it to `columns` (and its migration).
 *
 *   slug       the route (#tables/<slug>, /api/tables/<slug>) and the privilege screen `tables.<slug>`
 *   tab        the tab's label        title  the page title        item  one row's name ("Add State")
 *   table      the ref_ table. Every table has id, name, sort_order and is_active
 *   columns    [{ key, label, type, ... }] in the order the dialog shows them
 *       type      'text' | 'select' (fixed `options`) | 'number' | 'bool' (Yes or No) | 'ref' (a row of
 *                 another table)
 *       required  the dialog and the API insist on a value
 *       max       text length (the column's length)         min, max   a number's range
 *       upper     text kept trimmed and in upper case (every code)
 *       pattern   [regex, message] the text must match (a three-letter code)
 *       unique    no two rows share the value (a name is always unique)
 *       scope     [keys] a unique value only has to be unique among rows with the same scope values
 *                 (a local government's name within its state)
 *       options   a 'select''s fixed values
 *       ref       a 'ref''s ref_ table; `blank` is the empty choice's label ("Any Branch");
 *                 NULL there means "any"
 *       list      true shows the column in the list (four at most); everything else is in the row's dialog
 *       hint      a line under the field
 *   order      ORDER BY (default: sort_order, name)
 *
 * Where a row is used is not configured: it is read from the database's declared foreign keys
 * (information_schema), so a later module's table is covered as soon as it declares its own. A
 * module that adds a link therefore declares a foreign key for it. `NOUNS` only names what the
 * referring table holds, in the message ("5 local governments").
 *
 * These are lists of names and codes. A table that holds money or a rate is a module's own screen,
 * not a Static Table: 'number' here is a whole number (an order), never an amount.
 */

const text = (key, label, extra = {}) => ({ key, label, type: 'text', ...extra });
const code = (max, extra = {}) => text('code', 'Code', { max, upper: true, unique: true, ...extra });
const ref = (key, label, table, extra = {}) => ({ key, label, type: 'ref', ref: table, ...extra });

const nameColumn = (label, max = 150, extra = {}) => text('name', label, { required: true, max, list: true, ...extra });

const TABLES = [
  {
    slug: 'rank',
    tab: 'Rank',
    title: 'Ranks',
    item: 'Rank',
    table: 'ref_rank',
    columns: [
      nameColumn('Rank'),
      code(10, { required: true, list: true, hint: 'The short form written before a name, for example LTCDR' }),
      { key: 'sort_order', label: 'Order', type: 'number', required: true, min: 1, max: 999, list: true, hint: 'Lowest first: the order of the ranks in the lists' },
      { key: 'amount_optional', label: 'Amount May Be Blank', type: 'bool', hint: 'On Pay Per-Rank. Yes for Contract and Retired: a blank amount means none is due' },
    ],
  },
  {
    slug: 'states',
    tab: 'States',
    title: 'States',
    item: 'State',
    table: 'ref_state',
    columns: [
      nameColumn('State'),
      code(5, { required: true, list: true }),
    ],
  },
  {
    slug: 'local-government',
    tab: 'Local Government',
    title: 'Local Governments',
    item: 'Local Government',
    table: 'ref_local_government',
    columns: [
      nameColumn('Local Government', 150, { scope: ['state_id'] }),
      ref('state_id', 'State', 'ref_state', { required: true, list: true }),
      code(10, { list: true }),
    ],
    order: 'j_state_id.name ASC, t.sort_order ASC, t.name ASC',
  },
  {
    slug: 'relationship',
    tab: 'Relationship',
    title: 'Relationships',
    item: 'Relationship',
    table: 'ref_relationship',
    columns: [nameColumn('Relationship'), code(5, { list: true })],
  },
  {
    slug: 'bank',
    tab: 'Bank',
    title: 'Banks',
    item: 'Bank',
    table: 'ref_bank',
    columns: [
      nameColumn('Bank'),
      code(20, { list: true, hint: 'The code payroll uses for this bank' }),
      text('branch', 'Branch', { max: 100, list: true }),
    ],
  },
];

// what a table that refers to a static table holds, for "in use (5 local governments)"; any other
// table is named from its own name ("5 member records")
const NOUNS = {
  ref_local_government: ['local government', 'local governments'],
  members: ['member', 'members'],
  member_ranks: ['member', 'members'],
  beneficiaries: ['beneficiary', 'beneficiaries'],
  contribution_rates: ['contribution amount', 'contribution amounts'],
  school_schools: ['school', 'schools'],
  school_people: ['parent or guardian', 'parents and guardians'],
};
const nounFor = (table) => NOUNS[table] || [`${table.replace(/_/g, ' ')} record`, `${table.replace(/_/g, ' ')} records`];

const BY_SLUG = new Map(TABLES.map((t) => [t.slug, t]));

// "state_id" -> "state": the alias a ref column's name is read under ("state_name")
const stem = (key) => key.replace(/_id$/, '');

module.exports = {
  TABLES,
  nounFor,
  bySlug: (slug) => BY_SLUG.get(slug) || null,
  stem,
};
