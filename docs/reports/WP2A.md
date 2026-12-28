# WP2A: design demo of accounts, members, contributions and the payroll link

Branch `design-accounts`, two rounds. The second (`docs/waves/wave-2a-revision.md`) began from `main` at
`9603455`. No pull request. The owner approved the first round's layout; it is kept.

Open `docs/design/demo.html` in a browser. The user name picks the person: `accountant` enters, `approver`
approves, `auditor` only looks, `admin` does all; any password. "Demo Controls" (top bar) changes the person and
shows any page empty, loading, failed or not allowed. All names, numbers, photos and figures are made up.

## The ten screens to look at first, second round

Each address is added after `demo.html`.

| No. | Screen | Address | What to judge |
| --- | --- | --- | --- |
| 1 | Sign in, then the Dashboard | (nothing added), then `?user=accountant#dashboard` | The old system's navy, blue and white |
| 2 | A member | `?user=accountant#members/2` | Photo, "From payroll, refreshed ...", everything linked to the member in one place, nothing to edit |
| 3 | The family | `?user=accountant#members/1`, Family tab | Spouse, children, next of kin, read-only |
| 4 | Refresh From Payroll | `?user=admin#members/refresh` | Added, changed, left, renumbered, and a number to settle by hand |
| 5 | My Profile, no member | `?user=admin#profile` | Upload and crop a photo; e-mail, password, two-step, codes, sessions |
| 6 | My Profile, a member | `?user=approver#profile` | The payroll photo, the linked record |
| 7 | Link an account to a member | `?user=admin#admin/users`, open `school`, Edit | The member picker; name and photo follow; one member, one account |
| 8 | Choosing a student's parent | `?user=admin#school`, then "Try Choosing a Student's Parent" | A member's child from payroll or typed, or a civilian parent |
| 9 | Your own record | `?user=approver#members/6`, then open journal J20260008 in Accounts, Documents | Why it cannot be approved |
| 10 | A changed payroll month | `?user=accountant#payroll/batch/40` | Reverse, approve as `approver` (sign out, sign in), take in again |

The same colours are in the running app, its e-mails, Excel files, printouts, guide and handbook.

## Second round, what was done

| Brief | Done |
| --- | --- |
| 1. Colours | The values moved into `public/css/input.css` with measured contrasts; the supplied file removed. Swept: `theme-color`, manifest, app icons, mail layout, workbook styles, Word and book styles, printout styles and footer, guide pictures and handbook (both rebuilt), `CONVENTIONS.md`, comments and the check's wording |
| 2. Members read-only | Every add, edit, upload, leaving and number change removed, with their dialogs and approvals. New: Refresh From Payroll, the Family tab, photos, the refreshed time |
| 3. Links | "Linked to This Member" on the record (accounts, contributions, loans, claims, NAVIP, documents, children in school, user account); new Documents and School tabs; optional Member on a user account; the parent picker; the refusal to approve anything on your own member account |
| 4. My Profile | From the account menu, desktop and phone. Photo upload, circle crop, remove; contact details; e-mail change asks Confirm It Is You; password, two-step, recovery codes, light or dark, open sessions. Photos show in the menu, Users and "Entered By" |
| 5. Also | Ranks and payroll classes in full; a reversed payroll month is shown being taken in again, and the list opens on that month |

### The names check

`scripts/check.js` allows these exact names and nothing wider (before: the three role names):

    Approving Officer | Loans Officer | School Officer | Petty Officer | Warrant Officer(s)
    Officers      only as the quoted class name, or after "Payroll" / "IPPIS" in a narration or posting key

`const officersTable`, "Officers of the old kind" and "See the officers" are still refused.

### What payroll may not give

The columns payroll sends online today are `EMPL_ID`, `Surname`, `othername`, `Title`, `gradelevel`, `bankcode`,
`BankACNumber`, `pfacode`, `nsitfcode`, `factory`, `location`, `payrollclass`, `dateleft`
(`docs/legacy/payroll.md` 3.7). The demo also shows these, which need confirming on the server. Where one is
missing the screen says "N/A".

