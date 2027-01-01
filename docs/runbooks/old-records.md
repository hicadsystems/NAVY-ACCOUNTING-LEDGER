# The Old Records

Bringing the old system's set-up and school records into the ledger: banks, ranks, states and local governments, the chart,
loan types with their rates and limits, schools, classes and fees, students with their parents and guardians, and students'
claims. With payroll's history beside them it also works out what each member has in a fund and still owes on loans, as opening
balances that wait for a second person ([below](#members-balances-and-loans-from-payrolls-history)). **The load itself posts nothing.**

Three commands do it, and each can be run again at any time without doing anything twice:

| Command | Does |
|---|---|
| `npm run import:read -- --folder <folder>` | Reads the restored old database into a folder. It writes nothing to the old database |
| `npm run import:try -- --folder <folder> --as <user name>` | Does the whole load on the ledger and takes it back. Nothing is kept |
| `npm run import:load -- --folder <folder> --as <user name>` | The same, kept |

The screen shows counts only. What came of each record, with the reason, is in an Excel list in the folder.

## Before you start

- The backup and the folder hold real people's records. Work on a computer that is yours alone and has an encrypted disk. Send
  neither of them to anybody, and delete both at the end (step 9).
- You need Docker on Linux, 4 GB of free memory, and this repository with its development packages (`npm ci`). On Windows, do it all
  inside WSL, with Docker Engine installed there.
- `.env` in the repository names the ledger's database (`DB_*`). Practise first, on a ledger
  without the demonstration data ([below](#practise-first)).
- Members must be in the ledger already (Personnel, refreshed from payroll), or no parent can be linked to one.
- Back up the ledger ([Database recovery](database-recovery.md)), and load when nobody is working in it.
- Choose who runs the load: a person with an account in the ledger. What is entered is entered in that person's name, so **somebody
  else** has to approve it.

## Practise first

Practise on a ledger of its own, **without the demonstration data**. In the demonstration data two things are entered differently from
the old books, and they stop the load. That says nothing about the real ledger.

1. Make an empty database beside the one you work with. On MySQL: `CREATE DATABASE navy_ledger_practice;`
2. In `.env` write `DB_NAME=navy_ledger_practice`. Keep a note of the name that was there.
3. Make the tables and the starting lists. `NODE_ENV=production`, for these two commands alone, leaves the demonstration data out:

   ```bash
   NODE_ENV=production npm run migrate:up
   NODE_ENV=production npm run seed
   ```

   If they ask for a strong `JWT_SECRET`, `npm run key:generate` or another missing setting, see [Application deployment](deployment.md).
4. Make the person who runs the load: `npm run admin:create`.
5. To see parents linked, start the ledger (`npm start`), sign in as that person and refresh Personnel from payroll.
6. Do steps 1 to 6 below.
7. At the end put the old name back in `.env`, and drop the practice database: it holds real people's records.

## 1. Restore the backup where nothing can leave

The container is on a network of its own with no way out. Put a long password of your own in the second line; it is for this
container only.

```bash
docker network create --internal old-books
read -rs OLD_PASSWORD; export OLD_PASSWORD        # type it, then Enter: it is not shown
docker run -d --name old-books --network old-books --memory 4g \
  -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD="${OLD_PASSWORD}" mcr.microsoft.com/mssql/server:2022-latest
docker cp /path/to/old.bak old-books:/tmp/old.bak
docker exec -u 0 old-books chown mssql /tmp/old.bak
```

Wait a minute for it to start, then ask what the backup calls its two files:

```bash
sql() { docker exec -e SQLCMDPASSWORD="${OLD_PASSWORD}" old-books /opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa "$@"; }
sql -W -s '|' -Q "RESTORE FILELISTONLY FROM DISK = '/tmp/old.bak'" | cut -d'|' -f1-3
```

The first column has two names, one of type `D` and one of type `L`. Put them where `DATA` and `LOG` stand:

```bash
sql -Q "RESTORE DATABASE OldBooks FROM DISK = '/tmp/old.bak' WITH MOVE 'DATA' TO '/var/opt/mssql/data/old.mdf', MOVE 'LOG' TO '/var/opt/mssql/data/old.ldf'"
```

Check that there is no way out. This must say `no way out`:

```bash
docker exec old-books bash -c 'timeout 5 bash -c "</dev/tcp/1.1.1.1/443" 2>/dev/null && echo "IT CAN GET OUT" || echo "no way out"'
```

## 2. Set it to read only

`import:read` refuses a database that could still be written to.

```bash
sql -Q "ALTER DATABASE OldBooks SET READ_ONLY"
```

## 3. Read it into a folder

```bash
export OLD_DB_HOST=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' old-books)
export OLD_DB_NAME=OldBooks OLD_DB_USER=sa OLD_DB_PASSWORD="${OLD_PASSWORD}"
npm run import:read -- --folder ~/old-books
```

The folder is made for you, and only you can open it. One inside the repository is refused, and so is one that others can open.
The screen shows how many rows each table has. Members' accounts, balances and passwords are not read at all. Of the old loan register and
the old claims only the columns the load needs are read, and of persons only the number, for those the two name.

If the folder was made by an earlier version, read into it again: the loan register and the old claims are new in it.

## 4. Fill in the fund file

`funds.xlsx` in the folder has every main account of the old books. In the last column write the three-letter code of the fund each
one goes to.

- **One set of books:** the same code in every row.
- **Separate books:** each main account its own fund.
- **Left empty:** the main account and everything under it is listed and not brought in. It can be filled in later.

Save it as `.xlsx` and close it. Reading the old books again keeps what you wrote.

## 5. Try it

```bash
npm run import:try -- --folder ~/old-books --as your.name
```

Open the list (`try-`, and the day). What needs somebody comes first:

| Result | What it means, and what to do |
|---|---|
| Stops the Load | Somebody entered something different in the ledger. Nothing will be kept until the two agree: put it right on the page the reason names. If the ledger's is the right one, load with the old wording first and change it on the page afterwards |
| Refused | It breaks a rule of the page it belongs to. Put it right by hand on that page, or leave it |
| Waits | Something has to be done first: a fund set up, a loan type approved, the school's accounts approved, a parent chosen |
| Differs | The ledger has something else, and it is left as it is. Look whether that is right |
| Not Brought In | Left out on purpose, with the reason |
| Added | It would be new |
| There Already | It is in the ledger and is the same |

**What the old books do not say does not stop a student.** A sex, an age, a commencement date or a parental status that is missing or cannot
be read is left blank, and the pages say *Not Given*. A phone number or e-mail address that is not valid is left out. Nothing is guessed. The
head of the list counts what is missing, and has each word of a parental status that nobody has explained yet, with how many students have it.
The reason beside each student says what is missing, and what the old books said instead. Only a student without a registration number, a
surname or a first name is refused for a blank.

When the owner says what one of those words means, a developer writes it in `scripts/import/parental-status.js`, one line for each word.
**Settle the words before the load that is kept:** a student who is in already is not changed by a later one, and is put right on the page.

The classes Creche, KG, NUR 1 and NUR 2 are added before Primary 1. The old fees of a single school or class are left out: enter today's fees
on School Administration.

Look above all at schools: a school that is refused holds back all its students. Enter it on School Administration under the same
name, and its students come with the next load.

## 6. Load it

```bash
npm run import:load -- --folder ~/old-books --as your.name
```

It tries everything once more first. Then each step is kept by itself. If one fails, nothing of it is kept, those before it stay, and
what the database said is in `problem.txt` in the folder. When the cause is gone, run the same command again.

## 7. The second person, and the next loads

Some records can only come after others are approved. Run `import:load` again after each of these; it adds only what has become
possible, and the list says what still waits.

1. After the first load: set up the funds (**Fund Type**) with their accounts, now that the chart is there.
2. Load. The loan types come in, waiting. On **Loan Type** the second person looks at each, gives it its pay codes, and approves.
   What came from the old books says *Brought in from the old system*.
3. Load. The first rate and the limits of each type come in, waiting. The second person approves them.
4. Load. A type with more than one rate gets the next one; approve it, and go on until no rate waits. Car and welfare loans need this
   once or twice.
5. Choose the school's accounts on **School Administration**, and have them approved. Load. The students' claims come in.
6. Link parents on **Student Records**, under **To Link**.
7. Complete the students on **Student Records**: the list under **All Details** finds those with something not given, all of it or one thing
   at a time. Print the list of a school and let the school fill it in. The parental status comes first: without it no school fee can be paid
   from a student's claim.

Before the school charges its first term: a student whose claim is not in yet would be charged like any other. So bring the claims in
first.

School fees are used at once, as they are when somebody enters them on the page: nobody approves them. Look them through.

## Members' balances and loans, from payroll's history

What a member has in NAVIP or the Dependant Fund is what payroll deducted, month by month, less what an old claim already paid them. What they owe
on a loan is the months not deducted yet, times the monthly amount. The load works both out and puts them on **Open Balance**, fund by
fund, where they wait. A second person approves them there, and only then are they in the books.

### A. Get the history

1. On payroll's server, run `scripts/import/payroll-history.sql` once in each payroll class database. It only reads.
2. Save the results as `payroll-history.xlsx`, a sheet for each class, or as `.csv` files, with the headings. Put them in the folder
   of step 3 and nowhere else: they hold service numbers and money.
3. Later months come as one more file with the same headings, in the same folder, such as `payroll-history-2.xlsx`. Every workbook whose name begins with
   `payroll-history` and every `.csv` there is read, together, and a month that is in two of them
   counts once.

A loan deduction that payroll wrote with a part of a kobo (2,666.6666) is taken to the nearest kobo, and the first sheet says how
many. A contribution written so is listed and left out, never rounded.

The month before the books begin must be in the files. If one is missing, the load says which and stops.

### B. Set up first

Everything here is entered by one person and approved by another. What is missing makes the load wait, and the list says what.

| Where | What |
|---|---|
| Personnel | Refreshed from payroll. A number that is no member here goes into one sum for the fund |
| Fund Type | Each fund with its main accounts for contributions and for loans and its account for its own balance, active, and its open month the one the books begin in. Contributions and car loans, or any two kinds that together pass 64,000 balances, need funds of their own |
| Loan Type | The months, the pay codes (`PL306, PL318, PL322` for welfare, `PL311, PL312, PL319` for car) and **every** rate since the first loan that still runs, each with the day it came into force: welfare 6% from 01/01/2010 and 12% from 08/05/2020; car 4% from 03/02/2010 and 6% from 01/01/2023. The old books say 6% for car loans from 2010, and the deductions show that those of January 2022 were still lent at 4% |
| Pay Codes | Where each code of the history goes: `PR308`, `PR317`, `PR305`, `PR315` and those of the loans. Its fund is the fund the money goes to |
| Claim Type | NAVIP and the Dependant Fund, approved, or what old claims paid cannot be taken off |
| Chart of Account | For each fund with numbers that are no member's, an account for their one sum, such as *Contributions With No Member* |

### C. Try it, and read the list

```bash
npm run import:try -- --folder ~/old-books --as your.name --begins 01/02/2027 --unnamed NAV=2210-0005,DEP=2210-0006
```

`--begins` is the first day of the new books. `--unnamed` names, for each fund, the account for the numbers that are no member's: the fund's code, `=`, the
account. The dates and accounts here are examples. Two million rows take about a minute, and the screen says how many it has read.

`--lost 07/2024,10/2024` is for months of IPPIS whose file is gone for good: a loan deducted in the month before and in the month after such a month counts as deducted in it
too. It lessens what members owe, so it is used only for the months the owner has agreed to, which the first sheet then names.

Without `--begins` the history is left alone and the rest of the load runs as always.

The list has four more sheets. Look at them in this order:

| Sheet | Look for |
|---|---|
| Loans to Look At | Loans whose deductions stopped early, loans whose amount is no whole number of hundreds, loans the old register stops, and deductions that could not be made into a loan. **Brought In** says whether each is among the opening balances |
| No Member | Who should have been a member here. Add what is missing in payroll, refresh Personnel, and try again |
| Contributions | What was deducted, what old claims paid, and the balance. Compare some with the members' own papers |
| Loans | The amount, the rate, the months deducted and what is left |

The first sheet has the rest: the months missing for everybody, deductions that differ between two classes or between IPPIS and the Navy's
payroll, old claims whose amounts do not agree, and **Deductions With No Loan**: what the Navy's payroll took in amounts that change from month
to month, or more than two years ago, without a loan in the old register. No loan is made of them, because nothing says what was lent: the
count and the sum are there.

Compare the totals of each fund with the old books before you go on.

### D. Load it

The same command with `import:load`. Nobody should be working in the ledger. Old claims come in first, then a batch for each fund.

### E. The accounts office says who was paid already

Payroll's history cannot tell who was paid out when they left, and the old books hold no claim. So every try and every load writes **`settled.xlsx`** into
the folder, with:

- the contributions of each person from whom payroll deducted nothing at all in the last twelve months;
- each loan that is brought in though its deductions stopped early, or never began.

1. Give the file to the accounts office by hand or by a way only they can read: it holds names, service numbers and money.
2. They write **Yes** under **Settled** beside what was paid out already, or is owed no more. Left empty, the contributions are still held and the loan is
   still owed. They may write what they know under **Remarks**, and change nothing else.
3. Put it back in the folder under the same name and run `import:load` again, before anybody approves. What is settled is left out, and the new figures
   take the place of those that wait. The file is written again with all that was said in it.

The first sheet of the list says how many were asked of and how many are settled. Yes beside a person from whom payroll has deducted again since is refused and
listed, and stays in the file. To take a Yes back, empty the cell and load again.

**Do not approve before this file has come back.** After the approval it changes nothing, and a correction is a journal.

### F. The accounts office adds the rest

On **Open Balance**, in each fund, somebody presses **Add Account** for every bank, investment and other sum owed, as it stood the day
before the books begin. The fund's own balance is worked out again each time. Compare it with the old books.

### G. Approve

Somebody who neither ran the load nor added an account presses **Approve and Load**. A person whose own account is among the balances cannot approve
either. With some 40,000 lines it takes up to half a minute. The loans enter the register at the same moment.

**It is done once.** A mistake found afterwards is put right with a journal.

### If a later month arrives before the approval

Put the new file in the folder beside the others and load again, with the same `--begins`. The new figures take the place of those that wait, and what the
office added stays. Running it with nothing new changes nothing. A fund that is approved is not touched.

### H. Check

```bash
npm run ledger:check
npm run loans:check
npm run claims:check
```

All three must find no difference. Then open a few members on **Personnel**: the balance is under **Contributions**, and the loans under **Loans**.

## 8. Check

```bash
npm run ledger:check
npm run loans:check
npm run school:check
```

`school:check` names every claim with something left until the opening balances hold the same: a credit on the account of each of those
students, under Claim Balances. The opening balances are entered later, and this is the list to enter them by.

## 9. Delete everything that is not the ledger

When the lists have been settled:

```bash
docker rm -f -v old-books
docker network rm old-books
rm -r ~/old-books
unset OLD_PASSWORD OLD_DB_PASSWORD
```

Then delete the copy of the backup you worked from, and empty the recycle bin. Keep the original where the owner keeps it, and nowhere
else. If you wrote `OLD_DB_*` in `.env`, take them out. The history files of payroll, and the results you saved to make them, go the same way.

## When something goes wrong

| It says | Do |
|---|---|
| Say where the old database stands | The `OLD_DB_*` of step 3 are not set in this window |
| The old database can still be written to | Step 2 |
| It could not be done (ESOCKET) or (ETIMEOUT) | The container is not running or not ready: `docker ps`, wait a minute, set `OLD_DB_HOST` again |
| It could not be done (ELOGIN) | The password is not the one the container was started with |
| The old books are not whole in that folder | A reading was cut off. Read again |
| The step ... failed | `problem.txt` in the folder. It can hold a name: do not send it |
| Say the first day of the new books | `--begins` with the first day of a month, such as `--begins 01/02/2027` |
| ... is not in payroll's history | The month before the books begin is missing. Add a file that has it |
| Months are missing in payroll's history | It says which, and of which payroll. Add a file that has them |
| Someone else changed these balances | Somebody added an account while the page was open. Load the page again and look once more |
| The old books are being loaded already | Another load is running. Wait |
