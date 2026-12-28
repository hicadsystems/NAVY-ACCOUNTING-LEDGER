# WP1P: My Profile

Branch `user-profile`, from `main` at `6e7e07a`. Last commit of the work: `0ec926a`; this note comes after it. No pull
request. Brief: `docs/waves/wave-1p-user-profile.md`.

## What was done against the brief

| Brief | Done |
|---|---|
| 1. The page | **My Profile** in the account menu, desktop and phone, for every signed-in person, no privilege. No route of `/api/profile` takes a user id: each acts on the account of the session |
| 2. Photo | Upload, drag, arrow keys and zoom inside a circle, remove; initials when there is none. The browser accepts JPEG, PNG or WebP by content, at most 5 MB, and sends only a fresh 512 pixel square JPEG from its canvas. The server refuses anything that is not a whole, square JPEG of 64 to 1024 pixels and at most 5 MB (PNG, SVG and text included), and stores it without any metadata (below). Kept in `UPLOAD_DIR/photos` with a random name; served to signed-in people as `image/jpeg`, `nosniff`, private cache, a new address for a new photo; the old file is removed. The nightly backup holds it and a restore puts it back (walkthrough) |
| 3. Where it shows | The account button, the lock screen, Manage Users (list, record) and Manage Password, the Audit Trail (list and entry). "Entered by": no screen has it yet; `byline()` in `js/ui` is ready for it |
| 4. Contact details | Own phone and e-mail. A new e-mail asks Confirm It Is You, is audited, and a notice goes to the old address. Name, user name and role are not read |
| 5. Security | Change Password (the existing dialog); two-step sign-in set up again (confirm first; the old key works until the new one's first code); ten new recovery codes (the old ones die); how many are left |
| 6. Where I am signed in | Own open sessions, 25 a page, with device and times; sign out one, or all others. The browser gets a reference worked out from the session id, never the id or the token |
| 7. Light or dark | The existing setting |
| 8. Linked member | Left out. `src/shared/account-photo.js` alone decides which picture an account shows |
| Audit | Every change, without the picture, its file name, a key, a code or a password. `resetPassword` and Reset 2FA are unchanged |
| Documents | Guide chapter `docs/manual/my-profile.md` and its pictures, Getting Started's account menu, `README.md`, `CONVENTIONS.md`, `docs/runbooks/storage-and-uploads.md` |

## Changed after review

- **A stored photo has no metadata** (`profile.jpeg.js`, no new library). The server writes only the segments a picture
  needs: every APPn (Exif, XMP, IPTC, the colour profile) and every comment is dropped wherever it stands, between a
  progressive picture's scans too; a plain JFIF APP0 (its thumbnail removed) and an Adobe APP14 are kept. A picture
  that is not well formed is refused. Chromium's canvas adds an sRGB colour profile, which is dropped with the rest.
- **A file removed while the backup runs no longer fails the night** (`src/shared/backup`). Only "no such file" is
  passed over; the file is left out, counted and said in the job's line. Each upload is read whole through one open
  handle, so an entry is as long as what it holds however the file changes. `manifest.json` is now written last, so its
  count is of the files in the archive; `--check` and restore agree. Any other error still fails the backup. Uploads
  are now held in memory one at a time (a document is at most `MAX_DOC_SIZE_MB`); the database dump is still streamed.

Migration: `20261228_140000_add_user_profile.sql` (block `14`): `users.photo_file`, and the columns that hold a new
authenticator key until its first code. No new dependency.

## Checks, with their results

MySQL 8.0 in Docker, Node 22.

| Check | Result |
|---|---|
| `npm test` | 51 passed, 0 failed, 0 skipped (19 of them new, `tests/unit/profile.test.js` and `backup.test.js`) |
| `npm run check` | 478 files, no problems (`FORBIDDEN_WORDS` not set, so the commit check looked for no names) |
| `npm run guide:check` | 30 pictures, no problem, none to retake |
| Migration | Mine rolled back and applied again on its own; all migrations rolled back and applied again |
| `profile-walkthrough.js` (new) | 175 passed, 0 failed, 91 s |
| `access-walkthrough.js` | 222 passed, 0 failed, 82 s |
| `demo-walkthrough.js` | 56 passed, 0 failed, 25 s |
| `installable-walkthrough.js` | passed, 28 s |
| `static-tables-walkthrough.js` | 697 passed, 0 failed, 44 s |
| `system-admin-walkthrough.js` | 326 passed, 0 failed, 64 s |
| `security-walkthrough.js` | 259 passed, 0 failed, 134 s |

After the review's two fixes, `npm test`, `npm run check` and the `profile` and `security` walkthroughs were run again;
the other rows are from before them. The older walkthroughs were run one after another. Then the new one was run at the same time as `security` and
`system-admin`: the new one passed (168) and so did `security` (259), but `system-admin` failed 6 checks, because those
two older ones were sharing one database and it counted `security`'s extra administrator. It had passed alone.

The new walkthrough drives the page at 1440 and 390 px, light and dark. Its screenshots were looked at as contact
sheets (most of the 62, not every one), and the new guide pictures too.

## Changed outside the package's own files

- `auth`, `users`, `audit`: each account answer also sends `photo`.
- `guide.cut.js`, `guide.nav.js`: a page open to everyone (`open: true`) has its guide sections sent to everyone.
- `scripts/guide/shoot.js`: its sign-in names a browser, so the sessions picture does not read "Unknown Device".
- `src/shared/backup` and `scripts/cron/backup.js`: the review's second fix.
- `scripts/check.js`: `profile` listed as holding no money. `scripts/build-icons.js`: the `upload` icon.
- `demo-walkthrough.js`: it now also opens a dialog by a button starting "Upload", which is My Profile's. No check was
  removed or loosened.
- `.gitignore`: `storage/uploads/photos/`.

## What was not checked

- A real phone: its camera's large and rotated pictures, and dragging with a finger (only a mouse, in a narrow window).
- Dropping a file onto the upload dialog, **Copy Codes**, and a second page of sessions, in a browser.
- A real authenticator app, a real mail server, HTTPS, and any browser other than Chromium.
- The Docker image was not rebuilt.

## Problems and questions

1. **The server checks a photo's structure, not its pixels.** A JPEG damaged only inside its picture data is kept and
   draws wrongly or not at all, and someone who sets out to can hide bytes of their own inside the tables or the data.
   Neither is metadata a camera or an editor writes. Drawing it again on the server would need an image library.
2. **A photo replaced while the backup runs** is in neither form in that night's backup if the database was dumped
   before the change: a restore of it shows that person's initials.
3. **A test picture is in the branch's history.** My first browser run saved a drawn shape (no person) under
   `storage/uploads/photos/`, and it was committed in `fcd91f7`, then removed. A squash merge leaves it out.
4. A photo stays in a browser's private cache after sign-out, on a shared computer too.
5. **The design** (`docs/design/demo/45-profile.js`) was not touched. Where the app differs: the member panel is left
   out; the upload box names WebP as well as JPG and PNG. Its **Sign Out** buttons are written to be red but show
   blue; the app matches what the demo shows.

## What the next package should know

- **The member's photo (WP5)** goes first in `src/shared/account-photo.js`; the locked-session rule in
  `profile.service.photoFile` must still let a person see whatever that returns for them.
- **"Entered by"** and any other name of a person: send `photo`, `initials` and `fullName` with it, draw with
  `byline()`.
- Demo accounts have no recovery codes until **Make New Codes** is used (the walkthroughs' sign-in makes none).
