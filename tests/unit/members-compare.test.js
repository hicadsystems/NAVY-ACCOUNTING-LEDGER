'use strict';

/* What payroll's rows mean for the register: numbers, dates, and who a changed number is. No database. */
const test = require('node:test');
const assert = require('node:assert/strict');
const payroll = require('../../src/modules/members/members.payroll');
const { compare } = require('../../src/modules/members/members.compare');

const TODAY = '2026-12-29';
const EVERY = new Set(['number', 'surname', 'otherNames', 'title', 'bankCode', 'bankAccount', 'birthDate', 'dateLeft']);
const row = (number, over = {}) => ({ number, surname: 'ABARIGO', otherNames: 'Bashir K', title: 'LT', bankCode: '01', bankAccount: '3000000001', birthDate: '1980-02-03', dateLeft: null, ...over });
const rowsOf = (list, sent = EVERY, known = () => null) => payroll.chooseSpelling(payroll.people(list, sent).groups, known);
/** The member a row would have become. */
const member = (id, r, over = {}) => {
  const [one] = rowsOf([r]).rows;
  return { id, service_number: one.number, number_key: one.key, full_name: payroll.fullName(one.set), status: 'active', in_payroll: 1, gone_on: null, ...one.set, ...over };
};
const go = (members, rows, over = {}) => compare({ members, numbers: [], open: new Map(), different: new Set(), ...over }, rowsOf(rows).rows, TODAY);
const kinds = (r) => r.events.map((e) => e.kind);

test('a number is matched without space, / - . _ and whatever its case', () => {
  for (const n of ['NN/9007', 'nn 9007', ' N.N-90_07 ', 'NN9007']) assert.equal(payroll.keyOf(n), 'NN9007');
  assert.equal(payroll.keyOf(null), '');
});

test('dates: both orders, the ways of saying none, and what is no date', () => {
  const at = (v) => payroll.readDate(v);
  assert.deepEqual(['1980-02-03', '1980-02-03 00:00:00', '03/02/1980', '3-2-1980', '03.02.1980', '19800203'].map(at), Array(6).fill({ value: '1980-02-03' }));
  assert.deepEqual([null, '', '0000-00-00', '0000-00-00 00:00:00', '1900-01-01', '01/01/1900'].map(at), Array(6).fill({ value: null }));
  assert.deepEqual(['31/02/1980', '13/13/2001', 'soon', '80'].map(at), Array(4).fill({ unreadable: true }));
});

test('a value that cannot be read, or a column that was not sent, changes nothing', () => {
  const m = member(1, row('NN/1'));
  const { rows, notices } = rowsOf([row('NN/1', { birthDate: '31/02/1980' })]);
  assert.equal(notices.length, 1);
  assert.ok(!('birth_date' in rows[0].set));
  const without = payroll.chooseSpelling(payroll.people([{ number: 'NN/1' }], new Set(['number'])).groups, () => null);
  assert.deepEqual(compare({ members: [m], numbers: [], open: new Map(), different: new Set() }, without.rows, TODAY).updates, []);
});

test('the same payroll twice changes nothing', () => {
  const r = go([member(1, row('NN/1'))], [row('NN/1')]);
  assert.deepEqual([r.adds, r.updates, r.events, r.gone, r.doubles], [[], [], [], [], []]);
});

test('one number in two spellings is one person: the spelling known here, else the one that has not left', () => {
  const list = [row('nn 1', { dateLeft: '2020-01-01' }), row('NN/1')];
  assert.equal(rowsOf(list).rows[0].number, 'NN/1');
  assert.equal(rowsOf(list, EVERY, () => 'nn 1').rows[0].number, 'nn 1');
  assert.equal(rowsOf(list).rows.length, 1);
  assert.match(rowsOf(list).notices[0].text, /2 times/);
});

test('left, on or before today; not yet; returned', () => {
  const m = member(1, row('NN/1'));
  assert.deepEqual(kinds(go([m], [row('NN/1', { dateLeft: TODAY })])), ['left']);
  assert.deepEqual(kinds(go([m], [row('NN/1', { dateLeft: '2027-01-31' })])), []);
  // the day passes without payroll changing anything
  const soon = member(1, row('NN/1', { dateLeft: '2026-12-28' }));
  assert.deepEqual(kinds(go([soon], [row('NN/1', { dateLeft: '2026-12-28' })])), ['left']);
  const left = member(1, row('NN/1', { dateLeft: '2020-01-01' }), { status: 'left' });
  assert.deepEqual(kinds(go([left], [row('NN/1')])), ['returned']);
});

