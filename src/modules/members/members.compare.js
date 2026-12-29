'use strict';

/*
 * What a reading of payroll means for the register. Everything is worked out here in memory, from the two lists alone;
 * members.refresh.repo.js then writes it, all or nothing. The same lists always give the same answer, and a second
 * reading of an unchanged payroll gives nothing to write.
 *
 *   compare(register, rows, today)
 *     register   { members: rows of `members` not joined to another, numbers: [{ member_id, number_key }] of former
 *                  numbers, open: Map(member id → { id, kind, status }) of numbers still to settle, different: Set of
 *                  'older-newer' pairs a person has said are two people }
 *     rows       [{ key, number, set }] (members.payroll.js), each key once
 *   gives
 *     adds         [{ row, status }]
 *     updates      [{ member, set, changes: [{ field, was, now }], rankChanged }]     only what differs
 *     events       [{ ref, kind, field, was, now }]          left, returned, renumbered, gone
 *     renumbered   [{ member, row }]                gone     [{ member, suggested }]
 *     doubles      [{ older, newer }]               closes   [settlement id]: the number came back by itself
 *     notices      [{ number, text }]
 *   A `ref`, `suggested`, `older` or `newer` is { id } of a member here, or { key } of one being added.
 *
 * A changed number. Payroll does not say who a new number belongs to, so it is taken as the same person only when that
 * is plain: one number is gone and one is new, with the same surname, other names, bank and account number, nobody
 * else in payroll with them, and no two different birth dates (working choice, docs/reports/WP5.md). Anything less is
 * a question for people: the number is listed, with whoever it may be beside it. A number the member had before is
 * plain too, by our own record. When the new number already has a record of its own here, joining the two joins two
 * people's money, so it is always a question.
 */
const { FIELDS, plain, fullName } = require('./members.payroll');

const LABEL = Object.fromEntries(Object.entries(FIELDS).map(([column, f]) => [column, f[3]]));

const names = (m) => (m.surname && m.other_names ? `${plain(m.surname)}|${plain(m.other_names)}` : null);
const account = (m) => (m.bank_code && m.bank_account ? `${plain(m.bank_code)}|${plain(m.bank_account)}` : null);
const identity = (m) => (names(m) && account(m) ? `${names(m)}|${account(m)}` : null);
const contradict = (a, b) => !!(a.birth_date && b.birth_date && a.birth_date !== b.birth_date);

/** Groups by a value: Map(value → [item]); items without one are left out. */
function group(items, valueOf) {
  const out = new Map();
  for (const item of items) {
    const v = valueOf(item);
    if (!v) continue;
    const list = out.get(v);
    if (list) list.push(item); else out.set(v, [item]);
  }
  return out;
}

const statusOf = (dateLeft, today) => (dateLeft && dateLeft <= today ? 'left' : 'active');

