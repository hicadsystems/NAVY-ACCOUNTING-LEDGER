'use strict';

/* A fund collected once a year: which month is the collection of a class, and what is said of a year (contributions.rules.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { howIn, isCollection, findCollections, yearNotes, yearLine, againText } = require('../../src/modules/contributions/contributions.rules');
const { proposedArrears } = require('../../src/modules/payroll/payroll.choices');

const found = (months) => {
  const { collected, stray } = findCollections(months.map(([classCode, period, came, due]) => ({ classCode, period, came, due })));
  return { collected: Object.fromEntries([...collected].map(([c, m]) => [c, m.period])), stray: stray.map((s) => `${s.classCode} ${s.period} ${s.came}`) };
};
const texts = (notes) => notes.map((n) => n.text);

test('how a fund collects applies from a year on, and leaves the years before as they were', () => {
  const said = [{ from_year: 2029, how: 'month', usual_month: null }, { from_year: 2027, how: 'year', usual_month: 6 }, { from_year: 2028, how: 'year', usual_month: 8 }];
  const at = (p) => { const h = howIn(said, p); return h.yearly ? h.usual : 'every month'; };
  assert.deepEqual(['202612', '202701', '202712', '202801', '202901'].map(at), ['every month', 6, 6, 8, 'every month']);
  assert.deepEqual([howIn([], '202706').yearly, howIn(null, '202706').yearly], [false, false]); // nobody has said anything of it
});

test('a few people are not their class: one in ten of those who are due, and two at least', () => {
  const is = (came, due, most = came) => isCollection({ came, due, most });
  assert.deepEqual([is(1, 812), is(81, 812), is(82, 812), is(812, 812)], [false, false, true, true]); // a tenth of 812 is 81.2
  assert.deepEqual([is(1, 5), is(2, 5), is(2, 20), is(2, 21)], [false, true, true, false]);
  assert.deepEqual([is(1, 1), is(1, 0), is(2, 0), is(0, 0)], [true, false, true, false]); // the only one who is due; and a class of which nobody was sent before
  assert.deepEqual([is(3, 0, 500), is(50, 0, 500)], [false, true]); // beside a month that brought 500
});

test('the collection of a class is the first month of the year that is the class’s', () => {
  assert.deepEqual(found([]), { collected: {}, stray: [] });
  assert.deepEqual(found([['1', '202706', 100, 100], ['3', '202707', 50, 60]]), { collected: { 1: '202706', 3: '202707' }, stray: [] }); // one class in June and another in July
  assert.deepEqual(found([['1', '202707', 100, 100], ['1', '202706', 98, 100]]), { collected: { 1: '202706' }, stray: [] }); // the code was left Active
  assert.deepEqual(found([['1', '202703', 100, 100]]).collected, { 1: '202703' }); // in March: before June, and a collection all the same
  assert.deepEqual(found([['1', '202702', 1, 100]]), { collected: {}, stray: ['1 202702 1'] });
  assert.deepEqual(found([['1', '202702', 1, 100], ['1', '202706', 99, 100], ['1', '202709', 2, 100]]), { collected: { 1: '202706' }, stray: ['1 202702 1'] }); // what comes after it is not stray
  // the first year of a fund of those payroll sends: nobody was sent before, so the most that came in a month tells
  assert.deepEqual(found([['1', '202702', 2, 0]]).collected, { 1: '202702' });
  assert.deepEqual(found([['1', '202702', 2, 0], ['1', '202706', 400, 0]]), { collected: { 1: '202706' }, stray: ['1 202702 2'] });
});

test('what is said of a year, on the page of a month', () => {
  const of = (more) => texts(yearNotes({ fund: 'NAVIP', period: '202709', open: '202709', usual: 6, months: [], ...more }));
  const june = [{ period: '202706', classes: ['Commanders', 'Ratings'] }];
  assert.deepEqual(of({}), ['NAVIP has not been collected in 2027. It usually comes from June.']);
  assert.deepEqual(of({ open: '202801' }), ['NAVIP was not collected in 2027.']);
  assert.deepEqual(of({ months: june }), ['NAVIP was collected in June 2027. Nothing came in September 2027.']);
  assert.deepEqual(of({ months: june, came: 'arrears' }), ['NAVIP was collected in June 2027. Only arrears came in September 2027.']);
  assert.deepEqual(of({ months: june, period: '202706', came: 'money' }), ['NAVIP was collected in June 2027.']);
  assert.deepEqual(of({ months: [{ period: '202706', classes: ['Commanders'] }, { period: '202707', classes: ['Ratings', 'Trainees'] }], period: '202707', came: 'money' }), ['NAVIP was collected in June 2027 (Commanders) and July 2027 (Ratings and Trainees).']);
  assert.deepEqual(of({ months: june, period: '202706', came: 'money', waiting: ['Trainees'] }).slice(1), ['Not collected yet in 2027: Trainees.']);
  assert.deepEqual(of({ months: june, period: '202706', came: 'money', waiting: ['Trainees', 'Cadets'], open: '202802' }).slice(1), ['Not collected in 2027: Trainees and Cadets.']);
  assert.deepEqual(of({ months: [{ period: '202703', classes: ['Commanders'] }], period: '202703', came: 'money' }).slice(1), ['March 2027 is before June, the month it is usually expected from.']);
  assert.deepEqual(of({ period: '202702', came: 'money', stray: [{ period: '202702', className: 'Commanders', came: 1, due: 1204 }] }), [
    'NAVIP has not been collected in 2027. It usually comes from June.',
    '1 member of Commanders had something in February 2027, out of 1,204 who are due. That is not taken for the class’s collection, so nobody else is said to be missing.',
  ]);
});

test('collected twice is said in one sentence', () => {
  assert.equal(againText({ again: [] }), '');
  assert.equal(againText({ again: [{ period: '202706', members: 1204 }] }), '1,204 members have been collected from already in June 2027.');
  assert.equal(againText({ again: [{ period: '202706', members: 1 }] }), '1 member has been collected from already in June 2027.');
  assert.equal(againText({ again: [{ period: '202702', members: 4 }, { period: '202706', members: 1200 }] }), '1,204 members have been collected from already in February 2027 (4) and June 2027 (1,200).');
  assert.equal(againText({ again: [{ period: '202706', members: 1204 }], within: 30 }), '1,204 members have been collected from already in June 2027. 30 of them still come to no more than the amount of the year.');
  assert.equal(againText({ again: [{ period: '202706', members: 1204 }], within: 1204 }), '1,204 members have been collected from already in June 2027. Each of them still comes to no more than the amount of the year.');
  assert.equal(againText({ again: [{ period: '202707', members: 2 }], already: false }), '2 members were collected from in July 2027 too.'); // of a month that is posted
});

test('the dashboard says it from the usual month on, and after a year that had none', () => {
  const at = (open, more = {}) => yearLine({ fund: 'NAVIP', open, usual: 6, collected: false, before: null, ...more });
  assert.deepEqual([at('202705'), at('202706'), at('202712')], [null, 'NAVIP has not been collected in 2027. It usually comes from June.', 'NAVIP has not been collected in 2027, and the year ends with this month.']);
  assert.equal(at('202709', { collected: true }), null);
  assert.deepEqual([at('202801', { before: false }), at('202801', { before: true }), at('202806', { before: false })], ['NAVIP was not collected in 2027.', null, 'NAVIP has not been collected in 2028. It usually comes from June.']);
});

test('arrears are proposed from the name of the code', () => {
  assert.deepEqual(['DEPENDANT FUND ARRS', 'NAVIP ARREARS', 'NAVIP ARREARS DEDUCTION', 'Navip Arrear', 'NAVIP', 'DEPENDANT FUND', 'ARRANGEMENT FEE', 'BARRACKS', null].map(proposedArrears),
    [true, true, true, true, false, false, false, false, false]);
});