- Photo; gender; date of birth; phone; e-mail; home address.
- The date the person joined the scheme.
- First name apart from other names.
- Rank: which column holds it (`Title` or `gradelevel`), and payroll's spelling of each rank and class.
- Which payroll pays the person (Navy or IPPIS).
- Spouse, children and next of kin: the plan names the tables; their columns have not been seen.

### What the old system keeps by person, and where each link is now

| What | How it was linked | Where it is now |
| --- | --- | --- |
| Member's own accounts (loan, contribution) | Service number inside the account code | Account of the member's id; the record's Accounts tab |
| Ledger and history lines (`npf_Ledgers`, `npf_Histories`) | Account code and `refno` as text | Posting lines on the member's account; Documents and Statement tabs |
| Contribution run and uploads (`npf_contrdisc`, files) | Account code; service number in the file | The payroll link matches the number to the member; Contributions tab |
| Loans (`pf_LoanRegisters`) | `PersonID` | Loans tab (module: WP2B) |
| Loan repayments (`pf_loandisc`) | Account code holding the number | Loans (WP2B) |
| Claims (`Npf_ClaimRegisters`) | `PersonID` and service number; sometimes `PersonID` 0 | Claims tab (WP2B) |
| NAVIP promotion dates (`npf_NavipContribution`) | `PersonID`, service number | NAVIP (WP2B) |
| NAVIP results (`npf_navip`) | Service number | NAVIP (WP2B) |
| Beneficiaries | `PersonID` | Beneficiaries tab |
| A student's parent or guardian (`sr_StudentRecord`, `sr_ParentRecord`, `sr_GuardianRecord`) | A separate typed record; no link to a member | Parent picker: a member, or a civilian record; the member's School tab (WP3) |
| `ParentalStatus`, fee `ParentStatus` | Text: Rating, Officer, Civilian | Can follow from the member's class, or civilian (WP3 to settle) |
| User accounts | Not tied to any person | Optional member link on Users |

For WP2B and the import: the old loan and claim uploads create a member for an unknown number. Here they cannot;
they must list it.

## First round, what was done against the brief

| Brief | Done |
| --- | --- |
| Shell | Menu for the whole system, later modules marked Soon; fund and open month always in view, changed from the top bar (a sheet on a phone); dashboard from the demo's figures |
| Accounts | Funds, chart (four tabs), documents (draft, sent, approved and posted, rejected, reversed), account history, trial balance, month-end, year-end, opening balances |
| Members | Register, record, statement, beneficiaries (upload and number change removed in the second round) |
| Contributions | Amounts by rank with the month they take effect and their approval, expected against received, discrepancies |
| Payroll link | Pay codes, months by class and source, take in, matched / unmatched / short / over / unknown code / left out, IPPIS total and gap, second-person approval, posting preview, changed and withdrawn months |
| Static Tables | Bank added; Rank extended with the ratings' ranks, since contributions are fixed by rank |
| Printouts | Receipt, payment and journal vouchers, trial balance, account history, member statement, payroll posting summary, discrepancy list: templates, samples and PDFs in `docs/design/printouts/`. The other lists use the app's list template |
| Every page | Empty, loading, error and not-allowed states; dialogs, confirmations, upload results |
| Second person | Confirm It Is You before approving, posting, reversing and closing; the person who entered something is told why they cannot approve it |
| Figures | `docs/design/check-data.js` |

## Old pages against new

