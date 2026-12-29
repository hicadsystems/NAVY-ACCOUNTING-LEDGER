'use strict';

/*
 * What is read from payroll: every table and column, in this one place. The reader selects these by name and nothing
 * else, the login is granted these and nothing else (npm run payroll:grants), and npm run check refuses the sign-in
 * columns the same table holds.
 *
 * No table definition of payroll has been seen (docs/legacy/payroll.md, question Q15). So the reader asks the database
 * which of these exist, takes those, and names the rest as not sent. To take a new column, add it here (and its place
 * in src/modules/members/members.payroll.js), then grant it.
 *
 *   { our key: ['their column', 'its label on the screens'] }
 *   needs    the keys without which the table says nothing: when one is missing the whole table is not taken
 *   label    the table's name on the screens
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
      branch: ['branch', 'Branch'],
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
    },
  },
  children: {
    table: 'children',
    label: 'Children',
    needs: ['number', 'id'],
    columns: {
      number: ['Empl_ID', 'Service Number'],
      id: ['child_id', 'Child'],
      birthDate: ['dateofbirth', 'Date of Birth'],
      activeText: ['chactive', 'Active'],
    },
  },
  kin: {
    table: 'nextofkin',
    label: 'Next of Kin',
    needs: ['number', 'firstName', 'lastName'],
    columns: {
      number: ['Empl_ID', 'Service Number'],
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
    needs: ['number'],
    columns: {
      number: ['Empl_ID', 'Service Number'],
      marriedOn: ['marrieddate', 'Date Married'],
      activeText: ['spactive', 'Active'],
    },
  },
  classes: {
    table: 'py_payrollclass',
    label: 'Payroll Classes',
    needs: ['code', 'name'],
    columns: { code: ['classcode', 'Class Code'], name: ['classname', 'Class Name'] },
  },
  // the packages payroll applies to the online copy: while one is being applied nothing is read
  runs: {
    table: 'sync_runs',
    label: 'Payroll Packages',
    needs: ['id', 'startedAt', 'finishedAt'],
    columns: { id: ['id', 'Package'], startedAt: ['started_at', 'Started'], finishedAt: ['finished_at', 'Finished'] },
  },
});

module.exports = { TABLES };
