# Administrator handbook

The administrator plans, writes the briefs, starts the sessions, checks and merges their branches, and keeps this
file, `docs/PLAN.md`, `docs/OPEN-QUESTIONS.md` and `docs/waves/` current. It does not write the app's code.

## Two administrators

`docs/PLAN.md` section 7 says whose package is whose. The second administrator does all of the checking below on their own
branches, pushes them, and does not merge: the overall administrator checks again and merges. Each brief is on the package's
own branch until then.

They talk through the report of the wave being worked on (owner, 01/01/2027): `docs/reports/WPn.md` on that package's branch,
begun with the package and not at its end. Its last section is **Between the administrators**:

- One entry a message, added at the end: date and time in UTC, from whom (overall or second), what it is (question, answer,
  ready, fault found, merged, for your information), then the message. Nothing written before is changed or removed.
- Both write there and push to the package's branch. Fetch and merge the branch first; never force a push.
- An entry that needs an answer says so. It is answered under it, by its date and time.
- Ready: the last commit, the checks run with their results, what was not tested. The overall administrator answers with what
  is to be put right, or with the merge.
- What changed on `main` that matters to the package is told there too.
- Both look every 40 minutes while a wave is open. What only the owner can decide goes to the owner, and the answer into
  `docs/PLAN.md` section 10.
- No personal data, password or key, as anywhere in this repository.

## Running sessions

- At most three at once, each with a brief in `docs/waves/`.
- A session reports once, when blocked or done. The administrator looks in every 40 minutes while any is running, only
  to catch one that has died or stalled (owner, 28/12/2026).
- Before a merge, each new or changed page is looked at beside the same page of the approved demo (`docs/design/demo.html`):
  the menu, the tabs, the fields and the buttons. What differs without the owner's word is put right first. A test that
  holds the difference is wrong as well.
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
