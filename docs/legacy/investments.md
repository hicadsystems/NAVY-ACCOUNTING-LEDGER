# Legacy map: Investments (money market, capital market, stocks, investment register, fund rates)

Source: the old system `AccountingLedger`. `W/` is `NavyAccountWeb/`, `C/` is `NavyAccountCore/`. Read from source only; nothing was run, so statements about runtime behaviour are marked **(inferred, not run)**.

## Controllers

| Kind | Controller | File | Route |
|---|---|---|---|
| MVC | InvestRegisterMvc | `W/Controllers/InvestRegisterMvcController.cs` | `/InvestRegisterMvc/*`, `/Investment/InvestmentMoneyAll` |
| MVC | InvestmentRegister | `W/Controllers/InvestmentRegisterController.cs` | `/InvestmentRegister/*` |
| MVC | Stocks | `W/Controllers/StocksController.cs` | `/Stocks/*` |
| MVC | ViewPFFundRate | `W/Controllers/ViewPFFundRateController.cs` | `/ViewPFFundRate/Index` |
| API | InvestRegister | `W/Controllers/Api/ReferenceTable/InvestRegisterController.cs` | `api/PfInvest` |
| API | Stock | `W/Controllers/Api/ReferenceTable/StockController.cs` | `api/Stock` |
| API | PFfundRate | `W/Controllers/Api/ReferenceTable/PFfundRateController.cs` | `api/PFfundRate` |

## 1. Overview

- **One register**, `pf_InvestRegisters` (`C/Entities/Pf_InvestRegister.cs:16-39`), for both markets, told apart by `InvestmentType` = `"Money Market"` or `"Capital Market"`, set by the server on create (`InvestRegisterController.cs:73,138`).
- **No computation.** Interest, maturity date and matured amount are typed by the user. No C# computes interest, accrual, maturity, roll-over or closure.
- **Nothing posts to the ledger.** Create and update only save the row (`W/Services/InvestRegisterServices.cs:21-32,72-76`). No stored procedure is called anywhere in this area. Whether the database has a trigger, or accounts enter a matching payment or receipt by hand, is unknown.
- **Access:** the MVC controllers check only that the session holds a fund (`[SessionTimeout]`, `W/AuditService/SessionExpire.cs:9-18`); **the three API controllers have no authorisation at all**, and there is no global filter (`W/Startup.cs:146-152`). No role check, approval or second person.
- Menus are in the database, so a page with no link in code may still be on a menu.

### 1.1 Pages

| URL | View (`W/Views/`) | What it shows | Note |
|---|---|---|---|
| `/InvestRegisterMvc/Index` | `InvestRegisterMvc/Index.cshtml` | money market form (`InvestRegister/CreateInvestment.vue`) and list (`ViewInvestment.vue`) | main page |
| `/InvestRegisterMvc/capitalmarket` | `InvestRegisterMvc/capitalmarket.cshtml` | capital market form (`CapitalMarket.vue`) and list (`ViewInvestmentCapital.vue`) | main page |
| `/InvestRegisterMvc/outstanding` | `InvestRegisterMvc/outstanding.cshtml` | the money market list again | the POST computes a list the view ignores (`InvestRegisterMvcController.cs:44-51`) |
| `/InvestRegisterMvc/listofinvestment` | `InvestRegisterMvc/listofinvestment.cshtml` | the capital list, under "OutStanding Investment" | passes a model the view ignores (`22-26`) |
| `/InvestmentRegister/Index`, `/ViewInvestment` | **no view files** | - | broken (`InvestmentRegisterController.cs:10,15`) |
| `/Stocks/Index` | `Stocks/Index.cshtml` | stock codes (headed "Change Svc") | section 4 |
| `/ViewPFFundRate/Index` | `ViewPFFundRate/Index.cshtml` | fund rates (headed "Main Account") | section 5 |

