'use strict';

/*
 * What day it is for the accounts: the date in Nigeria (Africa/Lagos), whatever the server's own time zone.
 *
 *   today()    'YYYY-MM-DD'
 *   now()      'dd/mm/yyyy hh:mm', for "who and when" on an export
 *
 * Called as clock.today(), never taken out of the module, so a test can set the day.
 */
const LAGOS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' });

const TIME = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

const today = (at = new Date()) => LAGOS.format(at);
const now = (at = new Date()) => `${today(at).split('-').reverse().join('/')} ${TIME.format(at)}`;

module.exports = { today, now };
