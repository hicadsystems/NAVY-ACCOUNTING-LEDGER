'use strict';

/*
 * The one place that decides which picture an account shows: the account menu, Users, the lock screen, the audit
 * trail and wherever a person is named as having entered something all ask here. Today it is the picture the person
 * uploaded on My Profile. When members are here (WP5), a linked member's payroll photo comes first, and nothing else
 * changes: the queries add the member's photo to the row and this function prefers it.
 *
 *   photoUrl(row)   row has photo_file (a users column); the address of the picture, or null for initials
 *
 * The address names the file, which is new and random for every upload, so a browser may keep a picture for good
 * and still shows a changed one at once.
 */
const PHOTO_NAME = /^[a-f0-9]{32}\.jpg$/;
const PHOTO_PATH = '/api/profile/photos';

function photoUrl(row) {
  const name = row && row.photo_file;
  return name && PHOTO_NAME.test(name) ? `${PHOTO_PATH}/${name}` : null;
}

module.exports = { photoUrl, PHOTO_NAME };
