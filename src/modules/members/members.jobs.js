'use strict';

/* Every day: the members are read from payroll. A run that failed or stopped to ask fails the job, so cron says so. */
const jobs = require('../../shared/jobs');
const refresh = require('./members.refresh');

jobs.register('members.refresh', async ({ actor }) => {
  if (!refresh.isSetUp()) return 'the payroll connection is not set up, so the members were not refreshed';
  const r = await refresh.run(actor);
  if (r.status !== 'done') throw new Error(r.problem);
  return `${r.people} people: ${r.added} added, ${r.changed} changed, ${r.left} left, ${r.returned} returned, ${r.renumbered} renumbered, ${r.gone} to settle`;
});
