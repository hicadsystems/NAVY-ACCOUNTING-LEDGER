'use strict';

/*
 * From what payroll sends to what the register keeps: which column goes where, how a number is matched, and what is
 * done with a date that is no date. No database and no clock here.
 *
 *   keyOf('NN/ 90-07a')           'NN9007A': a service number as it is matched
 *   people(rows, sent)            { rows: [{ key, number, set }], notices }; `set` holds only what payroll sent and
 *                                 could be read, so a column it did not send never blanks what is already here
 *   family(kind, rows, sent)      the same for spouses, children and next of kin
 */
const { parseIsoDate } = require('../../shared/dates');

// Working choice (docs/reports/WP5.md): payroll's Title is read as the rank. Whether it is Title or gradelevel is not
// known until payroll's data has been seen; it is changed here and nowhere else.
const RANK_FROM = 'title';

// our column: [the reader's key, its kind, the longest text it holds, its label]
const FIELDS = Object.freeze({
  surname: ['surname', 'text', 100, 'Surname'],
  other_names: ['otherNames', 'text', 150, 'Other Names'],
  rank_text: [RANK_FROM, 'text', 100, 'Rank'],
  class_code: ['classCode', 'text', 20, 'Class'],
  grade_level: ['gradeLevel', 'text', 50, 'Grade Level'],
  grade_type: ['gradeType', 'text', 50, 'Grade Type'],
  bank_code: ['bankCode', 'text', 50, 'Bank'],
  bank_account: ['bankAccount', 'text', 50, 'Account Number'],
  location: ['location', 'text', 100, 'Location'],
  command: ['command', 'text', 100, 'Command'],
  branch: ['branch', 'text', 100, 'Branch'],
  gender: ['gender', 'text', 20, 'Sex'],
  birth_date: ['birthDate', 'date', 0, 'Date of Birth'],
  joined_on: ['joinedOn', 'date', 0, 'Date Joined'],
  promoted_on: ['promotedOn', 'date', 0, 'Date Promoted'],
  phone: ['phone', 'text', 50, 'Phone Number'],
  email: ['email', 'text', 150, 'Email'],
  state_of_origin: ['stateOfOrigin', 'text', 100, 'State of Origin'],
  payroll_status: ['payrollStatus', 'text', 50, 'Status in Payroll'],
  exit_type: ['exitType', 'text', 50, 'Exit Type'],
  date_left: ['dateLeft', 'date', 0, 'Date Left'],
});

const FAMILY = Object.freeze({
  child: { label: 'Children', key: ['id'], fields: { birth_date: ['birthDate', 'date', 0, 'Date of Birth'], active_text: ['activeText', 'text', 20, 'Active'] } },
  kin: {
    label: 'Next of Kin',
    key: ['firstName', 'lastName'],
    fields: {
      first_name: ['firstName', 'text', 100, 'First Name'], last_name: ['lastName', 'text', 100, 'Last Name'], relationship: ['relationship', 'text', 100, 'Relationship'],
      phone: ['phone', 'text', 50, 'Phone Number'], kin_type: ['kinType', 'text', 50, 'Type'], active_text: ['activeText', 'text', 20, 'Active'],
    },
  },
  // payroll's spouse table has no key of its own that is known: the first is the first
  spouse: { label: 'Spouse', key: [], fields: { married_on: ['marriedOn', 'date', 0, 'Date Married'], active_text: ['activeText', 'text', 20, 'Active'] } },
});

const keyOf = (number) => String(number ?? '').replace(/[\s/\-._]+/g, '').toUpperCase();
const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
/** Names and ranks as they are compared: letters and digits only, in capitals. */
const plain = (value) => clean(value).toUpperCase().replace(/[^\p{L}\p{N}]+/gu, '');

// the ways a database says "no date"
const NO_DATE = new Set(['', '0000-00-00', '0001-01-01', '1753-01-01', '1899-12-30', '1900-01-01', '01/01/1900']);

