# WP1S: security and e-mail

Branch `security-mail`, after WP1 is on `main`. The owner asked (28/12/2026) for the security and the e-mail of
`office-internal-system` (OIS). You own `src/modules/auth`, `src/modules/users`, `src/middleware`, `src/config`,
`src/app.js`, `src/shared/crypto`, `src/shared/mail`, `src/shared/jobs`, their screens, scripts and tests. Do not touch
`docs/legacy/`, `docs/design/`, `docs/PLAN.md`, `docs/ADMIN.md`, `docs/OPEN-QUESTIONS.md` or `docs/waves/`.
Migration block `02`.

## Read first (binding)

- `docs/PLAN.md`, sections 3 and 4; `CONVENTIONS.md`.
- `https://github.com/hicadsystems/office-internal-system` (public; clone it outside your working copy, read only):
  `CONVENTIONS.md` (*Sign-in and 2FA*, *API*, the daily jobs, backups), `docs/reports/security-fixes.md`,
  `docs/reports/audit-fixes.md`, `src/modules/auth/`, `src/middleware/auth.js`, `src/app.js`, `src/config/index.js`,
  `src/shared/crypto/`, `src/shared/mail/`, `src/shared/jobs/`, `scripts/cron/`, `scripts/backup/`, `scripts/admin-*.js`,
  `docs/design/demo/10-auth.js` and `88-emails.js`.
- OIS is on Express 5 and this app on Express 4: port the code, do not change the version.
- Its password vault is **not** wanted. Take only the key provider and the encryption it shares, renamed.

## Security to bring

1. **Two-step sign-in for every user** (authenticator app): the ticket cookie between the two steps, a code never
   accepted twice, the secret encrypted, ten one-use recovery codes kept as hashes, an administrator's Reset 2FA that ends
   the person's sessions. A new or reset account chooses its password and enrols before anything else opens.
2. **Lockout** after repeated failures, with its settings and Unlock; the throttle by address that survives a restart; a
   rate limit on the public sign-in routes.
3. **Confirm It Is You** (`requireConfirmed`): a fresh password or code before a sensitive action. Ready for later
   packages to put on approving, posting, reversing and closing a period. Its minutes are a setting.
4. **The request header check** against cross-site requests, with a `SameSite=Strict` cookie, and cookie-only sessions
   (no bearer tokens).
5. **Response headers:** never framed, no `blob:` workers unless something here needs it, `Permissions-Policy`.
6. **`trust proxy`** for the loopback only, never `1`.
7. **Start-up refuses** a weak or missing session key in production or when `NODE_ENV` is not set, and a missing
   encryption key in production.
8. **Only a full-access role** makes, edits or resets an administrator; nobody gives a role a privilege their own role
   lacks.
9. **No demo account in production:** demo seeds are skipped there; `admin:create` makes the first administrator and
   `admin:unlock` frees a locked one.
10. **Encrypted nightly backup and its restore,** with a key of its own. Prove a restore into an empty database.
11. The secrets check and commit check added to `npm run check`.

## E-mail to bring

1. `src/shared/mail` as the one place that sends: SMTP from `.env`; in development written to a file; in production with
   no server, says so and sends nothing; attachments; never throws; never logs a body.
2. **One shared layout** for every message (OIS repeats it in each module: do not): the NPF name, the light palette, 600 px,
   a plain text part beside the HTML, everything escaped, no link and no secret. A module gives it a title and rows.
3. The Forgot Password code in it, by OIS's rules (kept as an HMAC, 10 minutes, once, 5 tries, 3 an hour, the same answer
   whoever asks, never logged, does not turn off 2FA).
4. **Daily jobs** (`src/shared/jobs`, `scripts/cron/daily.js`): each in its own transaction, once a day however often it
   runs, a failure tried again next run. No business job yet; each module adds its own.
5. **Money is never held up by mail.** A message about a posting is sent only after its database transaction has
   committed, and a failure to send never undoes or repeats a posting. Write this in `CONVENTIONS.md`.

## Check

Fresh database, both sizes and both themes: a new account's first sign-in to the end; a code used twice refused; a
recovery code used twice refused; lockout and unlock; reset password with 2FA still asked; Reset 2FA ends sessions; the
idle lock; a request without the header refused; a spoofed `X-Forwarded-For` not believed; every start-up refusal; an
administrator changed by a lesser role refused; the daily run twice. Each has an automated test where it can. The other
walkthroughs still pass.

## Finish

`README.md` and `CONVENTIONS.md` in your own sections, a runbook for keys, mail and backups in `docs/runbooks/`,
`docs/reports/WP1S.md`, push, one message to the administrator, stop.
