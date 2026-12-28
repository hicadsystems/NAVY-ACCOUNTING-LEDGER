'use strict';

/*
 * What day it is for the accounts: the date in Nigeria (Africa/Lagos), whatever the server's own time zone.
 *
 *   today()    'YYYY-MM-DD'
 *
 * Called as clock.today(), never taken out of the module, so a test can set the day.
 */
const LAGOS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' });

const today = (at = new Date()) => LAGOS.format(at);

module.exports = { today };
