'use strict';

/*
 * The one part of the exporter that is not the real one. The exporter reads the office payroll from SQL Server; the payroll here is on
 * MySQL, so this class answers the same questions in the same form (exporter/sources/mssql-source.js): the values go out as text, exact.
 * What is read, how it is packed, sealed and signed, and everything the online payroll does with it, is the exporter's and payroll's own code.
 */
const path = require('path');
const { Readable } = require('stream');
const { connect } = require('./databases');
const { exporter } = require('./settings');

const { logicalFromMysql } = require(path.join(exporter, 'shared/type-map')); // eslint-disable-line import/no-dynamic-require
const q = (name) => `\`${String(name).replace(/`/g, '')}\``;

class MysqlSource {
  constructor(site) { this.site = site; }

  async connect() { this.conn = await connect(this.site); return this; }

  async close() { if (this.conn) await this.conn.end(); this.conn = null; }

  async query(sql, params) { return (await this.conn.query(sql, params))[0]; }

  async columns(database, table) {
    const rows = await this.query('SELECT COLUMN_NAME AS name, DATA_TYPE AS dataType FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION', [database, table]);
    return rows.map((r) => ({ name: r.name, dataType: r.dataType, logical: logicalFromMysql(r.dataType) }));
  }

  async currentPeriod(database) {
    const [r] = await this.query(`SELECT ord, mth FROM ${q(database)}.py_stdrate WHERE type = 'BT05'`);
    return r ? { year: Number(r.ord), month: Number(r.mth), period: `${r.ord}${String(r.mth).padStart(2, '0')}` } : null;
  }

  async hasLeadingIndex() { return true; }

  async totals(database, month) {
    const [r] = await this.query(`SELECT COUNT(DISTINCT his_Empno) AS staff, CAST(SUM(CAST(his_netmth AS DECIMAL(19,4))) AS CHAR) AS net FROM ${q(database)}.py_mastercum WHERE his_type = ? AND his_netmth IS NOT NULL`, [month]);
    return { staffCount: Number(r.staff), totalNet: r.net || '0.0000' };
  }

  streamRows(database, table, { columns, orderBy = [], where = {} }) {
    const keys = Object.keys(where);
    const sql = `SELECT ${columns.map((c) => q(c.name)).join(', ')} FROM ${q(database)}.${q(table)}${keys.length ? ` WHERE ${keys.map((k) => `${q(k)} = ?`).join(' AND ')}` : ''}${orderBy.length ? ` ORDER BY ${orderBy.map(q).join(', ')}` : ''}`;
    const source = this;
    return Readable.from((async function* rows() { yield* await source.query(sql, keys.map((k) => where[k])); }()));
  }
}

module.exports = { MysqlSource };