function compare({ members, numbers, open, different }, rows, today) {
  const byId = new Map(members.map((m) => [m.id, m]));
  const byKey = new Map(members.map((m) => [m.number_key, m]));
  const owners = new Map();
  for (const n of numbers) if (byId.has(n.member_id)) owners.set(n.number_key, [...(owners.get(n.number_key) || []), byId.get(n.member_id)]);

  const out = { adds: [], updates: [], events: [], renumbered: [], gone: [], doubles: [], closes: [], notices: [] };
  const found = new Map(); // member id → row
  let fresh = [];
  for (const row of rows) {
    const m = byKey.get(row.key);
    if (m) found.set(m.id, row); else fresh.push(row);
  }

  // a number a member had before: the old row payroll leaves behind, or the old number come back
  fresh = fresh.filter((row) => {
    const same = (owners.get(row.key) || []).filter((m) => names(m) && names(m) === names({ ...m, ...row.set }));
    if (same.length !== 1) return true;
    if (found.has(same[0].id)) out.notices.push({ number: row.number, text: `Payroll still has this former number of ${same[0].full_name} (${same[0].service_number}). It was not taken as another person.` });
    else { found.set(same[0].id, row); out.renumbered.push({ member: same[0], row }); }
    return false;
  });

  // a new number that is plainly someone whose number is gone
  const unseen = members.filter((m) => !found.has(m.id));
  const looking = unseen.filter((m) => m.in_payroll || (open.get(m.id) || {}).kind === 'gone');
  const present = members.filter((m) => found.has(m.id)).map((m) => ({ ref: { id: m.id }, now: { ...m, ...found.get(m.id).set } }));
  const newcomers = fresh.map((row) => ({ ref: { key: row.key }, row, now: row.set }));
  const goneBy = group(looking, identity);
  const freshBy = group(newcomers, (n) => identity(n.now));
  const presentBy = group(present, (p) => identity(p.now));
  const settled = new Set();
  for (const [value, list] of goneBy) {
    const next = freshBy.get(value) || [];
    if (list.length !== 1 || next.length !== 1 || presentBy.has(value) || contradict(list[0], next[0].now)) continue;
    const [m] = list;
    // someone has already said who it is, and it waits for a second person
    if ((open.get(m.id) || {}).status === 'proposed') continue;
    found.set(m.id, next[0].row);
    out.renumbered.push({ member: m, row: next[0].row });
    settled.add(next[0].row.key);
  }
  const added = newcomers.filter((n) => !settled.has(n.row.key));
  out.adds = added.map(({ row }) => ({ row, status: statusOf(row.set.date_left, today) }));

  // everyone payroll still has
  for (const m of members) {
    const row = found.get(m.id);
    if (!row) continue;
    const set = {};
    const changes = [];
    for (const [column, value] of Object.entries(row.set)) {
      if ((m[column] ?? null) === value) continue;
      set[column] = value;
      changes.push({ field: LABEL[column], was: m[column] ?? null, now: value });
    }
    if (m.service_number !== row.number) {
      set.service_number = row.number;
      if (m.number_key === row.key) changes.push({ field: 'Service Number', was: m.service_number, now: row.number });
      else out.events.push({ ref: { id: m.id }, kind: 'renumbered', field: 'Service Number', was: m.service_number, now: row.number });
    }
    if (m.number_key !== row.key) set.number_key = row.key;
    const name = fullName({ ...m, ...row.set }) || row.number;
    if (name !== m.full_name) set.full_name = name;
    const after = { ...m, ...set };
    const status = statusOf(after.date_left, today);
    if (!m.in_payroll) Object.assign(set, { in_payroll: 1, gone_on: null });
    if (status !== m.status) set.status = status;
    if (status === 'left' && m.status !== 'left') out.events.push({ ref: { id: m.id }, kind: 'left', field: 'Date Left', was: null, now: after.date_left });
    else if (status === 'active' && (m.status === 'left' || (!m.in_payroll && m.number_key === row.key))) out.events.push({ ref: { id: m.id }, kind: 'returned', field: null, was: null, now: null });
    const question = open.get(m.id);
    if (question && question.kind === 'gone') out.closes.push(question.id);
    if (Object.keys(set).length) out.updates.push({ member: m, set, changes, rankChanged: 'rank_text' in set });
  }

  // everyone it does not have any more, with whoever it may be when there is one such person and no more
  const everyone = [...present, ...added];
  const byNames = group(everyone, (p) => names(p.now));
  const byAccount = group(everyone, (p) => account(p.now));
  for (const m of unseen) {
    if (!m.in_payroll || found.has(m.id)) continue;
    const maybe = new Set([...(byNames.get(names(m)) || []), ...(byAccount.get(account(m)) || [])].filter((p) => p.ref.id !== m.id && !contradict(m, p.now)));
    out.gone.push({ member: m, suggested: maybe.size === 1 ? [...maybe][0].ref : null });
    out.events.push({ ref: { id: m.id }, kind: 'gone', field: null, was: null, now: null });
  }

  // one person under two numbers, both still in payroll: the older record first, one question a member
  const renumberedNow = out.renumbered.map(({ member, row }) => ({ ref: { id: member.id }, now: { ...member, ...row.set } }));
  for (const list of group([...present.filter((p) => !out.renumbered.some((r) => r.member.id === p.ref.id)), ...renumberedNow, ...added], (p) => identity(p.now)).values()) {
    if (list.length < 2) continue;
    const [older, ...rest] = [...list].sort((a, b) => (a.ref.id || Infinity) - (b.ref.id || Infinity));
    const newer = rest.find((p) => !contradict(older.now, p.now) && !(older.ref.id && p.ref.id && different.has(`${older.ref.id}-${p.ref.id}`)));
    if (newer && !(older.ref.id && open.has(older.ref.id))) out.doubles.push({ older: older.ref, newer: newer.ref });
  }
  return out;
}

module.exports = { compare };
