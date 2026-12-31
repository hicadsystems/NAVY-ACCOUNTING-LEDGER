# WP6C: contributions collected once a year

Branch `contributions-yearly`, from `main` **after WP6P is merged**: both change the payroll and contributions modules. Migration block `19` (`20261231_19....sql`).

## The owner (31/12/2026, binding)

> So far tracked back down to 2021. Both were collected only in June.

"Both" are NAVIP (PR308) and Dependant Fund (PR305). Payroll's code list has them monthly with payment month 6, and they are made Active only for the month they are collected in. The amount of a
rank is therefore what is due **once a year**, and the app, which expects it every month (`src/modules/contributions`), would call every member Missing in the eleven other months.

## Work

1. **The fund says when it is collected**, on Fund Type beside who is due: **Every Month**, or **Once a Year** with its month. One field of the fund, in the rules file with the others. It is changed there by a person, never in code,
   since the Navy may move it. A change applies from a month on and leaves the past as it was, as the rank amounts do.
2. **The migration** guesses nothing for a fund that exists: it stays Every Month, and the two are set on Fund Type. The demo seed has NAVIP and Dependant Fund Once a Year in June. The runbook for going live has the step, by name.
3. **In a month that is not the fund's**, nobody is due, so nobody is Missing or Short. The page says so in words ("NAVIP is collected in June. Nothing is due in December 2026.") in place of an empty table. The same on the payroll month's page, the
   approver's summary, discrepancies, the member's record, printouts and Excel.
4. **Money that comes in another month** is posted and shown like any other: arrears have codes of their own (PR317, PR315) and come at any time. It is not Over. It has a state of its own, with the note "Came outside June", and is not counted among the discrepancies.
   It does not settle a June that was short: nothing is guessed. The member's record shows both.
5. **"The month before" is the collection before**: June against last June. For a fund of every month it stays as it is.
6. **Those payroll sends** (`contributions_due = 'sent'`): due from the first collection a contribution of theirs stands in, and in every later one.
7. Whatever else takes contributions to be monthly: the dashboard, reminders, reports, Close the Month's checks, the demo, the guide and its pictures. Look for it; list in the report what you found and what you left.

Not in this package: the old system's records of other years, claims and what NAVIP pays out.

## Tests

By hand figures: June and July of both funds; a member who joins in May, in June, in July; one who leaves in May and in June; short, over and missing in June; arrears in September; a June posted in the ledger's July (the **payroll** month decides,
never the month it is posted in); June against last June; a fund of every month unchanged; the month moved from June to July from next year on; a reversed June; a June whose IPPIS part comes late. Speed at 30,000 members no slower than a tenth.
`npm test`, `test:db`, `check`, `guide:check`, all fourteen walkthroughs.

## Rules

Those of `wave-6p-one-payroll-month.md`, whole, commit identity and messages included. Report `docs/reports/WP6C.md`. One message to the administrator when done or truly blocked, then stop.
