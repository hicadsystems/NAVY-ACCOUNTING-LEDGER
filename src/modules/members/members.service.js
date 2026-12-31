'use strict';

/*
 * The member register and one member's record: read only, for nobody edits a member here. The money comes from the
 * ledger, whatever fund it is in.
 */
const periods = require('../../shared/period');
const { person } = require('../../shared/person');
const { notFound } = require('../../shared/errors');
const { toId, searchText, paging, pageNumber, readMonth, MOST_PRINTED, throwIfTooMany } = require('../../shared/request');
const ledger = require('../ledger/ledger.api');
const documents = require('../documents/documents.repo');
const periodsRepo = require('../periods/periods.repo');
const { KINDS } = require('../documents/documents.service');
const { fullName } = require('./members.payroll');
const repo = require('./members.repo');
const links = require('./members.links.repo');
const runs = require('./members.runs.repo');

const TABS = ['active', 'left', 'all'];
const TYPES = { contribution: 'Contribution', loan: 'Loan', other: 'Other' };

const row = (m) => ({
  id: m.id, serviceNumber: m.service_number, name: m.full_name, rank: m.rank_name, status: m.status, inPayroll: !!m.in_payroll,
});

const readFilter = (query) => ({ tab: TABS.includes(query.tab) ? query.tab : 'active', classCode: searchText(query.class), q: searchText(query.q) });
const listRow = (m) => ({ ...row(m), gender: m.gender, accountNumber: m.bank_account, class: m.class_name || m.class_code, toSettle: !!m.to_settle });

/** The whole list the filters ask for, for paper. */
async function whole(query) {
  const f = readFilter(query);
  throwIfTooMany(await repo.count(f), 'personnel', 'Choose a class or search first.');
  const [rows, classes] = await Promise.all([repo.list(f, { limit: MOST_PRINTED, offset: 0 }), repo.classes()]);
  return { ...f, className: (classes.find((c) => c.code === f.classCode) || {}).name || '', rows: rows.map(listRow) };
}

async function list(query) {
  const f = readFilter(query);
  const p = paging(await repo.count(f), query.page);
  return {
    ...p,
    rows: (await repo.list(f, { limit: p.pageSize, offset: p.offset })).map(listRow),
    meta: { counts: await repo.counts(), classes: await repo.classes(), refreshed: await refreshedOn() },
  };
}

const refreshedOn = async () => { const r = await runs.lastRun('done'); return r ? r.finished_at : null; };

const OPTIONS_PAGE = 10;

/** Ten at a time by name or number, from two letters: { rows, more }. */
async function options({ q, page }) {
  const text = searchText(q);
  if (text.length < 2) return { rows: [], more: false };
  const found = await repo.options(text, { limit: OPTIONS_PAGE + 1, offset: (pageNumber(page) - 1) * OPTIONS_PAGE });
  return { rows: found.slice(0, OPTIONS_PAGE).map(row), more: found.length > OPTIONS_PAGE };
}

async function find(rawId) {
  const id = toId(rawId);
  const m = id ? await repo.find(id) : null;
  if (!m) throw notFound('That member is not there.');
  return m;
}

// what payroll is not asked for, because nothing of it is known to be in its database (docs/reports/WP5.md)
const NEVER_SENT = ['photo'];

/** The keys of the record that say "Not sent by payroll": never brought, by the last refresh that finished or before. */
async function notSent(m) {
  const last = await runs.lastRun('done');
  const missing = (last && last.missing) || [];
  const keys = missing.filter((t) => t.key === 'people').flatMap((t) => t.keys);
  if (missing.some((t) => t.key === 'locations')) keys.push('branch'); // the branch is the name of the unit, from that list
  const values = { gender: m.gender, birthDate: m.birth_date, joinedOn: m.joined_on, promotedOn: m.promoted_on, email: m.email, phone: m.phone, stateOfOrigin: m.state_of_origin, address: m.address, branch: m.branch };
  return [...NEVER_SENT, ...keys.filter((k) => !values[k]), ...missing.filter((t) => t.key !== 'people' && !t.keys.length).map((t) => t.key)];
}

async function get(rawId, user) {
  const m = await find(rawId);
  const [account] = await links.usersOf([m.id]);
  return {
    ...row(m),
    surname: m.surname, otherNames: m.other_names, rankCode: m.rank_code, class: m.class_name || m.class_code, gradeLevel: m.grade_level, gradeType: m.grade_type,
    gender: m.gender, birthDate: m.birth_date, joinedOn: m.joined_on, promotedOn: m.promoted_on, dateLeft: m.date_left, exitType: m.exit_type, goneOn: m.gone_on,
    phone: m.phone, email: m.email, stateOfOrigin: m.state_of_origin, address: m.address, bank: m.bank_name || m.bank_code, accountNumber: m.bank_account,
    location: m.location, command: m.command, branch: m.branch, payrollStatus: m.payroll_status,
    formerNumbers: m.former.map((n) => ({ serviceNumber: n.service_number, until: n.until_date })),
    toSettle: !!m.to_settle, notSent: await notSent(m), refreshed: await refreshedOn(),
    user: account ? { id: account.id, username: account.username, role: account.role_name, active: !!account.is_active } : null,
    mine: user.memberId === m.id,
  };
}