/** { value: 'YYYY-MM-DD' or null } or { unreadable: true }. Days written with the year last are day/month/year. */
function readDate(raw) {
  const text = clean(raw).replace(/[ T]\d{1,2}:\d{2}.*$/, '');
  if (NO_DATE.has(text)) return { value: null };
  const last = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text);
  const whole = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  const iso = last ? `${last[3]}-${last[2].padStart(2, '0')}-${last[1].padStart(2, '0')}` : whole ? `${whole[1]}-${whole[2]}-${whole[3]}` : text;
  const r = parseIsoDate(iso);
  return r.valid ? { value: r.value } : { unreadable: true };
}

/** The fields of one row that were sent and could be read. `say(text)` is told of the rest. */
function fieldsOf(fields, row, sent, say) {
  const set = {};
  for (const [column, [key, kind, max, label]] of Object.entries(fields)) {
    if (!sent.has(key)) continue;
    if (kind === 'date') {
      const d = readDate(row[key]);
      if (d.unreadable) say(`${label} "${clean(row[key]).slice(0, 40)}" is not a date. It was left as it was here.`);
      else set[column] = d.value;
    } else {
      const text = clean(row[key]);
      if (text.length > max) say(`${label} is longer than ${max} characters and was cut.`);
      set[column] = text.slice(0, max) || null;
    }
  }
  return set;
}

const fullName = (m) => clean(`${m.surname || ''} ${m.other_names || ''}`);

function people(rows, sent) {
  const notices = [];
  const byKey = new Map();
  let nameless = 0;
  for (const row of rows) {
    const number = clean(row.number).slice(0, 50);
    const key = keyOf(number);
    if (!key) { nameless += 1; continue; }
    const said = [];
    const one = { key, number, set: fieldsOf(FIELDS, row, sent, (text) => said.push(text)) };
    one.notices = said.map((text) => ({ number, text }));
    const same = byKey.get(key);
    if (same) same.push(one); else byKey.set(key, [one]);
  }
  if (nameless) notices.push({ number: '', text: `${nameless} ${nameless === 1 ? 'person has' : 'people have'} no service number and could not be taken.` });
  return { groups: byKey, notices };
}

/** One row for each number: of several spellings, the one known here, then one that has not left, then the first by its text. */
function chooseSpelling(groups, knownNumber) {
  const rows = [];
  const notices = [];
  for (const [key, group] of groups) {
    const known = knownNumber(key);
    const chosen = group.length === 1 ? group[0] : [...group].sort((a, b) => (b.number === known) - (a.number === known)
      || !!a.set.date_left - !!b.set.date_left || (a.number < b.number ? -1 : 1))[0];
    if (group.length > 1) {
      notices.push({ number: chosen.number, text: `The same number is in payroll ${group.length} times, as ${group.map((g) => `"${g.number}"`).sort().join(' and ')}. "${chosen.number}" was taken.` });
    }
    notices.push(...chosen.notices);
    rows.push({ key, number: chosen.number, set: chosen.set });
  }
  return { rows, notices };
}

/** [{ key: the member's number key, kind, payrollKey, set }], each payrollKey once for a member. */
function family(kind, rows, sent) {
  const { key: parts, fields } = FAMILY[kind];
  const taken = new Map();
  const out = [];
  let unread = 0;
  const say = () => { unread += 1; };
  const sorted = parts.length ? rows : [...rows].sort((a, b) => String(a.marriedOn || '').localeCompare(String(b.marriedOn || '')));
  for (const row of sorted) {
    const key = keyOf(row.number);
    if (!key) continue;
    const base = parts.map((p) => plain(row[p]).slice(0, 80)).join('|') || kind;
    const n = (taken.get(`${key}|${base}`) || 0) + 1;
    taken.set(`${key}|${base}`, n);
    out.push({ key, kind, payrollKey: n > 1 ? `${base}#${n}` : base, set: fieldsOf(fields, row, sent, say) });
  }
  return { rows: out, notices: unread ? [{ number: '', text: `${FAMILY[kind].label}: ${unread} value(s) could not be read and were left as they were here.` }] : [] };
}

module.exports = { FIELDS, FAMILY, RANK_FROM, keyOf, clean, plain, readDate, fullName, people, chooseSpelling, family };
