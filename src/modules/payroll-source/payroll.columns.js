'use strict';

/*
 * What is read from payroll: every table and column, in this one place. The reader selects these by name and nothing
 * else, the login is granted these and nothing else (npm run payroll:grants), and npm run check refuses the sign-in
 * columns the same table holds.
 *
 * The names are those of payroll's own structure (docs/legacy/payroll-structure/), and a rehearsal has read them from payroll as it
 * works (docs/reports/WP6R.md). An installation may still differ: the reader asks the database which of these exist, takes those, and
 * names the rest as not sent. To take a new column, add it here (and its place in src/modules/members/members.payroll.js), then grant it.
 *
 *   { our key: ['their column', 'its label on the screens'] }
 *   of       'class' for a table every class database has for itself; the others are in the central database alone.
 *            'both' where payroll's own papers do not agree (docs/legacy/payroll.md 2.2): looked for in both
 *   needs    the keys without which the table says nothing: when one is missing the whole table is not taken
 *   label    the table's name on the screens
 *
 * NO_CLASS: payroll's classes whose people are not for the ledger (the owner, 02/01/2027): nobody of them is read, and no month.
 */
const TABLES = Object.freeze({
  people: {
    table: 'hr_employees',
    label: 'Members',
    needs: ['number'],
    columns: {
      number: ['Empl_ID', 'Service Number'],
      surname: ['Surname', 'Surname'],
      otherNames: ['OtherName', 'Other Names'],
      title: ['Title', 'Rank'],
      gradeLevel: ['gradelevel', 'Grade Level'],
      gradeType: ['gradetype', 'Grade Type'],
      classCode: ['payrollclass', 'Class'],
      bankCode: ['bankcode', 'Bank'],
      bankAccount: ['BankACNumber', 'Account Number'],
      location: ['location', 'Location'],
      command: ['command', 'Command'],
      payrollStatus: ['Status', 'Status in Payroll'],
      dateLeft: ['DateLeft', 'Date Left'],
      exitType: ['exittype', 'Exit Type'],
      gender: ['Sex', 'Sex'],
      birthDate: ['Birthdate', 'Date of Birth'],
      joinedOn: ['DateEmpl', 'Date Joined'],
      promotedOn: ['datepmted', 'Date Promoted'],
      email: ['email', 'Email'],
      phone: ['gsm_number', 'Phone Number'],
      stateOfOrigin: ['StateofOrigin', 'State of Origin'],
      address: ['HOMEADDR', 'Address'],
    },
  },
  children: {
    table: 'children',
    label: 'Children',
    needs: ['number', 'id'],
    columns: {
      number: ['Empl_ID', 'Service Number'],
      id: ['child_id', 'Child'],
      firstName: ['chname', 'Name'],
      birthDate: ['dateofbirth', 'Date of Birth'],
      activeText: ['chactive', 'Active'],
    },
  },
  kin: {
    table: 'nextofkin',
    label: 'Next of Kin',
    needs: ['number', 'id'],
    columns: {
      number: ['Empl_ID', 'Service Number'],
      id: ['nok_id', 'Next of Kin'],
      firstName: ['FirstName', 'First Name'],
      lastName: ['LastName', 'Last Name'],
      relationship: ['RShipcode', 'Relationship'],
      phone: ['MobileNumber', 'Phone Number'],
      kinType: ['NextofkinType', 'Type'],
      activeText: ['IsActive', 'Active'],
    },
  },
  spouses: {
    table: 'spouse',
    label: 'Spouse',
    needs: ['number', 'id'],
    columns: {
      number: ['Empl_ID', 'Service Number'],
      id: ['spouse_id', 'Spouse'],
      firstName: ['spname', 'Name'],
      marriedOn: ['marrieddate', 'Date Married'],
      activeText: ['spactive', 'Active'],
    },
  },
  classes: {
    table: 'py_payrollclass',
    label: 'Payroll Classes',
    needs: ['code', 'name'],
    columns: { code: ['classcode', 'Class Code'], name: ['classname', 'Class Name'], database: ['db_name', 'Database'] },
  },
  // what payroll's short codes stand for: a person's row holds the code alone
  titles: { table: 'py_title', label: 'Ranks', needs: ['code', 'name'], columns: { code: ['Titlecode', 'Rank'], name: ['Description', 'Description'] } },
  statuses: { table: 'py_status', label: 'Statuses', needs: ['code', 'name'], columns: { code: ['StatusCode', 'Status'], name: ['StatusDescrip', 'Description'] } },
  exitTypes: { table: 'py_exittype', label: 'Exit Types', needs: ['code', 'name'], columns: { code: ['Name', 'Exit Type'], name: ['Description', 'Description'] } },
  commands: { table: 'py_navalcommand', label: 'Commands', needs: ['code', 'name'], columns: { code: ['navalcmd', 'Command'], name: ['name', 'Description'] } },
  locations: { table: 'ac_costcentre', label: 'Units', needs: ['code', 'name'], columns: { code: ['unitcode', 'Unit'], name: ['unitdesc', 'Description'] } },
  relationships: { table: 'py_relationship', label: 'Relationships', needs: ['code', 'name'], columns: { code: ['RShipcode', 'Relationship'], name: ['Relationship', 'Description'] } },
  // the packages payroll applies to the online copy: while one is being applied nothing is read. One that is prepared is finished, and
  // is not live yet: its month's publication names it already, and the month's lines are still the ones before it
  runs: {
    table: 'sync_runs',
    label: 'Payroll Packages',
    needs: ['id', 'startedAt', 'finishedAt'],
    columns: { id: ['id', 'Package'], startedAt: ['started_at', 'Started'], finishedAt: ['finished_at', 'Finished'], status: ['status', 'Status'], liveAt: ['live_at', 'Live'] },
  },

  // ---- the payroll months (payroll.months.js) ----

  publications: {
    table: 'sync_publications',
    label: 'Published Months',
    needs: ['key', 'period', 'status', 'packageId', 'publishedAt'],
    columns: {
      key: ['database_name', 'Class'],
      period: ['period', 'Month'],
      status: ['status', 'Status'],
      staff: ['staff_count', 'Staff'],
      net: ['total_net', 'Net Pay'],
      packageId: ['package_id', 'Package'],
      runId: ['run_id', 'Run'],
      publishedAt: ['published_at', 'Published'],
    },
  },
  // each class has a list of its own, and it says whether a code of that class comes from IPPIS (`byIppis`) and whether it is in use now
  // (`status`): payroll makes some codes Active only for the month they are collected, so it says nothing of an earlier month
  codes: {
    table: 'py_elementtype',
    label: 'Pay Codes',
    of: 'both',
    needs: ['code', 'name'],
    columns: { code: ['PaymentType', 'Pay Code'], name: ['elmDesc', 'Description'], byIppis: ['ipis', 'Comes Through IPPIS'], status: ['Status', 'Status'] },
  },
  // the row BT05: the month a class is working on, and how far it has come
  period: {
    table: 'py_stdrate',
    label: 'Payroll Period',
    of: 'class',
    needs: ['type', 'year', 'month', 'previous', 'stage'],
    columns: { type: ['type', 'Row'], year: ['ord', 'Year'], month: ['mth', 'Month'], previous: ['pmth', 'Previous Month'], stage: ['sun', 'Stage'] },
  },
  history: {
    table: 'py_payhistory',
    label: 'Pay History',
    of: 'class',
    needs: ['number', 'year', 'code'],
    columns: {
      number: ['his_empno', 'Service Number'],
      year: ['his_year', 'Year'],
      code: ['his_type', 'Pay Code'],
      ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`month${i + 1}`, [`amtthismth${i + 1}`, `Amount of Month ${i + 1}`]])),
    },
  },
  working: {
    table: 'py_masterpayded',
    label: 'The Working Month',
    of: 'class',
    needs: ['number', 'code', 'amount'],
    columns: { number: ['his_empno', 'Service Number'], code: ['his_type', 'Pay Code'], amount: ['amtthismth', 'Amount'] },
  },
  paid: {
    table: 'py_mastercum',
    label: 'Who Is Paid in a Month',
    of: 'class',
    needs: ['number', 'month', 'net'],
    columns: { number: ['his_empno', 'Service Number'], month: ['his_type', 'Month'], net: ['his_netmth', 'Net Pay'] },
  },
  ippis: {
    table: 'py_ipis_payhistory',
    label: 'IPPIS Lines',
    of: 'class',
    needs: ['number', 'period', 'code', 'amount'],
    columns: { number: ['numb', 'Service Number'], period: ['period', 'Month'], code: ['Type', 'Pay Code'], amount: ['bpm', 'Amount'] },
  },
});

const NO_CLASS = Object.freeze(['Z']);
const isLeftOut = (classCode) => NO_CLASS.includes(String(classCode ?? '').trim().toUpperCase());

module.exports = { TABLES, isLeftOut };
