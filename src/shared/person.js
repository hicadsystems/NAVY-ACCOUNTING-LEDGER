'use strict';

/*
 * A person named beside a record (entered by, approved by): the users columns a query adds, and the shape the screens
 * show with byline(). `alias` is the join's name, `as` the prefix of the columns.
 *
 *   `SELECT ${personColumns('eu', 'entered')} FROM ... ${personJoin('eu', 'd.entered_by')}`
 *   person(row, 'entered')   { id, username, name, initials, photo } or null
 */
const { initials } = require('./initials');
const { photoUrl } = require('./account-photo');

const personColumns = (alias, as) => `${alias}.id AS ${as}_id, ${alias}.username AS ${as}_username, ${alias}.full_name AS ${as}_name, ${alias}.photo_file AS ${as}_photo`;
const personJoin = (alias, column) => `LEFT JOIN users ${alias} ON ${alias}.id = ${column}`;

function person(row, as) {
  if (!row || !row[`${as}_id`]) return null;
  const name = row[`${as}_name`];
  const username = row[`${as}_username`];
  return { id: row[`${as}_id`], username, name, initials: initials(name, username), photo: photoUrl({ photo_file: row[`${as}_photo`] }) };
}

module.exports = { personColumns, personJoin, person };
