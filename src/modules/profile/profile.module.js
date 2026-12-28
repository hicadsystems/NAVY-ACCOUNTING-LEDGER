'use strict';

/*
 * My Profile, from the account menu: a person's own photo, phone and e-mail, sign-in security and open sessions.
 * Every signed-in person has it and no privilege is needed, so the module is public to the loader and guards itself
 * (profile.routes.js). No route takes a user id: each acts on the account of the session, and no other.
 */
module.exports = {
  key: 'profile',
  basePath: '/api/profile',
  routes: './profile.routes',
  public: true,
  privileges: [],
};
