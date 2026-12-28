# Testing and Checks

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run check` | The code rules a machine can hold the project to |
| `npm run guide:check` | The User Guide's chapters and pictures |
| `node tests/e2e/<name>-walkthrough.js` | A walkthrough of the running app in a browser |

A failing test is reported, never skipped, loosened or deleted.

## Unit tests

`npm test` runs `tests/unit/*.test.js` with Node's own test runner. It needs no database and no server. The tests
cover the money and period helpers, the Excel helper, the settings rules, the encryption and backup archive, the
request header and confirmation guards, and mail. **Every money rule has a test** with
figures worked out by hand in the test.

## `npm run check`

`scripts/check.js` reads every file Git tracks or would track, prints each breach as `file:line` and exits 1 when
there is one. Comments are ignored by the code rules.

| Rule | Looks at | Fails on |
|---|---|---|
| `sql` | `.sql` files, and JavaScript in `src/`, `scripts/` and `migrate.js` | Creating or altering a stored procedure, function, trigger or view; `DELIMITER`; `CALL` |
| `money` | Money code | `parseFloat`, `Number(`, `toFixed` |
| `money` | `src/` and `migrate.js` | `decimalNumbers: true` |
| `colour` | `public/` (not `choices.js`, `output.css` or `icons.svg`) | A hex colour or white. The theme colour `meta` tags are exempt |
| `inline` | Pages and templates, and JavaScript in `public/js/` and `src/` | An inline event handler, or a `<script>` without `src` |
| `secrets` | The lines the branch adds | A key, password or token written into a file |
| `commits` | The branch's commit messages | A co-author or session line; the words in `FORBIDDEN_WORDS` |
| `names` | Every text file and file name | A name from the system this app was made from. The plan, administrator guide, open questions, work briefs, reports and old-code map are exempt, and so are the three role names |

**Money code** is every module in `src/modules/` and every screen in `public/js/sections/` except those the script
lists as holding no money, the money helpers themselves, and any file in `src/` or `public/` that imports one. So a
new module is checked without anyone adding it.

## Walkthroughs

Playwright scripts in `tests/e2e/` that sign in and use the app as a person would. Playwright is not an npm
dependency: install it on the machine.

```bash
NODE_PATH=$(npm root -g) node tests/e2e/<name>-walkthrough.js
```

| Walkthrough | What it covers |
|---|---|
| `access-walkthrough.js` | Sign in, users, roles and privileges, the audit trail, the session lock, sign out |
| `system-admin-walkthrough.js` | The System Administration screens and Change Password |
| `static-tables-walkthrough.js` | The Static Tables |
| `installable-walkthrough.js` | Installing the app, the offline page, the update message |
| `demo-walkthrough.js` | A quick pass through the whole app on the demo data |
| `security-walkthrough.js` | Two-step sign-in, lockout, Reset 2FA, the request header, start-up refusals, the daily run, backup and restore. It starts its own servers |

**Signing in.** Every account needs a code, so the walkthroughs use `scripts/dev/two-step.js`: it gives the accounts a
secret made at random for the run, using the database and key of `.env`, and refuses anything but a development
database.

**Read the header of the one you run**: it says what database and servers it needs and what it changes. Run it against
a throw-away database. Each prints its time and fails when it takes more than five minutes.

## Testing a module you built

Test in this order, so a failure says which layer is wrong:

1. **The API alone**: success, refused input (422), not found (404), no session (401) and a role without the
   privilege (403). [Creating and Maintaining Modules](modules.md#4-check-the-backend) has a script to copy.
2. **The audit trail**: each write left its `INSERT`, `UPDATE` or `DELETE`.
3. **The screen**: desktop (1440 px) and phone (390 px), light and dark.
4. **Each role**: full, partial and no access.

Never run a walkthrough or `migrate:fresh` against a database that matters.
