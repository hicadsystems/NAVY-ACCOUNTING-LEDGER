'use strict';

/*
 * What the payroll office does once a month is worked: the exporter makes a package of the six databases, and the online payroll is sent it, checks it,
 * prepares it and is told to go live. The package is made by the exporter's own code (see mysql-source.js for the one part that is not) and
 * the rest is asked of the online payroll's own pages.
 */
const fs = require('fs');
const path = require('path');
const { signIn } = require('./app');
const { secrets } = require('./secrets');
const { operator } = require('./people');
const { MysqlSource } = require('./mysql-source');
const { CLASSES, dir, exporter } = require('./settings');

const home = path.join(dir, 'exporter');
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** The exporter remembers its packages in its own folder; a rehearsal made again starts with none. */
const forget = () => fs.rmSync(home, { recursive: true, force: true });

function lib(name) {
  process.env.NAVY_SYNC_HOME = home;
  fs.mkdirSync(home, { recursive: true });
  return require(path.join(exporter, name)); // eslint-disable-line global-require, import/no-dynamic-require
}

async function makePackage(site, { kind, period, databases = CLASSES }) {
  const { runExport } = lib('exporter/export-job');
  const keys = await lib('exporter/keys').ensureExporterKeys();
  const outputDir = path.join(home, 'packages');
  fs.mkdirSync(outputDir, { recursive: true });
  const source = await new MysqlSource(site).connect();
  try {
    const result = await runExport({
      source, kind, period, outputDir, operator: 'REHEARSAL', exporterKeys: keys, websitePublicKeyPem: secrets().website.publicKey,
      config: { exporterId: 'rehearsal-office', batchRows: 10000, packQuality: 4, packQualityMonth: 4, concurrency: 1, useProcesses: false, source: {} },
      databases: databases.map((c) => ({ website: c.key, source: c.database })),
    });
    const file = fs.readdirSync(outputDir).map((f) => path.join(outputDir, f)).filter((f) => f.endsWith('.npsync')).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
    return { file, header: result.header, keyId: keys.keyId, manifest: result.manifest };
  } finally { await source.close(); }
}

async function prepare(online, made) {
  const who = await signIn(online, operator('1'), '1');
  const bytes = fs.readFileSync(made.file);
  const started = (await who.post('/api/sync/packages', { header: made.header, totalBytes: bytes.length })).data;
  for (let n = 0; n < started.chunkCount; n += 1) {
    await who.put(`/api/sync/packages/${started.fingerprint}/chunks/${n}`, bytes.subarray(n * started.chunkSize, (n + 1) * started.chunkSize));
  }
  let run = (await who.post(`/api/sync/packages/${started.fingerprint}/complete`, {})).data;
  for (let i = 0; i < 240; i += 1) {
    const r = (await who.get(`/api/sync/runs/${run.runUuid}`)).data;
    if (r.error_code === 'unknown-exporter') { //                              the first package of an exporter: its key is approved by hand
      run = (await who.post('/api/sync/exporters/approve', { fingerprint: started.fingerprint, keyIdConfirmed: made.keyId })).data;
    } else if (r.status === 'prepared') return r;
    else if (['failed', 'check_failed'].includes(r.status)) throw new Error(`The online payroll refused the package: ${r.error}`);
    await wait(250);
  }
  throw new Error('The online payroll did not finish preparing the package.');
}

const goLive = async (online, period) => (await (await signIn(online, operator('1'), '1')).post('/api/sync/golive', { period })).data;
const withdraw = async (online, key, period) => (await (await signIn(online, operator('1'), '1')).post(`/api/sync/publications/${key}/${period}/withdraw`, {})).data;
const rollback = async (online, key, period) => (await (await signIn(online, operator('1'), '1')).post(`/api/sync/publications/${key}/${period}/rollback`, {})).data;

module.exports = { makePackage, prepare, goLive, withdraw, rollback, forget };