test('a changed number is taken by itself only when it is plain', () => {
  const m = member(1, row('NN/1'));
  const plain = go([m], [row('NN/900')]);
  assert.deepEqual([kinds(plain), plain.adds.length, plain.gone.length, plain.updates[0].set.service_number], [['renumbered'], 0, 0, 'NN/900']);
  // anything less is a question, with the person it may be beside it
  const asked = (r, others = []) => { const x = go([m, ...others.map((o) => o.m)], [r, ...others.map((o) => o.r)]); return [kinds(x), x.adds.length, x.gone.map((g) => g.suggested)]; };
  assert.deepEqual(asked(row('NN/900', { bankAccount: '9' })), [['gone'], 1, [{ key: 'NN900' }]]);
  assert.deepEqual(asked(row('NN/900', { surname: 'BELLOMI' })), [['gone'], 1, [{ key: 'NN900' }]]);
  assert.deepEqual(asked(row('NN/900', { birthDate: '1990-01-01' })), [['gone'], 1, [null]]);
  assert.deepEqual(asked(row('NN/900', { surname: 'BELLOMI', bankAccount: '9' })), [['gone'], 1, [null]]);
});

test('two people it may be, or two numbers gone alike, are never settled by themselves', () => {
  const m = member(1, row('NN/1'));
  const two = go([m], [row('NN/900'), row('NN/901')]);
  assert.deepEqual([kinds(two), two.gone[0].suggested, two.adds.length], [['gone'], null, 2]);
  const twins = go([m, member(2, row('NN/2'))], [row('NN/900')]);
  assert.deepEqual([kinds(twins), twins.adds.length], [['gone', 'gone'], 1]);
  // the new number already has a record of its own here: joining the two joins their money, so it is asked
  const known = go([m, member(2, row('NN/900'))], [row('NN/900')]);
  assert.deepEqual([kinds(known), known.gone[0].suggested], [['gone'], { id: 2 }]);
});

test('an answer that waits for approval is not overtaken by a refresh', () => {
  const m = member(1, row('NN/1'), { in_payroll: 0, gone_on: '2026-12-20' });
  const open = new Map([[1, { id: 5, kind: 'gone', status: 'proposed' }]]);
  assert.equal(go([m], [row('NN/900')], { open }).renumbered.length, 0);
  open.get(1).status = 'open';
  assert.equal(go([m], [row('NN/900')], { open }).renumbered.length, 1);
});

test('two numbers swapped between two people in one refresh', () => {
  const a = row('NN/1');
  const b = row('NN/2', { surname: 'BELLOMI', bankAccount: '2' });
  const r = go([member(1, a), member(2, b)], [{ ...a, number: 'NN/2' }, { ...b, number: 'NN/1' }]);
  // payroll says those numbers have those names now: that is what is written, and no history is guessed
  assert.deepEqual([r.renumbered.length, r.updates.length], [0, 2]);
});

test('a former number still in payroll is not another person; one that comes back alone is the member again', () => {
  const m = member(1, row('NN/900'));
  const numbers = [{ member_id: 1, number_key: 'NN1' }];
  const both = go([m], [row('NN/900'), row('NN/1')], { numbers });
  assert.deepEqual([both.adds, both.doubles, both.notices.length], [[], [], 1]);
  const back = go([m], [row('NN/1')], { numbers });
  assert.deepEqual([kinds(back), back.adds.length], [['renumbered'], 0]);
  // another person given that old number is a new person
  const other = go([m], [row('NN/900'), row('NN/1', { surname: 'BELLOMI', bankAccount: '7' })], { numbers });
  assert.deepEqual([other.adds.length, other.notices.length], [1, 0]);
});

test('one person under two numbers is asked about once, the older record first', () => {
  const members = [member(1, row('NN/1')), member(2, row('NN/2'))];
  const rows = [row('NN/1'), row('NN/2')];
  assert.deepEqual(go(members, rows).doubles, [{ older: { id: 1 }, newer: { id: 2 } }]);
  assert.deepEqual(go(members, rows, { open: new Map([[1, { id: 9, kind: 'double', status: 'open' }]]) }).doubles, []);
  assert.deepEqual(go(members, rows, { different: new Set(['1-2']) }).doubles, []);
});
