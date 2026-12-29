'use strict';

/*
 * The six databases of a rehearsal payroll, made from the structure file as it is: the central one, which is class 1's too, and one for
 * each other class. The file names the central database in three kinds of line of its own (create, use, alter); for a class those
 * lines get the name of the class database on the way to the mysql program, and nothing else is touched: the procedures
 * go on naming the central one.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { secrets } = require('./secrets');
const { CLASSES, CENTRAL, STRUCTURE, login, payroll } = require('./settings');

// the app will not start without a password, so it gets a login of its own. It is also the mark of a server the rehearsal was set up on
const APP_USER = 'rehearsal_payroll_app';

const HEAD = /^((?:CREATE DATABASE\s+IF NOT EXISTS|USE|ALTER DATABASE)\s+)`hicaddata`/gm;

const connect = (site) => mysql.createConnection({ host: site.host, port: site.port, ...login, multipleStatements: true, dateStrings: true, supportBigNumbers: true, bigNumberStrings: true });

function run(site, sql, database = null) {
  return new Promise((resolve, reject) => {
    const args = ['-h', site.host, '-P', String(site.port), '-u', login.user, '--default-character-set=utf8mb4', ...(database ? [database] : [])];
    const child = spawn('mysql', args, { env: { ...process.env, MYSQL_PWD: login.password }, stdio: ['pipe', 'ignore', 'pipe'] });
    let said = '';
    child.stderr.on('data', (d) => { said += d; });
    child.on('error', reject);
    child.on('close', (code) => (code ? reject(new Error(`mysql: ${said.trim()}`)) : resolve()));
    child.stdin.on('error', () => {}); // the program stopped early: its own message is the one to show
    child.stdin.end(sql);
  });
}

/*
 * The structure is older than the app's change of 23/12/2026 to who may do what, and the app refuses everybody
 * without it: the first half of that file (its UP part) is run, as the app's own migration command would.
 */
function accessChange() {
  const text = fs.readFileSync(path.join(payroll, 'config/sql/migrations/20261223_090000_access_control_phase2.sql'), 'utf8');
  return text.slice(text.indexOf('-- UP'), text.indexOf('-- DOWN'));
}

/** Takes the rehearsal's databases and logins away. A payroll database it did not make is never touched. */
async function drop(site) {
  const conn = await connect(site);
  const [mark] = await conn.query('SELECT 1 FROM mysql.user WHERE user = ?', [APP_USER]);
  const [there] = await conn.query('SHOW DATABASES WHERE `Database` IN (?)', [CLASSES.map((c) => c.database)]);
  if (there.length && !mark.length) {
    await conn.end();
    throw new Error(`There is a payroll database on ${site.host}:${site.port} already that the rehearsal did not make. It was left alone.`);
  }
  for (const c of CLASSES) await conn.query(`DROP DATABASE IF EXISTS \`${c.database}\``);
  await conn.query(`DROP USER IF EXISTS '${APP_USER}'@'%'`);
  await conn.end();
}

async function create(site) {
  await drop(site);
  const conn = await connect(site);
  await conn.query(`CREATE USER '${APP_USER}'@'%' IDENTIFIED BY '${secrets().database}'`);
  const text = fs.readFileSync(STRUCTURE, 'utf8');
  await run(site, text);
  await Promise.all(CLASSES.filter((c) => c.database !== CENTRAL).map((c) => run(site, text.replace(HEAD, `$1\`${c.database}\``))));
  await run(site, accessChange(), CENTRAL);
  await conn.query(`GRANT ALL PRIVILEGES ON \`hicaddata%\`.* TO '${APP_USER}'@'%'`);
  await conn.query(`GRANT PROCESS ON *.* TO '${APP_USER}'@'%'`);
  await conn.end();
}

async function insert(conn, table, rows) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  await conn.query(`INSERT INTO ${table} (${keys.map((k) => `\`${k}\``).join(', ')}) VALUES ?`, [rows.map((r) => keys.map((k) => (r[k] === undefined ? null : r[k])))]);
}

module.exports = { APP_USER, connect, create, drop, insert };
