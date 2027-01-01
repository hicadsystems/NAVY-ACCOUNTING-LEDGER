# Administrator handbook

The administrator plans, writes the briefs, starts the sessions, checks and merges their branches, and keeps this
file, `docs/PLAN.md`, `docs/OPEN-QUESTIONS.md` and `docs/waves/` current. It does not write the app's code.

## Two administrators

`docs/PLAN.md` section 7 says whose package is whose. The second administrator does all of the checking below on their own
branches, pushes them, and does not merge: the overall administrator checks again and merges. Each brief is on the package's
own branch until then. What one needs to tell the other goes into the report of the package, or through the owner.

## Running sessions

- At most three at once, each with a brief in `docs/waves/`.
- A session reports once, when blocked or done. The administrator looks in every 40 minutes while any is running, only
  to catch one that has died or stalled (owner, 28/12/2026).
- A finished session is archived once its branch is checked and merged.

## Checking a branch

Use a worktree, never the main copy.

1. The author is swizfcodes on every commit; no co-author or session lines; no tool names in messages or files.
2. Only the package's files changed. `choices.js` untouched. No procedures, functions, triggers or views. Migrations
   only in the package's block. No password or real record anywhere.
3. Money: every ledger write goes through the posting engine; no `parseFloat`, `Number(` or `toFixed` on an amount.
4. Run the tests and the app on a fresh database; look at the screens at 1440 and 390 px, light and dark.
5. Compare the report with what the branch really does.
6. Merge into `main`, unless `docs/PLAN.md` section 8 says it waits for the owner. Update the status table.