async function family(rawId) {
  const m = await find(rawId);
  const rows = await repo.family([m.id]);
  const of = (kind) => rows.filter((r) => r.kind === kind);
  const name = (r) => fullName({ surname: r.last_name, other_names: r.first_name }) || null;
  return {
    spouses: of('spouse').map((r) => ({ name: name(r), marriedOn: r.married_on, active: r.active_text })),
    children: of('child').map((r) => ({ name: name(r), birthDate: r.birth_date, active: r.active_text })),
    kin: of('kin').map((r) => ({ name: name(r), relationship: r.relationship, phone: r.phone, type: r.kin_type, active: r.active_text })),
    notSent: await notSent(m),
  };
}

// ---- the money ----

/** Every account of the member with its balance now, in any fund; the closed ones of a joined record too. */
async function accounts(rawId) {
  const m = await find(rawId);
  const rows = await ledger.accountsOfMembers(m.ids);
  const held = new Map();
  for (const fundId of new Set(rows.map((a) => a.fund_id))) held.set(fundId, await ledger.balances(fundId, rows.filter((a) => a.fund_id === fundId).map((a) => a.id)));
  return rows.map((a) => ({
    id: a.id, fundId: a.fund_id, fund: a.fund_name, code: a.code, type: a.type, typeLabel: TYPES[a.type], account: a.main_name, active: !!a.is_active, balance: held.get(a.fund_id).get(a.id) || '0.00',
  }));
}

/** One account of the member, from month to month: the session's fund's first, when none is named. */
async function statement(rawId, query, fund, everything = false) {
  const m = await find(rawId);
  const all = await ledger.accountsOfMembers(m.ids);
  if (!all.length) return { rows: [], ...paging(0, 1), meta: { accounts: [], account: null } };
  const wanted = query.account ? toId(query.account) : (all.find((a) => fund && a.fund_id === fund.id && a.type === 'contribution') || all.find((a) => fund && a.fund_id === fund.id) || all[0]).id;
  const account = all.find((a) => a.id === wanted);
  if (!account) throw notFound('That is not an account of this member.');
  const months = await periodsRepo.months(account.fund_id);
  const to = readMonth(query.to, months[0].period, 'to');
  const from = readMonth(query.from, months[months.length - 1].period, 'from');
  const h = await ledger.history({ fundId: account.fund_id, accountId: account.id, from, to, ...(everything ? { pageSize: 1000000 } : { page: pageNumber(query.page) }) });
  const { rows, page, pageSize, total, totalPages, ...sums } = h;
  const behind = await documents.byEntries(rows.map((r) => r.entryId));
  const shape = (a) => ({ id: a.id, fundId: a.fund_id, fund: a.fund_name, code: a.code, type: a.type, typeLabel: TYPES[a.type], active: !!a.is_active });
  return {
    rows: rows.map((r) => ({ ...r, documentId: behind.get(r.entryId) || null })), page, pageSize, total, totalPages,
    meta: { ...sums, from, to, account: shape(account), accounts: all.map(shape), months: months.map((p) => ({ code: p.period, label: periods.label(p.period), open: p.status === 'open' })) },
  };
}

/** The documents with a line on one of the member's accounts, whatever fund. */
async function memberDocuments(rawId, query) {
  const m = await find(rawId);
  const p = paging(await documents.countOfMembers(m.ids), query.page);
  return {
    ...p,
    rows: (await documents.ofMembers(m.ids, { limit: p.pageSize, offset: p.offset })).map((d) => ({
      id: d.id, number: d.number, date: d.document_date, kind: d.kind, kindLabel: KINDS[d.kind], narration: d.narration, reference: d.reference, status: d.status, fundId: d.fund_id, fund: d.fund_name, amount: d.on_member,
    })),
  };
}

// ---- the refresh, as its page shows it ----

const run = (r) => r && {
  id: r.id, status: r.status, startedAt: r.started_at, finishedAt: r.finished_at, startedBy: person(r, 'started'), daily: !r.started_by, people: r.people, added: r.added, changed: r.changed,
  left: r.has_left, returned: r.returned, renumbered: r.renumbered, gone: r.gone, problem: r.problem,
};

module.exports = { whole, list, options, find, get, family, accounts, statement, memberDocuments, notSent, run, row };
