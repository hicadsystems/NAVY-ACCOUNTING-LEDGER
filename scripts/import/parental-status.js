'use strict';

/*
 * The words the old books have for a parental status, besides the three the upload knows, in any case and with or without an S.
 * A word with null is known and not understood: the owner is asked what it stands for (docs/reports/WP11A.md), and the student
 * comes in with the parental status Not Given. The answer is one line here: null becomes 'Ratings', 'Officers' or 'Civilians'. A
 * word that is not in the table at all is treated as one with null.
 */
const { readParentStatus } = require('../../src/modules/school/school.rules');
const { key } = require('./tidy');

// written without spaces, dots and slashes, as key() makes them: A/SOL is ASOL
const WORDS = Object.freeze({
  CIVILAIN: 'Civilians', CIVLIAN: 'Civilians', CIVILAN: 'Civilians', CILIVIAN: 'Civilians',
  OFF: 'Officers',
  // the owner, 01/01/2027. NNSS Abeokuta writes NCO where others write Rating, and NNPS Calabar A/SOL for an Army soldier. NNSS Ojo
  // writes day or boarding with it: MD and MB are the services' own, CO is commissioned; CD and CB are Civilian
  NCO: 'Ratings', ASOL: 'Ratings', MDCO: 'Officers', MBCO: 'Officers', CD: 'Civilians', CB: 'Civilians',
  NAVY: null, D: null, ARMY: null,
});

/** 'Ratings', 'Officers' or 'Civilians', or '' when the word does not say which. */
const read = (text) => readParentStatus(text) || WORDS[key(text)] || '';

/** Whether the word says the student boards. */
const boards = (text) => ['MBCO', 'CB'].includes(key(text));

module.exports = { WORDS, read, boards };
