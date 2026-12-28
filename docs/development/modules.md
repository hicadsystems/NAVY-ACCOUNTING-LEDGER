# Creating and Maintaining Modules

How to add a feature from the database to the screen, change it later and remove it, written as a tutorial you can
follow with copy and paste.

**You build the Notice Board:** a screen where staff post short notices. It is not part of the system; it is small on
purpose, but it uses every layer a real module uses: a table, an API, privileges, an audit trail, a navigation entry
and a screen with a list, a form, validation messages and a delete confirmation. Do it on a throw-away database, and
remove it afterwards ([Removing a module](#8-removing-a-module)).

## Contents

1. [How a module fits together](#1-how-a-module-fits-together)
2. [Before you start](#2-before-you-start)
3. [Backend](#3-backend)
4. [Check the backend](#4-check-the-backend)
5. [Frontend](#5-frontend)
6. [Check the screen](#6-check-the-screen)
7. [Maintaining a module](#7-maintaining-a-module)
8. [Removing a module](#8-removing-a-module)
9. [Reference](#9-reference)

If something goes wrong at any step, see [Troubleshooting](../runbooks/incident-troubleshooting.md).

## 1. How a module fits together

A feature is one folder on the server plus one screen in the browser, joined by names:

```text
Database          src/db/migrations/20261228_WWNNNN_create_notices.sql   the table

Server module     src/modules/notices/
                    notices.module.js    manifest: name, URL, privileges
                    notices.routes.js    URLs, privilege checks, response shape
                    notices.service.js   validation, rules, transaction, audit
                    notices.repo.js      SQL only

Discovery         nothing to edit: the server mounts every folder in src/modules/
                  that contains <folder>/<folder>.module.js

Browser           public/js/core/nav.js                where the screen appears (menu, tab, route)
                  public/js/sections/notices-board.js  the screen itself
```

The names must agree. Most "it does not work" problems in a new module are two names that do not match:

| Name | Notice Board value | Where it appears |
|---|---|---|
| Module key | `notices` | folder name, manifest file name, manifest `key`, `nav.js` module `key` |
| API path | `/api/notices` | manifest `basePath`, the screen's `api` calls |
| Screen id | `notices.board` | manifest `privileges[].screen`, `requirePrivilege(...)`, `nav.js` `screen` |
| Route | `notices/board` | `nav.js` `pattern` and `href`; the address is `/app#notices/board` |

The **screen id** is the one to remember: it is the name of a privilege. If the manifest says `notices.board` and
`nav.js` says `notices.bord`, every user, the administrator included, is told they have no access.

A request travels like this:

```text
browser screen -> /api/notices -> requireAuth -> requirePrivilege('notices.board', 'add')
               -> service (validate, transaction, audit) -> repo (SQL) -> MySQL
```

Every answer uses one envelope: `{ "data": ... }` on success (with `"meta"` for paged lists), and
`{ "error": { "code", "message", "fields" } }` on failure.

A module that works with money has more rules: read [Money](../../CONVENTIONS.md#money) before you write it.

## 2. Before you start

1. The application runs against a migrated and seeded database ([Local setup](setup.md)).
2. Sign in once at `http://localhost:3000` as `admin` / `Ledger@123` (a demo account).
3. Use a **throw-away development database**: the steps below create a table and rows.

## 3. Backend

### Step 1. Create the table

Ask the migrator for an empty, correctly named migration file. It needs the package's block (two digits) and a name.
The tutorial uses block `99`, which no package has.

```bash
npm run migrate:make 99 create_notices
```

It prints the new path, `src/db/migrations/20261228_990000_create_notices.sql`. Replace the contents of that file
`src/db/migrations/20261228_990000_create_notices.sql`:

```sql
-- UP
-- The notice board: short notices staff post for everyone who may open the screen.
CREATE TABLE notices (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title       VARCHAR(120) NOT NULL,
  body        TEXT NULL,
  priority    ENUM('normal','urgent') NOT NULL DEFAULT 'normal',
  created_by  INT UNSIGNED NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notices_created (created_at),
  CONSTRAINT fk_notices_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Notice Board entries.';

-- DOWN
DROP TABLE notices;
```

The file has an `-- UP` part and a `-- DOWN` part, and both are required. Keys are `INT UNSIGNED`, the collation is
`utf8mb4_unicode_ci`, and every link is a declared foreign key that says what happens on delete. Once a migration has
been applied anywhere shared, never edit it: add a new one.

```bash
npm run migrate:up
npm run migrate:status
```

`migrate:status` lists the file as `APPLIED`.

### Step 2. Write the manifest

The manifest tells the server what the module is called, where its URLs live and which privileges it adds.
Create the folder and then `src/modules/notices/notices.module.js`:

```js
'use strict';

// The Notice Board: short notices for everyone who may open the screen.
module.exports = {
  key: 'notices',                      // the folder name
  label: 'Notice Board',               // the module's name in the privilege catalogue
  basePath: '/api/notices',            // where the router is mounted
  routes: './notices.routes',
  order: 500,
  privileges: [
    { screen: 'notices.board', label: 'Notice Board', actions: ['view', 'add', 'edit', 'delete'] },
  ],
};
```

A privilege is a **screen id plus an action**, for example `notices.board:add`. The server adds these to the
privilege catalogue every time it starts, and the Administrator role receives all of them. Screen ids are lower case
words joined by dots; the actions are `view`, `add`, `edit`, `delete` and `approve`. The server refuses to start
otherwise.

### Step 3. Write the repository (SQL only)

The repository holds the SQL and nothing else: no validation, no rules. Every query uses `?` placeholders. `conn` is
the transaction connection, passed when the call is part of a transaction. Create `src/modules/notices/notices.repo.js`:

```js
'use strict';

const db = require('../../db');

/** One page of notices, newest first, and the total. */
async function list({ page, pageSize }) {
  const [count] = await db.query('SELECT COUNT(*) AS total FROM notices');
  const items = await db.query(
    `SELECT n.id, n.title, n.body, n.priority, n.created_at, u.username AS created_by_name
       FROM notices n
       LEFT JOIN users u ON u.id = n.created_by
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT ? OFFSET ?`,
    [pageSize, (page - 1) * pageSize]
  );
  return { items, total: Number.parseInt(count.total, 10) };
}

/** One notice, or null. Pass tx.connection to read inside a transaction. */
async function find(id, conn = null) {
  const rows = await db.query(
    `SELECT n.id, n.title, n.body, n.priority, n.created_at, u.username AS created_by_name
       FROM notices n
       LEFT JOIN users u ON u.id = n.created_by
      WHERE n.id = ? LIMIT 1`,
    [id],
    conn
  );
  return rows[0] || null;
}

async function insert({ title, body, priority }, userId, conn) {
  const res = await db.query(
    'INSERT INTO notices (title, body, priority, created_by) VALUES (?, ?, ?, ?)',
    [title, body, priority, userId],
    conn
  );
  return res.insertId;
}

async function update(id, { title, body, priority }, conn) {
  await db.query('UPDATE notices SET title = ?, body = ?, priority = ? WHERE id = ?', [title, body, priority, id], conn);
}

async function remove(id, conn) {
  await db.query('DELETE FROM notices WHERE id = ?', [id], conn);
}

module.exports = { list, find, insert, update, remove };
```

### Step 4. Write the service (rules, transaction, audit)

The service validates input, decides what is allowed, and puts every write and its audit row in one transaction so
they succeed or fail together. It never touches `req` or `res`; it throws errors from `src/shared/errors.js`, and the
error middleware turns them into answers. Create `src/modules/notices/notices.service.js`:

```js
'use strict';

const db = require('../../db');
const audit = require('../../shared/audit');
const repo = require('./notices.repo');
const { badRequest, notFound, validationError } = require('../../shared/errors');

const PAGE_SIZE = 25;
const PRIORITIES = ['normal', 'urgent'];

function toItem(r) {
  return {
    id: r.id,
    title: r.title,
    body: r.body,
    priority: r.priority,
    createdAt: r.created_at,
    createdBy: r.created_by_name || null,
  };
}

function parseId(raw) {
  const id = Number.parseInt(raw, 10);
  if (!Number.isFinite(id) || id <= 0) throw badRequest('Invalid notice id.');
  return id;
}

/** Checks the body of a POST or PUT; returns the clean fields or throws 422 with a message per field. */
function validate(body = {}) {
  const errors = {};
  const title = String(body.title ?? '').trim();
  const text = String(body.body ?? '').trim();
  const priority = String(body.priority ?? 'normal').trim().toLowerCase();
  if (!title) errors.title = 'Enter a title.';
  else if (title.length > 120) errors.title = 'The title can be at most 120 characters.';
  if (text.length > 2000) errors.body = 'The notice can be at most 2000 characters.';
  if (!PRIORITIES.includes(priority)) errors.priority = `Priority must be ${PRIORITIES.join(' or ')}.`;
  if (Object.keys(errors).length) throw validationError('Check the notice and try again.', errors);
  return { title, body: text || null, priority };
}

async function list(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const { items, total } = await repo.list({ page, pageSize: PAGE_SIZE });
  return { items: items.map(toItem), page, pageSize: PAGE_SIZE, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

async function get(rawId) {
  const row = await repo.find(parseId(rawId));
  if (!row) throw notFound('That notice was not found.');
  return toItem(row);
}

async function create(body, actor) {
  const fields = validate(body);
  const id = await db.transaction(async (tx) => {
    const newId = await repo.insert(fields, actor.userId, tx.connection);
    const after = await repo.find(newId, tx.connection);
    await audit.record(tx, actor, { action: 'INSERT', table: 'notices', recordId: newId, after });
    return newId;
  });
  return get(id);
}

async function update(rawId, body, actor) {
  const id = parseId(rawId);
  const fields = validate(body);
  await db.transaction(async (tx) => {
    const before = await repo.find(id, tx.connection);
    if (!before) throw notFound('That notice was not found.');
    await repo.update(id, fields, tx.connection);
    const after = await repo.find(id, tx.connection);
    await audit.record(tx, actor, { action: 'UPDATE', table: 'notices', recordId: id, before, after });
  });
  return get(id);
}

async function remove(rawId, actor) {
  const id = parseId(rawId);
  await db.transaction(async (tx) => {
    const before = await repo.find(id, tx.connection);
    if (!before) throw notFound('That notice was not found.');
    await repo.remove(id, tx.connection);
    await audit.record(tx, actor, { action: 'DELETE', table: 'notices', recordId: id, before });
  });
  return { id, deleted: true };
}

module.exports = { list, get, create, update, remove };
```

`validate()` collects **every** problem and throws one `validationError` (HTTP 422) with a message per field; the
screen shows each beside its field. `actor` is `req.actor`, the signed-in user, for the audit trail.

### Step 5. Write the routes (URLs and privileges)

Routes turn HTTP into service calls. Every route **must** name the privilege it needs, and the server refuses to
start when one does not. Create `src/modules/notices/notices.routes.js`:

```js
'use strict';

/*
 *   GET    /api/notices?page=1   25 a page, newest first   (view)
 *   GET    /api/notices/:id                                 (view)
 *   POST   /api/notices          { title, body, priority }  (add)
 *   PUT    /api/notices/:id      { title, body, priority }  (edit)
 *   DELETE /api/notices/:id                                 (delete)
 */
const express = require('express');
const service = require('./notices.service');
const { requireAuth } = require('../../middleware/auth');
const { requirePrivilege } = require('../../middleware/access');
const { asyncHandler } = require('../../shared/errors');

const router = express.Router();
router.use(requireAuth);

router.get('/', requirePrivilege('notices.board', 'view'), asyncHandler(async (req, res) => {
  const r = await service.list(req.query);
  res.json({ data: r.items, meta: { page: r.page, pageSize: r.pageSize, total: r.total, totalPages: r.totalPages } });
}));

router.get('/:id', requirePrivilege('notices.board', 'view'), asyncHandler(async (req, res) => {
  res.json({ data: await service.get(req.params.id) });
}));

router.post('/', requirePrivilege('notices.board', 'add'), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.create(req.body, req.actor) });
}));

router.put('/:id', requirePrivilege('notices.board', 'edit'), asyncHandler(async (req, res) => {
  res.json({ data: await service.update(req.params.id, req.body, req.actor) });
}));

router.delete('/:id', requirePrivilege('notices.board', 'delete'), asyncHandler(async (req, res) => {
  res.json({ data: await service.remove(req.params.id, req.actor) });
}));

module.exports = router;
```

### Step 6. Give other roles access (seed)

The Administrator already has every notice privilege, and the demo seed gives the Auditor `view` on every screen.
Other roles get access in the application (**Manage Roles**, which is how real roles are kept) or, for demo roles, in
a seed. Seeds run in file name order every time, so they must only add what is missing. Create
`src/db/seeds/004_notices.sql` (use the next free number):

```sql
-- Notice Board (tutorial): one demo notice and the Accountant's privileges. Safe to run again.
INSERT INTO notices (title, body, priority)
SELECT 'Welcome to the Notice Board', 'Notices posted here are seen by everyone who may open this screen.', 'normal'
  FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM notices);

INSERT IGNORE INTO role_privileges (role_id, privilege_id)
SELECT r.id, p.id
  FROM roles r
  JOIN privileges p ON p.screen = 'notices.board' AND p.action IN ('view', 'add', 'edit')
 WHERE r.name = 'Accountant';
```

```bash
npm run seed
```

### Step 7. Start the server (there is nothing to register)

The server mounts every folder in `src/modules/` that contains `<folder>/<folder>.module.js`. You do not edit
`src/modules/index.js`. **The manifest must be named after its folder**: a manifest with any other name is silently
ignored. Modules are read at start-up, so restart the server (`npm start`), then:

```bash
curl -i http://localhost:3000/api/notices
```

The answer is **401**: the module is there and wants a sign-in. `404 Endpoint not found` means it is not mounted: the
manifest is misnamed or in the wrong folder, or the server was not restarted. If the server refuses to start, its
first lines name the problem.

## 4. Check the backend

Test the API before you build a screen. Save this as `notices-smoke.js` **outside the repository**. It needs only
Node 20 or later.

```js
'use strict';
// Smoke test for the Notice Board API. It writes data (and deletes what it wrote): local development only.
const BASE = process.env.BASE || 'http://localhost:3000';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(BASE)) throw new Error(`Refusing to write test data to ${BASE}.`);

async function call(method, path, body, token) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() };
}
function expect(label, ok, detail) {
  if (!ok) throw new Error(`${label}: ${JSON.stringify(detail)}`);
  console.log(`PASS ${label}`);
}
async function signIn(username) {
  const res = await call('POST', '/api/auth/login', { username, password: 'Ledger@123' });
  expect(`sign in as ${username}`, res.status === 200, res);
  return res.json.data.token;
}

(async () => {
  const admin = await signIn('admin');

  const bad = await call('POST', '/api/notices', { title: '', priority: 'loud' }, admin);
  expect('empty title and bad priority give 422 with a message per field',
    bad.status === 422 && bad.json.error.fields.title && bad.json.error.fields.priority, bad);

  const made = await call('POST', '/api/notices', { title: 'Smoke test notice', body: 'Text', priority: 'urgent' }, admin);
  expect('create gives 201 and says who posted it', made.status === 201 && made.json.data.createdBy === 'admin', made);
  const id = made.json.data.id;

  const list = await call('GET', '/api/notices?page=1', undefined, admin);
  expect('list gives an array and paging meta', list.status === 200 && list.json.meta.pageSize === 25 && Array.isArray(list.json.data), list);

  const edited = await call('PUT', `/api/notices/${id}`, { title: 'Edited', body: null, priority: 'normal' }, admin);
  expect('update gives the new values', edited.status === 200 && edited.json.data.priority === 'normal', edited);

  const gone = await call('DELETE', `/api/notices/${id}`, undefined, admin);
  expect('delete gives 200', gone.status === 200 && gone.json.data.deleted === true, gone);

  const missing = await call('GET', `/api/notices/${id}`, undefined, admin);
  expect('the deleted notice is 404', missing.status === 404, missing);

  const unsigned = await call('GET', '/api/notices');
  expect('no session gives 401', unsigned.status === 401, unsigned);

  const school = await signIn('school');
  const refused = await call('GET', '/api/notices', undefined, school);
  expect('a role without the privilege gets 403', refused.status === 403, refused);
})().catch((err) => {
  console.error(`FAILED ${err.message}`);
  process.exitCode = 1;
});
```

```bash
node notices-smoke.js
```

Each line says `PASS`, and the script stops at the first failure. Then open **Audit Trail**: it shows the `INSERT`,
`UPDATE` and `DELETE` of the table `notices` by `admin`.

## 5. Frontend

The browser application is one page. There are only two HTML files for it: `public/index.html` (sign in) and
`public/app.html` (the shell). **A screen is not an HTML file.** It is a JavaScript file in `public/js/sections/`
that draws itself into the shell, chosen by `public/js/core/nav.js`. See [Frontend](frontend.md#how-screens-are-served).

So a new screen is two edits: entries in `nav.js`, and a section file.

### Step 8. Add the module and page to `nav.js`

`public/js/core/nav.js` has two lists.

**The menu (`AREAS`).** Add a module to the `modules` of the area the feature belongs in (here `overview`), after the
last one:

```js
      {
        key: 'notices',
        label: 'Notice Board',
        short: 'Notices',
        icon: 'list',
        href: 'notices/board',
        tabs: [{ route: 'notices/board', label: 'Notice Board', icon: 'list', screen: 'notices.board' }],
      },
```

`key` matches the server folder, `short` is the label on a phone, `icon` must be in the sprite
([adding an icon](frontend.md#icons)), `href` is the route the menu opens and `tabs` is the row of tabs inside the
module.

**The pages (`PAGES`).** Add one entry, which maps the route to the screen file and the privilege:

```js
  { pattern: 'notices/board', module: 'notices', tab: 'notices/board', title: 'Notice Board', subtitle: 'Short notices for everyone', short: 'Notices', screen: 'notices.board', view: { file: 'notices-board.js', mount: 'mountNoticesBoard' } },
```

### Step 9. Write the screen

Create `public/js/sections/notices-board.js`:

```js
/*
 * notices-board (notices.board): the Notice Board. A list of 25 a page from the server, newest first.
 * Add, edit and delete follow the person's privileges; the server checks the same ones.
 *
 *   mountNoticesBoard(outlet, { info })      (the page's `view` in core/nav.js)
 */
import { api } from '../core/api.js';
import { can } from '../core/access.js';
import { formatDisplayDate } from '../core/dates.js';
import { h } from '../ui/html.js';
import { INPUT } from '../ui/classes.js';
import { pageHeader } from '../ui/page-header.js';
import { listView } from '../ui/list-view.js';
import { button } from '../ui/button.js';
import { pill } from '../ui/pill.js';
import { field, textInput, selectInput, setFieldErrors, clearFieldErrors } from '../ui/field.js';
import { openDialog } from '../ui/dialog.js';
import { confirmDialog } from '../ui/confirm.js';
import { toast } from '../ui/toast.js';

const SCREEN = 'notices.board';
const priorityPill = (p) => pill(p === 'urgent' ? 'Urgent' : 'Normal', p === 'urgent' ? 'error' : 'neutral');

export async function mountNoticesBoard(outlet, { info } = {}) {
  const list = listView({
    columns: [
      { key: 'priority', label: 'Priority', render: (n) => priorityPill(n.priority) },
      { key: 'title', label: 'Title' },
      { key: 'createdBy', label: 'Posted By', render: (n) => n.createdBy || 'N/A' },
      { key: 'createdAt', label: 'Posted', render: (n) => formatDisplayDate(n.createdAt) },
    ],
    load: ({ page }) => api.get(`/api/notices?page=${page}`),
    onPick: (n) => openNotice(n),
    card: {
      title: (n) => n.title,
      subtitle: (n) => `${formatDisplayDate(n.createdAt)} · ${n.createdBy || 'N/A'}`,
      aside: (n) => priorityPill(n.priority),
    },
    empty: { icon: 'list', title: 'No Notices Yet', text: can(SCREEN, 'add') ? 'Use New Notice to post the first one.' : 'Nothing has been posted.' },
  });

  const actions = can(SCREEN, 'add')
    ? [button({ label: 'New Notice', icon: 'plus', variant: 'primary', onClick: () => openNotice(null) })]
    : null;

  outlet.replaceChildren(
    pageHeader({ title: info.title, subtitle: info.subtitle, actions }),
    list.el
  );

  /** The dialog for one notice: a form to add (notice = null) or edit it, read only without `edit`. */
  function openNotice(notice) {
    const editable = notice ? can(SCREEN, 'edit') : can(SCREEN, 'add');
    const form = h('form', { className: 'grid gap-3', novalidate: true, autocomplete: 'off' }, [
      field({ label: 'Title', control: textInput({ name: 'title', maxlength: 120, value: notice ? notice.title : '', disabled: !editable }) }),
      field({
        label: 'Priority',
        control: selectInput({ name: 'priority', options: [{ value: 'normal', label: 'Normal' }, { value: 'urgent', label: 'Urgent' }], value: notice ? notice.priority : 'normal', placeholder: null, disabled: !editable }),
      }),
      field({
        label: 'Notice',
        optional: true,
        control: h('textarea', { name: 'body', rows: '4', maxlength: '2000', className: INPUT, disabled: !editable, text: (notice && notice.body) || '' }),
      }),
    ]);

    const dlg = openDialog({ title: notice ? (editable ? 'Edit Notice' : 'Notice') : 'New Notice', body: form });
    // read by name: core/choices.js turns a <select> into a searchable dropdown
    const get = (name) => form.querySelector(`[name="${name}"]`).value;
    const footer = [button({ label: editable ? 'Cancel' : 'Close', variant: 'outline', onClick: () => dlg.close(false) })];

    if (notice && can(SCREEN, 'delete')) {
      footer.unshift(button({
        label: 'Delete', icon: 'trash-2', variant: 'danger',
        onClick: async () => {
          const ok = await confirmDialog({ title: 'Delete Notice?', message: `"${notice.title}" will be removed for everyone.`, confirmLabel: 'Delete', danger: true });
          if (!ok) return;
          try {
            await api.del(`/api/notices/${notice.id}`);
            toast('Notice deleted.');
            dlg.close(true);
            list.reload();
          } catch (err) {
            toast(err.message, 'error');
          }
        },
      }));
    }

    if (editable) {
      const save = button({ label: 'Save', icon: 'check', variant: 'primary', onClick: () => form.requestSubmit() });
      footer.push(save);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearFieldErrors(form);
        save.disabled = true;
        const body = { title: get('title'), priority: get('priority'), body: get('body') };
        try {
          if (notice) await api.put(`/api/notices/${notice.id}`, body);
          else await api.post('/api/notices', body);
          toast(notice ? 'Notice saved.' : 'Notice posted.');
          dlg.close(true);
          list.reload({ resetPage: !notice });
        } catch (err) {
          if (err.fields) setFieldErrors(form, err.fields); // the server's message for each field
          else toast(err.message, 'error');
        } finally {
          save.disabled = false;
        }
      });
    }
    dlg.setFooter(footer);
  }
}
```

- `listView` draws the table on a desktop and cards on a phone, with the pager. `load` returns the server's
  `{ data, meta }`.
- `can(screen, action)` hides what the person may not use. That is tidiness only: **the server is the real check**.
- `api.get/post/put/del` throw an error carrying `.message`, `.status`, `.code` and `.fields`.
- Use the components of `public/js/ui/` so the screen matches the rest in light and dark and on a phone.

### Step 10. Rebuild CSS or icons only if needed

This screen uses only classes and icons that already exist. For a screen of your own, run `npm run css:build` when you
use a Tailwind class no other screen uses, and add a new icon to `scripts/build-icons.js` and run
`npm run icons:build`. See [Frontend](frontend.md#tailwind-css).

## 6. Check the screen

Frontend files are read from disk, so no restart is needed, but reload the page properly (changing only the part after
`#` does not reload it).

1. Open `http://localhost:3000/app#notices/board` and press `Ctrl+Shift+R`.
2. **Notice Board** is in the sidebar and the demo notice is in the list.
3. Press **New Notice**, leave the title empty and press **Save**. "Enter a title." shows under the title.
4. Enter a title and save. "Notice posted." shows and the notice is at the top.
5. Open it, change the priority and save. Open it again, press **Delete** and confirm.
6. Narrow the window to phone width: the table becomes cards. Switch between light and dark.
7. Press `Ctrl+K` and type `notice`: the screen is found.

Then check each role:

| Sign in as (password `Ledger@123`) | On the Notice Board |
|---|---|
| `admin` | List, **New Notice**, edit, **Delete** |
| `accountant` | List, **New Notice**, edit; no **Delete** |
| `auditor` | List; a notice opens read only |
| `school` | No menu item; the address shows "You Do Not Have Access to This Page" |

A change to a role applies on the person's next request; their menu follows at the next page load.

Before you finish a real module:

- `npm test` and `npm run check`. A new module folder counts as **money code** to the check (no `Number(`,
  `parseFloat` or `toFixed`) until `scripts/check.js` lists it as holding no money.
- A chapter or section of the User Guide (`docs/manual/`, see its [README](../manual/README.md)), then
  `npm run guide:shots` and `npm run guide:check`.
- A walkthrough in `tests/e2e/` ([Testing](testing.md)).

## 7. Maintaining a module

**Add a field**, for example a `pinned` flag:

1. A **new** migration, never an edit of the applied one (`npm run migrate:make 99 add_notices_pinned`):
   ```sql
   -- UP
   ALTER TABLE notices ADD COLUMN pinned TINYINT(1) NOT NULL DEFAULT 0;

   -- DOWN
   ALTER TABLE notices DROP COLUMN pinned;
   ```
2. Repo: add the column to the `SELECT`s, `insert` and `update`.
3. Service: add it to `toItem()` and `validate()`.
4. Screen: add the control and the value to the request body; add a column if it should show in the list.
5. The audit trail needs nothing: it compares `before` and `after`.

**Add a screen to a module:** add its privilege to the manifest, guard its routes, add a tab in `AREAS` and a page in
`PAGES`, write the section file, restart, and grant it in **Manage Roles**.

**Add an action** (for example `approve`): add it to the screen's `actions`, guard the route with it, use
`can(SCREEN, 'approve')` in the screen, and restart. Whoever enters a record may never approve it: check that in the
service.

**Change a rule:** rules live in the service. Keep SQL in the repo and HTTP in the routes.

**Never:** edit or delete an applied migration; rename a screen id in place (roles are granted by it: add the new one,
move the grants, retire the old); build SQL from request values; rely on a hidden button as security.

## 8. Removing a module

**The server does not clean up after a removed module.** Deleting the folder leaves the table, the privileges and the
roles' grants in the database.

1. Back up the database if the table holds anything that matters.
2. Add a migration (`npm run migrate:make 99 drop_notices`):
   ```sql
   -- UP
   -- The Notice Board is retired. Deleting its privileges removes the role grants with them.
   DELETE FROM privileges WHERE screen = 'notices.board';
   DROP TABLE notices;

   -- DOWN
   -- Dropped data cannot be brought back here: restore it from a backup.
   SELECT 1;
   ```
3. Remove the code: `src/modules/notices/`, the module in `AREAS` and the page in `PAGES`,
   `public/js/sections/notices-board.js`, and the seed `004_notices.sql` (a seed naming a dropped table fails).
4. **Keep the `create_notices` migration.** It is history: the migrator refuses to run when an applied file is gone.
5. `npm run migrate:up` and `npm start`. `/api/notices` answers 404 and the menu item is gone.

On your own throw-away database you may instead run `npm run migrate:down`, which undoes the last **batch** (every file
the last `migrate:up` applied), and then delete the migration file.

## 9. Reference

### Manifest fields

| Field | Meaning |
|---|---|
| `key` | The folder name |
| `label` | The name in the privilege catalogue |
| `basePath` | Where the router is mounted; starts with `/api/` |
| `routes` | The routes file, relative to the manifest |
| `order` | Mount and catalogue order, lower first (default 100) |
| `privileges` | `[{ screen, label, actions }]` |

### Route guards (`src/middleware/`)

| Guard | Use |
|---|---|
| `requireAuth` | Signed in and unlocked |
| `requirePrivilege(screen, action)` | The role holds this privilege |
| `requireAnyPrivilege([[screen, action], ...])` | Any one of several |

### Errors (`src/shared/errors.js`)

| Helper | HTTP | `error.code` |
|---|---|---|
| `badRequest(msg)` | 400 | `BAD_REQUEST` |
| `unauthorized(msg)` | 401 | `UNAUTHORIZED` |
| `forbidden(msg)` | 403 | `FORBIDDEN` |
| `notFound(msg)` | 404 | `NOT_FOUND` |
| `conflict(msg, code)` | 409 | `CONFLICT`, or the code you name |
| `validationError(msg, fields)` | 422 | `VALIDATION_ERROR` |

A locked session answers 423 `SESSION_LOCKED`, the sign-in throttle 429 `TOO_MANY_ATTEMPTS`, and anything unexpected
500 `INTERNAL_ERROR` (the cause is in the server log).

### Browser components (`public/js/ui/`)

Each file's header says how to use it; [components.md](../design/components.md) shows them.

| Need | Component |
|---|---|
| Page title and buttons | `pageHeader` |
| A paged list | `listView` |
| Search, filters and a count above a list | `toolbar` |
| Buttons, status labels | `button`, `pill` |
| Form fields | `field`, `textInput`, `selectInput`, `setFieldErrors` |
| Dialog and confirmation | `openDialog`, `confirmDialog` |
| Label and value rows | `facts` |
| A message | `toast` |
| A PDF preview | `openPdfPreview` |
| Server calls, privileges | `api` (`core/api.js`), `can` (`core/access.js`) |

Screens to read for patterns: `admin-audit.js` (a list with filters) and `static-table.js` (add, edit and delete).
