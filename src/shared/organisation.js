'use strict';

/*
 * Whose papers these are: the heading of every printout and of every Excel export, and who signs (the owner's answer A9).
 * A printout names its fund under the directorate; ALL_FUNDS is for one that belongs to no fund in particular.
 */
const ALL_FUNDS = 'All Funds';
const SIGNATURES = Object.freeze({
  statement: Object.freeze(['Prepared By', 'Checked By', 'Approved By']),
  voucher: Object.freeze(['Entered By', 'Approved By', 'Received By']),
});
/** The lines to sign, with the names that are known, in the same order. */
const signatures = (kind, names = []) => SIGNATURES[kind].map((role, i) => ({ role, name: names[i] || '' }));

module.exports = { NAVY: 'NIGERIAN NAVY', DIRECTORATE: 'DIRECTORATE OF NON-PROFIT FUNDS', ALL_FUNDS, signatures };
