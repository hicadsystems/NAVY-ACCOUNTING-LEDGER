'use strict';

/*
 * The school's rules, with no database in them.
 *
 *   regKey(' sws/1001 ')          'SWS/1001': what makes a registration number unique
 *   parentStatus(record)          'Ratings', 'Officers', 'Civilians' or null
 *   ageOn(record, day)            whole years, from the date of birth or from an age and the day it was given
 *   sessionOf('2026-12-28')       '2026/2027'
 *   likelyParents(name, found)    who an old parent name might be, the likeliest first; a person chooses
 *
 * Working choices (docs/reports/WP9A.md): the status by payroll class is parentStatus() below; a school session
 * starts in September.
 */
const LEVELS = Object.freeze({ primary: 'Primary', secondary: 'Secondary' });
const PARENT_STATUSES = Object.freeze(Object.fromEntries(['Ratings', 'Officers', 'Civilians'].map((s) => [s, s])));
const BOARDING = Object.freeze({ day: 'Day', boarding: 'Boarding' });
const GENDERS = Object.freeze({ female: 'Female', male: 'Male' });
const TERMS = Object.freeze({ 1: 'First Term', 2: 'Second Term', 3: 'Third Term' });
const EXIT_REASONS = Object.freeze({ graduated: 'Graduated', suspended: 'Suspended', expelled: 'Expelled', death: 'Death', absconded: 'Absconded' });
const STUDENT_STATUS = Object.freeze({ active: 'Active', on_claim: 'On Claim', left: 'Inactive' });
// shown where the old books did not say and nobody has filled it in since: sex, age, enrolment date, parental status
const NOT_GIVEN = 'Not Given';
const SCHEME_NAME = 'Welfare Schools Insurance Scheme';
const COMMISSIONED = '1'; // the payroll class whose members are 'Officers'; those of every other are Ratings
const SESSION_STARTS = 9; // September

const regKey = (text) => String(text ?? '').replace(/\s+/g, '').toUpperCase();

/** The status that decides the fee. A member's comes from the payroll class, whatever was given before the link. */
function parentStatus({ memberId, classCode, parentId, givenStatus }) {
  if (memberId) return classCode ? (classCode === COMMISSIONED ? 'Officers' : 'Ratings') : null;
  return parentId ? 'Civilians' : givenStatus || null;
}

/** 'RATING' and 'Ratings', with or without the S and in any case, to the one value; null for anything else. */
function readParentStatus(text) {
  const one = (s) => String(s ?? '').trim().toLowerCase().replace(/s$/, '');
  return Object.keys(PARENT_STATUSES).find((s) => one(s) === one(text)) || null;
}

const whole = (iso) => { const [y, m, d] = iso.split('-').map((x) => Number.parseInt(x, 10)); return { y, md: m * 100 + d }; };
function yearsBetween(from, to) {
  const [a, b] = [whole(from), whole(to)];
  return b.y - a.y - (b.md < a.md ? 1 : 0);
}
function ageOn({ birthDate, ageGiven, ageGivenOn }, day) {
  if (birthDate) return Math.max(0, yearsBetween(birthDate, day));
  if (ageGiven === null || ageGiven === undefined || !ageGivenOn) return null;
  return ageGiven + Math.max(0, yearsBetween(ageGivenOn, day));
}

function sessionOf(day) {
  const year = Number.parseInt(day.slice(0, 4), 10);
  const start = Number.parseInt(day.slice(5, 7), 10) >= SESSION_STARTS ? year : year - 1;
  return `${start}/${start + 1}`;
}
const nextSession = (session, by = 1) => { const y = Number.parseInt(session.slice(0, 4), 10) + by; return `${y}/${y + 1}`; };
function isSession(text) {
  const m = /^(20\d{2})\/(20\d{2})$/.exec(String(text ?? ''));
  return !!m && Number.parseInt(m[2], 10) === Number.parseInt(m[1], 10) + 1;
}

// what is written before a name and is not part of it
const TITLES = new Set(['mr', 'mrs', 'miss', 'ms', 'dr', 'alhaji', 'alhaja', 'chief', 'engr', 'prof', 'rev', 'pastor', 'sir', 'madam', 'late', 'capt', 'cdr', 'lt', 'lcdr', 'po', 'wo']);
/** The words of an old parent name that can be a name: no title and no initial. */
const nameWords = (text) => [...new Set(String(text ?? '').toLowerCase().split(/[^\p{L}\p{N}'-]+/u).filter((w) => w.length > 1 && !TITLES.has(w)))];

/** `found`: [{ surname, otherNames, ... }]. Answers those whose surname is in the name, with `both` when another name is too. */
function likelyParents(name, found) {
  const words = nameWords(name);
  return found
    .filter((p) => words.includes(String(p.surname || '').toLowerCase()))
    .map((p) => ({ ...p, both: nameWords(p.otherNames).some((w) => words.includes(w) && w !== String(p.surname).toLowerCase()) }))
    .sort((a, b) => (a.both === b.both ? 0 : a.both ? -1 : 1));
}

module.exports = {
  LEVELS, PARENT_STATUSES, BOARDING, GENDERS, TERMS, EXIT_REASONS, STUDENT_STATUS, NOT_GIVEN, SCHEME_NAME, COMMISSIONED,
  regKey, parentStatus, readParentStatus, ageOn, sessionOf, nextSession, isSession, nameWords, likelyParents,
};
