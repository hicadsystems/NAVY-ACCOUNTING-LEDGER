# WP2A: design demo of accounts, members, contributions and the payroll link

Branch `design-accounts`, from `main` at `3e89400`. Last commit of the work: `1f98801`; this note comes after
it. No pull request. Only `docs/design/` and this note were changed.

Open `docs/design/demo.html` in a browser. The user name picks the person: `accountant` enters, `approver`
approves, `auditor` only looks, `admin` does all; any password. "Demo Controls" (top bar) changes the person and
shows any page empty, loading, failed or not allowed. All names, numbers and figures are made up.

## The ten screens to look at first

Each address is added after `demo.html`.

| No. | Screen | Address | What to judge |
| --- | --- | --- | --- |
| 1 | Dashboard | `?user=accountant#dashboard` | The fund and its open month in the top bar; what is waiting; the menu with later modules |
| 2 | Payroll months | `?user=accountant#payroll/months` | Each class and source for the month: ready, being checked, posted, not published. Take one in |
| 3 | A payroll month to approve | `?user=approver#payroll/batch/48`, then the Posting tab | The lists, and what will be posted, account by account, before approving |
| 4 | A month payroll changed after posting | `?user=accountant#payroll/batch/40` | How a change is shown and undone |
| 5 | IPPIS total and gap | `?user=accountant#payroll/batch/50` | The total from the IPPIS schedule against the lines |
| 6 | Receipts, payments, journals | `?user=accountant#accounts/documents`, then + Payment | Lines, the running difference, draft, sending. As `approver`: approve, reject, Confirm It Is You |
| 7 | Month-end | `?user=accountant#accounts/month-end` | What stops the month from closing |
| 8 | Trial balance | `?user=accountant#accounts/trial-balance` | Three views, debit and credit columns, the printout |
| 9 | A member | `?user=accountant#members/2`, then each tab | Accounts, contributions, loans, claims, beneficiaries and statement in one place |
| 10 | Opening balances | `?user=accountant&fund=CRF#accounts/opening` | Upload, the list of mistakes, preview, second person |

## What was done against the brief

| Brief | Done |
| --- | --- |
| Shell | Menu for the whole system, later modules marked Soon; fund and open month always in view, changed from the top bar (a sheet on a phone); dashboard from the demo's figures |
| Accounts | Funds, chart (four tabs), documents (draft, sent, approved and posted, rejected, reversed), account history, trial balance, month-end, year-end, opening balances |
| Members | Register, record with seven tabs, statement, beneficiaries, member upload, change of service number |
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
| Add and edit personnel (`CreatePerson`) | Members: Add, Edit, Record Leaving |
| Personnel upload (`PersonUpload`, broken) | Members, Upload Members |
| Change of service number (`UploadChangeSvc`, broken) | Members, Change Numbers, and Change Number on a record |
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

## Checks, with their results

| Check | Result |
| --- | --- |
| `npm run demo:build` | Wrote `docs/design/demo.html` (1199 KB) |
| `node docs/design/check-data.js` | 2773 checks on 48 members, 149 documents, 54 payroll months: every figure agrees |
| `docs/design/walkthrough.js` | 4997 checks passed, 0 failed, 207 seconds (limit 300), on 4 cores |
| `npm run check` | 402 files, no problems |
| `npm test` | 20 passed, 0 failed |
| `npm run printouts:render` | All PDFs made with the app's renderer and looked at |

The walkthrough opens 37 pages at 1440 and 390 px, light and dark; each in its four states; presses the
buttons of each page and dialog once per kind of page; and runs the flows that carry the rules. It fails on a
browser error, anything scrolling sideways or a value left unfilled. Screens were also looked at as pictures.

## Not verified

- Only headless Chromium. Not Firefox, Safari, a real phone, a screen reader or keyboard-only use.
- Printing from the preview to paper; "Download PDF" and "Download Excel" only say what they would do.
- Phone-width pictures were looked at for the main screens, not for all 37.
- The figures agree with each other; that shows nothing about whether an accounting rule is right.
- Nothing was compared with the old system running or with its live menus.
- The school has no demo here (WP3).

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

## Questions for the owner and the administrator

1. Approval posts at once ("Approve and Post"). Is that right, or should posting be a separate step?
2. The role screen now has an **approve** action (documents, opening balances, month-end, year-end, member
   number changes, contribution rates, payroll months). Is this the list you want?
3. For WP4 and WP6: after a payroll month is reversed, the same source, class and month must be takeable again.
   Money rule 4's unique key has to allow that once the earlier posting is reversed.
4. The phone's bottom bar is Home, Accounts, Members, Payroll, More for people who use the accounts.
5. `npm run check` refuses a certain word outside a few allowed phrases, so these files show the ranks as PO,
   WO, MWO and NWO, and the payroll classes as Commissioned, Warrant, Rate A to C and Trainees. If the full
   names are wanted, the check's allowed phrases have to be widened.

## For the next package

- The demo's screens are in `docs/design/demo/`; the sums they use are in `00-data.js` and `05-books.js`. They are
  a picture of the behaviour, not the server's code.
- Printout templates move from `docs/design/printouts/` to `src/templates/printouts/` with their screens.
- A new page goes into `ROUTES` in `docs/design/walkthrough.js`. It has about 90 seconds to spare here; WP2B's
  pages may need it split or trimmed.