None of these pages is linked from a view, component or script. Only two printouts are linked: `InvestmentMoneyReport` (`ViewInvestment.vue:18`) and `InvestmentCapital` (`ViewInvestmentCapital.vue:10`). `InvestmentAllOT` and `/Investment/InvestmentMoneyAll` have no link.

## 2. Money market

### 2.1 Form (`CreateInvestment.vue`)
| Label | Column | Note |
|---|---|---|
| Date | `Date` | date picker |
| Deposit Bank | `IssuanceBankId` | `py_Banks`; **the only required field** (client 227-236, server `InvestRegisterController.cs:69-72`) |
| Voucher | `Voucher` | free text |
| Remark | `Description` | free text |
| Amount | `Amount` | free text into a decimal; no check |
| DueDate | `DueDate` | |
| Tenure | `Tenure` | text, unit not stated |
| Interest Rate | `interest` | text |
| MaturingDate | `Maturingdate` | |
| cheque No | `chequeno` | |
| Matured Amount | `maturedamt` | typed |
| Receiving Bank | `receivingBankId` | `py_Banks` |
| Stock | `StockId` | `npf_Stocks`, shows the description |
| Transaction Type | `TransactionType` | free text |

It also loads `GET api/PfInvest/LoadAllPersonnel` (lines 187-189), which returns the `company` table (`C/Repositories/InvestmentRegisterRepository.cs:158-165`) and is not used.

### 2.2 Save
- `POST api/PfInvest/createInvestRegister` (`InvestRegisterController.cs:63-82`). The save is not awaited (line 74), so "Created Successfully" is answered even if it fails. `createdby`, `datecreated`, `closecode` are never set.
- `PUT api/PfInvest/updateInvestRegister` (`85-121`) copies 16 fields from the request. The form never sends `createdby`, `datecreated` or `closecode`, so **each edit blanks them** (`101-103`). The form reads `receivingbankid` from a row whose property is `receivingBankId` (`CreateInvestment.vue:209`), so **an edit clears the receiving bank** unless it is picked again (inferred, not run). `StockId` and `TransactionType` are not updated.
- After a save the component puts a text into the shared store, which its own watcher reads as a row, leaving the button on "Update" (`CreateInvestment.vue:193-212,246`) (inferred, not run).
- No delete, no close, no liquidation, no history.

### 2.3 List (`ViewInvestment.vue`)
`GET api/PfInvest/getAllRegister` (`InvestmentRegisterRepository.cs:67-96`: money market, inner join to the deposit bank). Columns: Issuance Bank, Voucher, Description, Amount, Date, DueDate, InvestmentType, Matured Amt, Matured Date, Interest, Tenure, Edit. Date from/to filters in the browser on the placement `Date` (lines 78-89). All rows are loaded; no paging.

## 3. Capital market

Form (`CapitalMarket.vue`): Date, Company (free text, `company`; the only required field), Registrar (`IssuanceBankId`, a bank), Voucher, Remark, Amount, Unit (`unit`, text).
- `POST createInvestCapitalMarket` (`InvestRegisterController.cs:128-147`); a missing company answers "company already Exist". Save not awaited.
- `PUT updateInvestCapitalMarket` (`150-182`) blanks `closecode`, `createdby`, `datecreated` in the same way (`166-168`).
- List `GET getAllCapital` (`122-127`; `InvestmentRegisterRepository.cs:127-156`): Company, Registra, Voucher, Description, Amount, Date, Unit, Edit.

No dividends, sales, market value or holding per company exist in the C#.

## 4. Stocks

A two-field code list, `npf_Stocks` (`C/Entities/npf_Stock.cs:16-24`): Code (`stockname`), Description. The table has a `DbSet` but **no migration and no snapshot entry**; nor do the register's `StockId` and `TransactionType` columns. Check the live database.

