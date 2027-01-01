# Troubleshooting

Find what you see. Start with the two checks that split most problems:

```bash
curl -i http://localhost:3000/api/health       # 200: server and database are up
docker compose logs --tail=200 app             # or your process manager's log
```

## Contents

- [The server will not start](#the-server-will-not-start)
- [Migration problems](#migration-problems)
- [Signing in](#signing-in)
- [Forgot password sends no code](#forgot-password-sends-no-code)
- [The screen is locked](#the-screen-is-locked)
- [Access is refused](#access-is-refused)
- [The screen misbehaves](#the-screen-misbehaves)
- [Saving or deleting is refused](#saving-or-deleting-is-refused)
- [Printouts fail](#printouts-fail)
- [A check finds a difference](#a-check-finds-a-difference)
- [Answers by status](#answers-by-status)

## The server will not start

| The log says | Cause | Fix |
|---|---|---|
| `Database connection failed (host:port/name)` | MySQL is down, or the `DB_*` settings are wrong | [The database is unavailable](database-recovery.md#the-database-is-unavailable) |
| `Could not sync the privilege catalogue (run npm run migrate)` | The tables are not there | `npm run migrate:up` |
| `FATAL: Set a strong JWT_SECRET` | `NODE_ENV=production` with no secret or a placeholder | Set a long random `JWT_SECRET` |
| `... has no privilege check` | A module's route has no guard | Add `requirePrivilege(screen, action)` |
| `...module.js: ...` | A manifest is wrong: the message says what | Correct the manifest |
| `EADDRINUSE` | Something already listens on the port | Stop it, or set `PORT` |
| `Cannot find module` | Dependencies not installed for this release | `npm ci` |

## Migration problems

| You see | Fix |
|---|---|
| `CHANGED` or `MISSING` in `migrate:status` | [Migrations](migrations.md#checksum-drift-changed) |
| `Migration UP failed in ... at statement ...` | [A migration stopped half way](migrations.md#a-migration-stopped-half-way) |
| `Could not acquire migration lock` | Another migration or seed is running. Wait; then look for a stuck process |
| `Table ... doesn't exist` while the app runs | A migration is pending: `npm run migrate:up` |

## Signing in

| The person sees | Cause and fix |
|---|---|
| **Invalid username or password.** | Check both. Otherwise an administrator resets the password (**Manage Password**) |
| **This user account has been deactivated.** | An administrator reactivates it (**Manage Users**) |
| **Too many failed password attempts.** | 25 failures from one address in 15 minutes. Wait, or restart the server. If many people see it at once, the proxy is not passing the client's address ([HTTPS and the reverse proxy](deployment.md#https-and-the-reverse-proxy)) |
| **Choose a New Password** | Expected for a new or reset account |
| Signs in, then is back on the sign-in page | The cookie is refused: check the address is HTTPS and the proxy passes `X-Forwarded-Proto`. A changed `JWT_SECRET` also signs everyone out once |
| NAVY ACCOUNTING LEDGER cannot reach the server | The server or the network is down: check `/api/health` |

If **no** administrator can sign in and *Forgot password?* cannot reach one, there is no screen or command to get
back in: agree the remedy with the system's owner.

## Forgot password sends no code

The page says the same thing whether or not a code was sent. Check, in order:

1. The account is active and has an e-mail address.
2. No more than 3 codes were asked for in the last hour.
3. The mail server: the start-up log says where mail goes. With no `SMTP_HOST`, development writes it to
   `storage/mail/` and production sends nothing.
4. The log shows `An e-mail could not be sent:` with the mail server's reason.

**That code is not right, or it has expired**: a code lasts 10 minutes, works once and stops after 5 wrong tries.

## The screen is locked

**Session Locked** appears after `SESSION_IDLE_MINUTES` without use, or from **Lock Screen**. The password unlocks it,
in every tab. Too short or too long: change the setting and restart. A request from a script answers 423
`SESSION_LOCKED` until the session is unlocked.

## Access is refused

| You see | Cause and fix |
|---|---|
| A menu item or button is missing | The role lacks the privilege: **Manage Roles**. The person reloads the page to see the menu change |
| **You Do Not Have Access to This Page** | The same, or the screen id in `nav.js` differs from the manifest's: then the administrator sees it too |
| 403 `FORBIDDEN` | The role lacks that action |
| 404 `Endpoint not found` | No route matched: a wrong path, a misnamed manifest, or a server not restarted |

## The screen misbehaves

Open the browser's console (`F12`) and reload with `Ctrl+Shift+R`.

| You see | Cause and fix |
|---|---|
| A blank page | A JavaScript error: the console names the file and line |
| **Unable to Load This Page** | The page's `view.file` or `view.mount` in `nav.js` is wrong, or the file has an error |
| **Could Not Load the List** | The request failed: the message under it says why; see the server log |
| An element is unstyled | A new Tailwind class: `npm run css:build` |
| An icon is missing | Not in the sprite: add it to `scripts/build-icons.js`, `npm run icons:build` |
| An old version keeps showing | Press **Reload** on the new-version message, or hard reload. Behind a proxy, check it does not cache `/sw.js` |
| **You Are Offline** | The browser cannot reach the server |

## Saving or deleting is refused

| You see | Cause |
|---|---|
| A message under a field | The server refused that value |
| **This ... is in use** | A record refers to the row: make it **Inactive** instead of deleting it |
| A name or code already used | Names and codes are unique |
| **That user name is already in use.** | Choose another |
| The last active administrator, or your own account | Protected on purpose: another administrator must act |
| A role cannot be deleted | It still has users, or it is the Administrator |

## Printouts fail

The person sees **The printout could not be made**; the server log has the reason.

| The log says | Fix |
|---|---|
| `PDF_CHROMIUM_PATH points to a file that does not exist` | Correct or empty it |
| `No Chrome or Edge installation was found` | Set `PDF_CHROMIUM_PATH` |
| `The browser was not unpacked` or `cannot be run from there` | Set `PDF_TEMP_DIR` to a folder where programs may run |
| `The printout timed out` | A very long list, or a slow host: `PDF_TIMEOUT_MS` |

A printout that is **too large** asks the person to narrow the list (`PDF_MAX_HTML_MB`).

## A check finds a difference

The daily job `ledger.check` works every balance out again from the journal. When it finds a difference it e-mails every
active administrator (**The balances do not agree with the journal**), the Dashboard shows it, and Month End Processing
will not close the month until it is explained. The registers have checks of their own, run by hand: `loans:check`,
`investments:check`, `school:check` and `claims:check` ([How Money Moves](../development/accounting.md#each-register-agrees-with-the-ledger)).
None of them changes anything.

1. Take a backup (`npm run cron:backup`) and keep it apart: it is what the difference looked like.
2. Run the check that found it on the server and keep its output, the time and who ran it.
3. A register's check that names an account of that register often means a journal was typed on it by hand. Find it on
   **Document Enquiry** and have it reversed there, approved by a second person, then enter the change on the register's
   own page.
4. Anything else, above all a difference from `ledger:check`, goes to the developers with the output. **Never correct a
   balance, a journal line or a register row in the database by hand**: the fix is a reversal and a new entry, through
   the app.

## Answers by status

| Status | Meaning |
|---|---|
| 401 | Not signed in, or the session ended |
| 403 | The role lacks the privilege, or a password must be chosen first |
| 404 | No such record or route |
| 409 | A duplicate, or a row in use |
| 422 | A value was refused |
| 423 | The session is locked |
| 429 | Too many failed password attempts |
| 500 | A fault on the server: the log has it |
| 503 | The database is unavailable |
