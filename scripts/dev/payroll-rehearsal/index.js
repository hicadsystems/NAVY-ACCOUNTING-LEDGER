#!/usr/bin/env node
'use strict';
const { sites, CLASSES } = require('./settings');
const databases = require('./databases');
const lists = require('./lists');
const people = require('./people');
const access = require('./access');
const app = require('./app');

async function setup(names = ['office', 'online']) {
  const hash = await app.passwordHash();
  await Promise.all(names.map(async (name) => {
    const site = sites[name];
    await databases.create(site);
    const conn = await databases.connect(site);
    try {
      await lists.fill(conn);
      await people.fill(conn, { hash });
      await access.fill(conn);
    } finally { await conn.end(); }
    app.forgetSessions(name);
  }));
}
module.exports = { setup, CLASSES };
if (require.main === module) setup().then(() => console.log('ok'), (e) => { console.error(e); process.exit(1); });
