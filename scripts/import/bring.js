'use strict';

/*
 * What every step does with a row of the old books, in this order:
 *
 *   brought in, or matched, by an earlier run     There Already; or, when it was taken away here since, Not Brought In
 *   find(row) answers { id, why }                 it is here under the same number or name: There Already
 *   find(row) answers { id, stops: 'why' }           somebody entered something different here: the load keeps nothing
 *   add(row) answers the new id                   Added, by the page's own function and its checks; what they refuse is Refused
 *
 * `ctx`: { tx, conn, actor, ... } of load.js; `say`: the step's results (found.js). A row: { oldKey, what, number, name }, with
 * `fund` for a main account. Answers Map(old key → { id, added }).
 */
const origins = require('../../src/shared/old-records');
const { AppError } = require('../../src/shared/errors');

const TAKEN_AWAY = 'It was brought in before and has been taken away here since, so it is not brought in again.';
const words = (err) => (err.fields ? [...new Set(Object.values(err.fields))].join(' ') : err.message);

/** Runs `work`; what the page's rules refuse comes back as { refused }, with nothing of it left. Any other error goes on up. */
async function attempt(ctx, work) {
  await ctx.tx.query('SAVEPOINT old_record');
  try {
    const value = await work();
    await ctx.tx.query('RELEASE SAVEPOINT old_record');
    return { value };
  } catch (err) {
    if (!(err instanceof AppError) && err.code !== 'ER_DUP_ENTRY') throw err;
    await ctx.tx.query('ROLLBACK TO SAVEPOINT old_record');
    return { refused: err instanceof AppError ? words(err) : 'Its number or its name is another one’s here.' };
  }
}

async function bring(ctx, say, kind, rows, { find, add, onKnown = null }) {
  const known = await origins.known(kind, ctx.conn);
  const ids = new Map();
  const keep = [];
  for (const row of rows) {
    const tell = (result, why) => say[result](row.what, row.number, row.name, why);
    const before = known.get(row.oldKey);
    if (before && !before.there) {
      tell('out', TAKEN_AWAY);
    } else if (before) {
      ids.set(row.oldKey, { id: before.recordId, added: false });
      tell('here', (onKnown && await onKnown(row, before)) || (before.broughtIn ? 'Brought in before' : 'Here already, as the run before found'));
    } else {
      const same = await find(row);
      if (same && same.stops) {
        // nothing will be kept; what hangs on it is still looked at, so that the list names every difference at once
        ids.set(row.oldKey, { id: same.id, added: false });
        tell('stops', same.stops);
      } else if (same) {
        ids.set(row.oldKey, { id: same.id, added: false });
        keep.push({ oldKey: row.oldKey, recordId: same.id, broughtIn: false, fund: row.fund });
        tell('here', same.why || 'The same one is here');
      } else {
        const made = await attempt(ctx, () => add(row));
        if (made.refused) {
          tell('refused', row.help ? `${made.refused} ${row.help}` : made.refused);
        } else {
          ids.set(row.oldKey, { id: made.value, added: true });
          keep.push({ oldKey: row.oldKey, recordId: made.value, broughtIn: true, fund: row.fund });
          tell('added', row.note || '');
        }
      }
    }
  }
  await origins.keep(kind, keep, ctx.actor.userId, ctx.conn);
  return ids;
}

/** Those whose key another one has too: [rows that stand alone, rows that do not]. */
function apart(rows, keyOf) {
  const n = new Map();
  rows.forEach((r) => n.set(keyOf(r), (n.get(keyOf(r)) || 0) + 1));
  return [rows.filter((r) => n.get(keyOf(r)) === 1), rows.filter((r) => n.get(keyOf(r)) > 1)];
}

module.exports = { attempt, bring, apart, TAKEN_AWAY };
