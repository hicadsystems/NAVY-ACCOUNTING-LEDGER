'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { checkValues } = require('../../src/modules/settings/settings.groups');

const group = {
  key: 'sample',
  label: 'Sample',
  items: [{ key: 'sample.months', label: 'Months', min: 1, max: 120 }],
};

test('a whole number within the limits is kept, without leading zeros', () => {
  assert.deepEqual(checkValues(group, { 'sample.months': ' 024 ' }), { values: { 'sample.months': '24' }, errors: {} });
});

test('anything else is refused', () => {
  for (const sent of ['0', '121', '1.5', '-1', '', '12abc', null, {}]) {
    const { values, errors } = checkValues(group, { 'sample.months': sent });
    assert.deepEqual(values, {}, `kept ${JSON.stringify(sent)}`);
    assert.ok(errors['sample.months']);
  }
});

test('a key the group does not hold is refused', () => {
  assert.ok(checkValues(group, { 'other.thing': '1' }).errors['other.thing']);
});