| Old page | New place |
| --- | --- |
| Fund Type (`FundType/ViewFundType`) and its print | Accounts, Funds |
| Pension fund rates (`ViewPFFundRate`) | Accounts, Funds, inside a fund |
| Balance Sheet set-up and its print | Chart of Accounts, Balance Sheet Lines |
| Main Account and its print | Chart of Accounts, Main Accounts |
| Subsidiary (chart) and its print | Chart of Accounts, Accounts and Member Accounts |
| Receipts, payments, journals (`CaptureFinancial/captureDoc`) | Accounts, Documents |
| Document Enquiry (`Reciept`) and view by batch (`DocReversal2`) | Documents: list and search |
| Document Reversal (`DocReversal`) | Reverse, on a posted document |
| Account history (only inside loan enquiry) | Accounts, Account History |
| Trial balance report, both pages (`TrialbalanceReport`) | Accounts, Trial Balance. The second (`getReportByYear`) cannot run; the month picker covers it |
| `BalsheetReport`: trial balance, main trial balance | Trial Balance: All Accounts, Main Accounts; Excel and PDF |
| `BalsheetReport`: balance sheet (and its Excel), surplus and deficit, balance sheet with surplus; `SuplusReport` | **Not here: the Reports module (WP2B).** Year-End shows the year's income, expenses and surplus |
| Open Balance Upload (`TrialBalanceUpload`) | Accounts, Opening Balances |
| Month-end (`MonthEndProcessing`, and the button on `Rank/CreateRank`) | Accounts, Month-End. The second button is not carried over (question A10) |
| Year-end (`Yearend`) | Accounts, Year-End |
| Active and in-active personnel (`ViewPerson`, `InActivePerson`) | Members, tabs Active and Left |
| Add and edit personnel (`CreatePerson`) | **Not carried over:** members come from payroll; a mistake is corrected there |
| Personnel upload (`PersonUpload`, broken) | Members, Refresh From Payroll |
| Change of service number (`UploadChangeSvc`, broken) | Follows payroll; an unclear one is settled on Refresh From Payroll |
| Beneficiary (`Beneficiary/Create`, no working screen) | A member's Beneficiaries tab |
| Relationship (saves nothing), Rank, Bank (no page) | Static Tables |
| Contribution per rank (`NpfContribution`) and its report | Contributions, Rates |
| Contribution generate (`contributiongen`) | Contributions, Monthly: expected amounts are worked from the rates |
| Its manual Add and Delete of a row | **Not carried over:** nothing is typed into or removed from a month by hand (question M1) |
| Upload of exact amounts (`loadContrDisc`) | Monthly, Upload Amounts; it shows the step only and loads nothing (question M1) |
| Discrepancy and Variance, and their prints | Contributions, Discrepancies |
| Contribution list print | Monthly, Print List |
| Update (posting contributions) | Payroll: approval of a month posts it |
| Excel feeds from payroll | Payroll link |
| Account sub types and account types (no page) | A fixed list on a main account (question A11) |
| Loan states, companies, stock, school tables | With their modules (WP2B, WP3) |

## Checks, second round, with their results

| Check | Result |
| --- | --- |
| `npm run demo:build` | Wrote `docs/design/demo.html` (1234 KB) |
| `node docs/design/check-data.js` | 2779 checks on 49 members, 150 documents, 54 payroll months: every figure agrees |
| `docs/design/walkthrough.js` | 1530 checks passed, 0 failed, 76 seconds (limit 300), on 4 cores |
| `docs/design/walkthrough.js buttons` | 4711 checks passed, 0 failed, 213 seconds |
| `npm run check` | 440 files, no problems |
| `npm test` | 32 passed, 0 failed |
| App walkthrough: access | 222 passed, 0 failed, 85 seconds |
| App walkthrough: demo | 56 passed, 0 failed, 26 seconds |
| App walkthrough: installable | Passed, 29 seconds |
| App walkthrough: security | 259 passed, 0 failed, 135 seconds |
| App walkthrough: static-tables | 697 passed, 0 failed, 54 seconds |
| App walkthrough: system-admin | 326 passed, 0 failed, 73 seconds |
| `npm run guide:check`, `npm run docs:book`, `npm run printouts:render` | No faults; pictures and PDFs looked at |

