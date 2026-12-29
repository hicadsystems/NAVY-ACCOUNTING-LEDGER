'use strict';

/*
 * One month of one class, worked as the payroll office works it: every step is a request to the app's own page, in the order the app
 * demands (each refuses until the one before is done). The figures in brackets are what py_stdrate BT05 says after it.
 */
const { signIn } = require('./app');
const { operator, entries } = require('./people');

/** What is typed: the whole list in the first month, the changes given for a later one. */
async function type(who, rows) {
  for (const r of rows) await who.post('/payded/', r);
}

async function work(app, classCode, { period, typed = [] }) {
  const who = await signIn(app, operator(classCode), classCode);
  await type(who, typed);
  const lock = await who.post('/payded-validation/lock', {}); //                       data entry closed (sat 500)
  if (lock.sat === 500) await who.post('/payded-validation/verify-all', {}); //         every entry verified (sat 600)
  await who.post('/savepayroll/', {}); //                                               files saved (sun 666)
  const from = `fromYear=${period.year}&fromMonth=${period.month}&toYear=${period.year}&toMonth=${period.month}`;
  const changes = await who.get(`/personneldata/?${from}`, { quiet: true }); //         changes in personnel data printed (775); 404 says there are none
  if (![200, 404].includes(changes.status)) throw new Error(`Changes in personnel data: ${changes.status} ${JSON.stringify(changes.data)}`);
  await who.get('/inputvariable/'); //                                                  input variables printed (777)
  await who.post('/masterfile/', {}); //                                                people taken, files updated (888)
  await who.post('/backup/', {}, { quiet: true }); //                                   back up, which the app also offers
  await who.post('/payrollcalculation/', {}); //                                        calculated (999)
  return who.get('/payrollcalculation/results');
}

const close = async (app, classCode) => (await signIn(app, operator(classCode), classCode)).post('/monthend/process-monthend', {});

/** IPPIS sends a file with a column for each pay code; the app's own page takes it, for one class. */
async function ippis(app, classCode, { year, monthName, rows, codes }) {
  const who = await signIn(app, operator(classCode), classCode);
  const text = [['EMPL_ID', ...codes].join(','), ...rows.map((r) => [r.number, ...codes.map((c) => r[c] ?? '')].join(','))].join('\n');
  const form = new FormData();
  form.append('file', new Blob([text], { type: 'text/csv' }), 'ippis.csv');
  form.append('year', String(year));
  form.append('month', monthName);
  form.append('payrollClass', classCode);
  return who.form('/ippis/import', form);
}

module.exports = { work, close, ippis, entries };
