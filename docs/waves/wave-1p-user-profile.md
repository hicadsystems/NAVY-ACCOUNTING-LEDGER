# WP1P: My Profile

Branch `user-profile`, from the latest `origin/main`. Build the approved demo's My Profile page
(`docs/design/demo/45-profile.js`, open `docs/design/demo.html?user=accountant#profile`) in the app. WP2B is running
beside you in `docs/design/`: do not touch that folder. Migration block `14`.

## Read first (binding)

`docs/PLAN.md` (sections 3 and 10), `CONVENTIONS.md`, `docs/reports/WP1S.md`, `src/modules/auth/`, `src/modules/users/`,
`src/modules/access/access.rules.js`, `src/middleware/upload.js`.

## Build

1. **My Profile**, from the account menu on desktop and phone, for every signed-in person; no privilege needed, and it
   only ever acts on your own account (the id comes from the session, never from the request).
2. **Photo:** upload, move and zoom inside a circle, remove; initials when there is none. JPEG, PNG or WebP, checked by
   content and not by name, at most 5 MB. The stored picture is a fresh square JPEG drawn by the browser's canvas; the
   server checks type and size again and refuses anything else, SVG included. Kept under `UPLOAD_DIR`, outside `public/`,
   with a random name; served only to signed-in people, with the right type, `nosniff` and a private cache that changes
   with the photo. The old file goes when the new one is saved. The nightly backup already takes `UPLOAD_DIR`: prove it.
3. **Where it shows:** the account menu, Users, the lock screen, the audit trail and "entered by".
4. **Contact details:** own phone and e-mail. A changed e-mail asks Confirm It Is You, is audited, and a notice goes to the
   **old** address. Name, user name and role are not editable here.
5. **Security:** Change Password (the one there is), two-step sign-in set up again (Confirm It Is You first; the old secret
   works until the new one is confirmed), new recovery codes (the old ones die), how many are left.
6. **Where I am signed in:** own open sessions with device and times, sign out one or all others. Never show a token or
   session id; use an opaque reference.
7. **Light or dark**, the setting there is.
8. **Linked member: not in this package.** There is no member table before WP5. Leave the panel out and leave the place
   for a member's photo (one function decides which picture an account shows).

Every change is audited, without the picture or any secret. `resetPassword` and Reset 2FA by an administrator stay as
they are.

## Check

Unit tests for the picture check, the e-mail change and session ownership (another person's session or photo cannot be
changed by guessing). A new walkthrough, `tests/e2e/profile-walkthrough.js`, light and dark, 1440 and 390 px, within 5
minutes, with its own databases and ports so it can run beside the others. `npm test`, `npm run check`, every other
walkthrough. Migration down and up. Look at the screenshots.

## Finish

Guide chapter, `README.md`/`CONVENTIONS.md` lines of your own, `docs/reports/WP1P.md` (done, checks with their output, not
verified). Push, one message to the administrator, then stop.