- Create: refused if the code exists (`StockController.cs:49-71`); save not awaited.
- Update: description only, found by code (`87-105`).
- Delete: **`GET api/Stock/RemoveStock/{id}`** (`74-84`), not awaited, no check that the register uses it. The Delete button is broken (`sock.id`, `Stock/ViewStockComponent.vue:20`); the same component calls the delete address with no id on load (lines 47, 52), which matches no route.
- Print: `StocksController.cs:24-29` renders `Views/Stock/stockReport.cshtml`, which does not exist, and the form posts to `/Stock/...` while the controller is `Stocks` (`Stocks/Index.cshtml:35`). No stock printout works.
- Use: only the Stock list on the money market form. No report reads `StockId`.

## 5. Fund rates (`pf_FundRates`)

Fields, all free text: Fund Code (a `pf_Funds.Code`), Period, Interest, Rate (`C/Entities/Pf_fundRate.cs:19-26`).
- Create `POST api/PFfundRate/createPfFunRate`: **only one row per fund code, ever** (`PFfundRateController.cs:40-59`); the message says "function type code already Exist".
- Update (`61-84`) copies all fields, including `createdby` and `datecreated` that the form never sends. Editing does not load the interest (the component reads and writes `intrest`, the box is bound to `Interest`; `PFFundRate/CreateFundRate.vue:28,80`), so saving an edit sends whatever is in the box.
- List: Code, Interest, Rate, Period, Edit (`ViewFundRate.vue:9-13`).
- **No C# reads these rates in any calculation.** A procedure might (month end, year end): **UNCONFIRMED**.

## 6. Printouts

All three views have the same eight columns: **S/N, Investment Type, MatureDate, Issuance Bank, Receiving Bank, Amount, Interest, Tenure**, headed "NIGERIAN NAVY DIRECTORATE OF NON-PUBLIC FUND / NAVIP, DEPENDANT FUND AND WELFARE LOAN PORTFOLIOS". No totals, date produced, period or signatures. **Receiving Bank is always blank**: no query fills `receivingbank`. The capital report shows neither company nor unit.

| Action (`InvestRegisterMvcController.cs`) | View | Rows |
|---|---|---|
| `InvestmentMoneyReport(startdate, enddate)` (`52-56`) | `InvestmentMoneyReport.cshtml` | money market with `Maturingdate >= start` **OR** `<= end` (`InvestmentRegisterRepository.cs:43`), so in effect every row with a maturity date |
| `InvestmentMoney` (`57-62`) | `moneyReport.cshtml` | all money market |
| `InvestmentAllOT` (`27-31`) | `moneyReport.cshtml` | both markets with `Maturingdate >= now` (`InvestmentRegisterRepository.cs:97-125`) |
| `InvestmentCapital` (`63-68`) | `capitalReport.cshtml` | all capital market |

With no dates picked the Print link sends the word `null`, which the model-state filter rejects with a 400 (inferred, not run). The screen filters on `Date`, the printout on `Maturingdate`, so they list different rows.

## 7. Faults not to copy

| Fault | Evidence |
|---|---|
| No authorisation on the APIs | the three API files; `W/Startup.cs:146-152` |
| No link between the register and the ledger | `InvestRegisterServices.cs:21-32` |
| Saves not awaited, so errors are lost | `InvestRegisterController.cs:74,114,139,175`; `StockController.cs:64,81,98`; `PFfundRateController.cs:50,80` |
| Edits blank audit and other fields | `InvestRegisterController.cs:101-103,112,166-168`; `PFfundRateController.cs:75-76` |
| Data removed on a GET | `StockController.cs:74-84` |
| Interest, rate, tenure, unit, period held as text | `C/Entities/Pf_InvestRegister.cs:21,30,33`; `C/Entities/Pf_fundRate.cs:21-23` |
| Report date filter uses OR | `InvestmentRegisterRepository.cs:43` |
| No checks on amount or dates | `InvestRegisterController.cs:63-182` |
| Banks inner-joined, so a row with no bank vanishes | `InvestmentRegisterRepository.cs:41,71,101,130` |
| Errors swallowed as "Failed" | `InvestRegisterController.cs:78-81` and the like |
