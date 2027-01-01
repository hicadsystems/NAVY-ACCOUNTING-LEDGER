'use strict';

/*
 * Claim Application Upload (C9 to C11): the nine columns the old upload reads, by name, in a designed template. The whole file is read
 * and every row checked before anything is saved; each mistake is named with its row, and all rows are saved or none. An upload makes no
 * member (C11). The same file twice, or a batch already used, is refused. Each row becomes a claim waiting for approval, its amount worked
 * out by the server; where the file's amount differs, the row shows both and the claim keeps the file's for the approver to see.
 *
 * The file does not say why a claim is made, so an uploaded claim has no reason: it is paid to the account named in the row, never by
 * the beneficiaries' shares. For a Dependant Fund type the account name is the dependant, one claim each (C8).
 * WORKING CHOICE: one file is one batch.
 */
const crypto = require('crypto');
const audit = require('../../shared/audit');
const clock = require('../../shared/clock');
const excel = require('../../shared/excel');
const money = require('../../shared/money');
const { keyOf } = require('../../shared/service-number');
const { validationError, conflict } = require('../../shared/errors');
const ledger = require('../ledger/ledger.api');
const members = require('../members/members.repo');
const repo = require('./claims.repo');
const work = require('./claims.work');

const MAX_ROWS = 2000;
const SHOWN = 100;
const plain = (text) => String(text ?? '').trim().replace(/\s+/g, ' ');
const COLUMNS = [
  { key: 'rank', header: 'Rank', width: 12, text: true, accepts: 'Only to read the file by: the rank is payroll’s.', example: 'SM' },
  { key: 'number', header: 'Service Number', width: 18, required: true, text: true, aliases: ['ServiceNumber', 'Service No', 'SVC No', 'svcno'], accepts: 'The service number of a member. Nobody is added from a file.', example: 'NN/0001' },
  { key: 'name', header: 'Account Name', width: 26, required: true, text: true, aliases: ['AccountName'], accepts: 'Who is paid. For a Dependant Fund claim, the dependant.', example: 'EXAMPLE ADA' },
  { key: 'bank', header: 'Bank', width: 12, required: true, text: true, aliases: ['Bank Code', 'BankCode'], accepts: 'The code of a bank in the Bank table.', example: '01' },
  { key: 'account', header: 'Account Number', width: 16, required: true, text: true, aliases: ['AccountNo', 'Account No'], accepts: 'The 10 digits of the account.', example: '0123456789' },
  { key: 'amount', header: 'Amount', width: 16, required: true, kind: 'money', accepts: 'What the file says is due. The server works out its own and shows both.', example: '60000.00' },
  { key: 'remark', header: 'Remark', width: 24, text: true, accepts: 'At most 255 characters.', example: 'Year end' },
  { key: 'batch', header: 'Batch', width: 14, required: true, text: true, aliases: ['BatchNo', 'Batch No', 'Batch Number'], accepts: 'The same in every row: one file is one batch, used once.', example: 'CB-2701' },
  { key: 'type', header: 'Type', width: 26, required: true, text: true, aliases: ['Claim Type', 'ClaimType'], accepts: 'The name or the code of a claim type.' },
];
const NOTES = [['All or none', 'Every row is checked first. If one has a mistake nothing is saved, and each mistake is named with its row.'], ['Twice', 'The same file, or a batch already used, is refused.'], ['Approval', 'Each row becomes a claim waiting for approval by a second person.']];

async function template() {
  const types = await repo.typesByName();
  const banks = await repo.banksByCode();
  const buffer = await excel.buildTemplateWorkbook('Claims', COLUMNS.map((c) => (c.key === 'type' ? { ...c, list: { title: 'Claim Type', only: false, values: types.map((t) => [t.name, t.code]) }, example: types.length ? types[0].name : '' } : c.key === 'bank' ? { ...c, list: { title: 'Bank', only: false, values: banks.map((b) => [b.code, b.name]) } } : c)), NOTES, { title: 'Claim Application Upload', about: [['Fund', 'Every fund: each claim type names its own']] });
  return { buffer, fileName: 'NAVY-LEDGER_claim-application-upload_template.xlsx' };
}

async function open(file) {
  let sheet;
  try { sheet = await excel.readUpload(file.buffer, COLUMNS); } catch (_) { throw validationError('The file could not be read. Save it as .xlsx and upload it again.'); }
  if (sheet.headerErrors.length) throw validationError(sheet.headerErrors.join(' '));
  if (!sheet.rows.length) throw validationError('The file has no claims.');
  if (sheet.rows.length > MAX_ROWS) throw validationError(`The file has more than ${MAX_ROWS} rows. Split it.`);
  return sheet.rows.map((r) => ({ line: r.rowNumber, wrong: [], d: Object.fromEntries(COLUMNS.map((c) => [c.key, plain(r.data[c.key])])) }));
}

