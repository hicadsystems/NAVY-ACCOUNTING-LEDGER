'use strict';

/*
 * Every day: ledger:check over every fund, one after another, and what each gave is kept for the dashboard. When it finds a difference it writes to every active administrator, naming
 * each one; when it finds none it only leaves its note in job_runs.
 */
const jobs = require('../../shared/jobs');
const mail = require('../../shared/mail');
const repo = require('./ledger.check.repo');
const { check } = require('./ledger.check');

// the rest are counted: the full list is what npm run ledger:check prints
const MAX_IN_MAIL = 50;

jobs.register('ledger.check', async ({ tx, today }) => {
  const found = { entries: 0, balances: 0, problems: [] };
  for (const fundId of await repo.fundIds(tx.connection)) {
    const one = await check({ fundId }, tx.connection);
    await repo.keep(fundId, one, tx.connection);
    found.entries += one.entries;
    found.balances += one.balances;
    found.problems.push(...one.problems);
  }
  const n = found.problems.length;
  const what = `${found.entries} entries, ${found.balances} balances`;
  if (!n) return `the balances agree with the journal (${what})`;
  const to = (await repo.administrators(tx.connection)).map((r) => r.email);
  const rows = found.problems.slice(0, MAX_IN_MAIL).map((p, i) => [String(i + 1), p]);
  if (n > MAX_IN_MAIL) rows.push(['More', `${n - MAX_IN_MAIL} more: run npm run ledger:check on the server.`]);
  return {
    note: `${n} difference(s) between the balances and the journal (${what})`,
    afterCommit: async () => {
      const message = mail.compose({
        subject: 'The balances do not agree with the journal',
        title: 'Ledger Check',
        intro: `The daily check of ${today.split('-').reverse().join('/')} found ${n} difference${n === 1 ? '' : 's'}. Nothing was changed. Do not close a month until they are explained.`,
        rows,
      });
      for (const address of to) {
        const sent = await mail.send({ to: address, ...message });
        if (!sent.sent) throw new Error(`an administrator was not e-mailed (${sent.reason})`);
      }
      if (!to.length) throw new Error('no administrator has an e-mail address');
    },
  };
});
