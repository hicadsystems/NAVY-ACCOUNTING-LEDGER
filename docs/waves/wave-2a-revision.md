# WP2A, second round: colours, members from payroll, links, My Profile

Branch `design-accounts`: merge `origin/main` into it first (WP1S is there). The owner approved the **layout**; keep it.
Read the changed parts of `docs/PLAN.md` (section 5's last three points, section 10). You own `docs/design/`,
`docs/reports/WP2A.md` and, for this round only, the colour files named in 1. The owner sees the result before it is merged.

## 1. Colours: the old system's, in the app and the demo

- The values are in `docs/waves/wave-2a-colours.css`, light and dark, taken from the old system's `modern.css`: navy
  `#153d77`, blue `#3b7ddd`, page `#f4f7fc`, white cards. Move them into `public/css/input.css` with the comments and
  measured contrasts brought up to date; remove the file. Buttons keep the old system's blue exactly (white on it is
  4.07:1); all other pairs are 4.5:1 or better, so check any you add.
- Sweep every other teal or ivory: `theme-color` in the three HTML pages, `manifest.webmanifest`, the app icons,
  `src/shared/mail/layout.js`, `src/templates/printouts/printout.css`, the guide, `CONVENTIONS.md`'s colour chapter, the
  `on-fill` wording. Nothing says "teal" or "ivory" afterwards. Printouts stay readable in black and white.
- Light and dark, 1440 and 390 px, look at each kind of page, the sign-in steps of WP1S and the update banner included.

## 2. Members: read-only, from payroll

- Take away every way to add, edit, upload, record leaving or change a number, for every role, with their dialogs and
  approvals (the dashboard's "Change of service number" too). The record says "From payroll, refreshed dd/mm/yyyy hh:mm".
- Members gets a **Refresh From Payroll** page: last run, added, changed, left, renumbered, numbers to settle by hand.
- Details: photo, person, service, bank. **Family** tab: spouse, children, next of kin, read-only from payroll.
  A field payroll may not give shows "N/A"; list those in the report.

## 3. Links

A member's record shows, in one place, everything that points at them, each opening its own page:
accounts and contributions, loans, claims, NAVIP, documents, **children in the school**, and **the user account**.

- User and member: on Users, an optional "Member" chosen with the search select. One member, one account. Name and photo
  then come from the member. An account with no member (a civilian, a contractor) still works. Seeing your own member
  record does not let you approve anything about yourself: show that refusal.
- Student and member: a student's parent is a member, or a parent or guardian record for a civilian. When the parent is a
  member, the child is picked from payroll's children, or entered when payroll does not have them. Design the member's side
  and the picker only; the School's pages are WP3.
- Go through `docs/legacy/` for everything else the old system keeps by service number or person, and put a table in the
  report: what, how it was linked, where the link is now.

## 4. My Profile

From the account menu, desktop and phone: photo (upload, crop to a circle, remove; initials when there is none; the
member's payroll photo when linked), name, role, own phone and e-mail (changing the e-mail asks Confirm It Is You), the
linked member, password, two-step sign-in and recovery codes, light or dark, own open sessions. The photo shows in the
menu, Users and "entered by".

## 5. Also

- Ranks and payroll classes with their full names. The names check may allow the exact rank and class names used; do not
  weaken it otherwise, and show the change in the report.
- Approve and Post stays one step (the owner). The phone's bottom bar is agreed. The approve list is agreed, less number
  changes. A payroll month reversed can be taken again.
- The fund stays on the sign-in page and in the top bar.

## Done when

Everything in the first brief's checks passes again, plus the app's own: `npm test`, `npm run check`, the six app
walkthroughs, `check-data.js` and the demo walkthrough (within 5 minutes; split it if needed). Report the ten screens to
look at first for this round. One message, then stop.