/** Every row read and checked: { rows, bad, batch, hash }. Nothing is kept. */
async function read(file, conn = null) {
  const rows = await open(file);
  const hash = crypto.createHash('sha256').update(file.buffer).digest('hex');
  const types = await repo.typesByName(conn);
  const banks = new Map((await repo.banksByCode(conn)).map((b) => [String(b.code).toUpperCase(), b]));
  const keys = [...new Set(rows.map((r) => keyOf(r.d.number)).filter(Boolean))];
  const ids = new Map();
  for (let i = 0; i < keys.length; i += 1000) for (const m of await members.byKeys(keys.slice(i, i + 1000), conn)) ids.set(m.key, m.id);
  const batches = [...new Set(rows.map((r) => r.d.batch).filter(Boolean))];
  const batch = batches[0] || '';
  const taken = batch ? await repo.uploadTaken(hash, batch, conn) : await repo.uploadTaken(hash, '', conn);
  const seen = new Set();
  const today = clock.today();
  for (const r of rows) {
    const t = types.find((x) => x.name.toUpperCase() === r.d.type.toUpperCase() || x.code === r.d.type.toUpperCase());
    const memberId = ids.get(keyOf(r.d.number));
    const m = memberId ? await repo.member(memberId, conn) : null;
    const bank = banks.get(r.d.bank.toUpperCase());
    let kobo = null;
    try { kobo = money.parse(r.d.amount); } catch (_) { kobo = null; }
    if (!m) r.wrong.push('No member has this service number. No member is added from a file.');
    if (!t) r.wrong.push(`"${r.d.type}" is not a claim type in use.`);
    if (!bank) r.wrong.push(`"${r.d.bank}" is not the code of a bank.`);
    if (!/^\d{10}$/.test(r.d.account)) r.wrong.push('An account number has 10 digits.');
    if (kobo === null || kobo <= 0n) r.wrong.push('The amount is not above zero.');
    if (r.d.remark.length > 255) r.wrong.push('The remark is longer than 255 characters.');
    if (batches.length > 1) r.wrong.push(`One file is one batch: this file has ${batches.join(', ')}.`);
    if (m && t) {
      const key = work.oneKeyOf(t, m.id, t.calculation === 'dependant' ? r.d.name : '');
      if (seen.has(key)) r.wrong.push('The same member and claim type is twice in the file.');
      seen.add(key);
    }
    r.member = m; r.type = t; r.bank = bank; r.kobo = kobo;
    if (!r.wrong.length) {
      const w = await work.workOut({ type: t, member: m, reason: null, dependant: t.calculation === 'dependant' ? r.d.name : '', date: today, beneficiary: r.d.name, bankId: bank.id, accountNumber: r.d.account }, conn);
      const refused = w.tests.find((x) => ['figures', 'once'].includes(x.key) && !x.ok);
      if (refused) r.wrong.push(refused.detail);
      r.working = w;
    }
  }
  const sameFile = taken && taken.same_file ? `This file was uploaded already, as ${taken.file_name}.` : null;
  const sameBatch = taken && !taken.same_file && taken.same_batch ? `Batch ${batch} was uploaded already.` : (batch && await repo.batchUsed(batch, conn) ? `Batch ${batch} is used by claims already.` : null);
  return { rows, bad: rows.filter((r) => r.wrong.length), batch, hash, refused: sameFile || sameBatch, today };
}

const shownRow = (r) => ({
  line: r.line, serviceNumber: r.d.number, name: r.member ? r.member.full_name : r.d.name, accountName: r.d.name, rank: r.member ? r.member.rank_name : r.d.rank, type: r.type ? r.type.name : r.d.type, batch: r.d.batch,
  fileAmount: r.kobo !== null && r.kobo > 0n ? money.toDecimal(r.kobo) : null, amount: r.working ? money.toDecimal(r.working.due) : null, differs: !!r.working && r.kobo !== null && r.working.due !== r.kobo, wrong: r.wrong,
});

async function check(file) {
  const result = await read(file);
  return { rows: result.rows.length, bad: result.bad.length, batch: result.batch, refused: result.refused, shown: [...result.bad, ...result.rows.filter((r) => !r.wrong.length)].slice(0, SHOWN).map(shownRow), differs: result.rows.filter((r) => r.working && r.kobo !== r.working.due).length };
}

async function save(file, body, actor) {
  return work.once(() => ledger.transaction(async (tx) => {
    const conn = tx.connection;
    const result = await read(file, conn);
    if (result.refused) throw conflict(result.refused, 'ALREADY_UPLOADED');
    if (result.bad.length) throw validationError(`${result.bad.length} of the rows have mistakes. Nothing is saved: correct the file and choose it again.`, { file: 'The file has mistakes.' });
    const uploadId = await repo.uploadInsert({ file_name: String(file.originalname || 'claims.xlsx').slice(0, 255), file_hash: result.hash, batch: result.batch, row_count: result.rows.length, entered_by: actor.userId }, conn);
    const ids = [];
    for (const r of result.rows) {
      const made = await work.enter(tx, actor, {
        type: r.type, member: r.member, reason: null, dependant: r.type.calculation === 'dependant' ? r.d.name : '', date: result.today, remarks: r.d.remark, batch: result.batch, beneficiary: r.d.name, bankId: r.bank.id, accountNumber: r.d.account,
      }, { origin: 'upload', uploadId, fileAmount: money.toDecimal(r.kobo) });
      ids.push(made.id);
    }
    await audit.record(tx, actor, { action: 'INSERT', table: 'claim_uploads', recordId: result.batch, changes: [{ field: 'claims', from: null, to: ids.length }, { field: 'file', from: null, to: String(file.originalname || '') }] });
    return { uploadId, claims: ids.length, batch: result.batch };
  }));
}

module.exports = { COLUMNS, template, check, save };
