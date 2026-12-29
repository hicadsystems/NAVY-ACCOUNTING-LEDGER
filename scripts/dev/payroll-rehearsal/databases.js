'use strict';

/*
 * The six databases of a rehearsal payroll, made from the structure file as it is: the central one, which is class 1's too, and one for
 * each other class. The file names the central database in three kinds of line of its own (create, use, alter); for a class those
 * lines get the name of the class database on the way to the mysql program, and nothing else is touched: the procedures
 * go on naming the central one.
 */
const { spawn, execFileSync } = require('child_process');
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
  await conn.query(`DROP USER IF EXISTS '${APP_USER}'@'%', '${READER}'@'%'`);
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

// the login the ledger reads the online payroll with: what npm run payroll:grants prints, run as the runbook says
const READER = 'rehearsal_ledger_reader';
async function reader(site) {
  const host = '127.0.0.1';
  const others = CLASSES.map((c) => c.database).filter((d) => d !== CENTRAL).join(',');
  const printed = execFileSync(process.execPath, [path.join(__dirname, '..', '..', 'payroll-grants.js'), '--database', CENTRAL, '--classes', others, '--user', READER, '--host', '%'], { encoding: 'utf8' });
  const conn = await connect(site);
  await conn.query(`DROP USER IF EXISTS '${READER}'@'%'`);
  const refused = [];
  let given = 0;
  for (const line of printed.replace('<a long random password>', secrets().reader).split('\n').filter((l) => /^(CREATE|GRANT|SHOW) /.test(l))) {
    try {
      await conn.query(line);
      if (line.startsWith('GRANT')) given += 1;
    } catch (err) {
      if (!['ER_BAD_FIELD_ERROR', 'ER_NO_SUCH_TABLE'].includes(err.code)) throw err; // those two are expected, says the runbook
      refused.push(`${err.code} ${/ON `(.*?)`\.`(.*?)`/.exec(line).slice(1).join('.')} ${/\(`(.*?)`\)/.exec(line)[1]}`);
    }
  }
  await conn.end();
  return { given, refused, settings: { host, port: site.port, database: CENTRAL, user: READER, password: secrets().reader } };
}

/** The four questions of the runbook, asked as the ledger's login: what payroll's server answers each. */
async function proofs(settings) {
  const conn = await mysql.createConnection({ ...settings, allowPublicKeyRetrieval: true }); // this machine
  const out = [];
  for (const sql of ['SELECT password FROM hr_employees LIMIT 1', 'SELECT * FROM hr_employees LIMIT 1', 'UPDATE hr_employees SET Surname = Surname LIMIT 1', 'DELETE FROM sync_publications LIMIT 1']) {
    out.push([sql, await conn.query(sql).then(() => 'ALLOWED', (err) => err.code)]);
  }
  await conn.end();
  return out;
}

async function insert(conn, table, rows) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  await conn.query(`INSERT INTO ${table} (${keys.map((k) => `\`${k}\``).join(', ')}) VALUES ?`, [rows.map((r) => keys.map((k) => (r[k] === undefined ? null : r[k])))]);
}

module.exports = { APP_USER, connect, create, drop, insert, reader, proofs };
