'use strict';

/* The school's rules, worked out by hand. */
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../../src/modules/school/school.rules');
const { readDate } = require('../../src/modules/school/upload.service');

test('a registration number is the same however it is spaced or written', () => {
  assert.equal(rules.regKey(' sws / 1001 '), 'SWS/1001');
  assert.notEqual(rules.regKey('SWS-1001'), rules.regKey('SWS/1001'));
});

test('a parent’s status: the member’s class, a civilian parent, or what was given while nobody is linked', () => {
  const of = (r) => rules.parentStatus(r);
  assert.equal(of({ memberId: 1, classCode: '1', givenStatus: 'Civilians' }), 'Officers');
  for (const classCode of ['2', '3', '4', '5', '6']) assert.equal(of({ memberId: 1, classCode }), 'Ratings');
  assert.equal(of({ memberId: 1, classCode: null }), null);
  assert.equal(of({ parentId: 4, givenStatus: 'Ratings' }), 'Civilians');
  assert.equal(of({ givenStatus: 'Ratings' }), 'Ratings');
  assert.equal(of({}), null);
});

test('RATING and Ratings are the same', () => {
  assert.deepEqual(['RATING', 'Ratings', ' rating ', 'CIVILIANS', 'civilian'].map(rules.readParentStatus), ['Ratings', 'Ratings', 'Ratings', 'Civilians', 'Civilians']);
  assert.equal(rules.readParentStatus('Off'), null);
  assert.equal(rules.readParentStatus(''), null);
});

test('an age in whole years, from the date of birth or from an age and the day it was given', () => {
  const born = (birthDate, day) => rules.ageOn({ birthDate }, day);
  assert.equal(born('2015-03-09', '2026-03-08'), 10);
  assert.equal(born('2015-03-09', '2026-03-09'), 11);
  assert.equal(born('2016-02-29', '2026-02-28'), 9); // the birthday of a leap day comes on 1 March
  assert.equal(born('2016-02-29', '2026-03-01'), 10);
  const given = { birthDate: null, ageGiven: 9, ageGivenOn: '2024-09-10' };
  assert.equal(rules.ageOn(given, '2025-09-09'), 9);
  assert.equal(rules.ageOn(given, '2026-09-10'), 11);
  assert.equal(rules.ageOn({ birthDate: null, ageGiven: null }, '2026-01-01'), null);
});

test('a session runs from September', () => {
  assert.equal(rules.sessionOf('2026-08-31'), '2025/2026');
  assert.equal(rules.sessionOf('2026-09-01'), '2026/2027');
  assert.equal(rules.nextSession('2026/2027'), '2027/2028');
  assert.deepEqual(['2026/2027', '2026/2028', '2026', ''].map(rules.isSession), [true, false, false, false]);
});

test('an old parent name proposes, by surname, whoever has another of its names first', () => {
  const people = [{ id: 1, surname: 'Bello', otherNames: 'Musa' }, { id: 2, surname: 'BELLO', otherNames: 'Halima Ngozi' }, { id: 3, surname: 'Musa', otherNames: 'Ada' }, { id: 4, surname: 'Eze', otherNames: 'Halima' }];
  assert.deepEqual(rules.nameWords('MRS. BELLO H. Halima'), ['bello', 'halima']);
  assert.deepEqual(rules.likelyParents('MRS. BELLO H. Halima', people).map((p) => [p.id, p.both]), [[2, true], [1, false]]);
  assert.deepEqual(rules.likelyParents('Mr.', people), []);
  assert.deepEqual(rules.likelyParents(null, people), []);
});

test('a date in a file is read day first, or as Excel gives it', () => {
  assert.deepEqual(['09/03/2015', '9.3.2015', '2015-03-09'].map(readDate), ['2015-03-09', '2015-03-09', '2015-03-09']);
  assert.deepEqual(['31/02/2015', '13/13/2015', 'soon', ''].map(readDate), [null, null, null, null]);
});
