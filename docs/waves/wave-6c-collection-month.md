# WP6C: contributions collected once a year

Branch `contributions-yearly`, from `main` **after WP6P is merged**: both change the payroll and contributions modules. Migration block `19` (`20261231_19....sql`).

## The owner (31/12/2026, binding)

> So far tracked back down to 2021. Both were collected only in June.
>
> The ledger should be tuned for only the month both come in. They may decide to activate it in any month. But I guess it won't pay until the month is June and above.
>
> Both or either.

"Both" are NAVIP (PR308) and Dependant Fund (PR305). The amount of a rank is what is due **once a year**. The month is not fixed: it is **the month the money comes in**. Each fund by itself: a year may bring both, or one of
them, or each in its own month (the payslips seen have June 2025 with Dependant Fund alone and June 2026 with NAVIP alone). The app expects every contribution every month (`src/modules/contributions`), so it would call every member Missing in all the other months.

What payroll does: both codes are frequency M with payment month 6. For M neither the old procedures nor the new look at the payment month: a code that is Active is deducted in whatever month that is. So "not before June" is the
Navy's habit and not something payroll enforces. The app may say that a collection came early; it never refuses or holds out money for it.

## Work

1. **The fund says how it is collected**, on Fund Type beside who is due: **Every Month** or **Once a Year**, and for the second the month it is usually expected from (June). A person changes it there. It applies from a year on and leaves the past as it was.
2. **The collection is found, not set.** For a fund of once a year, a class is collected in the payroll month its contributions come in. Until then nobody of the class is due, Missing or Short in any month. In a month without a collection the
   page says so ("NAVIP has not been collected in 2027" or "NAVIP was collected in June 2027. Nothing came in September 2027.") in place of an empty table.
3. **Compared for the year.** A member's amount is due once in the year and what came in all its months counts towards it: somebody who was left out in June and deducted in July is short of nothing. The rank is the one of the month the class was collected in. The state is seen in
   the month of the collection, and moves when a later month puts it right; each month still shows what came in it.
4. **Collected twice in a year is shown first, and to the approver before anything is posted**: a code left Active takes the amount again the next month. "1,204 members have been collected from already in June 2027." It is not held out, for payroll
   did deduct it and the money is the member's; the approver decides with it in sight. This is the check this package is most needed for.
5. **From the usual month on**, a year with no collection yet is a plain line on the fund's page and the dashboard, not an alarm and no list of names. A year that ends with none says so. One that comes before the usual month is posted, with a note.
6. **Arrears** (PR317, PR315) come in any month. A match of a contribution code says whether it is arrears, proposed from the code's name (ARREARS, ARRS), approved with the match. Arrears are posted and shown, but never make a month a collection month, are never "collected twice" and settle nothing: nothing is guessed.
   One person's stray line in a month does not make their class collected with everybody else Missing: say in the report how the two are told apart (a working choice, in the rules file), and let the approver see it.
7. **"The month before" is the collection before**: this year's against last year's. For a fund of every month it stays as it is.
8. **Those payroll sends** (`contributions_due = 'sent'`): due from the first year a contribution of theirs stands in.
9. **The migration** guesses nothing for a fund that exists: it stays Every Month and is changed on Fund Type; the runbook for going live names the two. The demo seed has both as Once a Year from June.
10. The same everywhere: the payroll month's page, the approver's summary, discrepancies, the member's record, printouts, Excel, dashboard, reminders, Close the Month's checks, the demo, the guide and its pictures. List in the report what else took contributions to be monthly.

Not in this package: the old system's records of other years, claims and what NAVIP pays out.

## Tests

By hand figures: both funds in June; one in June and the other in August; one of them not at all in a year; a collection in March; one class in June and another in July; a member left out in June and deducted in July; the code left Active, so everybody comes again in July; a stray line; arrears in
September, before and after the collection; who joins or leaves in the month before, in it and after it; a promotion between June and July; a June posted in the ledger's July (the **payroll** month decides); a year against the year before; a reversed June; a June whose
IPPIS part comes late; a fund of every month unchanged; changed from every month to once a year from a year on. Speed at 30,000 members and five years no slower than a tenth. `npm test`, `test:db`, `check`, `guide:check`, all fourteen walkthroughs.

## Rules

Those of `wave-6p-one-payroll-month.md`, whole, commit identity and messages included. Report `docs/reports/WP6C.md`. One message to the administrator when done or truly blocked, then stop.