The demo walkthrough opens every page at 1440 and 390 px, light and dark, and in its four states, runs the flows
that carry the rules, and in its second run presses the buttons of each page and dialog once per kind of page. It
fails on a browser error, anything scrolling sideways or a value left unfilled. The security walkthrough needs the
database client tools and a database user that may create `<DB_NAME>_sec...` databases.

## Not verified

- Only headless Chromium. Not Firefox, Safari, a real phone, a screen reader or full keyboard-only use.
- The real payroll database was not seen: what it gives, above, is from the old code.
- The photos are drawings. Taking a picture with a phone camera, and dragging the crop by touch, were not tried.
- The QR code, recovery codes and sessions on My Profile are made-up; the app build is package WP1P.
- Printing to paper; "Download PDF" and "Download Excel" only say what they would do.
- Phone-width and dark pictures were looked at for the main screens, not for every page.
- The figures agree with each other; that shows nothing about whether an accounting rule is right.
- Nothing was compared with the old system running. The school has no demo beyond the parent picker (WP3).

## What waits for an answer

The numbers are those of `docs/legacy/differences.md` section 4 and `docs/OPEN-QUESTIONS.md`. Where a screen
needed an answer it says so on the screen.

| Question | What the demo does meanwhile |
| --- | --- |
| Which accounts a payroll month posts to (F7, Q2, P6) | Debits the fund's NHQ trustee account, credits each member's account |
| Payroll changes or withdraws a posted month (P5) | The whole month is reversed into the open month and taken in again |
| A short or over amount; money for a person who is not a member (F7, M8) | Listed; nothing is carried forward; unmatched money is not posted |
| Whether an IPPIS gap stops posting (P2, Q9) | The gap is shown; posting is not blocked |
| Posting on published or closed payroll months (P1) | Published months are taken |
| Contribution file upload (M1); 10% on contributions (M5) | Upload loads nothing; no 10% anywhere |
| Contract and retired amounts (M3) | Not set |
| Beneficiary shares (M7) | Over 100% refused; less is allowed |
| What closing a month checks and posts, and reopening (A4) | A checklist; no reopening |
| Year-end entries (A5) | Figures shown; Close the Year is disabled |
| Numbering (A1) | Starts again each year |
| Whether a receipt or payment must include a bank account (A2) | The bank line is filled in first and may be changed |
| Posting straight to a member's account (A3) | Allowed |
| Pension fund rates (M6, C18) | Kept, used by nothing |
| Headings and signatures on printouts (A9) | Prepared By and Approved By; Received By on a payment |
| Balance sheet lines and their order (A6) | Lines kept; the report is WP2B |

## Questions for the owner

1. **Beneficiaries.** The demo still keeps them in the ledger, with shares, apart from payroll's next of kin. Keep
   them here, or take only payroll's next of kin?
2. **A payroll month that includes your own contribution.** The demo refuses a document with a line on your own
   member account, but lets you approve a whole payroll month or reversal that includes you; otherwise an officer
   could never approve the officers' month. Is that right?
3. **Settling a number** is one person with Confirm It Is You. Should a second person approve it?
4. **Who may refresh and settle?** The demo gives it to the Administrator and the Accountant.
5. **Old members payroll does not know** (left long ago): nobody can add a member, so how should their balances
   come in from the old books?
6. A linked account whose member has no payroll photo may upload its own. Agreed?
7. Ranks and classes are written in the navy's usual full names. Should payroll's own names replace them?
8. White on the old system's blue button is 4.07:1, kept as the brief says. The dark sign-in card keeps its own
   faint panel colour, since the supplied colour file had none.

## For the next package

- The demo's screens are in `docs/design/demo/`; the sums they use are in `00-data.js` and `05-books.js`. They are
  a picture of the behaviour, not the server's code.
- Printout templates move from `docs/design/printouts/` to `src/templates/printouts/` with their screens.
- A new page goes into `ROUTES` in `docs/design/walkthrough.js`. It is now two runs (the second, `buttons`, takes
  most of the five minutes), so WP2B's pages may need the buttons split again.
