'use strict';

/*
 * How service numbers and names are searched for, the same on every screen.
 *
 *   keyOf('NN/ 90-07a')     'NN9007A': a number as it is matched, without space / - . _ and in capitals. Payroll's
 *                           way of writing one is kept beside it and shown.
 *   words('dorcas  eze')    ['dorcas', 'eze']: the words of a name, each of which must be found, in any order
 */
const keyOf = (number) => String(number ?? '').replace(/[\s/\-._]+/g, '').toUpperCase();
const words = (text) => String(text ?? '').trim().split(/[\s,]+/).filter(Boolean).slice(0, 6);

module.exports = { keyOf, words };
