'use strict';

/*
 * The two months of the rehearsal, in the order a payroll office lives them (index.js runs them):
 *
 *   first month   typed, worked, IPPIS file taken in, a Full package published for all six classes, month closed
 *   between       somebody of class 3 is moved to class 2; the fourth of each class leaves
 *   second month  worked, IPPIS file taken in, a Month package published, and closed when asked
 */
const { signIn } = require('./app');
const { MONTHS } = require('./lists');
const month = require('./month');
const { number, operator } = require('./people');
const publish = require('./publish');
const { CLASSES, START } = require('./settings');

const text = (p) => `${p.year}${String(p.month).padStart(2, '0')}`;
const next = (p) => (p.month === 12 ? { year: p.year + 1, month: 1 } : { year: p.year, month: p.month + 1 });
const FIRST = START;
const SECOND = next(START);

/**
 * What IPPIS sends for a class: two people, one amount with a third decimal, one of nought, and somebody who is not in the class. And PR401, which payroll
 * says does not come from IPPIS: for somebody whose PR401 is among the Navy's own too, and for somebody who has none there.
 */
function ippisRows(classCode, { long = false } = {}) {
  const c = Number(classCode);
  const other = classCode === '1' ? '2' : '1';
  return [
    { number: number(classCode, 1), PR402: 1500 + c, PR401: 1111, BP300: 90000 },
    { number: number(classCode, 2), PR402: `${1200 + c}.125`, BP300: 80000 },
    { number: number(classCode, 5), PR402: 0, BP300: 70000 },
    { number: number(classCode, 8), PR402: 0, PR401: 888, BP300: 65000 },
    { number: number(other, 3), PR402: 999, BP300: 60000 },
    ...(long ? [{ number: number(classCode, 10), PR402: 700, BP300: 50000 }] : []), // for class 6: twelve characters in a column of ten
  ];
}
const ippis = (office, classCode, p, options) => month.ippis(office, classCode, { year: p.year, monthName: MONTHS[p.month - 1], codes: ['BP300', 'PR402', 'PR401'], rows: ippisRows(classCode, options) });

async function workAll(office, p, typed) {
  const said = {};
  for (const c of CLASSES) {
    const result = await month.work(office, c.code, { period: p, typed: typed ? month.entries(c.code) : [] });
    said[c.code] = { payroll: result.data };
    // a number of more than ten characters makes payroll refuse the whole file, so it is sent once with it and then without
    if (c.code === '6') said[c.code].refused = await ippis(office, c.code, p, { long: true }).then(() => 'taken', (err) => err.message);
    said[c.code].ippis = (await ippis(office, c.code, p)).data;
  }
  return said;
}

async function publishAll(office, online, p, kind) {
  const made = await publish.makePackage(office.site, { kind, period: text(p) });
  await publish.prepare(online, made);
  return publish.goLive(online, text(p));
}

const closeAll = async (office) => { for (const c of CLASSES) await month.close(office, c.code); };

async function between(office) {
  const moved = await (await signIn(office, operator('1'), '1')).post('/payroll-change/payroll-class', { Empl_ID: number('3', 7), PayrollClass: '2' });
  const left = [];
  for (const c of CLASSES) {
    const id = number(c.code, 4);
    await (await signIn(office, operator(c.code), c.code)).put(`/personnel/employees/${id.replace(/\//g, '_SLASH_')}`, { DateLeft: `${text(SECOND)}10`, exittype: 'RET' });
    left.push(id);
  }
  return { moved: moved.data, left };
}

module.exports = { FIRST, SECOND, text, next, workAll, publishAll, closeAll, between, ippis };
