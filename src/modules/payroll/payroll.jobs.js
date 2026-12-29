'use strict';

/*
 * Every day: what payroll has for this month and the one before is looked at, and every month that stands is compared with
 * payroll. Nothing is taken in, posted or reversed. When payroll cannot be read the job fails, so cron says so.
 */
const jobs = require('../../shared/jobs');
const periods = require('../../shared/period');
const payroll = require('../payroll-source/payroll.months');
const { lookAt } = require('./payroll.take');
const { compareAll } = require('./payroll.changes');

jobs.register('payroll.compare', async ({ today, actor }) => {
  if (!payroll.isSetUp()) return 'the payroll connection is not set up, so nothing was compared';
  const now = today.slice(0, 7).replace('-', '');
  let ready = 0;
  for (const p of [periods.previous(now), now]) ready += (await lookAt(p)).ready;
  const r = await compareAll(actor);
  return `${ready} ready in payroll; ${r.months} months compared: ${r.changed} changed, ${r.withdrawn} withdrawn, ${r.unknown} not compared`;
});
